/**
 * Project Controller
 */

import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { projectService } from '../services/projectService';
import { assetService } from '../services/assetService';
import { localStorageManager } from '../storage/localStorage';

export const listProjects = (req: Request, res: Response) => {
  try {
    const projects = projectService.listProjects();
    res.json({ success: true, projects });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const createProject = (req: Request, res: Response) => {
  try {
    const { title, description } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, error: 'O título do projeto é obrigatório.' });
    }

    const project = projectService.createProject(title.trim(), description?.trim());
    res.status(201).json({ success: true, project, message: 'Projeto criado com sucesso.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const getProjectById = (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const project = projectService.getProject(id);
    if (!project) {
      return res.status(404).json({ success: false, error: `Projeto '${id}' não encontrado.` });
    }
    const assets = assetService.listAssets(project.id);
    res.json({ success: true, project, assets });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const updateProject = (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { title, description, duration, videoFileName, thumbnailUrl, activeVideoAssetId } = req.body;

    const updated = projectService.updateProject(id, {
      title,
      description,
      duration,
      videoFileName,
      thumbnailUrl,
      activeVideoAssetId,
    });

    if (!updated) {
      return res.status(404).json({ success: false, error: `Projeto '${id}' não encontrado para atualização.` });
    }

    res.json({ success: true, project: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const deleteProject = (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const project = projectService.getProject(id);
    if (!project) {
      return res.status(404).json({ success: false, error: `Projeto '${id}' não encontrado.` });
    }

    assetService.deleteAssetsForProject(id);
    projectService.deleteProject(id);

    res.json({ success: true, message: `Projeto '${project.metadata.title}' excluído com sucesso.` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const serveProjectThumbnail = (req: Request, res: Response) => {
  try {
    const { id, filename } = req.params;
    const safeFilename = path.basename(filename);
    const thumbPath = path.join(localStorageManager.getProjectOutputsDir(id), safeFilename);

    if (fs.existsSync(thumbPath)) {
      return res.sendFile(thumbPath);
    }
    return res.status(404).json({ success: false, error: 'Thumbnail não encontrada.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};
