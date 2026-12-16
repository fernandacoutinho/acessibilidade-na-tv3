/**
 * Chatterbox-Multilingual TTS Plugin (Backend Node.js + Python local)
 *
 * Sintetiza as locuções de audiodescrição com o modelo aberto Chatterbox-Multilingual (Resemble AI),
 * rodando localmente (GPU quando couber, senão CPU). O modelo é carregado para cada tarefa
 * e liberado ao fim para reduzir o uso de memória.
 * Roda em um venv próprio (.venv-chatterbox) porque fixa versões de torch/transformers
 * incompatíveis com o .venv principal — veja `npm run setup:chatterbox`.
 */

import type { PluginContract, PluginMetadata, PluginExecutionResult } from '../../backend/plugins/PluginContract';
import type { Asset } from '../../backend/models/Asset';
import { localStorageManager } from '../../backend/storage/localStorage';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  selectItemsForSynthesis,
  cleanNarrationText,
  markItemSynthesized,
  buildSynthesisResult,
  resolvePythonExecutable,
  SYNTHESIS_FAILURE_PREFIX,
} from '../tts-shared/synthesisScript';
import { runOneShotWorker, type WorkerEvent, type SynthesisRequest } from './workerProcess';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const VOICE_LABEL = 'Chatterbox Multilingual';
const WORKER_SCRIPT = path.join(__dirname, 'chatterbox_worker.py');
export const CHATTERBOX_SETUP_HINT =
  'Ambiente do Chatterbox não encontrado. Rode `npm run setup:chatterbox` (cria .venv-chatterbox) ou defina CHATTERBOX_PYTHON.';

export class ChatterboxTTSPlugin implements PluginContract {
  public readonly metadata: PluginMetadata = {
    id: 'chatterbox-tts',
    name: 'Chatterbox',
    version: '1.0.0',
    description:
      'Gera áudio de audiodescrição localmente com suporte a pt-BR. O primeiro uso baixa o modelo (~3 GB).',
    capabilities: ['audio_description.generate_audio'],
    options: [
      {
        id: 'device',
        label: 'Dispositivo',
        type: 'select',
        defaultValue: 'auto',
        choices: [
          { value: 'auto', label: 'Automático (GPU se couber, senão CPU)' },
          { value: 'cuda', label: 'GPU (CUDA)' },
          { value: 'cpu', label: 'CPU' },
        ],
      },
      { id: 'exaggeration', label: 'Expressividade (0.25–2)', type: 'number', defaultValue: 0.5 },
      { id: 'cfgWeight', label: 'CFG / ritmo (0–1)', type: 'number', defaultValue: 0.5 },
    ],
  };

  public async execute(
    capability: string,
    inputAssets: Asset[],
    options: Record<string, any> = {},
    onProgress?: (percent: number, message: string) => void
  ): Promise<PluginExecutionResult> {
    const startTime = Date.now();
    const selection = selectItemsForSynthesis(inputAssets, options.targetItemId);
    const { allItems, itemsToProcess } = selection;
    const logs: string[] = [`[Chatterbox] Sintese de ${itemsToProcess.length} bloco(s) de audiodescricao.`];

    const pythonExe = resolvePythonExecutable('CHATTERBOX_PYTHON', '.venv-chatterbox');
    if (!pythonExe) {
      logs.push(`[ERRO] ${CHATTERBOX_SETUP_HINT}`);
      return { success: false, executionTimeMs: Date.now() - startTime, logs, producedAssets: [], error: CHATTERBOX_SETUP_HINT };
    }

    const outputsDir = localStorageManager.getOutputsDir();
    if (!fs.existsSync(outputsDir)) fs.mkdirSync(outputsDir, { recursive: true });

    const stamp = Date.now();
    const jobs = itemsToProcess.map((item) => {
      const audioFileName = `ad_${item.id}_${stamp}.mp3`;
      return {
        id: item.id,
        text: cleanNarrationText(item.text),
        output: path.join(outputsDir, audioFileName),
        audioFileName,
        window: Math.max(0, item.end - item.begin),
      };
    });
    const device = options.device || process.env.CHATTERBOX_DEVICE || 'auto';
    const request: SynthesisRequest = {
      jobs: jobs.map(({ id, text, output, window }) => ({ id, text, output, window })),
      language: options.language || 'pt',
      exaggeration: Number(options.exaggeration ?? 0.5),
      cfg_weight: Number(options.cfgWeight ?? 0.5),
    };

    let done = 0;
    onProgress?.(5, 'Carregando o modelo Chatterbox-Multilingual...');
    const onEvent = (evt: WorkerEvent) => {
      if (evt.event === 'loaded') {
        logs.push(`Modelo carregado em ${String(evt.device).toUpperCase()}.`);
        onProgress?.(10, `Modelo pronto (${evt.device}). Sintetizando...`);
      } else if (evt.event === 'log') {
        logs.push(String(evt.message));
      } else if (evt.event === 'item') {
        done++;
        const job = jobs.find((j) => j.id === evt.id);
        const item = itemsToProcess.find((it) => it.id === evt.id);
        if (job && item && evt.success && fs.existsSync(job.output) && fs.statSync(job.output).size > 0) {
          markItemSynthesized(allItems, item, job.audioFileName, evt.duration, VOICE_LABEL);
          const sped = evt.tempo > 1.001 ? ` (acelerado ${evt.tempo}x para caber em ${job.window.toFixed(1)}s)` : '';
          logs.push(`Item "${evt.id}" sintetizado: ${job.audioFileName} (${evt.duration}s)${sped}`);
        } else {
          logs.push(`${SYNTHESIS_FAILURE_PREFIX} do item "${evt.id}": ${evt.error || 'Arquivo de audio vazio ou invalido'}`);
        }
        const percent = Math.min(95, Math.round(10 + (done / jobs.length) * 85));
        onProgress?.(percent, `Sintetizando locucao ${done}/${jobs.length}...`);
      }
    };

    const outcome = await this.runOneShot(pythonExe, device, request, options, onEvent, outputsDir);
    if (!outcome.success) {
      const error = outcome.error || 'Falha no worker do Chatterbox.';
      logs.push(`[ERRO] ${error}`);
      return { success: false, executionTimeMs: Date.now() - startTime, logs, producedAssets: [], error };
    }

    const result = buildSynthesisResult(selection, logs, startTime, { voice: VOICE_LABEL, ttsProvider: this.metadata.id });
    if (result.success) onProgress?.(100, 'Sintese de audiodescricao concluida com sucesso!');
    return result;
  }

  /** Lote via arquivo de jobs: o processo carrega o modelo, sintetiza e encerra liberando a GPU. */
  private async runOneShot(
    pythonExe: string,
    device: string,
    request: SynthesisRequest,
    options: Record<string, any>,
    onEvent: (evt: WorkerEvent) => void,
    outputsDir: string
  ) {
    const jobsPath = path.join(outputsDir, `chatterbox_jobs_${Date.now()}.json`);
    fs.writeFileSync(jobsPath, JSON.stringify(request.jobs), 'utf-8');
    const args = [
      WORKER_SCRIPT,
      '--jobs', jobsPath,
      '--language', request.language,
      '--device', device,
      '--exaggeration', String(request.exaggeration),
      '--cfg-weight', String(request.cfg_weight),
    ];
    try {
      const outcome = await runOneShotWorker(pythonExe, args, options, onEvent);
      return outcome.success ? outcome : { ...outcome, error: `${outcome.error} ${CHATTERBOX_SETUP_HINT}`.trim() };
    } finally {
      fs.rmSync(jobsPath, { force: true });
    }
  }
}
