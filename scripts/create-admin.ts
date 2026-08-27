import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { createUserSchema } from '../src/shared/contracts/auth.contract';
import { hashPassword } from '../src/modules/auth/domain/password';
import { prisma, disconnectDatabase } from '../src/server/database';

/**
 * Creates an administrator.
 *
 * Deliberately not a seeded default account: a well-known username and password
 * baked into a repository is the single most common way a small internal deployment
 * gets compromised. Someone has to supply a real password once.
 *
 * Interactive by default. Set ADMIN_USERNAME, ADMIN_DISPLAY_NAME and ADMIN_PASSWORD
 * to run unattended, which is what an install script or a rebuild needs:
 *
 *   $env:ADMIN_USERNAME='gerente'
 *   $env:ADMIN_DISPLAY_NAME='Gerente'
 *   $env:ADMIN_PASSWORD='...'
 *   npm run bootstrap:admin
 */
interface Credentials {
  username: string;
  displayName: string;
  password: string;
}

function fromEnvironment(): Credentials | null {
  const username = process.env['ADMIN_USERNAME'];
  const displayName = process.env['ADMIN_DISPLAY_NAME'];
  const password = process.env['ADMIN_PASSWORD'];

  if (!username || !displayName || !password) return null;
  return { username, displayName, password };
}

async function fromPrompt(): Promise<Credentials | null> {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const username = await rl.question('Usuario (ej. gerente): ');
    const displayName = await rl.question('Nombre completo: ');
    // Note: the password is echoed. This runs once, on a console the operator
    // controls; masking stdin reliably across terminals is not worth the complexity.
    const password = await rl.question('Contraseña (mínimo 12 caracteres): ');
    const confirm = await rl.question('Repite la contraseña: ');

    if (password !== confirm) {
      console.error('\nLas contraseñas no coinciden. No se creó nada.');
      return null;
    }
    return { username, displayName, password };
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  const existingAdmins = await prisma.user.count({ where: { role: 'admin' } });
  const credentials = fromEnvironment() ?? (await fromPrompt());

  if (!credentials) {
    process.exitCode = 1;
    return;
  }

  if (existingAdmins > 0) {
    console.log(`Aviso: ya existen ${existingAdmins} administrador(es).`);
  }

  const parsed = createUserSchema.safeParse({ ...credentials, role: 'admin' });
  if (!parsed.success) {
    console.error('\nDatos inválidos:');
    for (const issue of parsed.error.issues) {
      console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }

  const duplicate = await prisma.user.findUnique({ where: { username: parsed.data.username } });
  if (duplicate) {
    console.error(`\nEl usuario "${parsed.data.username}" ya existe.`);
    process.exitCode = 1;
    return;
  }

  await prisma.user.create({
    data: {
      username: parsed.data.username,
      displayName: parsed.data.displayName,
      passwordHash: await hashPassword(parsed.data.password),
      role: 'admin',
      active: true,
    },
  });

  console.log(`\nAdministrador "${parsed.data.username}" creado correctamente.`);
}

main()
  .catch((err: unknown) => {
    console.error('Error:', err);
    process.exitCode = 1;
  })
  .finally(() => void disconnectDatabase());
