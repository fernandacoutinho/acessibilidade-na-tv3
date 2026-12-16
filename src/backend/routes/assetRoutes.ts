/**
 * Asset Routes
 */

import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { localStorageManager } from '../storage/localStorage';
import {
  uploadVideoAsset,
  listAssets,
  getAssetById,
  createAssetData,
  updateAssetData,
  deleteAsset,
  serveProjectMedia,
} from '../controllers/assetController';
import { requireAuth } from '../middleware/authMiddleware';

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      const projectId = (req.query?.projectId || req.body?.projectId || 'proj-default').toString();
      const targetDir = localStorageManager.getProjectUploadsDir(projectId);
      cb(null, targetDir);
    } catch (err: any) {
      console.error('[Multer] Erro ao obter diretório de uploads:', err);
      cb(err, '');
    }
  },
  filename: (req, file, cb) => {
    try {
      const ext = path.extname(file.originalname) || '.mp4';
      const cleanName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_') || 'video';
      cb(null, `${Date.now()}_${cleanName}${ext}`);
    } catch (err: any) {
      console.error('[Multer] Erro ao formatar nome de arquivo:', err);
      cb(err, '');
    }
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 4 * 1024 * 1024 * 1024, // 4GB
    fieldSize: 100 * 1024 * 1024,
  },
});

const router = Router();

// Servir mídia de projeto (suporta reprodução de vídeo/áudio nas tags HTML)
router.get('/media/:projectId/:folder/:filename', serveProjectMedia);

// Middleware com tratamento de erro específico para o Multer
const handleVideoUpload = (req: any, res: any, next: any) => {
  // Listener de proteção contra interrupção de stream ou desconexão do cliente
  req.on('error', (err: any) => {
    console.warn('⚠️ [Upload Stream Warning] Erro no stream da requisição de upload:', err.message);
  });

  upload.single('video')(req, res, (err: any) => {
    if (err) {
      console.error('❌ [Upload Error] Falha no multer:', err);
      if (!res.headersSent) {
        return res.status(400).json({
          success: false,
          error: `Erro no upload do vídeo: ${err.message || 'Arquivo corrompido ou cancelado.'}`,
        });
      }
      return;
    }
    next();
  });
};

// Rotas autenticadas de assets
router.use(requireAuth);
router.post('/upload-video', handleVideoUpload, uploadVideoAsset);
router.get('/', listAssets);
router.get('/:id', getAssetById);
router.post('/:id', createAssetData);   // upsert via client-supplied ID
router.put('/:id', updateAssetData);
router.delete('/:id', deleteAsset);

export default router;
