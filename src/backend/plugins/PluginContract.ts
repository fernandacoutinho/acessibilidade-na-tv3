/**
 * Backend Plugin Contract
 */

import type { Asset } from '../models/Asset';

export type PluginOptionType = 'select' | 'text' | 'password' | 'number' | 'checkbox';

export interface PluginOptionChoice {
  value: string;
  label: string;
}

export interface PluginOptionField {
  id: string;
  label: string;
  type: PluginOptionType;
  description?: string;
  defaultValue?: any;
  choices?: PluginOptionChoice[];
  placeholder?: string;
  required?: boolean;
  /** As escolhas podem crescer com arquivos enviados pela pessoa (ex.: narradores). */
  allowsUpload?: boolean;
}

export interface PluginMetadata {
  id: string;
  name: string;
  version: string;
  description: string;
  capabilities: string[];
  options?: PluginOptionField[];
}

export interface PluginExecutionResult {
  success: boolean;
  executionTimeMs: number;
  logs: string[];
  producedAssets: Array<{
    type: any;
    title: string;
    data: any;
    parentAssetIds?: string[];
    metadata?: Record<string, any>;
  }>;
  error?: string;
}

export interface PluginContract {
  readonly metadata: PluginMetadata;

  execute(
    capability: string,
    inputAssets: Asset[],
    options: Record<string, any>,
    onProgress?: (percent: number, message: string) => void
  ): Promise<PluginExecutionResult>;
}

