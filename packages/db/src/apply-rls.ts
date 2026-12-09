import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();
  const migrationsDir = join(process.cwd(), 'prisma', 'migrations');
  const folders = readdirSync(migrationsDir).sort();

  try {
    for (const folder of folders) {
      const sqlPath = join(migrationsDir, folder, 'migration.sql');
      const sql = readFileSync(sqlPath, 'utf8');
      console.log(`Applying ${folder}...`);
      // Split on top-level statements only when not inside $$ blocks, or run via pg/prisma
      await prisma.$executeRawUnsafe(sql);
      console.log(`Applied ${folder} successfully.`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
