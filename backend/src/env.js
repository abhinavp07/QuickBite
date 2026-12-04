// Loads the repository-root .env (the same file docker-compose.yml and the
// root npm scripts use). Imported first in server.js so every other module
// sees the variables. Variables already set in the environment win.
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
