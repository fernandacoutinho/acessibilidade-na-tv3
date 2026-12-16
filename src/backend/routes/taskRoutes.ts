/**
 * Task Routes
 */

import { Router } from 'express';
import { createAsyncTask, getTaskById, listTasks, cancelAsyncTask } from '../controllers/taskController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();

router.use(requireAuth);
router.post('/', createAsyncTask);
router.get('/', listTasks);
router.get('/:id', getTaskById);
router.post('/:id/cancel', cancelAsyncTask);

export default router;
