// GET /api/drivers?active=true
import { Router } from 'express';
import { query } from '../db/postgres.js';
import * as Q from '../queries/users.js';
import { optionalBoolean } from '../utils/validate.js';

const router = Router();

router.get('/', async (req, res) => {
  const activeOnly = optionalBoolean(req.query.active, 'active', true);
  const { rows } = await query(Q.LIST_DRIVERS, [activeOnly]);
  res.json(rows);
});

export default router;
