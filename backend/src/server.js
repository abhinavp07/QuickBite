// Entry point: loads .env, starts the HTTP server, and closes both
// database connections on shutdown.
import './env.js'; // must stay first: later imports read process.env when loaded
import app from './app.js';
import { serverSettings } from './db/config.js';
import { closePostgres } from './db/postgres.js';
import { closeMongo } from './db/mongo.js';

const { port } = serverSettings();

const server = app.listen(port, () => {
  console.log(`QuickBite API listening on http://localhost:${port} (health: /api/health)`);
});

server.on('error', (err) => {
  console.error(`Could not start the server: ${err.message}`);
  process.exit(1);
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down.`);
  server.close();
  await Promise.allSettled([closePostgres(), closeMongo()]);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
