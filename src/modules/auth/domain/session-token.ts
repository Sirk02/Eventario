import { createHash, randomBytes } from 'node:crypto';

/**
 * Opaque session tokens.
 *
 * The browser holds a random 256-bit token; the database stores only its SHA-256
 * digest. A stolen database backup therefore yields no usable sessions — the same
 * reason password hashes are stored rather than passwords.
 *
 * Plain SHA-256 (not scrypt) is correct here: the token is high-entropy random data,
 * not a guessable human secret, so there is nothing for a slow hash to defend against
 * and session lookup happens on every request.
 */

const TOKEN_BYTES = 32;

export interface IssuedToken {
  /** Sent to the client in the session cookie. Never persisted. */
  readonly token: string;
  /** Stored server-side. */
  readonly tokenHash: string;
}

export function issueSessionToken(): IssuedToken {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  return { token, tokenHash: hashSessionToken(token) };
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
