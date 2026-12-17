/** Transcreve vídeos localmente com faster-whisper e gera legendas convencionais. */

import type { PluginContract, PluginMetadata, PluginExecutionResult } from '../../backend/plugins/PluginContract';
import type { Asset } from '../../backend/models/Asset';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { localStorageManager } from '../../backend/storage/localStorage';
import { parseAssContent, convertAssToTTMLDoc } from '../../backend/utils/assParser';
import { parseWhisperPartialUpdate } from '../../backend/jobs/whisperProgress';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REPO_PYTHON_DIR = path.join(__dirname, 'python');
const REPO_SCRIPT_PATH = path.join(REPO_PYTHON_DIR, 'transcribe.py');

interface TranscriptionBundle {
  success: boolean;
  ass: string;
}

export class WhisperAsrPlugin implements PluginContract {
  public readonly metadata: PluginMetadata = {
    id: 'whisper-asr',
    name: 'Legendas convencionais (Whisper local)',
    version: '1.0.0',
    description: 'Gera legendas convencionais localmente com faster-whisper.',
    capabilities: ['subtitle.generate_cc', 'subtitle.generate'],
    options: [
      {
        id: 'modelSize',
        label: 'Modelo Whisper',
        type: 'select',
        defaultValue: 'small',
        description: 'Modelos menores são mais rápidos; modelos maiores podem transcrever melhor.',
        choices: [
          { value: 'small', label: 'Small (recomendado)' },
          { value: 'medium', label: 'Medium (mais preciso, mais lento)' },
          { value: 'base', label: 'Base (mais leve)' },
          { value: 'tiny', label: 'Tiny (mais rápido)' },
        ],
      },
    ],
  };

