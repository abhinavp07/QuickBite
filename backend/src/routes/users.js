// GET /api/users — everyone the "Acting as" switcher can select, by role:
// { customers: [...], managers: [...], admins: [...] }
// Customers and managers come from PostgreSQL; admins from backend config
// (ADMIN_NAMES), since the schema has no admins table. Drivers are not a
// switcher role (see GET /api/drivers).
import { Router } from 'express';
import { query } from '../db/postgres.js';
import { adminUsers } from '../db/config.js';
import * as Q from '../queries/users.js';

const router = Router();

router.get('/', async (req, res) => {
  const [customers, managers] = await Promise.all([
    query(Q.LIST_CUSTOMERS),
    query(Q.LIST_MANAGERS),
  ]);
  res.json({ customers: customers.rows, managers: managers.rows, admins: adminUsers() });
});

export default router;
