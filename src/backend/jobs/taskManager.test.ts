import { describe, it, expect, vi, beforeEach } from 'vitest';
import { taskManager } from './taskManager';
import { pluginManager } from '../plugins/PluginManager';
import { assetService } from '../services/assetService';
import { projectService } from '../services/projectService';

describe('TaskManager - AD & Subtitle Integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('aguarda tarefa de legenda em andamento do mesmo projeto antes de executar audio_description.generate_script e repassa a legenda gerada', async () => {
    const project = projectService.createProject('Projeto Integrado AD + CC');
    const videoAsset = assetService.createAsset(
      project.id,
      'video',
      'video.mp4',
      { url: '/uploads/video.mp4' },
      { type: 'user', id: 'u1' }
    );
    projectService.addAssetToProject(project.id, videoAsset.id);

    const executionOrder: string[] = [];
    let adReceivedAssets: any[] = [];

    vi.spyOn(pluginManager, 'executeCapability').mockImplementation(
      async (capability, inputAssets) => {
        executionOrder.push(`start:${capability}`);
        if (capability === 'subtitle.generate_cc') {
          await new Promise((r) => setTimeout(r, 80));
          executionOrder.push(`end:${capability}`);
          return {
          pluginId: 'whisper-asr',
            result: {
              success: true,
              executionTimeMs: 80,
              logs: ['Legenda gerada'],
              producedAssets: [
                {
                  type: 'subtitle',
                  title: 'Legendas CC',
                  data: {
                    subtitles: [{ id: 's1', begin: 0, end: 2, text: 'Olá mundo' }],
                  },
                },
              ],
            },
          };
        }

        if (capability === 'audio_description.generate_script') {
          adReceivedAssets = [...inputAssets];
          executionOrder.push(`end:${capability}`);
          return {
            pluginId: 'ai-audio-description',
            result: {
              success: true,
              executionTimeMs: 20,
              logs: ['AD gerada'],
              producedAssets: [
                {
                  type: 'audio_description_script',
                  title: 'Roteiro AD',
                  data: {
                    language: 'pt-BR',
                    items: [{ id: 'ad1', begin: 2.5, end: 5.0, text: 'Simba corre.', type: 'narration' }],
                  },
                },
              ],
            },
          };
        }

        throw new Error(`Unexpected capability: ${capability}`);
      }
    );

    // Dispara as duas tarefas simultaneamente (como faz o AIProcessingModal ao criar o projeto)
    const ccTask = taskManager.createTask(project.id, 'subtitle.generate_cc', [], 'whisper-asr', {});
    const adTask = taskManager.createTask(
      project.id,
      'audio_description.generate_script',
      [],
      'ai-audio-description',
      {}
    );

    // Aguarda ambas concluírem
    const waitForCompletion = async (taskId: string) => {
      for (let i = 0; i < 50; i++) {
        const t = taskManager.getTask(taskId);
        if (t && (t.status === 'completed' || t.status === 'failed' || t.status === 'cancelled')) {
          return t;
        }
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error(`Timeout waiting for task ${taskId}`);
    };

    const [finalCc, finalAd] = await Promise.all([
      waitForCompletion(ccTask.id),
      waitForCompletion(adTask.id),
    ]);

    expect(finalCc.status).toBe('completed');
    expect(finalAd.status).toBe('completed');

    // AD só deve iniciar a execução do plugin após o término da tarefa de legenda
    expect(executionOrder).toEqual([
      'start:subtitle.generate_cc',
      'end:subtitle.generate_cc',
      'start:audio_description.generate_script',
      'end:audio_description.generate_script',
    ]);

    // AD deve ter recebido automaticamente o asset de legenda recém-gerado pela tarefa CC
    expect(adReceivedAssets.some((a) => a.type === 'subtitle')).toBe(true);
  });
});

describe('TaskManager - dependências entre tarefas', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const waitForTask = async (taskId: string) => {
    for (let i = 0; i < 100; i++) {
      const t = taskManager.getTask(taskId);
      if (t && (t.status === 'completed' || t.status === 'failed' || t.status === 'cancelled')) {
        return t;
      }
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`Timeout waiting for task ${taskId}`);
  };

  const emptyResult = (pluginId: string) => ({
    pluginId,
    result: { success: true, executionTimeMs: 1, logs: [], producedAssets: [] },
  });

  it('aguarda a legenda terminar antes de executar o roteiro', async () => {
    const project = projectService.createProject('Fluxo guiado');
    const order: string[] = [];

    vi.spyOn(pluginManager, 'executeCapability').mockImplementation(async (capability) => {
      order.push(`start:${capability}`);
      await new Promise((r) => setTimeout(r, 30));
      order.push(`end:${capability}`);
      return emptyResult('p');
    });

    const cc = taskManager.createTask(project.id, 'subtitle.generate_cc', [], 'p', {});
    const ad = taskManager.createTask(project.id, 'audio_description.generate_script', [], 'p', {}, [cc.id]);

    await new Promise((r) => setTimeout(r, 10));
    expect(taskManager.getTask(cc.id)?.status).toBe('processing');
    expect(taskManager.getTask(ad.id)?.status).toBe('pending');
    expect(taskManager.getTask(ad.id)?.statusMessage).toBe('Aguardando Legendas terminar...');

    await waitForTask(ad.id);

    expect(order).toEqual([
      'start:subtitle.generate_cc',
      'end:subtitle.generate_cc',
      'start:audio_description.generate_script',
      'end:audio_description.generate_script',
    ]);
  });

  it('continua e registra um aviso quando uma dependência falha', async () => {
    const project = projectService.createProject('Dependência com falha');

    vi.spyOn(pluginManager, 'executeCapability').mockImplementation(async (capability) => {
      if (capability === 'subtitle.generate_cc') throw new Error('falha na transcrição');
      return emptyResult('p');
    });

    const cc = taskManager.createTask(project.id, 'subtitle.generate_cc', [], 'p', {});
    const ad = taskManager.createTask(project.id, 'audio_description.generate_script', [], 'p', {}, [cc.id]);

    const finalAd = await waitForTask(ad.id);

    expect(taskManager.getTask(cc.id)?.status).toBe('failed');
    expect(finalAd.status).toBe('completed');
    expect(finalAd.logs.some((l) => l.includes('AVISO') && l.includes('Legendas'))).toBe(true);
  });

  it('não executa a tarefa cancelada enquanto aguardava a dependência', async () => {
    const project = projectService.createProject('Cancelamento na fila');
    const executeSpy = vi.spyOn(pluginManager, 'executeCapability').mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 60));
      return emptyResult('p');
    });

    const cc = taskManager.createTask(project.id, 'subtitle.generate_cc', [], 'p', {});
    const ad = taskManager.createTask(project.id, 'audio_description.generate_script', [], 'p', {}, [cc.id]);

    await new Promise((r) => setTimeout(r, 10));
    expect(taskManager.cancelTask(ad.id)).toBe(true);

    await waitForTask(cc.id);
    await new Promise((r) => setTimeout(r, 150));

    expect(taskManager.getTask(ad.id)?.status).toBe('cancelled');
    expect(executeSpy).toHaveBeenCalledTimes(1);
  });
});
