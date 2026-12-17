import { Router, type RequestHandler } from 'express';
import {
  getPlayerAccessibility,
  getPlayerGenerationRequest,
  requestPlayerGeneration,
} from '../controllers/playerController';

const router = Router();

const requireSameOrigin: RequestHandler = (req, res, next) => {
  const origin = req.get('origin');
  const fetchSite = req.get('sec-fetch-site');
  const requestHost = req.get('host');

  if (fetchSite === 'cross-site') {
    res.status(403).json({ success: false, error: 'Origem não autorizada para solicitar geração.' });
    return;
  }

  if (origin) {
    try {
      if (new URL(origin).host.toLowerCase() !== requestHost?.toLowerCase()) {
        res.status(403).json({ success: false, error: 'Origem não autorizada para solicitar geração.' });
        return;
      }
    } catch {
      res.status(403).json({ success: false, error: 'Origem inválida para solicitar geração.' });
      return;
    }
  }

  next();
};

router.get('/contents/:contentId/accessibility', getPlayerAccessibility);
router.post('/contents/:contentId/accessibility/:resource', requireSameOrigin, requestPlayerGeneration);
router.get('/requests/:requestId', getPlayerGenerationRequest);

export default router;
