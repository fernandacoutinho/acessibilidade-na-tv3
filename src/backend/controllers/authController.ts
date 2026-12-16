/**
 * Auth Controller
 */

import type { Request, Response } from 'express';
import { authService } from '../services/authService';

export const login = (req: Request, res: Response): void => {
  try {
    const { passphrase } = req.body;
    const result = authService.verifyPassphrase(passphrase);

    if (!result.success) {
      res.status(401).json({
        success: false,
        error: result.error || 'Credenciais inválidas.',
      });
      return;
    }

    res.json({
      success: true,
      token: result.token,
      message: 'Autenticação realizada com sucesso.',
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const verifySession = (req: Request, res: Response): void => {
  res.json({
    success: true,
    authenticated: true,
  });
};

export const logout = (req: Request, res: Response): void => {
  try {
    const authHeader = req.headers.authorization;
    authService.revokeToken(authHeader);
    res.json({ success: true, message: 'Logout efetuado com sucesso.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};
