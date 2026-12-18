import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

let dbUrl = process.env.DATABASE_URL;
if (dbUrl && dbUrl.includes('neon.tech') && !dbUrl.includes('connect_timeout')) {
  const sep = dbUrl.includes('?') ? '&' : '?';
  dbUrl = `${dbUrl}${sep}connect_timeout=30&pool_timeout=30&connection_limit=5`;
}

export const prisma = new PrismaClient(
  dbUrl ? { datasources: { db: { url: dbUrl } } } : undefined
);
