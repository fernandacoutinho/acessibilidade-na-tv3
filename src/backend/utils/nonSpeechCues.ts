/** Identifica trechos sem fala para que a audiodescrição possa ocupar essas pausas. */

interface SubtitleSegment {
  text?: string;
  cueType?: string;
  type?: string;
}

interface SubtitleSpan {
  text?: string;
  word?: string;
}

const NON_SPEECH_TYPES = new Set(['sound', 'music']);
const SOUND_TAG = /\[[^\]]*\]/g;
const MUSIC_NOTES = /[♪♫]/g;

/** Texto sem tags de som, notas musicais e pontuação solta — só o que é de fato falado. */
export function spokenText(text: string): string {
  return text.replace(SOUND_TAG, ' ').replace(MUSIC_NOTES, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** A partir de quantas palavras uma repetição vira vocalização/alucinação, e quantas distintas tolera. */
const REPETITION_MIN_WORDS = 6;
const REPETITION_MAX_DISTINCT = 2;

/**
 * Uma ou duas palavras repetidas muitas vezes ("Ah, ah, ah, ah…", "la la la…"): vocalização ou
 * alucinação típica do Whisper sobre música/explosões — pode cobrir dezenas de segundos sem fala real.
 */
export function isRepetitiveVocalization(text: string): boolean {
  const words = spokenText(text).toLowerCase().split(/\s+/).filter(Boolean);
  return words.length >= REPETITION_MIN_WORDS && new Set(words).size <= REPETITION_MAX_DISTINCT;
}

/**
 * Cue sem fala: marcado como som/música, com texto composto só de tags de som e notas,
 * ou só com uma vocalização repetida.
 */
export function isNonSpeechCue(segment: Pick<SubtitleSegment, 'text' | 'cueType' | 'type'>): boolean {
  if (NON_SPEECH_TYPES.has(String(segment.cueType ?? '')) || NON_SPEECH_TYPES.has(String(segment.type ?? ''))) {
    return true;
  }
  const text = segment.text ?? '';
  return spokenText(text) === '' || isRepetitiveVocalization(text);
}

/**
 * Palavras faladas de um segmento: descarta os tokens de tags de som, inclusive as que
 * foram quebradas em vários spans ("[canto", "de", "pássaros]").
 */
export function spokenWords<T extends Pick<SubtitleSpan, 'text' | 'word'>>(words: T[]): T[] {
  const spoken: T[] = [];
  let insideTag = false;
  for (const w of words) {
    let token = (w.text ?? w.word ?? '').trim();
    if (insideTag) {
      const close = token.indexOf(']');
      if (close === -1) continue;
      insideTag = false;
      token = token.slice(close + 1); // o que vem depois do "]" ainda pode ser fala
    }
    const open = token.lastIndexOf('[');
    if (open > token.lastIndexOf(']')) insideTag = true; // tag que continua nos próximos spans
    const visible = insideTag ? token.slice(0, open) : token;
    if (spokenText(visible)) spoken.push(w);
  }
  return spoken;
}
