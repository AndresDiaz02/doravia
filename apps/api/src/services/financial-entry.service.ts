import { asientos_contables, lineas_asiento, cuentas_contables } from '@workspace/db';
import { eq, and, sql } from 'drizzle-orm';
import type { FinancialTx } from './financial-operation.service.js';
import { siguienteNumeroAsiento, verificarPeriodoAbierto } from './contabilidad.service.js';
import { cents, amount } from '../lib/money.js';
export async function postFinancialEntry(tx: FinancialTx, tenant: string, source: string, reference: string, date: string, description: string, lines: {
    account_id: string;
    debit?: string;
    credit?: string;
}[], link?: {id:string; reverses?:string}) {
    await verificarPeriodoAbierto(tenant, date, tx);
    await tx.execute(sql `SELECT pg_advisory_xact_lock(hashtext(${'fin002:entry:' + tenant + ':' + source + ':' + reference}))`);
    const [old] = await tx.select().from(asientos_contables).where(and(eq(asientos_contables.tenant_id, tenant), eq(asientos_contables.source_type, source), eq(asientos_contables.referencia_id, reference)));
    if (old) {
        const original = await tx.select().from(lineas_asiento).where(eq(lineas_asiento.asiento_id, old.id));
        const normalize = (rows: {
            account_id: string;
            debit?: string;
            credit?: string;
        }[]) => rows.map(l => [l.account_id, amount(cents(l.debit ?? '0')), amount(cents(l.credit ?? '0'))].join(':')).sort();
        if (old.fecha !== date || JSON.stringify(normalize(lines)) !== JSON.stringify(normalize(original.map(l => ({ account_id: l.cuenta_id, debit: l.debito, credit: l.credito })))))
            throw Error('Referencia contable ya usada con otro contenido');
        return old.id;
    }
    if (lines.length < 2 || lines.reduce((n, l) => n + cents(l.debit ?? '0') - cents(l.credit ?? '0'), 0n) !== 0n)
        throw Error('Partida doble inválida');
    for (const id of [...new Set(lines.map(l => l.account_id))].sort()) {
        const [a] = await tx.select().from(cuentas_contables).where(eq(cuentas_contables.id, id)).for('share');
        if (!a || !a.activo || (a.tenant_id !== null && a.tenant_id !== tenant))
            throw Error('Cuenta contable ajena o inactiva');
    }
    const [entry] = await tx.insert(asientos_contables).values({ id:link?.id, reverses_id:link?.reverses, tenant_id: tenant, numero: await siguienteNumeroAsiento(tenant, Number(date.slice(0, 4)), tx), fecha: date, descripcion: description.slice(0, 300), origen: 'ajuste', integrity_version: 1, source_type: source, referencia_id: reference }).returning();
    await tx.insert(lineas_asiento).values(lines.map(l => ({ asiento_id: entry.id, cuenta_id: l.account_id, debito: amount(cents(l.debit ?? '0')), credito: amount(cents(l.credit ?? '0')) })));
    return entry.id;
}
