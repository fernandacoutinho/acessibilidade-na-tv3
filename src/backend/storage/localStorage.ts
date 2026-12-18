/**
 * Physical Storage Manager & Persistence Layer
 * 
 * - Estrutura isolada por projeto: storage/projects/<projectId>/uploads & outputs
 * - Geração de Thumbnail de Vídeos com FFmpeg
 * - Persistência em disco (JSON DB) para Projects e Assets
 */

import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { exec } from 'child_process';
import util from 'util';

const execPromise = util.promisify(exec);

// STORAGE_DIR permite apontar para outro local (os testes usam um diretório temporário)
const BASE_STORAGE_DIR = process.env.STORAGE_DIR
  ? path.resolve(process.env.STORAGE_DIR)
  : path.resolve(process.cwd(), 'storage');
const DATA_DIR = path.join(BASE_STORAGE_DIR, 'data');
const PROJECTS_DIR = path.join(BASE_STORAGE_DIR, 'projects');
const LEGACY_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const LEGACY_OUTPUTS_DIR = path.resolve(process.cwd(), 'outputs');

// Garante existência dos diretórios base
[BASE_STORAGE_DIR, DATA_DIR, PROJECTS_DIR, LEGACY_UPLOADS_DIR, LEGACY_OUTPUTS_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

export class LocalStorageManager {
  public getBaseStorageDir(): string {
    return BASE_STORAGE_DIR;
  }

  public getDataDir(): string {
    return DATA_DIR;
  }

  public getProjectsDir(): string {
    return PROJECTS_DIR;
  }

  public getLegacyUploadsDir(): string {
    return LEGACY_UPLOADS_DIR;
  }

  public getLegacyOutputsDir(): string {
    return LEGACY_OUTPUTS_DIR;
  }

  public getUploadsDir(): string {
    return LEGACY_UPLOADS_DIR;
  }

  public getOutputsDir(): string {
    return LEGACY_OUTPUTS_DIR;
  }

  public saveBufferToOutput(filename: string, buffer: Buffer): string {
    const filePath = path.join(LEGACY_OUTPUTS_DIR, filename);
    fs.writeFileSync(filePath, buffer);
    return filePath;
  }

  public saveJsonToOutput(filename: string, data: any): string {
    const filePath = path.join(LEGACY_OUTPUTS_DIR, filename);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    return filePath;
  }

  public getFilePath(filename: string): string | null {
    const uploadPath = path.join(LEGACY_UPLOADS_DIR, filename);
    if (fs.existsSync(uploadPath)) return uploadPath;

    const outputPath = path.join(LEGACY_OUTPUTS_DIR, filename);
    if (fs.existsSync(outputPath)) return outputPath;

    return null;
  }

  /**
   * Obtém ou cria o diretório isolado de uploads do projeto
   */
  public getProjectUploadsDir(projectId: string): string {
    const safeProjectId = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const pDir = path.join(PROJECTS_DIR, safeProjectId, 'uploads');
    if (!fs.existsSync(pDir)) {
      fs.mkdirSync(pDir, { recursive: true });
    }
    return pDir;
  }

  /**
   * Resolve o caminho físico do vídeo de forma estrita para o projeto alvo,
   * evitando absolutamente que um vídeo de outro projeto seja utilizado indevidamente.
   */
  public resolveVideoFilePath(videoAsset?: any, projectId?: string): string | null {
    const checkFile = (p?: string): string | null => {
      if (p && typeof p === 'string' && fs.existsSync(p)) {
        try {
          if (fs.statSync(p).isFile()) return p;
        } catch {
          return null;
        }
      }
      return null;
    };

    if (videoAsset) {
      const data = videoAsset.data || {};
      const meta = videoAsset.metadata || {};

      // 1. Caminho físico explícito
      const directCandidates = [
        data.filePath,
        data.path,
        meta.filePath,
        meta.path,
        typeof videoAsset.data === 'string' ? videoAsset.data : undefined,
      ];
      for (const cand of directCandidates) {
        const found = checkFile(cand);
        if (found) return found;
      }

      // 2. Extração de URL de mídia (/api/assets/media/:projectId/uploads/:filename)
      const urlCandidates = [data.url, meta.url, typeof videoAsset.data === 'string' ? videoAsset.data : undefined];
      for (const u of urlCandidates) {
        if (typeof u === 'string') {
          const mediaMatch = u.match(/\/media\/([^/]+)\/uploads\/([^/?#]+)/);
          if (mediaMatch) {
            const pId = mediaMatch[1];
            const fName = decodeURIComponent(mediaMatch[2]);
            const pPath = path.join(this.getProjectUploadsDir(pId), fName);
            const found = checkFile(pPath);
            if (found) return found;
          }

          if (u.includes('/uploads/')) {
            const fName = path.basename(u.split('?')[0]);
            if (projectId) {
              const pPath = path.join(this.getProjectUploadsDir(projectId), fName);
              const found = checkFile(pPath);
              if (found) return found;
            }
            const legacyPath = path.join(this.getLegacyUploadsDir(), fName);
            const found = checkFile(legacyPath);
            if (found) return found;
          }
        }
      }

      // 3. Busca pelo nome do arquivo no diretório específico do projeto
      const nameCandidates = [data.filename, data.name, meta.filename, videoAsset.title];
      if (projectId) {
        const projUploadsDir = this.getProjectUploadsDir(projectId);
        for (const n of nameCandidates) {
          if (typeof n === 'string' && n.trim()) {
            const pPath = path.join(projUploadsDir, path.basename(n.trim()));
            const found = checkFile(pPath);
            if (found) return found;
          }
        }
      }
    }

    // 4. Se projectId foi informado, buscar estritamente dentro da pasta de uploads desse projeto
    if (projectId) {
      const projUploadsDir = this.getProjectUploadsDir(projectId);
      if (fs.existsSync(projUploadsDir)) {
        const validExtensions = ['.mp4', '.webm', '.mov', '.mkv', '.wav', '.mp3', '.m4a'];
        const files = fs
          .readdirSync(projUploadsDir)
          .filter((f) => validExtensions.some((ext) => f.toLowerCase().endsWith(ext)))
          .map((f) => ({ fullPath: path.join(projUploadsDir, f), mtime: fs.statSync(path.join(projUploadsDir, f)).mtimeMs }))
          .sort((a, b) => b.mtime - a.mtime);

        if (files.length > 0) {
          return files[0].fullPath;
        }
      }
    }

    return null;
  }

  /**
   * Obtém ou cria o diretório isolado de outputs/assets do projeto
   */
  public getProjectOutputsDir(projectId: string): string {
    const safeProjectId = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const pDir = path.join(PROJECTS_DIR, safeProjectId, 'outputs');
    if (!fs.existsSync(pDir)) {
      fs.mkdirSync(pDir, { recursive: true });
    }
    return pDir;
  }

  /**
   * Remove o diretório completo de um projeto ao ser excluído
   */
  public deleteProjectDir(projectId: string): void {
    const safeProjectId = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const pDir = path.join(PROJECTS_DIR, safeProjectId);
    if (fs.existsSync(pDir)) {
      fs.rmSync(pDir, { recursive: true, force: true });
    }
  }

  /**
   * Salva um Buffer no diretório de outputs do projeto
   */
  public saveBufferToProjectOutput(projectId: string, filename: string, buffer: Buffer): string {
    const outDir = this.getProjectOutputsDir(projectId);
    const safeFilename = path.basename(filename);
    const filePath = path.join(outDir, safeFilename);
    fs.writeFileSync(filePath, buffer);
    return filePath;
  }

  /**
   * Salva um JSON no diretório de outputs do projeto
   */
  public saveJsonToProjectOutput(projectId: string, filename: string, data: any): string {
    const outDir = this.getProjectOutputsDir(projectId);
    const safeFilename = path.basename(filename);
    const filePath = path.join(outDir, safeFilename);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    return filePath;
  }

  /**
   * Gera Thumbnail (capa) a partir de um vídeo usando ffmpeg
   */
  public async generateVideoThumbnail(videoPath: string, projectId: string): Promise<string | null> {
    try {
      const outDir = this.getProjectOutputsDir(projectId);
      const thumbFilename = `thumb_${Date.now()}.jpg`;
      const thumbPath = path.join(outDir, thumbFilename);

      // Tenta extrair frame a 1s (ou no início) com FFmpeg com timeout de 15s
      const cmd = `ffmpeg -y -ss 00:00:01 -i "${videoPath}" -vframes 1 -q:v 2 "${thumbPath}"`;
      try {
        await execPromise(cmd, { timeout: 15000, maxBuffer: 10 * 1024 * 1024 });
      } catch {
        // Se 1s falhar (vídeo muito curto), tenta frame 00:00:00
        const fallbackCmd = `ffmpeg -y -ss 00:00:00 -i "${videoPath}" -vframes 1 -q:v 2 "${thumbPath}"`;
        try {
          await execPromise(fallbackCmd, { timeout: 15000, maxBuffer: 10 * 1024 * 1024 });
        } catch {
          // Fallback silencioso
        }
      }

      if (fs.existsSync(thumbPath)) {
        const basePath = (process.env.BASE_PATH || '').replace(/\/+$/, '');
        return `${basePath}/api/projects/${projectId}/thumbnail/${thumbFilename}`;
      }
    } catch (err) {
      console.warn(`[LocalStorage] Não foi possível gerar thumbnail automática via ffmpeg:`, err);
    }
    return null;
  }

  /**
   * Extrai a duração real do arquivo de vídeo usando ffprobe / ffmpeg
   */
  public async getVideoDuration(videoPath: string): Promise<number | null> {
    try {
      const cmd = `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${videoPath}"`;
      const { stdout } = await execPromise(cmd, { timeout: 10000, maxBuffer: 10 * 1024 * 1024 });
      const val = parseFloat(stdout.trim());
      if (!isNaN(val) && val > 0) {
        return Math.round(val * 100) / 100;
      }
    } catch {
      try {
        const cmd = `ffmpeg -i "${videoPath}" 2>&1`;
        const { stdout, stderr } = await execPromise(cmd, { timeout: 10000, maxBuffer: 10 * 1024 * 1024 }).catch((e: any) => ({ stdout: '', stderr: e.message || '' }));
        const output = stdout + ' ' + (stderr || '');
        const match = /Duration:\s*(\d+):(\d+):(\d+\.\d+)/.exec(output);
        if (match) {
          const hours = parseFloat(match[1]);
          const mins = parseFloat(match[2]);
          const secs = parseFloat(match[3]);
          const total = hours * 3600 + mins * 60 + secs;
          if (total > 0) return Math.round(total * 100) / 100;
        }
      } catch (e) {
        console.warn(`[LocalStorage] Não foi possível extrair duração do vídeo:`, e);
      }
    }
    return null;
  }

  /**
   * Persistência JSON para Dados Estruturados
   */
  public readDataJson<T>(filename: string, defaultValue: T): T {
    const filePath = path.join(DATA_DIR, filename);
    if (!fs.existsSync(filePath)) {
      return defaultValue;
    }
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(content) as T;
    } catch (err) {
      throw new Error(
        `[LocalStorage] Não foi possível ler ${filename}: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  public writeDataJson<T>(filename: string, data: T): void {
    const filePath = path.join(DATA_DIR, filename);
    const tempPath = path.join(DATA_DIR, `.${filename}.${randomUUID()}.tmp`);
    try {
      fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tempPath, filePath);
    } catch (err) {
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // Keep the original persistence error as the reported failure.
      }
      throw new Error(
        `[LocalStorage] Não foi possível persistir ${filename}: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }
}

export const localStorageManager = new LocalStorageManager();
