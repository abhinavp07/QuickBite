// Mounts every route module under /api. Add new modules here.
import { Router } from 'express';
import health from './health.js';
import restaurants from './restaurants.js';
import cuisines from './cuisines.js';
import users from './users.js';
import orders from './orders.js';
import customers from './customers.js';
import menuItems from './menuItems.js';
import analytics from './analytics.js';
import reviews from './reviews.js';
import drivers from './drivers.js';

const router = Router();

router.use('/health', health);
router.use('/restaurants', restaurants);
router.use('/cuisines', cuisines);
router.use('/users', users);
router.use('/orders', orders);
router.use('/customers', customers);
router.use('/menu-items', menuItems);
router.use('/analytics', analytics);
router.use('/reviews', reviews);
router.use('/drivers', drivers);

export default router;
