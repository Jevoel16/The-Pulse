const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { connectDB, closeDB, getSession } = require('../config/db');

dotenv.config();

const run = async () => {
  await connectDB();
  const session = getSession();

  try {
    const file = path.join(__dirname, 'seed_pulse.cql');
    const content = fs.readFileSync(file, 'utf-8');

    // Split on semicolons and run statements individually
    const statements = content.split(';').map(s => s.trim()).filter(Boolean);

    for (const stmt of statements) {
      try {
        await session.run(stmt);
      } catch (err) {
        console.error('Statement failed:', stmt.slice(0, 120));
        console.error(err);
      }
    }

    console.log('Seed runner completed');
  } finally {
    await session.close();
    await closeDB();
  }
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
