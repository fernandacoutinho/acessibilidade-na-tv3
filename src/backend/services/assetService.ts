/**
 * Backend Asset Service
 * 
 * Gerencia ciclo de vida, persistência em disco e recuperação de Assets associados a Projetos.
 */

import type { Asset, AssetType } from '../models/Asset';
import { localStorageManager } from '../storage/localStorage';

class AssetService {
  private assets: Map<string, Asset> = new Map();
  private readonly DB_FILE = 'assets.json';

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    const list = localStorageManager.readDataJson<Asset[]>(this.DB_FILE, []);
    this.assets.clear();
    for (const a of list) {
      this.assets.set(a.id, a);
    }
  }

  private saveToDisk(): void {
    const list = Array.from(this.assets.values());
    localStorageManager.writeDataJson(this.DB_FILE, list);
  }

  public createAsset<T = any>(
    projectId: string,
    type: AssetType,
    title: string,
    data: T,
    createdBy: { type: 'user' | 'plugin' | 'system'; id: string },
    parentAssetIds: string[] = [],
    metadata?: Record<string, any>
  ): Asset<T> {
    const id = `asset-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const asset: Asset<T> = {
      id,
      projectId,
      type,
      title,
      data,
      version: 1,
      parentAssetIds,
      createdBy,
      createdAt: new Date().toISOString(),
      metadata,
    };
    this.assets.set(id, asset);
    this.saveToDisk();
    return asset;
  }

  /**
   * Creates an asset preserving a client-supplied ID.
   * Used when the frontend creates an asset locally and later syncs it to the backend.
   */
  public createAssetWithId<T = any>(
    id: string,
    projectId: string,
    type: AssetType,
    title: string,
    data: T,
    createdBy: { type: 'user' | 'plugin' | 'system'; id: string },
    parentAssetIds: string[] = [],
    version?: number,
    metadata?: Record<string, any>
  ): Asset<T> {
    const asset: Asset<T> = {
      id,
      projectId,
      type,
      title,
      data,
      version: version ?? 1,
      parentAssetIds,
      createdBy,
      createdAt: new Date().toISOString(),
      metadata,
    };
    this.assets.set(id, asset);
    this.saveToDisk();
    return asset;
  }

  public getAsset<T = any>(id: string): Asset<T> | undefined {
    return this.assets.get(id) as Asset<T> | undefined;
  }

  public listAssets(projectId?: string): Asset[] {
    const all = Array.from(this.assets.values());
    if (projectId) {
      return all.filter((a) => a.projectId === projectId);
    }
    return all;
  }

  public updateAssetData<T = any>(
    id: string,
    title?: string,
    data?: T,
    updatedBy?: { type: 'user' | 'plugin' | 'system'; id: string },
    metadata?: Record<string, any>
  ): Asset<T> | undefined {
    const existing = this.assets.get(id);
    if (!existing) return undefined;

    const updated: Asset<T> = {
      ...existing,
      title: title ?? existing.title,
      data: data ?? existing.data,
      version: existing.version + 1,
      createdBy: updatedBy ?? existing.createdBy,
      metadata: metadata ? { ...existing.metadata, ...metadata } : existing.metadata,
    };
    this.assets.set(id, updated);
    this.saveToDisk();
    return updated;
  }

  public deleteAsset(id: string): boolean {
    const deleted = this.assets.delete(id);
    if (deleted) {
      this.saveToDisk();
    }
    return deleted;
  }

  public deleteAssetsForProject(projectId: string): void {
    let changed = false;
    for (const [id, asset] of this.assets.entries()) {
      if (asset.projectId === projectId) {
        this.assets.delete(id);
        changed = true;
      }
    }
    if (changed) {
      this.saveToDisk();
    }
  }
}

export const assetService = new AssetService();
