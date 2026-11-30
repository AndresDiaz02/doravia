import { validatePNGContainer, normalizeAIPNG } from './png.js';
import { exactObject } from './contracts.js';
const SECRET = /(?:sk-(?:ant-)?[a-zA-Z0-9_-]{12,}|-----BEGIN .*PRIVATE KEY|Bearer\s+\S+|(?:api[_ -]?key|password|contraseña|client_secret)\s*[:=]\s*\S+)/i;
export function minimizeAI(value: unknown, depth = 0): unknown {
    if (depth > 12)
        throw Error('AI_CONTEXT_TOO_DEEP');
    if (value instanceof Date)
        return value.toISOString();
    if (typeof value === 'string') {
        if (SECRET.test(value))
            throw Error('AI_RESTRICTED_DATA');
        return value;
    }
    if (Array.isArray(value) && value.length > 100)
        throw Error('AI_CONTEXT_LIMIT');
    if (Array.isArray(value))
        return value.map(x => minimizeAI(x, depth + 1));
    if (value && typeof value === 'object')
        return Object.fromEntries(Object.entries(value).filter(([k]) => !/(?:^|_)(password|secret|token|credentials?|api_key|correo|email|telefono|nit|numero_documento|salario|salary|bank|banco)(?:$|_)/i.test(k.replace(/([a-z])([A-Z])/g, '$1_$2'))).map(([k, v]) => [k, minimizeAI(v, depth + 1)]));
    return value;
}
export function validateAIInput(input: unknown) {
    exactObject(input, ['text', 'navigation', 'document']);
    const text = input.text ?? '';
    if (typeof text !== 'string' || text.length > 8000)
        throw Error('AI_CONTEXT_LIMIT');
    if (input.navigation !== undefined && (typeof input.navigation !== 'string' || input.navigation.length > 80))
        throw Error('AI_CONTEXT_LIMIT');
    const result: Record<string, unknown> = { text: minimizeAI(text), navigation: input.navigation ?? '' };
    if (input.document !== undefined) {
        exactObject(input.document, ['media_type', 'base64']);
        const d = input.document;
        if (d.media_type !== 'image/png' || typeof d.base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(d.base64) || d.base64.length > 1400000)
            throw Error('AI_DOCUMENT_FORMAT_UNVERIFIED');
        const buffer = Buffer.from(d.base64, 'base64');
        if (buffer.length < 24 || buffer.length > 1024 * 1024 || buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || buffer.subarray(12, 16).toString() !== 'IHDR')
            throw Error('AI_DOCUMENT_INVALID');
        const w = buffer.readUInt32BE(16), h = buffer.readUInt32BE(20);
        if (!w || !h || w > 2048 || h > 2048)
            throw Error('AI_IMAGE_RESOLUTION_LIMIT');
        validatePNGContainer(buffer);
        result.document = { media_type: 'image/png', base64: normalizeAIPNG(buffer).toString('base64'), pages: 1, width: w, height: h };
    }
    return result;
}
export function validateAIOutput(result: {
    text: string;
    structured?: unknown;
    tool_calls?: unknown[];
}) {
    if (/utilidad verificada|balance certificado|cumplimiento DIAN/i.test(result.text))
        throw Error('AI_FINANCIAL_CLAIM_UNVERIFIED');
    if (typeof result.text !== 'string' || result.text.length > 4096 || SECRET.test(result.text))
        throw Error('AI_OUTPUT_RESTRICTED');
    if (result.structured !== undefined) {
        exactObject(result.structured, ['fields', 'missing', 'uncertainties', 'warnings', 'review_required']);
        if (result.structured.review_required !== true || !Array.isArray(result.structured.missing) || !Array.isArray(result.structured.uncertainties))
            throw Error('AI_REVIEW_REQUIRED');
        if (JSON.stringify(minimizeAI(result.structured)) !== JSON.stringify(result.structured))
            throw Error('AI_OUTPUT_RESTRICTED');
        exactObject(result.structured.fields, ['descripcion', 'monto', 'iva', 'fecha']);
        for (const key of ['descripcion', 'monto', 'iva', 'fecha']) {
            const v = (result.structured.fields as any)[key];
            if (v !== null && (typeof v !== 'string' || v.length > 500))
                throw Error('AI_EXTRACTION_SCHEMA');
            if (v !== null && ['monto', 'iva'].includes(key) && !/^\d{1,14}(?:\.\d{1,2})?$/.test(v))
                throw Error('AI_EXTRACTION_PRECISION');
        }
    }
    if ((result.tool_calls?.length ?? 0) > 2)
        throw Error('AI_TOOL_LOOP_LIMIT');
}
