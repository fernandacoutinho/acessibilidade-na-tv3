/**
 * Backend Asset Model
 */

export type AssetType =
  | 'video'
  | 'audio'
  | 'subtitle'
  | 'caption_with_intention'
  | 'audio_description_script'
  | 'audio_description_audio'
  | 'audio_description_export'
  | 'libras'
  | 'validation_report';

export interface Asset<T = any> {
  id: string;
  projectId: string;
  type: AssetType;
  title: string;
  data: T;
  version: number;
  parentAssetIds: string[];
  createdBy: {
    type: 'user' | 'plugin' | 'system';
    id: string;
  };
  createdAt: string;
  metadata?: Record<string, any>;
}
