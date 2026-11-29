/** Candidate policy: quantities 4 decimals, acquisition unit prices 6 decimals,
 * book values exact COP cents. Half-up division; final depletion consumes residual. */
export function scaled(value: string | number, scale: number): bigint {
    const s = String(value);
    const m = s.match(/^(-?)(\d{1,16})(?:\.(\d+))?$/);
    if (!m || (m[3]?.length ?? 0) > scale)
        throw Error('Precisión decimal inválida');
    return (m[1] ? -1n : 1n) * (BigInt(m[2]) * 10n ** BigInt(scale) + BigInt((m[3] ?? '').padEnd(scale, '0')));
}
export function decimal(value: bigint, scale = 2) { const n = value < 0n ? -value : value; return `${value < 0n ? '-' : ''}${n / 10n ** BigInt(scale)}.${String(n % 10n ** BigInt(scale)).padStart(scale, '0')}`; }
export function rounded(n: bigint, d: bigint) {
    if (d <= 0n)
        throw Error('Divisor inválido');
    return n < 0n ? -((-n + d / 2n) / d) : (n + d / 2n) / d;
}
export function receiveValue(q: bigint, unit: bigint) {
    if (q <= 0n || unit <= 0n)
        throw Error('Cantidad y costo documentado positivos requeridos');
    return rounded(q * unit, 100000000n);
}
export function issueValue(q: bigint, totalQ: bigint, value: bigint) {
    if (q <= 0n || q > totalQ || value < 0n)
        throw Error('Existencia insuficiente o costo no fiable');
    return q === totalQ ? value : rounded(value * q, totalQ);
}
export const averageCost = (q: bigint, v: bigint) => q === 0n ? null : decimal(rounded(v * 100000000n, q), 6);
