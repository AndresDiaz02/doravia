import {randomUUID} from 'node:crypto';
import {sql} from 'drizzle-orm';
import {db} from '@workspace/db';
import {amount,cents} from '../lib/money.js';
import {financialOperation} from './financial-operation.service.js';
import {postFinancialEntry} from './financial-entry.service.js';
import {applyValuation,requireValuationPolicy,type StockLine} from './valuation.service.js';

type Receipt = {supplier:string;document:string;date:string;lines:StockLine[]};
type Payment = {date:string;amount?:string;reverse?:string;reason?:string};

export function receiveMerchandise(tenant:string,actor:string,key:string,input:Receipt) {
  return financialOperation(tenant,'merchandise.receive',key,input,async tx=>{
    const document=input.document?.trim();
    if (!document || document.length>120 || !input.supplier) throw Error('Indica proveedor y documento.');
    const [vendor]=await tx.execute(sql`SELECT id FROM proveedores WHERE tenant_id=${tenant}
      AND id=${input.supplier} AND activo FOR SHARE`);
    if (!vendor) throw Error('Proveedor no disponible.');
    const policy=await requireValuationPolicy(tx,tenant);
    const [liability]=await tx.execute(sql`SELECT id FROM cuentas_contables WHERE id=${policy.purchase_account_id}
      AND (tenant_id=${tenant} OR tenant_id IS NULL) AND activo AND tipo='pasivo' FOR SHARE`);
    if (!liability) throw Error('Revisa la cuenta de proveedores de la política de valoración.');
    const [duplicate]=await tx.execute(sql`SELECT id FROM merchandise_due WHERE tenant_id=${tenant}
      AND supplier=${input.supplier} AND upper(btrim(document))=upper(${document})`);
    if (duplicate) throw Error('El documento ya se recibió para este proveedor.');
    const receipt=await applyValuation(tx,tenant,{kind:'receipt',date:input.date,lines:input.lines,evidence:document});
    if (!('id' in receipt) || typeof receipt.id!=='string' || !('asiento_id' in receipt) || !receipt.asiento_id || cents(receipt.cost_cop)<=0n) throw Error('Recepción sin asiento.');
    const [due]=await tx.execute(sql`INSERT INTO merchandise_due(tenant_id,supplier,document,receipt,liability,total,actor)
      VALUES(${tenant},${input.supplier},${document},${receipt.id},${liability.id},${receipt.cost_cop},${actor})
      RETURNING id,total`);
    return {...due,receipt:receipt.id,journal:receipt.asiento_id};
  });
}

export async function listMerchandise(tenant:string) {
  return db.execute(sql`SELECT d.id,d.document,d.total,d.balance,d.supplier,s.nombre,o.operation_date,o.asiento_id,
    coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'amount',p.delta::text,'date',p.posted,
      'journal',p.journal,'reverse',p.reversal_of,'reason',p.reason,'actor',p.actor) ORDER BY p.posted,p.id)
      FROM merchandise_payments p WHERE p.tenant_id=d.tenant_id AND p.due_id=d.id),'[]'::jsonb) payments
    FROM merchandise_balances d JOIN proveedores s ON s.id=d.supplier AND s.tenant_id=d.tenant_id
    JOIN fin002_stock_operations o ON o.id=d.receipt AND o.tenant_id=d.tenant_id
    WHERE d.tenant_id=${tenant} ORDER BY o.operation_date DESC,d.document,d.id`);
}

export function settleMerchandise(tenant:string,actor:string,key:string,dueId:string,input:Payment) {
  return financialOperation(tenant,'merchandise.settle',key,{dueId,input},async tx=>{
    // Lock first, then read the aggregate in a new statement after any concurrent commit.
    const [due]=await tx.execute(sql`SELECT d.liability,d.document,o.operation_date FROM merchandise_due d
      JOIN fin002_stock_operations o ON o.id=d.receipt AND o.tenant_id=d.tenant_id
      WHERE d.tenant_id=${tenant} AND d.id=${dueId} FOR UPDATE OF d`);
    if (!due) throw Error('Obligación no encontrada.');
    await requireValuationPolicy(tx,tenant);
    const [state]=await tx.execute(sql`SELECT balance FROM merchandise_balances WHERE tenant_id=${tenant} AND id=${dueId}`);
    const [latest]=await tx.execute(sql`SELECT max(posted)::text last FROM merchandise_payments WHERE tenant_id=${tenant} AND due_id=${dueId}`);
    if (!/^\d{4}-\d\d-\d\d$/.test(input.date) || input.date<String(latest.last??due.operation_date))
      throw Error('La fecha debe ser igual o posterior al último movimiento.');
    const id=randomUUID(),journal=randomUUID();
    let delta:bigint, bank:string, original:string|undefined;
    if (input.reverse !== undefined) {
      if (!input.reverse || !input.reason?.trim() || input.amount!==undefined) throw Error('Identifica el pago y el motivo.');
      const [paid]=await tx.execute(sql`SELECT p.* FROM merchandise_payments p
        WHERE p.id=${input.reverse} AND p.tenant_id=${tenant} AND p.due_id=${dueId} AND p.delta>0
        AND NOT EXISTS(SELECT 1 FROM merchandise_payments r WHERE r.reversal_of=p.id)`);
      if (!paid) throw Error('Pago inexistente o ya revertido.');
      const lines=await tx.execute(sql`SELECT movimiento_banco_id FROM lineas_asiento WHERE asiento_id=${paid.journal} FOR UPDATE`);
      if (lines.some(l=>l.movimiento_banco_id)) throw Error('Deshaz primero la conciliación bancaria del pago.');
      delta=-cents(String(paid.delta)); bank=String(paid.bank); original=String(paid.journal);
    } else {
      if (typeof input.amount!=='string') throw Error('Indica el importe exacto.');
      delta=cents(input.amount);
      if (delta<=0n || delta>cents(String(state.balance))) throw Error('Abono inválido o superior al saldo.');
      const [account]=await tx.execute(sql`SELECT id FROM cuentas_contables WHERE codigo='1110' AND activo AND tipo='activo'
        AND (tenant_id=${tenant} OR tenant_id IS NULL) ORDER BY tenant_id NULLS LAST LIMIT 1 FOR SHARE`);
      if (!account) throw Error('Falta la cuenta bancaria activa.');
      bank=String(account.id);
    }
    await tx.execute(sql`INSERT INTO merchandise_payments(id,tenant_id,due_id,posted,journal,actor,bank,delta,reversal_of,reason)
      VALUES(${id},${tenant},${dueId},${input.date},${journal},${actor},${bank},${amount(delta)},${input.reverse??null},${input.reason?.trim()??null})`);
    const value=amount(delta<0n?-delta:delta);
    await postFinancialEntry(tx,tenant,original?'reversion':'merchandise_payment',original??id,input.date,
      (original?'Reversión':'Abono')+' proveedor '+due.document+' '+(input.reason??''),[
        {account_id:original?bank:String(due.liability),debit:value},
        {account_id:original?String(due.liability):bank,credit:value},
      ],{id:journal,reverses:original});
    return {id,journal,balance:amount(cents(String(state.balance))-delta)};
  });
}
