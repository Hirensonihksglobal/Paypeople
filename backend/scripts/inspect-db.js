import { prisma } from '../src/shared/prisma.js';

async function main() {
  const cols = await prisma.$queryRawUnsafe(
    "SELECT column_name, data_type, udt_name FROM information_schema.columns WHERE table_name = 'sessions'"
  );
  console.log('Sessions columns:', cols);

  const constraints = await prisma.$queryRawUnsafe(
    "SELECT conname, contype FROM pg_constraint c JOIN pg_class t ON c.conrelid = t.oid WHERE t.relname = 'sessions'"
  );
  console.log('Sessions constraints:', constraints);
}

main().catch(console.error).finally(() => prisma.$disconnect());
