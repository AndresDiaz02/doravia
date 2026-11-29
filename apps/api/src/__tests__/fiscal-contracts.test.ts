import { syntheticFiscalDatabase } from '../services/fiscal/safety.js';
import { describe, it, expect, vi } from 'vitest';
vi.mock('@workspace/db', () => ({ db: {}, idempotency_keys: {} }));
import { fiscalTransitionAllowed, fiscalPublicLabel, type FiscalState } from '@workspace/shared';
import { normalizeUnverifiedPlemsi, hasAcceptanceEvidence, retrySeconds } from '../services/fiscal/contracts.js';
import type { FiscalDocument, FiscalResult } from '../services/fiscal/contracts.js';
import { PlemsiFiscalProvider } from '../services/fiscal/providers.js';
import { payloadHash } from '../services/fiscal/persistence.js';
describe('FE001 provider-independent contract and safety', () => {
    it.each([200, 201, 202, 204])('HTTP %i is not fiscal acceptance', status => { expect(normalizeUnverifiedPlemsi(status, 'doc', 'hash').outcome).toBe('pending'); });
    it.each([401, 403])('classifies authentication HTTP %i without exposing a body', status => expect(normalizeUnverifiedPlemsi(status, 'd', 'h').outcome).toBe('authentication_error'));
    it.each([500, 502, 503])('classifies transport/service error HTTP %i', status => expect(normalizeUnverifiedPlemsi(status, 'd', 'h').outcome).toBe('transport_error'));
    it.each<[
        FiscalState,
        FiscalState
    ]>([['unknown', 'queued'], ['sending', 'queued'], ['accepted', 'sending'], ['completed', 'queued'], ['rejected', 'prepared'], ['completed', 'cancelled_before_send'], ['effects_pending', 'rejected']])('forbids unsafe %s -> %s', (a, b) => expect(fiscalTransitionAllowed(a, b)).toBe(false));
    it.each<[
        FiscalState,
        FiscalState
    ]>([['sending', 'unknown'], ['unknown', 'confirmation_pending'], ['sending', 'accepted'], ['accepted', 'effects_pending'], ['effects_pending', 'completed'], ['effects_pending', 'manual_review']])('permits durable %s -> %s', (a, b) => expect(fiscalTransitionAllowed(a, b)).toBe(true));
    it.each([['factura_electronica', 'CUFE'], ['nota_credito', 'CUDE'], ['nota_debito', 'CUDE'], ['equivalente_pos', 'CUDE'], ['documento_soporte', 'CUDS'], ['nomina_electronica', 'CUNE'], ['ajuste_nomina', 'CUNE']] as const)('acceptance evidence is typed for %s', (kind, id) => { const d = { id: 'doc', payload_hash: 'hash', provider: 'simulated', simulated: true, kind } as FiscalDocument; const r = { outcome: 'accepted', provider: 'simulated', identity: 'doc', payload_hash: 'hash', reference: 'SIM-ref', identifiers: { [id]: 'SIM-id' }, proof: { verified: true, simulated: true, receipt: 'SIM-receipt' } } as FiscalResult; expect(hasAcceptanceEvidence(d, r)).toBe(true); expect(hasAcceptanceEvidence(d, { ...r, identifiers: {} })).toBe(false); });
    const d = { id: 'doc', payload_hash: 'hash', provider: 'simulated', simulated: true, kind: 'factura_electronica' } as FiscalDocument;
    const r: FiscalResult = { outcome: 'accepted', provider: 'simulated', identity: 'doc', payload_hash: 'hash', reference: 'ref', identifiers: { CUFE: 'SIM-id' }, proof: { verified: true, simulated: true, receipt: 'receipt' } };
    it.each([{ identity: 'another' }, { payload_hash: 'tampered' }, { provider: 'unverified' }, { proof: { verified: false, simulated: true, receipt: 'x' } }, { proof: { verified: true, simulated: false, receipt: 'x' } }, { reference: '' }])('rejects mismatched or unverified proof %j', patch => expect(hasAcceptanceEvidence(d, { ...r, ...patch } as FiscalResult)).toBe(false));
    it('never labels a simulation as a real DIAN acceptance', () => { expect(fiscalPublicLabel('completed', true)).toContain('SIMULACIÓN'); expect(fiscalPublicLabel('accepted', true)).toContain('sin validez fiscal'); });
    it('hash covers date values, while object key order is stable', () => { expect(payloadHash({ a: 1, b: 2 })).toBe(payloadHash({ b: 2, a: 1 })); expect(payloadHash({ date: new Date('2026-01-01') })).not.toBe(payloadHash({ date: new Date('2026-01-02') })); });
    it('backoff and jitter are bounded and increase', () => { expect(retrySeconds(1, 0)).toBeLessThan(retrySeconds(1, 1)); expect(retrySeconds(4, 0.5)).toBeGreaterThan(retrySeconds(1, 0.5)); expect(retrySeconds(100, 1)).toBeLessThanOrEqual(3600); });
    it('Plemsi live capabilities are unverified and cannot send or query', async () => { const p = new PlemsiFiscalProvider(); expect(p.capabilities.send).toBe(false); expect(p.capabilities.lookup).toBe(false); await expect(p.send(d, {})).rejects.toThrow('FE002'); await expect(p.lookup(d)).rejects.toThrow('FE002'); });
    it.each(['postgresql://qa@real.example/doravia_test_qa', 'postgresql://qa@localhost/doravia_test_qa', 'postgresql://qa@127.0.0.1/production'])('rejects non literal-loopback synthetic database: %s', url => {
        const old = process.env.DATABASE_URL;
        try {
            process.env.DATABASE_URL = url;
            expect(syntheticFiscalDatabase()).toBe(false);
        }
        finally {
            if (old === undefined)
                delete process.env.DATABASE_URL;
            else
                process.env.DATABASE_URL = old;
        }
    });
});
