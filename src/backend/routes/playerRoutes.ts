import { Router, type RequestHandler } from 'express';
import {
  getPlayerAccessibility,
  getPlayerGenerationRequest,
  requestPlayerGeneration,
} from '../controllers/playerController';

const router = Router();

function firstForwardedValue(value?: string): string | undefined {
  return value?.split(',')[0].trim() || undefined;
}

function isLoopbackAddress(address?: string): boolean {
  return address === '::1' || address === '127.0.0.1' || address?.startsWith('::ffff:127.') === true;
}

const requireSameOrigin: RequestHandler = (req, res, next) => {
  const origin = req.get('origin');
  const fetchSite = req.get('sec-fetch-site');

  if (fetchSite === 'cross-site') {
    res.status(403).json({ success: false, error: 'Origem não autorizada para solicitar geração.' });
    return;
  }

  if (!origin) {
    res.status(403).json({ success: false, error: 'Origem não autorizada para solicitar geração.' });
    return;
  }

  const trustedLocalProxy = isLoopbackAddress(req.socket.remoteAddress);
  const forwardedHost = trustedLocalProxy
    ? firstForwardedValue(req.get('x-forwarded-host'))
    : undefined;
  const forwardedProtocol = trustedLocalProxy
    ? firstForwardedValue(req.get('x-forwarded-proto'))?.toLowerCase()
    : undefined;
  const requestHost = forwardedHost || req.get('host');
  const requestProtocol =
    forwardedProtocol === 'http' || forwardedProtocol === 'https'
      ? forwardedProtocol
      : req.protocol;

  try {
    const requestOrigin = requestHost
      ? new URL(`${requestProtocol}://${requestHost}`).origin
      : undefined;
    if (!requestOrigin || new URL(origin).origin !== requestOrigin) {
      res.status(403).json({ success: false, error: 'Origem não autorizada para solicitar geração.' });
      return;
    }
  } catch {
    res.status(403).json({ success: false, error: 'Origem inválida para solicitar geração.' });
    return;
  }

  next();
};

router.get('/contents/:contentId/accessibility', getPlayerAccessibility);
router.post('/contents/:contentId/accessibility/:resource', requireSameOrigin, requestPlayerGeneration);
router.get('/requests/:requestId', getPlayerGenerationRequest);

export default router;
