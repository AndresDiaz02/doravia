/** PostgreSQL guards run inside the write transaction. Drizzle wraps PG errors. */
export function isSubscriptionLimitError(error: unknown): boolean {
    let current = error;
    for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
        const e = current as {
            constraint_name?: string;
            constraint?: string;
            code?: string;
            cause?: unknown;
        };
        if (e.code === "23514" && (e.constraint_name === "sub001_limit_exceeded" || e.constraint === "sub001_limit_exceeded"))
            return true;
        current = e.cause;
    }
    return false;
}
