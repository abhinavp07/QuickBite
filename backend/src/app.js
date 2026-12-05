import express from 'express';
import cors from 'cors';
import { serverSettings } from './db/config.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errors.js';

const { corsOrigins } = serverSettings();

const app = express();
app.disable('x-powered-by');

app.use(cors({ origin: corsOrigins }));
app.use(express.json({ limit: '100kb' }));

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
