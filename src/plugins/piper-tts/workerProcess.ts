
/** Executa o worker Python e encerra o processo ao concluir cada lote. */

import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import type { Readable } from 'stream';

export interface WorkerEvent {
  event: 'loading' | 'loaded' | 'log' | 'item' | 'done' | 'fatal';
  [key: string]: any;
}

export interface WorkerOutcome {
  success: boolean;
  error?: string;
}

export interface SynthesisRequest {
  jobs: Array<{ id: string; text: string; output: string; window: number }>;
}

export const STALL_TIMEOUT_MS = 15 * 60_000;

function readJsonLines(
  stream: Readable,
  onEvent: (event: WorkerEvent) => void,
  onActivity: () => void
): void {
  let buffer = '';

  stream.on('data', (chunk) => {
    onActivity();
    buffer += chunk.toString();

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.trim().startsWith('{')) continue;

      try {
        onEvent(JSON.parse(line) as WorkerEvent);
      } catch {
        // stdout pode conter mensagens de bibliotecas que não são JSON.
      }
    }
  });
}

function killTree(child: ChildProcessWithoutNullStreams): void {
  if (child.exitCode !== null) return;

  if (process.platform === 'win32' && child.pid) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F']);
  } else {
    child.kill('SIGKILL');
  }
}

function workerEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PYTHONIOENCODING: 'utf-8',
  };
}

export function runOneShotWorker(
  pythonExe: string,
  args: string[],
  options: Record<string, any>,
  onEvent: (event: WorkerEvent) => void
): Promise<WorkerOutcome> {
  if (options.signal?.aborted) {
    return Promise.resolve({
      success: false,
      error: 'Tarefa cancelada pelo usuário.',
    });
  }

  return new Promise((resolve) => {
    const child = spawn(pythonExe, args, { env: workerEnv() });
    options.onRegisterChildProcess?.(child);

    let stderrTail = '';
    let fatal: string | undefined;
    let timedOut = false;
    let settled = false;
    let stallTimer: NodeJS.Timeout;

    const settle = (outcome: WorkerOutcome) => {
      if (settled) return;

      settled = true;
      clearTimeout(stallTimer);
      options.signal?.removeEventListener?.('abort', abort);
      resolve(outcome);
    };

    const abort = () => killTree(child);

    const touch = () => {
      clearTimeout(stallTimer);

      stallTimer = setTimeout(() => {
        timedOut = true;
        killTree(child);
      }, STALL_TIMEOUT_MS);
    };

    touch();
    options.signal?.addEventListener?.('abort', abort, { once: true });

    readJsonLines(
      child.stdout,
      (event) => {
        if (event.event === 'fatal') {
          fatal = String(event.error);
        }

        onEvent(event);
      },
      touch
    );

    child.stderr.on('data', (chunk) => {
      touch();
      stderrTail = (stderrTail + chunk.toString()).slice(-2000);
    });

    child.on('close', (code) => {
      if (options.signal?.aborted) {
        settle({
          success: false,
          error: 'Tarefa cancelada pelo usuário.',
        });
      } else if (timedOut) {
        settle({
          success: false,
          error: `Worker do Piper sem resposta por ${STALL_TIMEOUT_MS / 60_000} min.`,
        });
      } else if (code === 0) {
        settle({ success: true });
      } else {
        settle({
          success: false,
          error:
            fatal ||
            stderrTail.trim() ||
            `Worker do Piper terminou com código ${code}.`,
        });
      }
    });

    child.on('error', (error) => {
      settle({ success: false, error: error.message });
    });
  });
}
