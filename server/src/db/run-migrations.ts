import { createDb } from './client';
import { migrate } from './migrate';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL not set');
const sql = createDb(url, { max: 1 });
const ran = await migrate(sql);
console.log(ran.length ? `Applied: ${ran.join(', ')}` : 'Database up to date');
await sql.end();
