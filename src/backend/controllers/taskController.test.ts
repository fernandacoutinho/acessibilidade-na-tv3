import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';
import { createAsyncTask } from './taskController';
import { taskManager } from '../jobs/taskManager';
import { pluginManager } from '../plugins/PluginManager';
import { projectService } from '../services/projectService';

const post = (body: Record<string, unknown>) => {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
  createAsyncTask({ body, query: {} } as unknown as Request, res as unknown as Response);
  return res;
};

describe('createAsyncTask - dependências', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(pluginManager, 'executeCapability').mockResolvedValue({
      pluginId: 'p',
      result: { success: true, executionTimeMs: 1, logs: [], producedAssets: [] },
    });
  });

  it('repassa as dependências do mesmo projeto para a tarefa', () => {
    const project = projectService.createProject('Dependência válida');
    const cc = taskManager.createTask(project.id, 'subtitle.generate_cc', [], 'p', {});

    const res = post({ projectId: project.id, capability: 'subtitle.generate_cc', pluginId: 'p', dependsOnTaskIds: [cc.id] });

    expect(res.status).toHaveBeenCalledWith(202);
    expect(res.json.mock.calls[0][0].task.dependsOnTaskIds).toEqual([cc.id]);
  });

  it('recusa dependência de outro projeto ou inexistente', () => {
    const project = projectService.createProject('Projeto A');
    const other = projectService.createProject('Projeto B');
    const foreign = taskManager.createTask(other.id, 'subtitle.generate_cc', [], 'p', {});

    for (const depId of [foreign.id, 'task-que-nao-existe']) {
      const res = post({ projectId: project.id, capability: 'subtitle.generate_cc', pluginId: 'p', dependsOnTaskIds: [depId] });
      expect(res.status).toHaveBeenCalledWith(400);
    }
  });
});
