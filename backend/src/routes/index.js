// Mounts every route module under /api. Add new modules here.
import { Router } from 'express';
import health from './health.js';
import restaurants from './restaurants.js';
import cuisines from './cuisines.js';
import users from './users.js';

const router = Router();

router.use('/health', health);
router.use('/restaurants', restaurants);
router.use('/cuisines', cuisines);
router.use('/users', users);

export default router;
