import 'dotenv/config';

/**
 * Tests run against a separate database, never the real one. Set MONGODB_TEST_URI in server/.env
 * (same cluster is fine; the database name MUST end in "-test"). Tests delete data in it.
 */
export function setup() {
  const uri = process.env.MONGODB_TEST_URI;
  if (!uri) throw new Error('Set MONGODB_TEST_URI in server/.env (see .env.example). Use a database name ending in "-test".');
  const dbName = new URL(uri.replace('mongodb+srv://', 'https://').replace('mongodb://', 'http://')).pathname.replace('/', '');
  if (!dbName.endsWith('-test')) throw new Error(`Refusing to run tests against "${dbName}": database name must end with "-test".`);
  process.env.MONGODB_URI = uri;
}
