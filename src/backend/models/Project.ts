/**
 * Backend Project Model
 */

export interface ProjectMetadata {
  title: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  duration?: number;
  videoFileName?: string;
}

export interface Project {
  id: string;
  metadata: ProjectMetadata;
  thumbnailUrl?: string | null;
  activeVideoAssetId?: string | null;
  assetIds: string[];
}
