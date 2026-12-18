/**
 * Backend Project Service
 * 
 * Gerencia ciclo de vida, persistência e metadados de Projetos.
 */

import type { Project } from '../models/Project';
import { localStorageManager } from '../storage/localStorage';

class ProjectService {
  private projects: Map<string, Project> = new Map();
  private readonly DB_FILE = 'projects.json';

  constructor() {
    this.loadFromDisk();

    // Se não houver nenhum projeto, cria um projeto inicial demonstrativo
    if (this.projects.size === 0) {
      const demoId = 'proj-demo-1';
      const now = new Date().toISOString();
      const demoProject: Project = {
        id: demoId,
        metadata: {
          title: 'Projeto Demonstrativo de Acessibilidade',
          description: 'Espaço de teste e pós-produção audiovisual',
          createdAt: now,
          updatedAt: now,
          duration: 36.0,
        },
        assetIds: [],
      };
      this.projects.set(demoId, demoProject);
      this.saveToDisk();
    }
  }

  private loadFromDisk(): void {
    const list = localStorageManager.readDataJson<Project[]>(this.DB_FILE, []);
    this.projects.clear();
    for (const p of list) {
      this.projects.set(p.id, p);
    }
  }

  private saveToDisk(): void {
    const list = Array.from(this.projects.values());
    localStorageManager.writeDataJson(this.DB_FILE, list);
  }

  public listProjects(): Project[] {
    return Array.from(this.projects.values()).sort(
      (a, b) => new Date(b.metadata.updatedAt).getTime() - new Date(a.metadata.updatedAt).getTime()
    );
  }

  public getProject(id: string): Project | undefined {
    return this.projects.get(id);
  }

  public ensureCatalogProject(id: string, title: string, description = ''): Project {
    const existing = this.projects.get(id);
    if (existing) return existing;

    const now = new Date().toISOString();
    const project: Project = {
      id,
      metadata: {
        title,
        description,
        createdAt: now,
        updatedAt: now,
        duration: 0,
      },
      assetIds: [],
    };

    this.projects.set(id, project);
    this.saveToDisk();
    localStorageManager.getProjectUploadsDir(id);
    localStorageManager.getProjectOutputsDir(id);
    return project;
  }

  public createProject(title: string, description?: string): Project {
    const id = `proj-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();

    const project: Project = {
      id,
      metadata: {
        title: title || 'Novo Projeto',
        description: description || '',
        createdAt: now,
        updatedAt: now,
        duration: 0,
      },
      assetIds: [],
    };

    this.projects.set(id, project);
    this.saveToDisk();

    // Garante criação das pastas isoladas do projeto
    localStorageManager.getProjectUploadsDir(id);
    localStorageManager.getProjectOutputsDir(id);

    return project;
  }

  public updateProject(id: string, updates: { title?: string; description?: string; thumbnailUrl?: string | null; activeVideoAssetId?: string | null; duration?: number; videoFileName?: string }): Project | undefined {
    const project = this.projects.get(id);
    if (!project) return undefined;

    if (updates.title !== undefined) project.metadata.title = updates.title;
    if (updates.description !== undefined) project.metadata.description = updates.description;
    if (updates.duration !== undefined) project.metadata.duration = updates.duration;
    if (updates.videoFileName !== undefined) project.metadata.videoFileName = updates.videoFileName;
    if (updates.thumbnailUrl !== undefined) project.thumbnailUrl = updates.thumbnailUrl;
    if (updates.activeVideoAssetId !== undefined) project.activeVideoAssetId = updates.activeVideoAssetId;
    project.metadata.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return project;
  }

  public deleteProject(id: string): boolean {
    const exists = this.projects.has(id);
    if (!exists) return false;

    this.projects.delete(id);
    this.saveToDisk();

    // Remove arquivos físicos do projeto
    localStorageManager.deleteProjectDir(id);
    return true;
  }

  public addAssetToProject(projectId: string, assetId: string): void {
    const project = this.projects.get(projectId);
    if (project && !project.assetIds.includes(assetId)) {
      project.assetIds.push(assetId);
      project.metadata.updatedAt = new Date().toISOString();
      this.saveToDisk();
    }
  }

  public removeAssetFromProject(projectId: string, assetId: string): void {
    const project = this.projects.get(projectId);
    if (project && project.assetIds.includes(assetId)) {
      project.assetIds = project.assetIds.filter((id) => id !== assetId);
      project.metadata.updatedAt = new Date().toISOString();
      this.saveToDisk();
    }
  }
}

export const projectService = new ProjectService();
