import { scaled } from '../../lib/valuation-decimal.js';
import type { AIUsage } from './contracts.js';
export type AITariff = {
    currency: string;
    fx_cop: string | null;
    input_per_million: string | null;
    output_per_million: string | null;
    cache_read_per_million: string | null;
    cache_write_per_million: string | null;
    image_each: string | null;
    tool_each: string | null;
    source: string;
    knowledge: 'estimated' | 'confirmed' | 'unknown';
};
export function aiCostMinor(usage: AIUsage | null, tariff: AITariff): bigint | null {
    if (!usage || !tariff.fx_cop || !tariff.source || !['estimated', 'confirmed'].includes(tariff.knowledge))
        return null;
    if (!['COP', 'USD'].includes(tariff.currency))
        return null;
    let millionths = 0n;
    const pairs: [
        keyof AIUsage,
        keyof AITariff,
        bigint
    ][] = [['input_tokens', 'input_per_million', 1000000n], ['output_tokens', 'output_per_million', 1000000n], ['cache_read_tokens', 'cache_read_per_million', 1000000n], ['cache_write_tokens', 'cache_write_per_million', 1000000n], ['images', 'image_each', 1n], ['tool_units', 'tool_each', 1n]];
    for (const [key, rate, denominator] of pairs) {
        const n = usage[key];
        if (!Number.isSafeInteger(n) || n < 0)
            throw Error('AI_USAGE_INVALID');
        if (n) {
            if (tariff[rate] == null)
                return null;
            const p = scaled(String(tariff[rate]), 6);
            if (p < 0n)
                throw Error('AI_TARIFF_INVALID');
            millionths += BigInt(n) * p * (1000000n / denominator);
        }
    }
    const fx = scaled(tariff.fx_cop, 6);
    if (fx <= 0n || tariff.currency === 'COP' && fx !== 1000000n)
        throw Error('AI_FX_INVALID');
    const numerator = millionths * fx * 100n;
    const denominator = 1000000000000000000n;
    return (numerator + denominator - 1n) / denominator;
}
export function worstCaseCost(t: AITariff, input = 4096, output = 256) { return aiCostMinor({ input_tokens: input, output_tokens: output, cache_read_tokens: input, cache_write_tokens: input, images: 1, tool_units: 2 }, t); }
export function contributionScenario(revenueNetMinor: string, aiMinor: string | null, otherVariableMinor: string | null) {
    const revenue = BigInt(revenueNetMinor);
    if (revenue <= 0n)
        throw Error('REVENUE_INVALID');
    if (aiMinor === null || otherVariableMinor === null)
        return { quality: 'unknown', margin_basis_points: null, warning: 'Los costos desconocidos no son cero; el presupuesto variable no es exclusivamente IA.' };
    if (BigInt(aiMinor) < 0n || BigInt(otherVariableMinor) < 0n)
        throw Error('COST_INVALID');
    const cost = BigInt(aiMinor) + BigInt(otherVariableMinor);
    if (cost < 0n)
        throw Error('COST_INVALID');
    const bp = (revenue - cost) * 10000n / revenue;
    const abs = bp < 0n ? -bp : bp;
    return { quality: 'estimated', margin_basis_points: bp.toString(), margin_percent: `${bp < 0n ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`, target_met: bp >= 8000n, minimum_met: bp >= 7000n, warning: bp < 7000n ? 'Margen inferior al mínimo ordinario' : 'Estimación, no rentabilidad real' };
}

/** Real text-only adapters never invoke provider image/tool products. Their unknown rates remain NULL. */
export function externalTextWorstCase(t:AITariff){return aiCostMinor({input_tokens:4096,output_tokens:256,cache_read_tokens:4096,cache_write_tokens:4096,images:0,tool_units:0},t);}
