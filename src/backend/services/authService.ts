/**
 * Backend Authentication & Session Service
 * 
 * Gerencia autenticação simples baseada na passphrase do sistema (APP_PASSPHRASE)
 * e emissão/validação de tokens de sessão.
 */

import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

export interface AuthSession {
  token: string;
  createdAt: string;
  lastActiveAt: string;
}

class AuthService {
  private activeSessions: Map<string, AuthSession> = new Map();

  private getPassphrase(): string {
    return (process.env.APP_PASSPHRASE || 'acessibilidade2026').trim();
  }

  /**
   * Valida a passphrase usando comparação segura contra timing attacks
   */
  public verifyPassphrase(inputPassphrase: string): { success: boolean; token?: string; error?: string } {
    const expected = this.getPassphrase();
    const cleanInput = (inputPassphrase || '').trim();

    if (!cleanInput) {
      return { success: false, error: 'A passphrase não pode ser vazia.' };
    }

    const inputBuffer = Buffer.from(cleanInput);
    const expectedBuffer = Buffer.from(expected);

    // Timing-safe comparison
    let isMatch = false;
    if (inputBuffer.length === expectedBuffer.length) {
      isMatch = crypto.timingSafeEqual(inputBuffer, expectedBuffer);
    }

    if (!isMatch) {
      return { success: false, error: 'Passphrase incorreta. Acesso negado.' };
    }

    // Gera token de sessão opaco e seguro
    const token = `sess_${crypto.randomBytes(32).toString('hex')}`;
    const now = new Date().toISOString();

    const session: AuthSession = {
      token,
      createdAt: now,
      lastActiveAt: now,
    };

    this.activeSessions.set(token, session);

    return {
      success: true,
      token,
    };
  }

  /**
   * Valida se um token de sessão está ativo
   */
  public validateToken(token: string | undefined): boolean {
    if (!token) return false;
    const cleanToken = token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim();
    const session = this.activeSessions.get(cleanToken);
    if (!session) return false;

    session.lastActiveAt = new Date().toISOString();
    return true;
  }

  /**
   * Invalida um token de sessão (logout)
   */
  public revokeToken(token: string | undefined): boolean {
    if (!token) return false;
    const cleanToken = token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim();
    return this.activeSessions.delete(cleanToken);
  }
}

export const authService = new AuthService();
