// Builds the Express app (no listening here, so it can be tested on its own).
import express from 'express';
import cors from 'cors';
import { serverSettings } from './db/config.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errors.js';

const { corsOrigins } = serverSettings();

const app = express();
app.disable('x-powered-by');

app.use(cors({ origin: corsOrigins })); // only the frontend may call the API from a browser
app.use(express.json({ limit: '100kb' })); // parse JSON request bodies into req.body

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
