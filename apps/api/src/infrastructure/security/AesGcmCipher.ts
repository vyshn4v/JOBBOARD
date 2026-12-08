import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { DomainError } from '../../domain/errors/DomainError.js';
import type { TokenCipherPort } from '../../domain/services/TokenCipherPort.js';

const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;

function deriveEncryptionKey(secret: string): Buffer {
  const trimmed = secret.trim();
  if (trimmed.length === 0) {
    throw new DomainError('EXTERNAL_SERVICE', 'SESSION_SECRET is not configured.');
  }
  return createHash('sha256').update(trimmed, 'utf8').digest();
}

export class AesGcmCipher implements TokenCipherPort {
  constructor(private readonly secret: string) {}

  encrypt(plaintext: string): string {
    const key = deriveEncryptionKey(this.secret);
    const iv = randomBytes(IV_LENGTH_BYTES);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
  }

  decrypt(ciphertext: string): string {
    const parts = ciphertext.split('.');
    if (parts.length !== 3) {
      throw new DomainError('UNAUTHORIZED', 'Malformed encrypted payload.');
    }
    const [ivPart, authTagPart, encryptedPart] = parts;
    if (!ivPart || !authTagPart || encryptedPart === undefined) {
      throw new DomainError('UNAUTHORIZED', 'Malformed encrypted payload.');
    }

    const key = deriveEncryptionKey(this.secret);
    const iv = Buffer.from(ivPart, 'base64url');
    const authTag = Buffer.from(authTagPart, 'base64url');
    const encrypted = Buffer.from(encryptedPart, 'base64url');

    if (iv.length !== IV_LENGTH_BYTES || authTag.length !== AUTH_TAG_LENGTH_BYTES) {
      throw new DomainError('UNAUTHORIZED', 'Invalid encrypted payload metadata.');
    }

    try {
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
      return decrypted.toString('utf8');
    } catch {
      throw new DomainError('UNAUTHORIZED', 'Unable to decrypt payload.');
    }
  }
}
