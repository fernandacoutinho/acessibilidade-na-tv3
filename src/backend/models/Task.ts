/**
 * Backend Task Model for Async Processing
 */

export type TaskStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface AsyncTask {
  id: string;
  projectId: string;
  capability: string;
  pluginId: string;
  status: TaskStatus;
  progressPercent: number;
  statusMessage: string;
  inputAssetIds: string[];
  producedAssetIds: string[];
  /** Tarefas do mesmo projeto que precisam terminar antes desta começar. */
  dependsOnTaskIds?: string[];
  logs: string[];
  error?: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
}
