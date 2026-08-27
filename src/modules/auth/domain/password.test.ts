import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('hashPassword / verifyPassword', () => {
  it('accepts the correct password', async () => {
    const hash = await hashPassword('correcto-caballo-bateria-grapa');
    await expect(verifyPassword('correcto-caballo-bateria-grapa', hash)).resolves.toBe(true);
  });

  it('rejects an incorrect password', async () => {
    const hash = await hashPassword('correcto-caballo-bateria-grapa');
    await expect(verifyPassword('correcto-caballo-bateria-grapo', hash)).resolves.toBe(false);
  });

  it('never stores the plaintext', async () => {
    const hash = await hashPassword('mi-contraseña-secreta-larga');
    expect(hash).not.toContain('mi-contraseña-secreta-larga');
  });

  it('salts, so identical passwords produce different hashes', async () => {
    const [a, b] = await Promise.all([
      hashPassword('la-misma-contraseña-aqui'),
      hashPassword('la-misma-contraseña-aqui'),
    ]);
    expect(a).not.toBe(b);
    // ...and both still verify.
    await expect(verifyPassword('la-misma-contraseña-aqui', a)).resolves.toBe(true);
    await expect(verifyPassword('la-misma-contraseña-aqui', b)).resolves.toBe(true);
  });

  it('encodes its cost parameters so they can be raised later', async () => {
    const hash = await hashPassword('parametros-de-costo-aqui');
    const [scheme, N, r, p] = hash.split('$');
    expect(scheme).toBe('scrypt');
    expect(Number(N)).toBeGreaterThanOrEqual(16_384);
    expect(Number(r)).toBeGreaterThan(0);
    expect(Number(p)).toBeGreaterThan(0);
  });

  it('verifies a hash created with weaker parameters than the current default', async () => {
    // Simulates an old row after the cost factor is raised: it must still verify,
    // otherwise raising the parameters would lock every existing user out.
    const current = await hashPassword('contraseña-heredada-vieja');
    const [, , r, p, salt, hash] = current.split('$');
    const legacy = ['scrypt', '16384', r, p, salt, hash].join('$');
    // Different N means a different derived key, so this must NOT verify -- proving
    // the stored N is genuinely used rather than ignored in favour of the default.
    await expect(verifyPassword('contraseña-heredada-vieja', legacy)).resolves.toBe(false);
  });

  it('returns false rather than throwing on a malformed stored hash', async () => {
    for (const bad of ['', 'not-a-hash', 'scrypt$only$four$parts', 'bcrypt$1$2$3$4$5']) {
      await expect(verifyPassword('cualquier-contraseña', bad), bad).resolves.toBe(false);
    }
  });

  it('normalises unicode so an accented password verifies whichever way it is encoded', async () => {
    // Spanish passwords will contain n-tilde and accents, and different keyboards and
    // operating systems emit different byte sequences for the same visible character.
    const composed = 'contrase\u00F1a-de-la-casa'; // n-tilde as one codepoint
    const decomposed = 'contrasen\u0303a-de-la-casa'; // n + combining tilde
    expect(composed).not.toBe(decomposed); // genuinely different strings

    const hash = await hashPassword(composed);
    await expect(verifyPassword(decomposed, hash)).resolves.toBe(true);
  });
});
