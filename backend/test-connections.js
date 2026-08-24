require('dotenv').config();
const { Client } = require('pg');
const { createClient } = require('redis');

async function testPostgres() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    const res = await client.query('SELECT NOW()');
    console.log('✅ Postgres connected. Server time:', res.rows[0].now);
  } catch (err) {
    console.error('❌ Postgres connection FAILED:', err.message);
  } finally {
    await client.end();
  }
}

async function testRedis() {
  const client = createClient({ url: process.env.REDIS_URL });
  client.on('error', (err) => console.error('❌ Redis connection FAILED:', err.message));
  try {
    await client.connect();
    await client.set('test-key', 'hello');
    const value = await client.get('test-key');
    console.log('✅ Redis connected. Test value:', value);
    await client.disconnect();
  } catch (err) {
    console.error('❌ Redis connection FAILED:', err.message);
  }
}

(async () => {
  console.log('Testing connections...\n');
  await testPostgres();
  await testRedis();
  process.exit(0);
})();