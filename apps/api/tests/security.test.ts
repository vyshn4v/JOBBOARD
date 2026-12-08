import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../src/domain/errors/DomainError.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';
import { CookieSigner } from '../src/infrastructure/security/CookieSigner.js';

test('AesGcmCipher encrypts and decrypts payloads with unique IVs', () => {
  const cipher = new AesGcmCipher('super-secret-session-key-64-chars');
  const first = cipher.encrypt('ya29.access-token-value');
  const second = cipher.encrypt('ya29.access-token-value');

  assert.notEqual(first, second);
  assert.equal(cipher.decrypt(first), 'ya29.access-token-value');
  assert.equal(cipher.decrypt(second), 'ya29.access-token-value');
  assert.equal(cipher.decrypt(cipher.encrypt('')), '');
});

test('AesGcmCipher rejects tampered ciphertext and wrong secrets', () => {
  const cipherA = new AesGcmCipher('secret-alpha');
  const cipherB = new AesGcmCipher('secret-beta');
  const encrypted = cipherA.encrypt('refresh-token-value');

  assert.throws(
    () => cipherB.decrypt(encrypted),
    (error) => error instanceof DomainError && error.code === 'UNAUTHORIZED'
  );

  const parts = encrypted.split('.');
  const tampered = `${parts[0]}.${parts[1]}.tampered`;
  assert.throws(
    () => cipherA.decrypt(tampered),
    (error) => error instanceof DomainError && error.code === 'UNAUTHORIZED'
  );

  assert.throws(
    () => cipherA.decrypt('invalid-format'),
    (error) => error instanceof DomainError && error.code === 'UNAUTHORIZED'
  );
});

test('AesGcmCipher throws EXTERNAL_SERVICE when secret is empty', () => {
  const cipher = new AesGcmCipher('   ');
  assert.throws(
    () => cipher.encrypt('hello'),
    (error) => error instanceof DomainError && error.code === 'EXTERNAL_SERVICE'
  );
});

test('CookieSigner signs and verifies values using HMAC-SHA256', () => {
  const signer = new CookieSigner('cookie-signing-secret');
  const signed = signer.sign('9d62f4b8-5e27-4bb2-8b9f-73b84c0486f1');

  assert.equal(signer.verify(signed), '9d62f4b8-5e27-4bb2-8b9f-73b84c0486f1');
  assert.equal(signer.verify(`${signed}x`), null);
  assert.equal(signer.verify('unsigned-value'), null);

  const otherSigner = new CookieSigner('different-secret');
  assert.equal(otherSigner.verify(signed), null);
});

test('CookieSigner handles unconfigured secret safely', () => {
  const emptySigner = new CookieSigner('');
  assert.throws(
    () => emptySigner.sign('session-id'),
    (error) => error instanceof DomainError && error.code === 'EXTERNAL_SERVICE'
  );
  assert.equal(emptySigner.verify('session-id.signature'), null);
});
