import type { Request, Response } from 'express';
import { PlayerAccessError, playerAccessibilityService } from '../services/playerAccessibilityService';

function respondWithError(res: Response, error: unknown): void {
  if (error instanceof PlayerAccessError) {
    res.status(error.statusCode).json({ success: false, error: error.message });
    return;
  }

  console.error('[PlayerController] Falha na integração de acessibilidade:', error);
  res.status(500).json({ success: false, error: 'Não foi possível processar o recurso de acessibilidade.' });
}

export const getPlayerAccessibility = (req: Request, res: Response) => {
  try {
    const snapshot = playerAccessibilityService.getResources(String(req.params.contentId));
    res.json({ success: true, ...snapshot });
  } catch (error) {
    respondWithError(res, error);
  }
};

export const requestPlayerGeneration = (req: Request, res: Response) => {
  try {
    const resource = String(req.params.resource);
    if (resource !== 'cc' && resource !== 'ad') {
      return res.status(404).json({ success: false, error: 'Recurso não disponível para geração.' });
    }

    const result = playerAccessibilityService.requestGeneration(
      String(req.params.contentId),
      resource
    );
    res.status(result.alreadyAvailable ? 200 : 202).json({ success: true, ...result });
  } catch (error) {
    respondWithError(res, error);
  }
};

export const getPlayerGenerationRequest = (req: Request, res: Response) => {
  const parseNonNegativeNumber = (value: unknown): number | undefined | null => {
    if (value === undefined) return undefined;
    if (typeof value !== 'string' || value.trim() === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  };
  const currentTime = parseNonNegativeNumber(req.query.currentTime);
  const sinceVersion = parseNonNegativeNumber(req.query.sinceVersion);
  if (
    currentTime === null ||
    sinceVersion === null ||
    (sinceVersion !== undefined && !Number.isInteger(sinceVersion))
  ) {
    res.status(400).json({ success: false, error: 'Parâmetros de progresso CC inválidos.' });
    return;
  }

  const request = playerAccessibilityService.getRequest(
    String(req.params.requestId),
    currentTime ?? 0,
    sinceVersion ?? 0
  );
  if (!request) {
    return res.status(404).json({ success: false, error: 'Solicitação de geração não encontrada.' });
  }
  res.json({ success: true, request });
};
