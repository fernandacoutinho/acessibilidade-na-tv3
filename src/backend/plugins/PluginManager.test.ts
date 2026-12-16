import { describe, it, expect, vi } from 'vitest';
import { PluginManager } from './PluginManager';

const plugin = (id: string, capabilities: string[]) => ({
  metadata: { id, name: id, version: '1', description: '', capabilities },
  execute: vi.fn().mockResolvedValue({ success: true, executionTimeMs: 0, logs: [], producedAssets: [] }),
});

describe('PluginManager.executeCapability', () => {
  it('recusa um plugin pedido que não oferece a capability', async () => {
    const manager = new PluginManager();
    const unrelated = plugin('unrelated-plugin', ['subtitle.generate_other']);
    manager.register(unrelated as any);
    manager.register(plugin('chatterbox-tts', ['audio_description.generate_audio']) as any);

    await expect(
      manager.executeCapability('audio_description.generate_audio', [], {}, 'unrelated-plugin')
    ).rejects.toThrow(/não oferece a capacidade 'audio_description.generate_audio'/);
    expect(unrelated.execute).not.toHaveBeenCalled();
  });

  it('executa o plugin pedido quando ele atende à capability', async () => {
    const manager = new PluginManager();
    const chatterbox = plugin('chatterbox-tts', ['audio_description.generate_audio']);
    manager.register(chatterbox as any);
    const { pluginId } = await manager.executeCapability('audio_description.generate_audio', [], {}, 'chatterbox-tts');
    expect(pluginId).toBe('chatterbox-tts');
    expect(chatterbox.execute).toHaveBeenCalled();
  });
});
