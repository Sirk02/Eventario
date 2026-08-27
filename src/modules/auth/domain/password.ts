import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';

/**
 * `promisify` only picks up scrypt's three-argument overload, which would silently
 * drop the cost parameters, so the callback is wrapped by hand.
 */
function scrypt(
  password: string,
  salt: Buffer,
  keyLength: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

/**
 * Password hashing with scrypt from Node's standard library.
 *
 * scrypt is memory-hard and built in, which matters more than algorithm fashion
 * here: bcrypt and argon2 both ship as native addons that need a C++ toolchain to
 * install, and this app deploys onto a Windows box that has SQL Server on it and
 * very little else. A dependency that fails to compile at 6pm on a Friday is a worse
 * security outcome than scrypt.
 */

/**
 * Cost parameters. N is the work factor; 2^15 with r=8 costs roughly 32 MB and tens
 * of milliseconds per hash — negligible for a handful of staff logins a day, and
 * expensive enough to make offline cracking of a stolen backup impractical.
 */
const PARAMS = {
  N: 32_768,
  r: 8,
  p: 1,
  keyLength: 32,
  saltLength: 16,
  // Node's default maxmem (32 MB) is just under what these parameters need.
  maxmem: 128 * 1024 * 1024,
} as const;

const PREFIX = 'scrypt';

/**
 * Encodes cost parameters alongside the hash, so parameters can be raised later
 * without invalidating existing passwords — old hashes stay verifiable under the
 * settings they were created with.
 */
function encode(salt: Buffer, derived: Buffer): string {
  return [
    PREFIX,
    PARAMS.N,
    PARAMS.r,
    PARAMS.p,
    salt.toString('base64'),
    derived.toString('base64'),
  ].join('$');
}

interface DecodedHash {
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
}

function decode(stored: string): DecodedHash | null {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== PREFIX) return null;

  const [, rawN, rawR, rawP, rawSalt, rawHash] = parts as [
    string, string, string, string, string, string,
  ];
  const N = Number(rawN);
  const r = Number(rawR);
  const p = Number(rawP);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return null;

  return { N, r, p, salt: Buffer.from(rawSalt, 'base64'), hash: Buffer.from(rawHash, 'base64') };
}

export async function hashPassword(plaintext: string): Promise<string> {
  const salt = randomBytes(PARAMS.saltLength);
  const derived = await scrypt(plaintext.normalize('NFKC'), salt, PARAMS.keyLength, {
    N: PARAMS.N,
    r: PARAMS.r,
    p: PARAMS.p,
    maxmem: PARAMS.maxmem,
  });

  return encode(salt, derived);
}

/**
 * Verifies a password in constant time relative to the stored hash.
 *
 * Returns false rather than throwing on a malformed stored value: a corrupted row
 * should deny access, not crash the login route.
 */
export async function verifyPassword(plaintext: string, stored: string): Promise<boolean> {
  const decoded = decode(stored);
  if (!decoded) return false;

  try {
    const derived = await scrypt(plaintext.normalize('NFKC'), decoded.salt, decoded.hash.length, {
      N: decoded.N,
      r: decoded.r,
      p: decoded.p,
      maxmem: PARAMS.maxmem,
    });

    return derived.length === decoded.hash.length && timingSafeEqual(derived, decoded.hash);
  } catch {
    return false;
  }
}

/**
 * A valid hash of a throwaway value, used to equalise the cost of a login attempt
 * against a username that does not exist. Without it, "no such user" returns in
 * microseconds while a real user costs tens of milliseconds — a timing difference
 * that lets an attacker enumerate valid usernames.
 */
let dummyHashPromise: Promise<string> | null = null;

export async function spendDummyVerification(plaintext: string): Promise<false> {
  dummyHashPromise ??= hashPassword(randomBytes(32).toString('hex'));
  await verifyPassword(plaintext, await dummyHashPromise);
  return false;
}
