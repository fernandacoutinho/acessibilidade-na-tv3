import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { contents, getContentProjectId } from '../../frontend/data/contents.js';
import type { Asset, AssetType } from '../models/Asset';
import { assetService } from './assetService';
import { projectService } from './projectService';
import { localStorageManager } from '../storage/localStorage';

type CatalogContent = {
  id: string;
  projectId?: string;
  title: string;
  description?: string;
  videoUrl?: string;
  ccUrl?: string;
  cwiUrl?: string;
};

const REPOSITORY_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../'
);
const PUBLIC_DIR = path.join(REPOSITORY_ROOT, 'public');
const SYSTEM_ACTOR = { type: 'system' as const, id: 'catalog-bootstrap' };

function resolveBundledFile(url: string, folder: 'videos' | 'captions', label: string): string {
  let pathname: string;
  try {
    const parsed = new URL(url, 'http://catalog.local');
    if (parsed.origin !== 'http://catalog.local') throw new Error('URL externa');
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    throw new Error(`URL inválida para ${label}: ${url}`);
  }

  if (!pathname.startsWith(`/${folder}/`)) {
    throw new Error(`${label} deve estar dentro de public/${folder}: ${url}`);
  }

  const filePath = path.resolve(PUBLIC_DIR, pathname.slice(1));
  const relativePath = path.relative(PUBLIC_DIR, filePath);
  if (
    !relativePath ||
    relativePath === '..' ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error(`Caminho inválido para ${label}: ${url}`);
  }

  try {
    if (!fs.statSync(filePath).isFile()) throw new Error('Não é um arquivo');
  } catch {
    throw new Error(`Arquivo de ${label} não encontrado: ${filePath}`);
  }
  return filePath;
}

function ensureCatalogAsset(
  projectId: string,
  id: string,
  type: AssetType,
  title: string,
  data: Record<string, unknown>,
  parentAssetIds: string[]
): Asset {
  const existing = assetService.getAsset(id);
  if (existing && existing.projectId !== projectId) {
    throw new Error(`Asset do catálogo ${id} está associado a outro projeto.`);
  }

  const unchanged =
    existing?.type === type &&
    existing.title === title &&
    JSON.stringify(existing.data) === JSON.stringify(data) &&
    JSON.stringify(existing.parentAssetIds) === JSON.stringify(parentAssetIds);

  const asset =
    unchanged && existing
      ? existing
      : assetService.createAssetWithId(
        id,
        projectId,
        type,
        title,
        data,
        SYSTEM_ACTOR,
        parentAssetIds,
        (existing?.version ?? 0) + 1
      );

  projectService.addAssetToProject(projectId, asset.id);
  return asset;
}

function isUsableVideoAsset(asset: Asset | undefined, projectId: string): asset is Asset {
  if (!asset || asset.type !== 'video' || asset.projectId !== projectId) return false;
  const filePath = localStorageManager.resolveVideoFilePath(asset, projectId);
  try {
    return Boolean(filePath && fs.statSync(filePath).isFile());
  } catch {
    return false;
  }
}

export function initializeCatalogProjects(): void {
  for (const content of contents as CatalogContent[]) {
    if (!content.videoUrl) continue;

    const projectId = getContentProjectId(content);
    const videoPath = resolveBundledFile(
      content.videoUrl,
      'videos',
      `vídeo do conteúdo "${content.title}"`
    );
    const project = projectService.ensureCatalogProject(
      projectId,
      content.title,
      content.description
    );

    const activeVideo = project.activeVideoAssetId
      ? assetService.getAsset(project.activeVideoAssetId)
      : undefined;
    const catalogVideoId = `catalog-video-${content.id}`;
    const existingCatalogVideo = assetService.getAsset(catalogVideoId);
    const videoAsset = isUsableVideoAsset(activeVideo, projectId)
      ? activeVideo
      : isUsableVideoAsset(existingCatalogVideo, projectId)
        ? existingCatalogVideo
        : ensureCatalogAsset(
            projectId,
            activeVideo?.type === 'video' && activeVideo.projectId === projectId
              ? activeVideo.id
              : catalogVideoId,
            'video',
            content.title,
            {
              filePath: videoPath,
              filename: path.basename(videoPath),
              url: content.videoUrl,
            },
            []
          );

    projectService.addAssetToProject(projectId, videoAsset.id);
    if (project.activeVideoAssetId !== videoAsset.id) {
      projectService.updateProject(projectId, {
        activeVideoAssetId: videoAsset.id,
        videoFileName: path.basename(videoPath),
      });
    } else if (!isUsableVideoAsset(activeVideo, projectId)) {
      ensureCatalogAsset(
        projectId,
        videoAsset.id,
        'video',
        content.title,
        {
          filePath: videoPath,
          filename: path.basename(videoPath),
          url: content.videoUrl,
        },
        []
      );
    }

    if (content.ccUrl) {
      resolveBundledFile(content.ccUrl, 'captions', `legenda de "${content.title}"`);
      ensureCatalogAsset(
        projectId,
        `catalog-cc-${content.id}`,
        'subtitle',
        `Legendas - ${content.title}`,
        { url: content.ccUrl },
        [videoAsset.id]
      );
    }

    if (content.cwiUrl) {
      resolveBundledFile(content.cwiUrl, 'captions', `CWI de "${content.title}"`);
      ensureCatalogAsset(
        projectId,
        `catalog-cwi-${content.id}`,
        'caption_with_intention',
        `CWI - ${content.title}`,
        { url: content.cwiUrl },
        [videoAsset.id]
      );
    }
  }
}
