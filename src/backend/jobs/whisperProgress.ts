import type { AsyncTask } from '../models/Task';

export type WhisperPartialUpdate =
  | { type: 'segment'; begin: number; end: number; text: string }
  | { type: 'invalidate'; begin: number; end: number };

export function parseWhisperPartialUpdate(line: string): WhisperPartialUpdate | undefined {
  const segmentMatch = line.match(
    /^(?:\[\d+%\]\s*)?\[Whisper\]\s*\[(\d+(?:\.\d+)?)s\s*->\s*(\d+(?:\.\d+)?)s\s*\/\s*\d+(?:\.\d+)?s\]\s*(.+)$/
  );
  if (segmentMatch) {
    const begin = Number(segmentMatch[1]);
    const end = Number(segmentMatch[2]);
    const text = segmentMatch[3].trim();
    if (Number.isFinite(begin) && Number.isFinite(end) && end > begin && text) {
      return { type: 'segment', begin, end, text };
    }
    return undefined;
  }

  const invalidationMatch = line.match(
    /^\[Whisper\]\s+Trecho repetitivo refeito\s+\((\d+(?:\.\d+)?)s\s*->\s*(\d+(?:\.\d+)?)s\):/
  );
  if (!invalidationMatch) return undefined;

  const begin = Number(invalidationMatch[1]);
  const end = Number(invalidationMatch[2]);
  if (!Number.isFinite(begin) || !Number.isFinite(end) || end <= begin) return undefined;

  return { type: 'invalidate', begin, end };
}

export function applyWhisperPartialUpdate(task: AsyncTask, update: WhisperPartialUpdate): void {
  const output = task.partialSubtitleOutput ?? {
    version: 0,
    processedUntilSeconds: 0,
    segments: [],
    updates: [],
    updatedAt: new Date().toISOString(),
  };
  task.partialSubtitleOutput = output;

  if (update.type === 'segment') {
    if (
      output.segments.some(
        (segment) =>
          segment.begin === update.begin &&
          segment.end === update.end &&
          segment.text === update.text
      )
    ) {
      return;
    }

    const version = output.version + 1;
    const segment = {
      id: `${task.id}-partial-${version}`,
      begin: update.begin,
      end: update.end,
      text: update.text,
    };
    output.segments.push(segment);
    output.segments.sort((left, right) => left.begin - right.begin || left.end - right.end);
    output.version = version;
    output.updates.push({ version, type: 'segment', segment });
  } else {
    const remaining = output.segments.filter(
      (segment) => segment.end <= update.begin || segment.begin >= update.end
    );
    if (remaining.length === output.segments.length) return;

    const version = output.version + 1;
    output.segments = remaining;
    output.version = version;
    output.updates.push({
      version,
      type: 'invalidate',
      begin: update.begin,
      end: update.end,
    });
  }

  output.processedUntilSeconds = output.segments.reduce(
    (latestEnd, segment) => Math.max(latestEnd, segment.end),
    0
  );
  output.updatedAt = new Date().toISOString();
}
