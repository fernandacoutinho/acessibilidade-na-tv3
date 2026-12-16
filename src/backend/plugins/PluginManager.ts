/**
 * Backend Plugin Manager
 * 
 * Descobre, registra e orquestra plugins independentes por capacidade.
 * O backend apenas invoca: plugin.execute(capability, inputs, options, onProgress)
 * sem conhecer os detalhes internos do provedor.
 */

import type { PluginContract, PluginMetadata, PluginExecutionResult } from './PluginContract';
import type { Asset } from '../models/Asset';

export class PluginManager {
  private plugins: Map<string, PluginContract> = new Map();

  public register(plugin: PluginContract): void {
    if (this.plugins.has(plugin.metadata.id)) {
      console.warn(`[PluginManager] Sobrescrevendo plugin registrado: ${plugin.metadata.id}`);
    }
    this.plugins.set(plugin.metadata.id, plugin);
    console.log(`[PluginManager] Plugin registrado: ${plugin.metadata.name} (${plugin.metadata.id})`);
  }

  public getPlugin(id: string): PluginContract | undefined {
    return this.plugins.get(id);
  }

  public listPlugins(): PluginMetadata[] {
    return Array.from(this.plugins.values(), (plugin) => plugin.metadata);
  }

  public findPluginsByCapability(capability: string): PluginContract[] {
    return Array.from(this.plugins.values()).filter((plugin) =>
      plugin.metadata.capabilities.includes(capability) ||
      (capability.startsWith('subtitle') && plugin.metadata.capabilities.some((item) => item.startsWith('subtitle')))
    );
  }

  public async executeCapability(
    capability: string,
    inputAssets: Asset[],
    options: Record<string, any> = {},
    preferredPluginId?: string,
    onProgress?: (percent: number, message: string) => void
  ): Promise<{ pluginId: string; result: PluginExecutionResult }> {
    let selectedPlugin: PluginContract | undefined;

    if (preferredPluginId && this.plugins.has(preferredPluginId)) {
      const preferred = this.plugins.get(preferredPluginId)!;
      // Só aceita o plugin pedido se ele oferece a capacidade solicitada.
      if (this.findPluginsByCapability(capability).includes(preferred)) {
        selectedPlugin = preferred;
      } else {
        throw new Error(`O plugin '${preferredPluginId}' não oferece a capacidade '${capability}'.`);
      }
    }

    if (!selectedPlugin) {
      const candidates = this.findPluginsByCapability(capability);
      if (candidates.length === 0) {
        throw new Error(`Nenhum plugin registrado para a capacidade '${capability}'.`);
      }
      selectedPlugin = candidates[0];
    }

    const specDetails: string[] = [];
    if (options.model) {
      specDetails.push(`Modelo: ${options.model}`);
    }
    if (options.modelSize) {
      specDetails.push(`Especificação: ${options.modelSize}`);
    }
    if (options.voice) {
      specDetails.push(`Voz: ${options.voice}`);
    }

    if (selectedPlugin.metadata.options) {
      for (const field of selectedPlugin.metadata.options) {
        if (!['model', 'modelSize', 'voice', 'apiKey'].includes(field.id) && options[field.id] !== undefined) {
          specDetails.push(`${field.label}: ${options[field.id]}`);
        }
      }
    }

    const specText = specDetails.length > 0 ? ` [${specDetails.join(', ')}]` : '';
    const startTime = Date.now();
    console.log(`[PluginManager] Executando capacidade '${capability}' com plugin '${selectedPlugin.metadata.id}'${specText}...`);
    const result = await selectedPlugin.execute(capability, inputAssets, options, onProgress);
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`[PluginManager] ✨ Capacidade '${capability}' finalizada pelo plugin '${selectedPlugin.metadata.id}' em ${duration}s.`);

    return {
      pluginId: selectedPlugin.metadata.id,
      result,
    };
  }
}

export const pluginManager = new PluginManager();
