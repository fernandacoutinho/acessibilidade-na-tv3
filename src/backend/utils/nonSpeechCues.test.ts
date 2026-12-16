import { describe, it, expect } from 'vitest';
import { isNonSpeechCue, spokenText, spokenWords } from './nonSpeechCues';

describe('nonSpeechCues', () => {
  it('reconhece cues só de sons ambientes e música', () => {
    expect(isNonSpeechCue({ text: '[passos]' })).toBe(true);
    expect(isNonSpeechCue({ text: '[canto de pássaros] [vento]' })).toBe(true);
    expect(isNonSpeechCue({ text: '♪ ♪' })).toBe(true);
    expect(isNonSpeechCue({ text: 'Lá vem ela', cueType: 'sound' })).toBe(true);
    expect(isNonSpeechCue({ text: 'tema', type: 'music' })).toBe(true);
  });

  it('mantém como fala o que tem texto falado, mesmo com tag mesclada', () => {
    expect(isNonSpeechCue({ text: '[passos] Olá, tudo bem?' })).toBe(false);
    expect(isNonSpeechCue({ text: '(risos)' })).toBe(false);
    expect(spokenText('[porta batendo] Quem é? ♪')).toBe('Quem é');
  });

  it('trata vocalização repetida (alucinação do Whisper) como não-fala', () => {
    const ahs = Array(40).fill('Ah').join(', ');
    expect(isNonSpeechCue({ text: `[música de fundo] [explosão] ${ahs}` })).toBe(true);
    expect(isNonSpeechCue({ text: 'la la la la la la la' })).toBe(true);
    expect(isNonSpeechCue({ text: 'oh não oh não oh não' })).toBe(true);
  });

  it('não confunde repetição curta ou fala variada com vocalização', () => {
    expect(isNonSpeechCue({ text: 'Não, não, não!' })).toBe(false);
    expect(isNonSpeechCue({ text: 'Ah!' })).toBe(false);
    expect(isNonSpeechCue({ text: 'corre corre corre que ele vem atrás de nós' })).toBe(false);
  });

  it('descarta tokens de tags quebradas em vários spans', () => {
    const words = ['[canto', 'de', 'pássaros]', 'Bom', 'dia', '[vento]', 'Ana.'].map((text) => ({ text }));
    expect(spokenWords(words).map((w) => w.text)).toEqual(['Bom', 'dia', 'Ana.']);
  });
});
