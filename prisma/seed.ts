import { prisma, disconnectDatabase } from '../src/server/database';

/**
 * Seeds the rooms D'Leña actually has.
 *
 * Idempotent by name, so running it twice is harmless and it can safely be re-run
 * after a restore. It deliberately creates NO events: the demo shipped sample
 * bookings pointing at rooms that did not exist, which is exactly the kind of
 * fixture that ends up confusing someone on a live system.
 */
const ROOMS = [
  { name: 'Salón El Cedro', capacity: 30 },
  { name: 'Salón Encinos', capacity: 40 },
  { name: 'Salón El Roble', capacity: 20 },
] as const;

async function main(): Promise<void> {
  for (const room of ROOMS) {
    const existing = await prisma.room.findUnique({ where: { name: room.name } });
    if (existing) {
      console.log(`  = ${room.name} (ya existe)`);
      continue;
    }
    await prisma.room.create({ data: { ...room, active: true } });
    console.log(`  + ${room.name} (${room.capacity} pax)`);
  }

  const userCount = await prisma.user.count();
  if (userCount === 0) {
    console.log('\nNo hay usuarios todavía. Crea el administrador con:');
    console.log('  npm run bootstrap:admin\n');
  }
}

main()
  .then(() => console.log('\nSeed completado.'))
  .catch((err: unknown) => {
    console.error('Seed falló:', err);
    process.exitCode = 1;
  })
  .finally(() => void disconnectDatabase());