  public async execute(
    capability: string,
    inputAssets: Asset[],
    options: Record<string, any> = {},
    onProgress?: (percent: number, message: string) => void
  ): Promise<PluginExecutionResult> {
    const startTime = Date.now();
    const logs: string[] = [
      `[Whisper] Iniciando processamento da capacidade '${capability}'...`,
    ];

    onProgress?.(10, 'Localizando ativo de vídeo para transcrição ASR...');

    const videoAsset = inputAssets.find((a) => a.type === 'video');
    const targetProjectId = options.projectId || (videoAsset?.projectId as string);
    const videoPath = localStorageManager.resolveVideoFilePath(videoAsset, targetProjectId);

    if (!videoPath || !fs.existsSync(videoPath)) {
      const projLabel = options.projectName ? ` no projeto '${options.projectName}'` : '';
      const errorMsg = `Nenhum arquivo de vídeo/áudio foi encontrado${projLabel}. Faça o upload de uma mídia neste projeto antes de executar a geração ASR.`;
      logs.push(`[ERRO] ${errorMsg}`);
      return {
        success: false,
        executionTimeMs: Date.now() - startTime,
        logs,
        producedAssets: [],
        error: errorMsg,
      };
    }

    logs.push(`Mídia alvo: ${videoPath}`);
    onProgress?.(30, 'Executando transcrição local Whisper em português (pt-BR)...');

    const pythonExec = this.resolvePythonExecutable();
    const scriptPath = REPO_SCRIPT_PATH;
    const workingDir = REPO_PYTHON_DIR;

    if (!fs.existsSync(scriptPath)) {
      const errorMsg = `Script Python não encontrado em ${scriptPath}.`;
      logs.push(`[ERRO] ${errorMsg}`);
      throw new Error(errorMsg);
    }

    const modelSize = options.modelSize || options.model || 'small';
    logs.push(`Executando runner Python: ${pythonExec} ${scriptPath} "${videoPath}" ${modelSize}`);

    let pythonStdout = '';
    try {
      pythonStdout = await new Promise<string>((resolve, reject) => {
        const args = [scriptPath, videoPath, modelSize];
        const child = spawn(pythonExec, args, {
          cwd: workingDir,
          env: {
            ...process.env,
            PYTHONIOENCODING: 'utf-8',
            PYTHONUTF8: '1',
          },
        });
        options.onRegisterChildProcess?.(child);

        let outData = '';
        let errData = '';
        let stderrBuffer = '';

        const handleStderrLine = (rawLine: string) => {
          const line = rawLine.trim();
          if (!line) return;
          logs.push(line);

          const partialUpdate = parseWhisperPartialUpdate(line);
          if (partialUpdate && typeof options.onPartialUpdate === 'function') {
            options.onPartialUpdate(partialUpdate);
          }

          const matchPercent = line.match(/^\[(\d+)%\]\s*(.*)$/);
          if (matchPercent) {
            const pct = parseInt(matchPercent[1], 10);
            const msg = matchPercent[2];
            onProgress?.(pct, msg);
          }
        };

        child.stdout.on('data', (chunk: Buffer | string) => {
          outData += chunk.toString();
        });

        child.stderr.on('data', (chunk: Buffer | string) => {
          const str = chunk.toString();
          errData += str;
          const lines = `${stderrBuffer}${str}`.split(/\r?\n/);
          stderrBuffer = lines.pop() || '';
          lines.forEach(handleStderrLine);
        });

        child.on('error', (err: Error) => {
          logs.push(`[ERRO Processo] ${err.message}`);
          reject(err);
        });

        child.on('close', (code: number | null) => {
          handleStderrLine(stderrBuffer);
          if (code === 0) {
            resolve(outData);
          } else {
            if (options.signal?.aborted) {
              reject(new Error('Processamento cancelado pelo usuário.'));
            } else {
              reject(new Error(`Falha no script Python (código ${code}):\n${errData}`));
            }
          }
        });
      });
    } catch (err: any) {
      if (options.signal?.aborted) {
        throw new Error('Processamento cancelado pelo usuário.');
      }
      logs.push(`[ERRO Processamento ASR] ${err.message}`);
      throw err;
    }

    onProgress?.(80, 'Processando retorno ASS / TTML e formatando ativos...');

    let parsedBundle: TranscriptionBundle;
    try {
      parsedBundle = JSON.parse(pythonStdout);
    } catch (error) {
      throw new Error(`Resposta inválida do transcritor Whisper: ${String(error)}`);
    }
    if (parsedBundle.success !== true || typeof parsedBundle.ass !== 'string') {
      throw new Error('Resposta inválida do transcritor Whisper: não contém legendas ASS.');
    }

    const assRaw = parsedBundle.ass;
    const ttmlDoc = convertAssToTTMLDoc(parseAssContent(assRaw));

    const subCount = ttmlDoc?.subtitles?.length || 0;
    logs.push(`Transcrição Whisper concluída com sucesso. ${subCount} legendas geradas.`);
    onProgress?.(100, 'Legendas geradas com sucesso!');

    return {
      success: true,
      executionTimeMs: Date.now() - startTime,
      logs,
      producedAssets: [
        {
          type: 'subtitle',
          title: `Legendas Whisper (${subCount} falas)`,
          parentAssetIds: inputAssets.map((a) => a.id),
          data: ttmlDoc,
          metadata: {
            generatedBy: 'whisper-asr',
            provider: 'faster-whisper',
            subtitleCount: subCount,
            assRaw,
          },
        },
      ],
    };
  }

  private resolvePythonExecutable(): string {
    const rootDir = path.resolve(__dirname, '../../../');
    const venvPythonWin = path.join(rootDir, '.venv', 'Scripts', 'python.exe');
    const venvPythonUnix = path.join(rootDir, '.venv', 'bin', 'python');

    if (fs.existsSync(venvPythonWin)) return venvPythonWin;
    if (fs.existsSync(venvPythonUnix)) return venvPythonUnix;

    return process.platform === 'win32' ? 'python' : 'python3';
  }

}
