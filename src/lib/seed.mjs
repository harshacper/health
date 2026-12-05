import db, { initSchema } from './db.js';
import { seedDatabase } from './seedCore.js';

export async function seedIfEmpty() {
  initSchema();
  seedDatabase(db);
}

// Allow running `npm run seed` directly
if (process.argv[1] && (process.argv[1].endsWith('seed.js') || process.argv[1].endsWith('seed.mjs'))) {
  seedIfEmpty().then(() => process.exit(0));
}
