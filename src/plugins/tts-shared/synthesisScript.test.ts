import { describe, it, expect } from 'vitest';
import {
  selectItemsForSynthesis,
  cleanNarrationText,
  markItemSynthesized,
  buildSynthesisResult,
  SYNTHESIS_FAILURE_PREFIX,
} from './synthesisScript';

const script = {
  id: 'ad-1',
  type: 'audio_description_script',
  title: 'Roteiro',
  data: {
    language: 'pt-BR',
    items: [
      { id: 'a', begin: 1, end: 3, text: 'Ana entra [suspense]' },
      { id: 'b', begin: 5, end: 7, text: 'Sai de cena' },
    ],
  },
} as any;

describe('synthesisScript', () => {
  it('seleciona um bloco alvo ou todos, e falha sem roteiro', () => {
    expect(selectItemsForSynthesis([script], 'b').itemsToProcess.map((i) => i.id)).toEqual(['b']);
    expect(selectItemsForSynthesis([script]).itemsToProcess).toHaveLength(2);
    expect(() => selectItemsForSynthesis([script], 'zz')).toThrow(/nao foi encontrado/);
    expect(() => selectItemsForSynthesis([])).toThrow(/Roteiro/);
  });

  it('remove anotações entre colchetes do texto narrado', () => {
    expect(cleanNarrationText('Ana entra [suspense]')).toBe('Ana entra');
  });

  it('marca o áudio no bloco e monta o roteiro sem alterar o asset original', () => {
    const selection = selectItemsForSynthesis([script]);
    markItemSynthesized(selection.allItems, selection.itemsToProcess[0], 'ad_a.mp3', 1.8, 'Chatterbox');
    const result = buildSynthesisResult(selection, [], Date.now(), { voice: 'Chatterbox' });

    expect(result.success).toBe(true);
    const item = result.producedAssets[0].data.items[0];
    expect(item).toMatchObject({ audioUrl: '/outputs/ad_a.mp3', audioDuration: 1.8, isAudioStale: false, speaker: 'Chatterbox' });
    expect(script.data.items[0].audioUrl).toBeUndefined();
  });

  it('ao gerar de novo com outro narrador, o bloco passa a mostrar a voz nova', () => {
    const allItems = [{ id: 'a', text: 'Ana entra', speaker: 'pt-BR-FranciscaNeural' }];
    markItemSynthesized(allItems, allItems[0], 'ad_a.mp3', 1.8, 'pt-BR-AntonioNeural');
    expect(allItems[0].speaker).toBe('pt-BR-AntonioNeural');
  });

  it('falha quando nenhum bloco gerou áudio', () => {
    const selection = selectItemsForSynthesis([script], 'a');
    const result = buildSynthesisResult(selection, [`${SYNTHESIS_FAILURE_PREFIX} do item "a": erro`], Date.now(), {});
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/Nenhum audio/);
  });
});
