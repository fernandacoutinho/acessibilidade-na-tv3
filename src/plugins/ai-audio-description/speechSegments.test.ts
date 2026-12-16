import { describe, it, expect } from 'vitest';
import { speechSegmentsFromSubtitle } from './index';

const subtitle = (subtitles: any[]) => [{ id: 's', type: 'subtitle', data: { subtitles } }] as any;

describe('speechSegmentsFromSubtitle', () => {
  it('envia ao gerador só as falas; sons ambientes viram pausa', () => {
    const result = speechSegmentsFromSubtitle(
      subtitle([
        { begin: 1, end: 3, text: 'Oi, tudo bem?' },
        { begin: 3, end: 8, text: '[passos]' },
        { begin: 8, end: 9, text: '[porta batendo] Quem é?' },
        { begin: 10, end: 12, text: '♪' },
      ])
    );
    expect(result).toEqual([
      { begin: 1, end: 3, text: 'Oi, tudo bem?' },
      { begin: 8, end: 9, text: '[porta batendo] Quem é?' },
    ]);
  });

  it('legenda só de sons gera lista vazia (sem rodar o Whisper de novo)', () => {
    expect(speechSegmentsFromSubtitle(subtitle([{ begin: 0, end: 5, text: '[chuva]' }]))).toEqual([]);
  });

  it('sem legenda com tempos retorna null (o Python transcreve)', () => {
    expect(speechSegmentsFromSubtitle([])).toBeNull();
  });

  it('usa CWI existente como fonte de falas quando não há legenda convencional', () => {
    const result = speechSegmentsFromSubtitle([
      {
        id: 'c',
        type: 'caption_with_intention',
        data: { subtitles: [{ begin: 2, end: 4, text: 'Fala do CWI' }] },
      },
    ] as any);
    expect(result).toEqual([{ begin: 2, end: 4, text: 'Fala do CWI' }]);
  });
});
