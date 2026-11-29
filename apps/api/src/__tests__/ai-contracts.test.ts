import { aiEconomicScenario } from '../services/ai/scenarios.js';
import { describe, it, expect, vi } from 'vitest';
vi.mock('@workspace/db', () => ({ db: {} }));
import { aiCostMinor, worstCaseCost, contributionScenario, type AITariff } from '../services/ai/economics.js';
import { validateAIInput, minimizeAI, validateAIOutput } from '../services/ai/privacy.js';
import { CandidateAIProvider } from '../services/ai/providers.js';
import { AI_SYSTEM, AI_TASKS, PROMPTS, MODEL_CANDIDATES } from '../services/ai/contracts.js';
import { requireSyntheticAI } from '../services/ai/registry.js';
const tariff: AITariff = { currency: 'USD', fx_cop: '4000', input_per_million: '1', output_per_million: '2', cache_read_per_million: '0.1', cache_write_per_million: '1.5', image_each: '0.01', tool_each: '0.005', source: 'SYNTHETIC, not provider pricing', knowledge: 'estimated' };
const usage = { input_tokens: 1000, output_tokens: 100, cache_read_tokens: 0, cache_write_tokens: 0, images: 0, tool_units: 0 };
describe('AI001 contracts, precision, privacy and synthetic safety', () => {
    it('calculates exact COP centavos including explicit FX and rounds up', () => expect(aiCostMinor(usage, tariff)).toBe(480n));
    it.each(['input_per_million', 'fx_cop', 'source'] as const)('unknown required %s is never zero', field => expect(aiCostMinor(usage, { ...tariff, [field]: null } as any)).toBeNull());
    it('null provider usage is not zero', () => expect(aiCostMinor(null, tariff)).toBeNull());
    it('unknown unused image price does not change a token-only measured operation', () => expect(aiCostMinor(usage, { ...tariff, image_each: null })).toBe(480n));
    it('maximum cost requires all applicable dimensions, including image cost', () => expect(worstCaseCost({ ...tariff, image_each: null })).toBeNull());
    it('cache, tools and image units have independent pricing', () => expect(aiCostMinor({ ...usage, cache_read_tokens: 1000, images: 1, tool_units: 1 }, tariff)).toBe(6520n));
    it.each([-1, 0.5, Infinity, NaN])('rejects invalid usage %s', n => expect(() => aiCostMinor({ ...usage, input_tokens: n }, tariff)).toThrow());
    it('exact decimal fractions never pass through Number arithmetic', () => { expect(aiCostMinor({ ...usage, input_tokens: 1, output_tokens: 0 }, { ...tariff, input_per_million: '0.000001' })).toBe(1n); });
    it.each([null, '0'])('unknown other costs and explicit zero are distinguishable (%s)', other => { const r = contributionScenario('10000', '1000', other); expect(r.quality).toBe(other === null ? 'unknown' : 'estimated'); });
    it('margin 70% and target80% are explicit, not automatic price changes', () => { expect(contributionScenario('10000', '1000', '2000').minimum_met).toBe(true); expect(contributionScenario('10000', '1000', '2000').target_met).toBe(false); });
    it('margin below70 warns', () => expect(contributionScenario('10000', '4000', '0').minimum_met).toBe(false));
    it.each(['tenant_id', 'sql', 'system', 'provider', 'budget', 'recipients', 'model'])('rejects client authority field %s', key => expect(() => validateAIInput({ text: 'test', [key]: 'malicious' })).toThrow('SCHEMA'));
    it.each(['password: do-not-send', 'api_key=synthetic-secret-value', 'Bearer synthetic-token', 'sk-ant-syntheticcredentials12345'])('does not forward credential patterns', text => expect(() => validateAIInput({ text })).toThrow('RESTRICTED'));
    it('removes personal/credential fields recursively', () => expect(minimizeAI({ secret: 'x', email: 'x', sales: '0.30', nested: { password: 'p', saldo: '0.10' } })).toEqual({ sales: '0.30', nested: { saldo: '0.10' } }));
    it('does not silently truncate financial arrays', () => expect(() => minimizeAI(Array(101).fill('x'))).toThrow('CONTEXT'));
    it('oversized messages are rejected', () => expect(() => validateAIInput({ text: 'x'.repeat(8001) })).toThrow('CONTEXT'));
    it.each(['application/pdf', 'image/svg+xml', 'image/webp', 'text/html'])('unverified document format %s is blocked', media_type => expect(() => validateAIInput({ text: 'x', document: { media_type, base64: 'AAAA' } })).toThrow('FORMAT'));
    it('invalid PNG magic is rejected', () => expect(() => validateAIInput({ document: { media_type: 'image/png', base64: Buffer.alloc(24).toString('base64') } })).toThrow('INVALID'));
    it('document dimensions have a hard cap', () => { const b = Buffer.alloc(24); Buffer.from('89504e470d0a1a0a', 'hex').copy(b); b.write('IHDR', 12); b.writeUInt32BE(4000, 16); b.writeUInt32BE(1, 20); expect(() => validateAIInput({ document: { media_type: 'image/png', base64: b.toString('base64') } })).toThrow('RESOLUTION'); });
    it.each(['anthropic', 'openai', 'gemini'] as const)('candidate %s has no live capabilities or network', async (name) => { const p = new CandidateAIProvider(name); expect(p.capabilities.verified).toBe(false); await expect(p.generate({} as any)).rejects.toThrow('PENDING'); });
    it('all prompts are versioned and bind system policy outside untrusted data', () => { expect(PROMPTS.length).toBe(AI_TASKS.length); expect(AI_SYSTEM).toContain('NO CONFIABLE'); expect(MODEL_CANDIDATES.filter(m => m.verified).map(m => m.provider)).toEqual(['simulated']); });
    it('financial verification cannot be invented in model text', () => expect(() => validateAIOutput({ text: 'Utilidad verificada 999' })).toThrow('UNVERIFIED'));
    it('extraction uncertainty is mandatory', () => expect(() => validateAIOutput({ text: 'x', structured: { fields: { monto: 0 }, missing: [], uncertainties: [] } })).toThrow('REVIEW'));
    it('tool loops are bounded', () => expect(() => validateAIOutput({ text: 'x', tool_calls: Array(3).fill({}) })).toThrow('LOOP'));
    it('production or DNS hostnames cannot activate simulator', () => {
        const old = process.env.DATABASE_URL;
        process.env.DATABASE_URL = 'postgres://qa@production.example/doravia_test_qa';
        try {
            expect(requireSyntheticAI).toThrow('NOT_VALIDATED');
        }
        finally {
            if (old === undefined)
                delete process.env.DATABASE_URL;
            else
                process.env.DATABASE_URL = old;
        }
    });
    it('structured credentials are rejected, not merely ignored during validation', () => expect(() => validateAIOutput({ text: 'x', structured: { fields: { api_key: 'opaque-value' }, missing: [], uncertainties: [], review_required: true } })).toThrow('RESTRICTED'));
    it('negative costs cannot cancel each other to fabricate a margin', () => expect(() => contributionScenario('10000', '-1', '1000')).toThrow('COST'));
    it('annual collection is not one-month recurring revenue', () => { const a = aiEconomicScenario('semilla', 10, 'anual', 'low'); expect(a.mrr_catalog_gross_minor_fraction.denominator).toBe('12'); expect(a.cash_collection_hypothesis_minor).toBe('699000000'); expect(a.contribution.quality).toBe('unknown'); });
    it('monthly collection and annual 10-for12 are distinguished using the existing catalogue', () => { const m = aiEconomicScenario('punto', 5, 'mensual', 'medium'); const a = aiEconomicScenario('punto', 5, 'anual', 'medium'); expect(BigInt(a.cash_collection_hypothesis_minor)).toBe(BigInt(m.cash_collection_hypothesis_minor) * 10n); expect(a.credits_commercial).toBeNull(); });
    it('unknown non-AI costs do not allocate the whole variable envelope to AI', () => { const a = aiEconomicScenario('semilla', 25, 'mensual', 'high', { ai_per_request_minor: '1', normalized_net_per_company_minor: '10000', other_variable_per_company_minor: null }); expect(a.target_ai_envelope_minor).toBeNull(); expect(a.contribution.quality).toBe('unknown'); });
    it('economic scenario company sizes are explicit, not capacity measurements', () => { expect(() => aiEconomicScenario('semilla', 10000, 'mensual', 'low')).toThrow('SCENARIO'); expect(aiEconomicScenario('semilla', 1000, 'mensual', 'extreme').workload_measured).toBe(false); });
    it('unrecognized cost knowledge is unknown rather than an implicit estimate', () => expect(aiCostMinor(usage, { ...tariff, knowledge: 'unverified' as any })).toBeNull());
    it('redaction preserves financial unit costs rather than mistaking unit for NIT', () => expect(minimizeAI({ average_unit_cost: '10.00', credit_units: '3', nit: 'private' })).toEqual({ average_unit_cost: '10.00', credit_units: '3' }));
    it('camelCase credential fields are also excluded', () => expect(minimizeAI({ clientSecret: 'opaque', apiKey: 'opaque', accessToken: 'opaque', saldo: '0.30' })).toEqual({ saldo: '0.30' }));
    it('server dates retain their cutoff meaning during minimization', () => expect(minimizeAI({ fecha_emision: new Date('2026-11-29T12:00:00Z') })).toEqual({ fecha_emision: '2026-11-29T12:00:00.000Z' }));
});
