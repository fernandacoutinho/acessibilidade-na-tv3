/**
 * Auth Routes
 */

import { Router } from 'express';
import { login, logout, verifySession } from '../controllers/authController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();

router.post('/login', login);
router.post('/logout', logout);
router.get('/verify', requireAuth, verifySession);

export default router;
