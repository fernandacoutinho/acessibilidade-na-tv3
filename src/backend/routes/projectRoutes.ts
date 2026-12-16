/**
 * Project Routes
 */

import { Router } from 'express';
import {
  listProjects,
  createProject,
  getProjectById,
  updateProject,
  deleteProject,
  serveProjectThumbnail,
} from '../controllers/projectController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();

// Thumbnail pública para visualização de cards em <img>
router.get('/:id/thumbnail/:filename', serveProjectThumbnail);

// Rotas autenticadas de gerenciamento de projetos
router.use(requireAuth);
router.get('/', listProjects);
router.post('/', createProject);
router.get('/:id', getProjectById);
router.put('/:id', updateProject);
router.delete('/:id', deleteProject);

export default router;
