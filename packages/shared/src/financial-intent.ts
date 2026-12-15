export interface IntentStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
export function isFinancialMutation(path: string, method: string) { return ['POST', 'PATCH', 'DELETE'].includes(method) && /^\/api\/(?:catalog\/(?:launch\/quotes$|subscription-request$|monetization\/(?:referral|commission|refund)$)|nomina\/(?:integridad(?:\/|$)|periodos$)|ai\/|ia\/|soporte\/chat$|fundador\/ia$|fiscal\/(?:facturas|documentos|proveedores\/configuracion)(?:\/|$)|pos\/(?:ventas|fiados|gastos-caja|devoluciones)(?:\/|$)|inventario\/(?:entrada|salida|ajuste|recibir-lote|valoracion|traslado|devolucion-fisica)(?:\/|$)|gastos\/mercancia\/[^/]+$|gastos(?:\/[^/]+(?:\/pagar)?)?$|contabilidad\/asientos(?:\/|$)|activos-fijos\/[^/]+\/calcular-depreciacion$|facturas(?:$|\/[^/]+\/marcar-pagada$)|notas-(?:credito|debito)\/factura\/|ensamble\/)/.test(path.split('?')[0]); }
function canonical(value: unknown): unknown {
    if (Array.isArray(value))
        return value.map(canonical);
    if (value && typeof value === 'object')
        return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, canonical(v)]));
    return value;
}
export function financialIntentScope(token: string | null) {
    try {
        const p = JSON.parse(atob(token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        if (!p.sub || !p.tenantId)
            throw Error();
        return p.sub + ':' + p.tenantId;
    }
    catch {
        return 'unselected-session';
    }
}
const storageKey = (scope: string, method: string, path: string) => 'doravia:financial-intent:v2:' + scope + ':' + method + ':' + path.split('?')[0];
type Intent = {
    key: string;
    digest: string | null;
    phase: 'pending' | 'acknowledged';
};
function read(storage: IntentStorage, key: string): Intent | null {
    const raw = storage.getItem(key);
    if (!raw)
        return null;
    try {
        const p = JSON.parse(raw);
        if (typeof p.key !== 'string' || !['pending', 'acknowledged'].includes(p.phase))
            throw Error();
        return p;
    }
    catch {
        throw Error('Registro de intención dañado. Revisa el historial antes de repetir una operación.');
    }
}
export function beginFinancialIntent(storage: IntentStorage, scope: string, method: string, path: string) {
    const k = storageKey(scope, method, path), old = read(storage, k);
    if (old?.phase === 'pending')
        return old.key;
    const next: Intent = { key: crypto.randomUUID(), digest: null, phase: 'pending' };
    storage.setItem(k, JSON.stringify(next));
    return next.key;
}
/** Store only a digest, key and status: never customer financial payloads. A lost
 * response stays pending across reloads; no TTL silently rotates its identity. */
export async function prepareFinancialIntent(storage: IntentStorage, scope: string, method: string, path: string, body?: BodyInit | null, explicitHeaders?: HeadersInit) {
    if (!isFinancialMutation(path, method))
        return null;
    if (body && typeof body !== 'string')
        throw Error('Formato financiero no soportado');
    let payload: unknown = body ?? null;
    try {
        if (typeof body === 'string' && body)
            payload = JSON.parse(body);
    }
    catch {
        throw Error('Carga financiera inválida');
    }
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(canonical(payload))));
    const digest = Array.from(new Uint8Array(hash)).map(x => x.toString(16).padStart(2, '0')).join('');
    const k = storageKey(scope, method, path);
    const boundScope = new Headers(explicitHeaders).get('X-Doravia-Intent-Scope');
    if (boundScope && boundScope !== scope)
        throw Error('La empresa o sesión cambió; no se reenviará la operación a otro contexto');
    const supplied = new Headers(explicitHeaders).get('Idempotency-Key');
    const reserve = () => {
        let record = read(storage, k);
        if (supplied) {
            if (record?.key === supplied && record.digest && record.digest !== digest)
                throw Error('La misma clave no puede reutilizarse con datos distintos');
            record = { key: supplied, digest, phase: 'pending' };
        }
        else if (record?.phase === 'pending' && record.digest && record.digest !== digest)
            throw Error('Existe una operación pendiente con otros datos. Reintenta o revisa su historial antes de iniciar otra.');
        else if (!record || (record.phase === 'acknowledged' && record.digest !== digest))
            record = { key: crypto.randomUUID(), digest, phase: 'pending' };
        else
            record = { ...record, digest, phase: 'pending' };
        storage.setItem(k, JSON.stringify(record));
        const identity = record.key;
        return { headers: { 'Idempotency-Key': identity, 'X-Doravia-Financial-Protocol': '2', 'X-Doravia-Intent-Scope': scope }, acknowledge() {
                const current = read(storage, k);
                if (current?.key === identity && current.digest === digest)
                    storage.setItem(k, JSON.stringify({ ...current, phase: 'acknowledged' }));
            } };
    };
    if (typeof navigator !== 'undefined' && navigator.locks)
        return navigator.locks.request(k, reserve);
    return reserve();
}
