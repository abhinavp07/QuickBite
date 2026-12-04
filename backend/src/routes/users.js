// GET /api/users — everyone the "Acting as" switcher can select:
// { customers: [...], managers: [...], drivers: [...] }
import { Router } from 'express';
import { query } from '../db/postgres.js';
import * as Q from '../queries/users.js';

const router = Router();

router.get('/', async (req, res) => {
  const [customers, managers, drivers] = await Promise.all([
    query(Q.LIST_CUSTOMERS),
    query(Q.LIST_MANAGERS),
    query(Q.LIST_DRIVERS),
  ]);
  res.json({ customers: customers.rows, managers: managers.rows, drivers: drivers.rows });
});

export default router;
