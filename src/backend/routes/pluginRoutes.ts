/**
 * Backend Plugin Discovery & Metadata REST Routes
 */

import express from 'express';
import { pluginManager } from '../plugins/PluginManager';
import { requireAuth } from '../middleware/authMiddleware';

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/plugins
 * Retorna a lista completa de plugins registrados e suas opções configuráveis.
 */
router.get('/', (req, res) => {
  const plugins = pluginManager.listPlugins();
  res.json({
    success: true,
    plugins,
  });
});

/**
 * GET /api/plugins/:id
 * Retorna metadados e opções de um plugin específico pelo ID.
 */
router.get('/:id', (req, res) => {
  const plugin = pluginManager.getPlugin(req.params.id);
  if (!plugin) {
    res.status(404).json({
      success: false,
      error: `Plugin '${req.params.id}' não encontrado no backend.`,
    });
    return;
  }
  res.json({
    success: true,
    plugin: plugin.metadata,
  });
});

export default router;
