// GET /api/cuisines — distinct cuisines for the restaurant filter dropdown,
// as a plain array of strings: ["American", "Indian", ...]
import { Router } from 'express';
import { query } from '../db/postgres.js';
import * as Q from '../queries/restaurants.js';

const router = Router();

router.get('/', async (req, res) => {
  const { rows } = await query(Q.LIST_CUISINES);
  res.json(rows.map((r) => r.cuisine));
});

export default router;
