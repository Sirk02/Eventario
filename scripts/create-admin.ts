import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { createUserSchema } from '../src/shared/contracts/auth.contract';
import { hashPassword } from '../src/modules/auth/domain/password';
import { prisma, disconnectDatabase } from '../src/server/database';

/**
 * Creates the first administrator interactively.
 *
 * Deliberately not a seeded default account: a well-known username and password
 * baked into a repository is the single most common way a small internal deployment
 * gets compromised. Someone has to type a real password once.
 */
async function main(): Promise<void> {
  const rl = createInterface({ input: stdin, output: stdout });

  try {
    const existingAdmins = await prisma.user.count({ where: { role: 'admin' } });
    if (existingAdmins > 0) {
      console.log(`Ya existen ${existingAdmins} administrador(es).`);
      const proceed = await rl.question('¿Crear otro de todas formas? (s/N): ');
      if (proceed.trim().toLowerCase() !== 's') {
        console.log('Cancelado.');
        return;
      }
    }

    const username = await rl.question('Usuario (ej. gerente): ');
    const displayName = await rl.question('Nombre completo: ');
    const password = await rl.question('Contraseña (mínimo 12 caracteres): ');
    const confirm = await rl.question('Repite la contraseña: ');

    if (password !== confirm) {
      console.error('\nLas contraseñas no coinciden. No se creó nada.');
      process.exitCode = 1;
      return;
    }

    const parsed = createUserSchema.safeParse({
      username,
      displayName,
      password,
      role: 'admin',
    });

    if (!parsed.success) {
      console.error('\nDatos inválidos:');
      for (const issue of parsed.error.issues) {
        console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
      }
      process.exitCode = 1;
      return;
    }

    const duplicate = await prisma.user.findUnique({
      where: { username: parsed.data.username },
    });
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
  } finally {
    rl.close();
    await disconnectDatabase();
  }
}

main().catch((err: unknown) => {
  console.error('Error:', err);
  process.exitCode = 1;
});
