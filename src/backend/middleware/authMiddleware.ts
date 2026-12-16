/**
 * Authentication Middleware
 * 
 * Protege rotas exigindo token Bearer válido retornado após autenticação por passphrase.
 */

import type { Request, Response, NextFunction } from 'express';
import { authService } from '../services/authService';

export const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  const authHeader = req.headers.authorization;
  const tokenQuery = req.query.token as string | undefined;
  const token = authHeader || tokenQuery;

  if (!authService.validateToken(token)) {
    res.status(401).json({
      success: false,
      error: 'Não autorizado. Faça login com a passphrase para continuar.',
    });
    return;
  }

  next();
};
