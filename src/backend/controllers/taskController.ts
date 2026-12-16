/**
 * Task Controller (Tarefas Assíncronas)
 */

import type { Request, Response } from 'express';
import { taskManager } from '../jobs/taskManager';
import { projectService } from '../services/projectService';

export const createAsyncTask = (req: Request, res: Response) => {
  try {
    const { projectId, capability, inputAssetIds, pluginId, options, dependsOnTaskIds } = req.body;

    if (!capability) {
      return res.status(400).json({ success: false, error: 'Parâmetro `capability` é obrigatório.' });
    }

    const targetProjectId = projectId || options?.projectId || (req.query?.projectId as string);
    let project = targetProjectId ? projectService.getProject(String(targetProjectId)) : undefined;
    if (!project && targetProjectId) {
      project = projectService.listProjects().find((p) => p.id === String(targetProjectId));
    }
    if (!project) {
      project = projectService.listProjects()[0];
    }
    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado para executar a tarefa.' });
    }

    const dependencies: string[] = Array.isArray(dependsOnTaskIds) ? dependsOnTaskIds : [];
    const invalidDependency = dependencies.find((depId) => taskManager.getTask(depId)?.projectId !== project.id);
    if (invalidDependency) {
      return res.status(400).json({
        success: false,
        error: `A tarefa '${invalidDependency}' não existe neste projeto e não pode ser usada como dependência.`,
      });
    }

    console.log(`[TaskController] Criando tarefa '${capability}' vinculada ao projeto '${project.metadata.title}' (ID: ${project.id})`);

    const task = taskManager.createTask(
      project.id,
      capability,
      inputAssetIds || [],
      pluginId,
      options || {},
      dependencies
    );

    res.status(202).json({
      success: true,
      task,
      message: `Tarefa '${task.id}' criada no projeto '${project.metadata.title}' e em processamento assíncrono em segundo plano.`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const getTaskById = (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const task = taskManager.getTask(id);
    if (!task) {
      return res.status(404).json({ success: false, error: `Tarefa '${id}' não encontrada.` });
    }
    res.json({ success: true, task });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const listTasks = (req: Request, res: Response) => {
  try {
    const projectId = req.query.projectId ? String(req.query.projectId) : undefined;
    const tasks = taskManager.listTasks(projectId);
    res.json({ success: true, tasks });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const cancelAsyncTask = (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const task = taskManager.getTask(id);
    if (!task) {
      return res.status(404).json({ success: false, error: `Tarefa '${id}' não encontrada.` });
    }

    const cancelled = taskManager.cancelTask(id);
    const updated = taskManager.getTask(id);

    res.json({
      success: true,
      cancelled,
      task: updated,
      message: `Tarefa '${id}' foi cancelada com sucesso.`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

