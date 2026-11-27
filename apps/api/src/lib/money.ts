/** COP amounts as exact integer cents; no floating point accumulation. */
export function cents(value: string | number | bigint): bigint {
    if (typeof value === "bigint")
        return value;
    let text = String(value);
    if (typeof value === "number") {
        if (!Number.isFinite(value) || Math.abs(value) > 999999999999.99)
            throw Error("Importe inválido.");
        const fixed = value.toFixed(2);
        if (Math.abs(value - Number(fixed)) > 1e-8)
            throw Error("El importe admite máximo dos decimales.");
        text = fixed;
    }
    const m = text.match(/^(-?)(\d{1,12})(?:\.(\d{1,2}))?$/);
    if (!m)
        throw Error("El importe admite máximo dos decimales y doce enteros.");
    return (m[1] ? -1n : 1n) * (BigInt(m[2]) * 100n + BigInt((m[3] ?? "").padEnd(2, "0")));
}
export function amount(value: bigint): string { const n = value < 0n ? -value : value; return `${value < 0n ? "-" : ""}${n / 100n}.${String(n % 100n).padStart(2, "0")}`; }
