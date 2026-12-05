import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'node:url';
import next from 'next';
import { initSchema } from './src/lib/db.js';
import { seedIfEmpty } from './src/lib/seed.mjs';
import { initSocket } from './src/lib/socket.js';
import { startDailySmsScheduler } from './src/lib/smsAgent.js';

const hasProdBuild = fs.existsSync(path.resolve(process.cwd(), '.next', 'BUILD_ID'));
const forceDev = process.argv.includes('--dev') || process.env.NODE_ENV === 'development';
const dev = forceDev || !hasProdBuild;

if (!dev && process.env.NODE_ENV !== 'production') {
  process.env.NODE_ENV = 'production';
}

const hostname = 'localhost';
const port = Number(process.env.PORT || 3000);

initSchema();
await seedIfEmpty();

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

const httpServer = http.createServer((req, res) => {
  const parsedUrl = parse(req.url || '/', true);
  handle(req, res, parsedUrl);
});

initSocket(httpServer);
startDailySmsScheduler();

httpServer.listen(port, '0.0.0.0', () => {
  console.log(`VitalCare Next.js (${dev ? 'dev' : 'production'}) + Socket.IO running on http://localhost:${port}`);
});
