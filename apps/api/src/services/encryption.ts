import crypto from 'node:crypto';
const ALGO='aes-256-gcm';
export function encryptionKey():Buffer{const raw=process.env.ENCRYPTION_KEY??'';if(!/^[A-Za-z0-9+/]{43}=?$/.test(raw))throw Error('ENCRYPTION_KEY_INVALID');const key=Buffer.from(raw,'base64');if(key.length!==32||key.toString('base64').replace(/=$/,'')!==raw.replace(/=$/,''))throw Error('ENCRYPTION_KEY_INVALID');return key;}
export function encryptWithKey(text:string,key:Buffer){if(key.length!==32)throw Error('ENCRYPTION_KEY_INVALID');const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv(ALGO,key,iv),encrypted=Buffer.concat([cipher.update(text,'utf8'),cipher.final()]);return`${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;}
export function decryptWithKey(stored:string,key:Buffer){if(key.length!==32||!/^([a-fA-F0-9]{24}):([a-fA-F0-9]{32}):((?:[a-fA-F0-9]{2})*)$/.test(stored))throw Error('ENCRYPTED_ENVELOPE_INVALID');const[iv,tag,body]=stored.split(':');const decipher=crypto.createDecipheriv(ALGO,key,Buffer.from(iv,'hex'));decipher.setAuthTag(Buffer.from(tag,'hex'));return Buffer.concat([decipher.update(Buffer.from(body,'hex')),decipher.final()]).toString('utf8');}
export function encrypt(text:string){return encryptWithKey(text,encryptionKey());}
/** Historical non-credential compatibility only. Fiscal credential readers use decryptCredential. */
export function decrypt(stored:string){if(!stored.includes(':'))return stored;return decryptWithKey(stored,encryptionKey());}

/** Sensitive structured payloads must never use the plaintext legacy fallback. */
export function decryptEncrypted(stored:string){return decryptWithKey(stored,encryptionKey());}
