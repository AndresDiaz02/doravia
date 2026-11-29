import { db, activos_fijos, depreciaciones_activo, cuentas_contables } from '@workspace/db';
import { eq, and, sql, or, isNull } from 'drizzle-orm';
import { financialOperation } from './financial-operation.service.js';
import { postFinancialEntry } from './financial-entry.service.js';
import { scaled, decimal, rounded } from '../lib/valuation-decimal.js';
/** Existing straight-line method, exact cents and residual floor. Declining-balance
 * and gaps in historical schedules require specialized review, never Math.pow. */
export async function depreciateAsset(tenant: string, id: string, year: number, month: number, key?: string) {
    if (!Number.isInteger(year) || year < 2000 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12)
        throw Error('Período inválido');
    return financialOperation(tenant, 'fin002.depreciation', key, { id, year, month }, async (tx) => {
        const [asset] = await tx.select().from(activos_fijos).where(and(eq(activos_fijos.id, id), eq(activos_fijos.tenant_id, tenant))).for('update');
        if (!asset || !asset.activo || asset.estado === 'dado_de_baja')
            throw Error('Activo ajeno o no disponible');
        const existing = await tx.select().from(depreciaciones_activo).where(and(eq(depreciaciones_activo.tenant_id, tenant), eq(depreciaciones_activo.activo_id, id), eq(depreciaciones_activo.ano, year), eq(depreciaciones_activo.mes, month)));
        if (existing.length > 1)
            throw Error('Depreciaciones históricas duplicadas; revisión requerida');
        if (existing[0])
            return { depreciacion: existing[0], replayed: true, valor_depreciado: existing[0].valor, valor_neto_nuevo: existing[0].valor_neto_al_final, valor_neto_anterior: decimal(scaled(existing[0].valor_neto_al_final, 2) + scaled(existing[0].valor, 2)), asiento_id: existing[0].asiento_id, estado_activo: asset.estado };
        if (asset.metodo !== 'lineal')
            throw Error('ACCOUNTING_POLICY_REVIEW_REQUIRED');
        if (!asset.cuenta_gasto || !asset.cuenta_depreciacion)
            throw Error('Configuración contable incompleta');
        const acquisition = scaled(asset.valor_adquisicion, 2), residual = scaled(asset.valor_residual, 2), net = scaled(asset.valor_neto, 2), accumulated = scaled(asset.depreciacion_acumulada, 2);
        if (acquisition !== net + accumulated || residual < 0n || net <= residual || !Number.isInteger(asset.vida_util_meses) || asset.vida_util_meses <= 0)
            throw Error('Saldo/residual del activo requiere conciliación');
        const start = asset.fecha_inicio_depreciacion.slice(0, 7), target = String(year) + '-' + String(month).padStart(2, '0');
        if (target < start)
            throw Error('Período anterior al inicio');
        const history = await tx.select().from(depreciaciones_activo).where(and(eq(depreciaciones_activo.tenant_id, tenant), eq(depreciaciones_activo.activo_id, id))).orderBy(depreciaciones_activo.ano, depreciaciones_activo.mes);
        let reviewedAccumulated = 0n;
        const startYear = Number(start.slice(0, 4)), startMonth = Number(start.slice(5, 7));
        for (const [index, record] of history.entries()) {
            const expectedMonth = new Date(Date.UTC(startYear, startMonth - 1 + index, 1)).toISOString().slice(0, 7);
            reviewedAccumulated += scaled(record.valor, 2);
            if (`${record.ano}-${String(record.mes).padStart(2, '0')}` !== expectedMonth || scaled(record.valor, 2) <= 0n || scaled(record.valor_neto_al_final, 2) !== acquisition - reviewedAccumulated)
                throw Error('HISTORICAL_DEPRECIATION_RECONCILIATION_REQUIRED');
        }
        if (reviewedAccumulated !== accumulated)
            throw Error('HISTORICAL_DEPRECIATION_RECONCILIATION_REQUIRED');
        const expected = history.length ? new Date(Date.UTC(history.at(-1)!.ano, history.at(-1)!.mes, 1)).toISOString().slice(0, 7) : start;
        if (target !== expected)
            throw Error('Brecha en depreciación; ajuste revisado requerido');
        let value = rounded(acquisition - residual, BigInt(asset.vida_util_meses));
        if (history.length === asset.vida_util_meses - 1)
            value = net - residual;
        if (value > net - residual)
            value = net - residual;
        if (value <= 0n)
            throw Error('Depreciación inferior al centavo');
        async function account(code: string) {
            const rows = await tx.select().from(cuentas_contables).where(and(eq(cuentas_contables.codigo, code), eq(cuentas_contables.activo, true), or(eq(cuentas_contables.tenant_id, tenant), isNull(cuentas_contables.tenant_id)))).orderBy(cuentas_contables.tenant_id).limit(1).for('share');
            if (!rows[0])
                throw Error('Cuenta explícita ausente');
            return rows[0].id;
        }
        const expense = await account(asset.cuenta_gasto), contra = await account(asset.cuenta_depreciacion);
        const after = net - value;
        const [depreciation] = await tx.insert(depreciaciones_activo).values({ tenant_id: tenant, activo_id: id, ano: year, mes: month, valor: decimal(value), valor_neto_al_final: decimal(after), integrity_version: 1 }).returning();
        const date = `${year}-${String(month).padStart(2, '0')}-${new Date(Date.UTC(year, month, 0)).getUTCDate()}`;
        const journal = await postFinancialEntry(tx, tenant, 'depreciacion', depreciation.id, date, 'Depreciación lineal ' + asset.descripcion, [{ account_id: expense, debit: decimal(value) }, { account_id: contra, credit: decimal(value) }]);
        await tx.update(depreciaciones_activo).set({ asiento_id: journal }).where(eq(depreciaciones_activo.id, depreciation.id));
        await tx.update(activos_fijos).set({ valor_neto: decimal(after), depreciacion_acumulada: decimal(accumulated + value), estado: after === residual ? 'depreciado' : 'activo', updated_at: new Date() }).where(and(eq(activos_fijos.id, id), eq(activos_fijos.tenant_id, tenant)));
        return { depreciacion: { ...depreciation, asiento_id: journal }, valor_depreciado: decimal(value), valor_neto_anterior: decimal(net), valor_neto_nuevo: decimal(after), asiento_id: journal, estado_activo: after === residual ? 'depreciado' : 'activo' };
    });
}
