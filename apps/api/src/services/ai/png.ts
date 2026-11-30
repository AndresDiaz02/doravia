import {inflateSync} from 'node:zlib';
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
/** AI002: bounded pixel inflation and metadata removal. No OCR or general-purpose image decoder. */
export function normalizeAIPNG(buffer:Buffer){
 validatePNGContainer(buffer);const w=buffer.readUInt32BE(16),h=buffer.readUInt32BE(20),depth=buffer[24],color=buffer[25];
 if(!w||!h||w>2048||h>2048||depth!==8||![0,2,6].includes(color)||buffer[26]!==0||buffer[27]!==0||buffer[28]!==0)throw Error('AI_PNG_ENCODING_UNVERIFIED');
 const channels=color===0?1:color===2?3:4,stride=w*channels+1,expected=stride*h,parts:Buffer[]=[],imageParts:Buffer[]=[];let offset=8,sawIDAT=false,endedIDAT=false,headers=0;
 while(offset<buffer.length){const len=buffer.readUInt32BE(offset),type=buffer.subarray(offset+4,offset+8).toString('ascii');if(!/^[A-Za-z]{4}$/.test(type))throw Error('AI_DOCUMENT_INVALID');
  if(type==='IHDR'&&++headers!==1)throw Error('AI_DOCUMENT_INVALID');if(type==='IDAT'){if(endedIDAT)throw Error('AI_DOCUMENT_INVALID');sawIDAT=true;imageParts.push(buffer.subarray(offset+8,offset+8+len));}else if(sawIDAT)endedIDAT=true;
  if(!['IHDR','IDAT','IEND','PLTE'].includes(type)&&type[0]===type[0].toUpperCase())throw Error('AI_PNG_ENCODING_UNVERIFIED');
  // Only necessary pixel chunks survive; text, EXIF, ICC and other metadata never reach the provider.
  if(['IHDR','IDAT','IEND'].includes(type))parts.push(buffer.subarray(offset,offset+12+len));offset+=12+len;
 }
 let decoded:Buffer;try{decoded=inflateSync(Buffer.concat(imageParts),{maxOutputLength:expected});}catch{throw Error('AI_PNG_PIXELS_INVALID');}
 if(decoded.length!==expected)throw Error('AI_PNG_PIXELS_INVALID');for(let row=0;row<h;row++)if(decoded[row*stride]>4)throw Error('AI_PNG_PIXELS_INVALID');
 return Buffer.concat([buffer.subarray(0,8),...parts]);
}
