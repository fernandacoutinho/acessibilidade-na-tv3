import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AsyncTask } from '../models/Task';
import { applyWhisperPartialUpdate, parseWhisperPartialUpdate } from './whisperProgress';

function createTask(): AsyncTask {
  return {
    id: 'task-test',
    projectId: 'project-test',
    capability: 'subtitle.generate_cc',
    pluginId: 'whisper-asr',
    status: 'processing',
    progressPercent: 0,
    statusMessage: '',
    inputAssetIds: [],
    producedAssetIds: [],
    logs: [],
    createdAt: new Date().toISOString(),
  };
}

describe('Whisper progressive subtitle updates', () => {
  it('parses the existing Whisper progress lines without changing their format', () => {
    assert.deepEqual(
      parseWhisperPartialUpdate(
        '[42%] [Whisper] [312.73s -> 320.42s / 700.1s] É galinha, Júpiter.'
      ),
      {
        type: 'segment',
        begin: 312.73,
        end: 320.42,
        text: 'É galinha, Júpiter.',
      }
    );
    assert.equal(
      parseWhisperPartialUpdate('[Whisper] [322.67s -> 325.61s / 700.1s] Ela ainda deve estar aprendendo a voar, né, Luna?')
        ?.type,
      'segment'
    );
    assert.deepEqual(
      parseWhisperPartialUpdate('[Whisper] Trecho repetitivo refeito (322s -> 326.5s): 1 segmento(s).'),
      { type: 'invalidate', begin: 322, end: 326.5 }
    );
    assert.equal(parseWhisperPartialUpdate('[Whisper] progresso não estruturado'), undefined);
  });

  it('deduplicates segments and rolls back segments invalidated by Whisper reprocessing', () => {
    const task = createTask();
    const first = { type: 'segment' as const, begin: 10, end: 12, text: 'Olá.' };
    const later = { type: 'segment' as const, begin: 60, end: 70, text: 'Até logo.' };

    applyWhisperPartialUpdate(task, first);
    applyWhisperPartialUpdate(task, first);
    applyWhisperPartialUpdate(task, later);

    assert.equal(task.partialSubtitleOutput?.version, 2);
    assert.equal(task.partialSubtitleOutput?.segments.length, 2);
    assert.equal(task.partialSubtitleOutput?.processedUntilSeconds, 70);

    applyWhisperPartialUpdate(task, { type: 'invalidate', begin: 59, end: 71 });

    assert.deepEqual(
      task.partialSubtitleOutput?.segments.map(({ begin, end, text }) => ({ begin, end, text })),
      [{ begin: 10, end: 12, text: 'Olá.' }]
    );
    assert.equal(task.partialSubtitleOutput?.processedUntilSeconds, 12);
    assert.deepEqual(task.partialSubtitleOutput?.updates.at(-1), {
      version: 3,
      type: 'invalidate',
      begin: 59,
      end: 71,
    });
  });
});
