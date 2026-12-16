// @vitest-environment node
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { runOneShotWorker, type WorkerEvent } from './workerProcess';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chatterbox-worker-test-'));
const stubPath = path.join(tempDir, 'worker.cjs');
fs.writeFileSync(
  stubPath,
  `
const fs = require('fs');
const emit = (event) => process.stdout.write(JSON.stringify(event) + '\\n');
const arg = (name) => process.argv[process.argv.indexOf(name) + 1];
const jobs = JSON.parse(fs.readFileSync(arg('--jobs'), 'utf8'));
const device = arg('--device');
emit({ event: 'loading' });
setTimeout(() => {
  emit({ event: 'loaded', device });
  for (const job of jobs) {
    if (job.text === 'crash') {
      console.error('worker failed');
      process.exit(3);
    }
    if (job.text === 'slow') return;
    emit({ event: 'item', id: job.id, success: true, duration: 1.2, tempo: 1 });
  }
  emit({ event: 'done' });
}, Number(process.env.STUB_LOAD_DELAY_MS || 0));
`,
);

const writeJobs = (text: string) => {
  const jobsPath = path.join(tempDir, `jobs-${Date.now()}-${Math.random()}.json`);
  fs.writeFileSync(jobsPath, JSON.stringify([{ id: 'a', text, output: 'x.mp3', window: 2 }]));
  return jobsPath;
};

const runWorker = (jobsPath: string, options: Record<string, any> = {}, onEvent: (event: WorkerEvent) => void = () => {}) =>
  runOneShotWorker(process.execPath, [stubPath, '--jobs', jobsPath, '--device', 'cpu'], options, onEvent);

afterEach(() => {
  delete process.env.STUB_LOAD_DELAY_MS;
});

afterAll(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('runOneShotWorker', () => {
  it('emits synthesis events and completes a batch', async () => {
    const jobsPath = writeJobs('Olá');
    const events: WorkerEvent[] = [];

    expect(await runWorker(jobsPath, {}, (event) => events.push(event))).toEqual({ success: true });
    expect(events.map((event) => event.event)).toEqual(['loading', 'loaded', 'item', 'done']);
    fs.rmSync(jobsPath, { force: true });
  });

  it('returns the worker error when synthesis fails', async () => {
    const jobsPath = writeJobs('crash');
    const result = await runWorker(jobsPath);

    expect(result).toEqual({ success: false, error: 'worker failed' });
    fs.rmSync(jobsPath, { force: true });
  });

  it('terminates the worker when the task is cancelled', async () => {
    const jobsPath = writeJobs('slow');
    const controller = new AbortController();
    let markLoaded: () => void;
    const loaded = new Promise<void>((resolve) => (markLoaded = resolve));
    const pending = runWorker(jobsPath, { signal: controller.signal }, (event) => {
        if (event.event === 'loaded') {
          controller.abort();
          markLoaded();
        }
      });

    await loaded;
    expect(await pending).toEqual({ success: false, error: 'Tarefa cancelada pelo usuário.' });
    fs.rmSync(jobsPath, { force: true });
  });
});
