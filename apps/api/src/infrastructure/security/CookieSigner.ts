import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../../domain/errors/DomainError.js';

export class CookieSigner {
  constructor(private readonly secret: string) {}

  sign(value: string): string {
    const trimmedSecret = this.secret.trim();
    if (trimmedSecret.length === 0) {
      throw new DomainError('EXTERNAL_SERVICE', 'SESSION_SECRET is not configured.');
    }
    const signature = createHmac('sha256', trimmedSecret).update(value, 'utf8').digest('base64url');
    return `${value}.${signature}`;
  }

  verify(signedValue: string): string | null {
    const trimmedSecret = this.secret.trim();
    if (trimmedSecret.length === 0) {
      return null;
    }
    const separatorIndex = signedValue.lastIndexOf('.');
    if (separatorIndex <= 0) {
      return null;
    }

    const value = signedValue.slice(0, separatorIndex);
    const providedSignature = signedValue.slice(separatorIndex + 1);
    if (providedSignature.length === 0) {
      return null;
    }

    const expectedSignature = createHmac('sha256', trimmedSecret)
      .update(value, 'utf8')
      .digest('base64url');

    const providedBuffer = Buffer.from(providedSignature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
    if (providedBuffer.length !== expectedBuffer.length) {
      return null;
    }

    return timingSafeEqual(providedBuffer, expectedBuffer) ? value : null;
  }
}
