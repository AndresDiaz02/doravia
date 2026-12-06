import { useState } from 'react';
import { apiFetch } from '../lib/api';
const root = '/api/nomina/integridad';
const blank = (days: number) => ({ version: 'co-ordinary-candidate-2026.1', review: '', absences: [], combined_hours: [], benefit_service_days: null, contributions: { regime: 'unknown', review: null, days, ibc: { health: null, pension: null, arl: null, compensation: null, sena: null, icbf: null }, exempt: null, employer_eligible: null, monthly_income: null }, transport: { eligible: null, days: null, monthly_income: null, review: null }, retention: { mode: 'unknown', amount: null, base: null, uvt: null, year: null, review: null }, vacation: { opening_days: null, baseline_from: null, compensated_days: null, written_agreement: null, review: null } });
/** Form state stays in memory; local storage contains only the existing stable intent hash/key. */
export function PayrollRecoveryPanel({ period, busy, write, onSaved }: {
    period: string;
    busy: boolean;
    write: (p: string, b: any) => Promise<any>;
    onSaved: () => void;
}) {
    const [state, setState] = useState<any>(null), [draft, setDraft] = useState<any>(null), [employee, setEmployee] = useState(''), [error, setError] = useState(''), [message, setMessage] = useState(''), [showAdvanced, setAdvanced] = useState(false), [raw, setRaw] = useState('');
    const [absence, setAbsence] = useState({ kind: 'common_incapacity', from: '', to: '', days: '', base: '', prior: '0', evidence: '', accident: '', work_dates: '' });
    const [payment, setPayment] = useState(''), [reverseDate, setReverseDate] = useState(''), [reason, setReason] = useState('');
    const [label, setLabel] = useState('');
    const klass = 'block w-full rounded border bg-transparent p-2';
    async function safe(fn: () => Promise<void>) { setError(''); setMessage(''); try {
        await fn();
    }
    catch {
        setError('No se completó. Revisa autorización, versión, datos requeridos y documentos contabilizados. Las versiones históricas permanecen intactas.');
    } }
    async function load() { const r = await apiFetch<any>(root + '/nom003/periodos/' + period + '/revision'); if (!r.definition && !r.base_configuration)
        throw Error('REVIEWED_BASE_REQUIRED'); const configuration = r.definition?.configuration ?? r.base_configuration; const b = { version: 'nom003-v3', policy_override: r.definition?.policy_override ?? null, configuration, contexts: r.definition?.contexts ?? Object.fromEntries(Object.keys(configuration.employees).map(id => [id, blank(configuration.cycle === 'monthly' ? 30 : 15)])), adjustments: r.definition?.adjustments ?? [], reason: '', expected_revision: r.current_revision, expected_run_id: r.latest_run?.id ?? null, expected_hash: r.latest_run?.input_hash ?? null }; setState(r); setDraft(b); setEmployee(Object.keys(configuration.employees)[0]); setLabel(''); setRaw(JSON.stringify(b, null, 2)); }
    const c = draft?.contexts[employee];
    function edit(next: any) { setDraft({ ...draft, contexts: { ...draft.contexts, [employee]: next } }); }
    async function save() { if (!window.confirm('¿Crear una nueva versión candidata? No recalcula históricos, no paga y no transmite.'))
        return; await write('/nom003/periodos/' + period + '/revision', draft); setDraft(null); setState(null); setMessage('Versión guardada. Calcula un nuevo borrador y revisa los componentes antes de aprobar.'); onSaved(); }
    return <details className="space-y-3 rounded border p-3"><summary className="cursor-pointer font-semibold">Correcciones, incapacidades, licencias y vacaciones · NOM003</summary><p>Políticas candidatas. Un campo pendiente conserva NULL y bloquea la aprobación. Seleccionar un régimen o aportar evidencia no constituye aprobación legal. Revierte primero los pagos simulados y la contabilización, cuando existan.</p>
 <button className="rounded border p-2" disabled={busy || !period} onClick={() => void safe(load)}>Consultar versión corregible</button>
 {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
 {state && draft && <form className="space-y-3" onSubmit={e => { e.preventDefault(); void safe(save); }}><p>Revisión vigente {state.current_revision}. La aprobación anterior se conserva como histórico. Nueva corrección requiere revisión humana.</p>
 <label>Empleado autorizado<select className={klass} value={employee} onChange={e => setEmployee(e.target.value)}>{Object.keys(draft.contexts).map(id => <option key={id}>{id}</option>)}</select></label>
 {c && <><label>Evidencia y alcance de la revisión<input className={klass} value={c.review} maxLength={500} onChange={e => edit({ ...c, review: e.target.value })} required/></label>
 <fieldset className="grid gap-2 rounded border p-3 md:grid-cols-2"><legend>Incapacidad, licencia o vacaciones</legend><label>Tipo<select aria-label="Tipo de ausencia" className={klass} value={absence.kind} onChange={e => setAbsence({ ...absence, kind: e.target.value })}>{[['common_incapacity', 'Incapacidad común'], ['labour_incapacity', 'Incapacidad laboral'], ['paid_leave', 'Licencia remunerada'], ['unpaid_leave', 'Licencia no remunerada'], ['maternity', 'Maternidad ordinaria revisada'], ['paternity', 'Paternidad ordinaria revisada'], ['vacation', 'Vacaciones disfrutadas']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
 {[['from', 'Desde', 'date'], ['to', 'Hasta', 'date'], ['days', 'Días de nómina revisados', 'number'], ['prior', 'Días anteriores de la misma incapacidad', 'number'], ['base', 'Base mensual revisada COP; vacío = desconocida', 'text'], ['accident', 'Fecha del accidente; día excluido', 'date'], ['evidence', 'Referencia de evidencia', 'text'], ['work_dates', 'Vacaciones: fechas hábiles revisadas separadas por coma', 'text']].map(([k, l, t]) => <label key={k}>{l}<input className={klass} type={t} value={(absence as any)[k]} onChange={e => setAbsence({ ...absence, [k]: e.target.value })}/></label>)}
 <button className="rounded border p-2" type="button" onClick={() => { const a = { id: crypto.randomUUID(), kind: absence.kind, from: absence.from, to: absence.to, days: Number(absence.days), prior_days: Number(absence.prior), base_monthly: absence.base || null, evidence: absence.evidence, accident_date: absence.accident || null, entitlement_days: absence.kind === 'maternity' ? 126 : absence.kind === 'paternity' ? 14 : null, work_dates: absence.work_dates ? absence.work_dates.split(',').map(v => v.trim()) : [] }; edit({ ...c, absences: [...c.absences, a] }); }}>Añadir novedad a esta revisión</button><p>Común: base certificada y continuidad del episodio. Laboral: excluye el día del accidente. Vacaciones: calendario, apertura y base revisados. No se infiere elegibilidad.</p></fieldset>
 {c.absences.map((a: any) => <p key={a.id}>{a.kind} · {a.from} / {a.to} · {a.days} días <button type="button" className="rounded border p-1" onClick={() => edit({ ...c, absences: c.absences.filter((n: any) => n.id !== a.id) })}>Quitar del borrador</button></p>)}
 <p>IBC, régimen, prestaciones, transporte, retención y acumulados deben completarse con revisión especializada. No se heredan automáticamente de una novedad.</p>
 <button type="button" className="rounded border p-2" onClick={() => { setRaw(JSON.stringify(draft, null, 2)); setAdvanced(!showAdvanced); }}>Configuración avanzada para contador</button>
 {showAdvanced && <><label>Configuración versionada · no guarda automáticamente<textarea className={klass + ' h-72 font-mono text-xs'} value={raw} onChange={e => setRaw(e.target.value)}/></label><button type="button" className="rounded border p-2" onClick={() => void safe(async () => { setDraft(JSON.parse(raw)); setLabel('Cambios cargados en el borrador; revisa antes de guardar.'); })}>Revisar datos editados</button><p role="status">{label}</p></>}
 <label>Motivo de corrección<input className={klass} value={draft.reason} onChange={e => setDraft({ ...draft, reason: e.target.value })} required maxLength={500}/></label><button className="rounded bg-violet-700 p-2 text-white" disabled={busy}>Guardar nueva versión candidata</button></>}
 </form>}
 <details><summary>Revertir un pago exclusivamente simulado</summary><form className="space-y-2" onSubmit={e => { e.preventDefault(); if (window.confirm('¿Revertir el registro simulado y su asiento, si existe? No reversa dinero bancario.'))
        void safe(async () => { await write('/nom003/pagos/' + payment + '/revertir', { date: reverseDate, reason }); setMessage('Reversión simulada registrada; consulta conciliación y revisa la nómina.'); onSaved(); }); }}><label>Pago simulado<input className={klass} value={payment} onChange={e => setPayment(e.target.value)} required/></label><label>Fecha contable<input type="date" className={klass} value={reverseDate} onChange={e => setReverseDate(e.target.value)} required/></label><label>Motivo<input className={klass} value={reason} onChange={e => setReason(e.target.value)} maxLength={500} required/></label><button className="rounded border p-2" disabled={busy}>Revisar reversión simulada</button></form></details>
 </details>;
}
