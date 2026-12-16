/**
 * Asset Controller
 */

import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { assetService } from '../services/assetService';
import { projectService } from '../services/projectService';
import { localStorageManager } from '../storage/localStorage';

export const uploadVideoAsset = async (req: Request, res: Response) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, error: 'Nenhum arquivo de vídeo recebido.' });
    }

    const projectId = (req.body.projectId || req.query.projectId || '').toString();
    const project = projectId ? projectService.getProject(projectId) : projectService.listProjects()[0];

    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado para vincular o upload.' });
    }

    // Garante que o arquivo físico está no diretório correto do projeto
    const correctUploadsDir = localStorageManager.getProjectUploadsDir(project.id);
    let finalFilePath = file.path;
    if (path.resolve(path.dirname(file.path)) !== path.resolve(correctUploadsDir)) {
      const correctPath = path.join(correctUploadsDir, file.filename);
      try {
        fs.renameSync(file.path, correctPath);
        finalFilePath = correctPath;
      } catch {
        finalFilePath = file.path;
      }
    }

    // URL acessível pelo frontend para reprodução
    const basePath = (process.env.BASE_PATH || '').replace(/\/+$/, '');
    const videoUrl = `${basePath}/api/assets/media/${project.id}/uploads/${file.filename}`;

    const asset = assetService.createAsset(
      project.id,
      'video',
      file.originalname,
      {
        name: file.originalname,
        filename: file.filename,
        filePath: finalFilePath,
        url: videoUrl,
        size: file.size,
        mimeType: file.mimetype,
      },
      { type: 'user', id: 'user-client' },
      [],
      { uploadTimestamp: new Date().toISOString() }
    );

    projectService.addAssetToProject(project.id, asset.id);

    // Tenta gerar thumbnail e extrair duração do vídeo
    const thumbnailUrl = await localStorageManager.generateVideoThumbnail(finalFilePath, project.id);
    const videoDuration = await localStorageManager.getVideoDuration(finalFilePath);

    projectService.updateProject(project.id, {
      activeVideoAssetId: asset.id,
      videoFileName: file.originalname,
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(videoDuration && videoDuration > 0 ? { duration: videoDuration } : {}),
    });

    console.log(`=======================================================`);
    console.log(`📥 [Backend Server] Upload de Vídeo Recebido!`);
    console.log(`   Projeto:        ${project.metadata.title} (${project.id})`);
    console.log(`   Arquivo:        ${file.originalname}`);
    console.log(`   Duração Real:   ${videoDuration ? videoDuration + 's' : 'Desconhecida'}`);
    console.log(`   Salvo em Disco: ${finalFilePath}`);
    if (thumbnailUrl) {
      console.log(`   Thumbnail:      ${thumbnailUrl}`);
    }
    console.log(`=======================================================`);

    res.json({
      success: true,
      asset,
      thumbnailUrl,
      message: `Vídeo '${file.originalname}' carregado como asset principal do projeto '${project.metadata.title}'.`,
    });
  } catch (err: any) {
    console.error('❌ [AssetController Error] Erro ao processar upload de vídeo:', err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: err.message || 'Erro ao processar vídeo no servidor.' });
    }
  }
};

export const listAssets = (req: Request, res: Response) => {
  try {
    const projectId = req.query.projectId as string | undefined;
    const assets = assetService.listAssets(projectId);
    res.json({ success: true, assets });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const getAssetById = (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const asset = assetService.getAsset(id);
    if (!asset) {
      return res.status(404).json({ success: false, error: `Asset '${id}' não encontrado.` });
    }
    res.json({ success: true, asset });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const createAssetData = (req: Request, res: Response) => {
  try {
    const { id, type, title, data, projectId, createdBy, parentAssetIds, version } = req.body;

    if (!id || !type || !projectId) {
      return res.status(400).json({ success: false, error: 'Campos obrigatórios ausentes: id, type, projectId.' });
    }

    // Idempotent: if the asset already exists, update it instead of creating a duplicate
    const existing = assetService.getAsset(id);
    if (existing) {
      const updated = assetService.updateAssetData(id, title, data, createdBy || { type: 'user', id: 'user-editor' });
      return res.json({ success: true, asset: updated });
    }

    const asset = assetService.createAssetWithId(
      id,
      projectId,
      type,
      title || 'Asset sem título',
      data,
      createdBy || { type: 'user', id: 'user-editor' },
      parentAssetIds || [],
      version
    );

    projectService.addAssetToProject(projectId, asset.id);

    res.status(201).json({ success: true, asset });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const updateAssetData = (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { title, data } = req.body;

    const updated = assetService.updateAssetData(id, title, data, {
      type: 'user',
      id: 'user-editor',
    });

    if (!updated) {
      return res.status(404).json({ success: false, error: `Asset '${id}' não encontrado para atualização.` });
    }

    res.json({ success: true, asset: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const deleteAsset = (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const asset = assetService.getAsset(id);
    if (!asset) {
      return res.status(404).json({ success: false, error: `Asset '${id}' não encontrado.` });
    }

    projectService.removeAssetFromProject(String(asset.projectId), id);
    assetService.deleteAsset(id);

    res.json({ success: true, message: `Asset '${id}' excluído com sucesso.` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const serveProjectMedia = (req: Request, res: Response) => {
  try {
    const projectId = String(req.params.projectId);
    const folder = String(req.params.folder);
    const filename = String(req.params.filename);
    const safeFilename = path.basename(filename);

    let targetDir = '';
    if (folder === 'uploads') {
      targetDir = localStorageManager.getProjectUploadsDir(projectId);
    } else if (folder === 'outputs') {
      targetDir = localStorageManager.getProjectOutputsDir(projectId);
    } else {
      return res.status(400).json({ success: false, error: 'Pasta inválida.' });
    }

    const filePath = path.join(targetDir, safeFilename);
    if (fs.existsSync(filePath)) {
      return res.sendFile(filePath);
    }

    // Fallback: se o arquivo foi gravado no proj-default
    const defaultDir = folder === 'uploads'
      ? localStorageManager.getProjectUploadsDir('proj-default')
      : localStorageManager.getProjectOutputsDir('proj-default');
    const defaultPath = path.join(defaultDir, safeFilename);
    if (fs.existsSync(defaultPath)) {
      return res.sendFile(defaultPath);
    }

    // Fallback legado na raiz uploads/outputs
    const legacyPath = path.join(process.cwd(), folder, safeFilename);
    if (fs.existsSync(legacyPath)) {
      return res.sendFile(legacyPath);
    }

    res.status(404).json({ success: false, error: 'Arquivo de mídia não encontrado.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};
