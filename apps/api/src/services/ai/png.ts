/** Bounded PNG container check; not OCR, antivirus or an external model validator. */
export function pngCRC(bytes: Buffer) {
    let crc = 0xffffffff;
    for (const b of bytes) {
        crc ^= b;
        for (let i = 0; i < 8; i++)
            crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
}
export function validatePNGContainer(buffer: Buffer) {
    let offset = 8, chunks = 0, image = false, end = false;
    while (offset < buffer.length) {
        if (++chunks > 1000 || offset + 12 > buffer.length)
            throw Error('AI_DOCUMENT_INVALID');
        const length = buffer.readUInt32BE(offset), type = buffer.subarray(offset + 4, offset + 8).toString();
        if (length > 1024 * 1024 || offset + 12 + length > buffer.length)
            throw Error('AI_DOCUMENT_INVALID');
        if (pngCRC(buffer.subarray(offset + 4, offset + 8 + length)) !== buffer.readUInt32BE(offset + 8 + length))
            throw Error('AI_DOCUMENT_INVALID');
        if (chunks === 1 && (type !== 'IHDR' || length !== 13))
            throw Error('AI_DOCUMENT_INVALID');
        if (type === 'IDAT')
            image = true;
        if (type === 'IEND') {
            if (length !== 0 || offset + 12 !== buffer.length)
                throw Error('AI_DOCUMENT_INVALID');
            end = true;
        }
        offset += 12 + length;
    }
    if (!image || !end)
        throw Error('AI_DOCUMENT_INVALID');
}
