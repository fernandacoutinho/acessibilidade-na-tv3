import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';
import { contents, getContentProjectId } from '../../frontend/data/contents.js';
import type { Asset } from '../models/Asset';
import type { AsyncTask } from '../models/Task';
import { taskManager } from '../jobs/taskManager';
import { pluginManager } from '../plugins/PluginManager';
import { assetService } from './assetService';
import { projectService } from './projectService';
import { localStorageManager } from '../storage/localStorage';

type PlayerResourceName = 'cc' | 'ad';
type ResourceState = 'available' | 'missing' | 'generating' | 'failed';
type GenerationStatus = 'pending' | 'processing' | 'completed' | 'failed';

interface PlayerResource {
  state: ResourceState;
  canGenerate: boolean;
  assetId?: string;
  captionUrl?: string;
  captionData?: Record<string, any>;
  segments?: Array<{
    id: string;
    begin: number;
    end: number;
    text: string;
    audioUrl: string;
  }>;
  requestId?: string;
  progressPercent?: number;
  statusMessage?: string;
}

interface AudioDescriptionSegment {
  id: string;
  begin: number;
  end: number;
  text: string;
  audioUrl: string;
}

interface PlayerGenerationRequest {
  id: string;
  contentId: string;
  projectId: string;
  resource: PlayerResourceName;
  taskId?: string;
  status: GenerationStatus;
  progressPercent: number;
  statusMessage: string;
  error?: string;
  createdAt: string;
}

interface PlayerContent {
  id: string;
  projectId?: string;
}

interface PlayerContext {
  content: PlayerContent;
  project: NonNullable<ReturnType<typeof projectService.getProject>>;
  video: Asset;
  assets: Asset[];
}

export function getCcSafetyMarginSeconds(): number {
  const configured = process.env.PLAYER_CC_SAFETY_MARGIN_SECONDS;
  if (configured === undefined || configured.trim() === '') return 60;

  const margin = Number(configured);
  if (!Number.isFinite(margin) || margin <= 0) {
    throw new Error('PLAYER_CC_SAFETY_MARGIN_SECONDS deve ser um número maior que zero.');
  }
  return margin;
}

export function getCcPlaybackWindow(
  processedUntilSeconds: number,
  currentTime: number,
  completed: boolean,
  safetyMarginSeconds = getCcSafetyMarginSeconds()
) {
  if (
    !Number.isFinite(processedUntilSeconds) ||
    processedUntilSeconds < 0 ||
    !Number.isFinite(currentTime) ||
    currentTime < 0 ||
    !Number.isFinite(safetyMarginSeconds) ||
    safetyMarginSeconds <= 0
  ) {
    throw new Error('Dados inválidos para calcular a margem de reprodução CC.');
  }

  const marginSeconds = processedUntilSeconds - currentTime;
  const pauseMarginSeconds = safetyMarginSeconds / 2;
  return {
    processedUntilSeconds,
    currentTime,
    safetyMarginSeconds,
    pauseMarginSeconds,
    marginSeconds,
    safeToStart: completed || marginSeconds >= safetyMarginSeconds,
    safeToContinue: completed || marginSeconds >= pauseMarginSeconds,
  };
}

const isRecord = (value: unknown): value is Record<string, any> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function hasTimedSubtitleData(data: unknown): data is Record<string, any> {
  if (!isRecord(data) || !Array.isArray(data.subtitles) || data.subtitles.length === 0) return false;
  return data.subtitles.every(
    (subtitle: any) =>
      Number.isFinite(subtitle?.begin) &&
      Number.isFinite(subtitle?.end) &&
      subtitle.end > subtitle.begin &&
      typeof subtitle.text === 'string' &&
      subtitle.text.trim().length > 0
  );
}

export function hasCwiCaptionData(data: unknown): data is Record<string, any> {
  if (!isRecord(data) || !Array.isArray(data.captions) || data.captions.length === 0) return false;
  return data.captions.every(
    (caption: any) =>
      Number.isFinite(caption?.start) &&
      Number.isFinite(caption?.end) &&
      caption.end >= caption.start &&
      Array.isArray(caption.words) &&
      caption.words.length > 0 &&
      caption.words.every(
        (word: any) => typeof word?.text === 'string' && word.text.trim().length > 0
      )
  );
}

export function getUsableAudioSegments(
  data: unknown,
  isAudioFileReady: (url: string) => boolean
): AudioDescriptionSegment[] | undefined {
  if (!isRecord(data) || !Array.isArray(data.items) || data.items.length === 0) return undefined;

  const segments: AudioDescriptionSegment[] = [];
  for (const item of data.items) {
    if (
      typeof item?.id !== 'string' ||
      !Number.isFinite(item.begin) ||
      !Number.isFinite(item.end) ||
      item.end <= item.begin ||
      typeof item.text !== 'string' ||
      item.text.trim().length === 0 ||
      typeof item.audioUrl !== 'string' ||
      !isAudioFileReady(item.audioUrl)
    ) {
      return undefined;
    }

    segments.push({
      id: item.id,
      begin: item.begin,
      end: item.end,
      text: item.text,
      audioUrl: item.audioUrl,
    });
  }
  return segments;
}

export class PlayerAccessError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'PlayerAccessError';
  }
}

class PlayerAccessibilityService {
  private readonly requests = new Map<string, PlayerGenerationRequest>();
  private readonly activeRequests = new Map<string, string>();
  private readonly latestRequests = new Map<string, string>();

  public getResources(contentId: string) {
    const context = this.resolveContext(contentId);
    this.adoptActiveTasks(context);
    const ccAsset = this.findValidCcAsset(context);
    const cwiAsset = this.findValidCwiAsset(context);
    const ad = this.findAvailableAudioDescription(context);

    return {
      contentId: context.content.id,
      projectId: context.project.id,
      videoAssetId: context.video.id,
      resources: {
        cc: this.resourceState(context, 'cc', ccAsset),
        cwi: {
          state: cwiAsset ? 'available' : 'missing',
          canGenerate: false,
          ...(cwiAsset ? { assetId: cwiAsset.asset.id, captionData: cwiAsset.data } : {}),
        },
        ad: this.resourceState(context, 'ad', ad),
      },
    };
  }

  public requestGeneration(contentId: string, resource: PlayerResourceName) {
    const context = this.resolveContext(contentId);
    this.adoptActiveTasks(context, resource);
    const available =
      resource === 'cc'
        ? this.findValidCcAsset(context)
        : this.findAvailableAudioDescription(context);

    if (available) {
      return {
        alreadyAvailable: true,
        resource: this.getResources(contentId).resources[resource],
      };
    }

    const key = this.requestKey(context.project.id, resource);
    const activeId = this.activeRequests.get(key);
    const activeRequest = activeId ? this.requests.get(activeId) : undefined;
    if (activeRequest && this.isActive(activeRequest)) {
      return { alreadyAvailable: false, request: this.publicRequest(activeRequest) };
    }

    this.assertGeneratorAvailable(resource);

    const request: PlayerGenerationRequest = {
      id: randomUUID(),
      contentId,
      projectId: context.project.id,
      resource,
      status: 'pending',
      progressPercent: 0,
      statusMessage: 'Solicitação recebida',
      createdAt: new Date().toISOString(),
    };
    this.requests.set(request.id, request);
    this.activeRequests.set(key, request.id);
    this.latestRequests.set(key, request.id);

    try {
      if (resource === 'cc') {
        void this.generateCc(request, context);
      } else {
        void this.generateAudioDescription(request, context);
      }
    } catch (error) {
      this.failRequest(request, error);
    }

    return { alreadyAvailable: false, request: this.publicRequest(request) };
  }

  public getRequest(requestId: string, currentTime = 0, sinceVersion = 0) {
    const request = this.requests.get(requestId);
    return request ? this.publicRequest(request, currentTime, sinceVersion) : undefined;
  }

  private resolveContext(contentId: string): PlayerContext {
    const content = (contents as PlayerContent[]).find((item) => item.id === contentId);
    if (!content) throw new PlayerAccessError(404, 'Conteúdo não encontrado no catálogo do player.');
    if (!(content as PlayerContent & { videoUrl?: string }).videoUrl) {
      throw new PlayerAccessError(404, 'Este conteúdo não possui um projeto associado.');
    }

    const project = projectService.getProject(getContentProjectId(content));
    if (!project) throw new PlayerAccessError(404, 'Projeto associado ao conteúdo não encontrado.');

    const video = project.activeVideoAssetId
      ? assetService.getAsset(project.activeVideoAssetId)
      : undefined;
    if (
      !video ||
      video.type !== 'video' ||
      video.projectId !== project.id ||
      !project.assetIds.includes(video.id)
    ) {
      throw new PlayerAccessError(409, 'O projeto não possui um vídeo ativo válido.');
    }

    const videoPath = localStorageManager.resolveVideoFilePath(video, project.id);
    const expectedFilename =
      isRecord(video.data) && typeof video.data.filename === 'string'
        ? path.basename(video.data.filename)
        : undefined;
    let videoFileValid = false;
    try {
      videoFileValid =
        Boolean(videoPath) &&
        fs.statSync(videoPath!).isFile() &&
        (!expectedFilename || path.basename(videoPath!) === expectedFilename);
    } catch {
      videoFileValid = false;
    }
    if (!videoFileValid) {
      throw new PlayerAccessError(409, 'O arquivo do vídeo ativo não está disponível.');
    }

    const assets = assetService.listAssets(project.id).filter(
      (asset) =>
        project.assetIds.includes(asset.id) &&
        Array.isArray(asset.parentAssetIds) &&
        asset.parentAssetIds.includes(video.id)
    );

    return { content, project, video, assets };
  }

  private resourceState(
    context: PlayerContext,
    resource: PlayerResourceName,
    available?: { asset: Asset; data?: Record<string, any>; url?: string; segments?: PlayerResource['segments'] }
  ): PlayerResource {
    const key = this.requestKey(context.project.id, resource);
    const activeId = this.activeRequests.get(key);
    const activeRequest = activeId ? this.requests.get(activeId) : undefined;

    if (available) {
      return {
        state: 'available',
        canGenerate: false,
        assetId: available.asset.id,
        ...(resource === 'cc'
          ? {
              ...(available.url ? { captionUrl: available.url } : {}),
              ...(available.data ? { captionData: available.data } : {}),
            }
          : { segments: available.segments }),
      };
    }

    if (activeRequest && this.isActive(activeRequest)) {
      return {
        state: 'generating',
        canGenerate: true,
        requestId: activeRequest.id,
        progressPercent: activeRequest.progressPercent,
        statusMessage: activeRequest.statusMessage,
      };
    }

    const lastId = this.latestRequests.get(key);
    const latestRequest = lastId ? this.requests.get(lastId) : undefined;
    if (latestRequest?.status === 'failed') {
      return {
        state: 'failed',
        canGenerate: this.hasGenerator(resource),
        requestId: latestRequest.id,
        statusMessage: latestRequest.statusMessage,
      };
    }

    return { state: 'missing', canGenerate: this.hasGenerator(resource) };
  }

  private findValidCcAsset(context: PlayerContext) {
    for (const asset of this.newestFirst(context.assets.filter((item) => item.type === 'subtitle'))) {
      if (hasTimedSubtitleData(asset.data)) {
        return { asset, data: asset.data };
      }

      const url = isRecord(asset.data) && typeof asset.data.url === 'string' ? asset.data.url : undefined;
      const filePath = url ? this.resolvePublicFile(url) : undefined;
      if (!filePath) continue;
      try {
        if (!this.isTtmlFile(filePath)) continue;
      } catch {
        continue;
      }
      return { asset, url };
    }
    return undefined;
  }

  private findValidCwiAsset(context: PlayerContext) {
    for (const asset of this.newestFirst(
      context.assets.filter((item) => item.type === 'caption_with_intention')
    )) {
      if (hasCwiCaptionData(asset.data)) return { asset, data: asset.data };

      const url = isRecord(asset.data) && typeof asset.data.url === 'string' ? asset.data.url : undefined;
      const filePath = url ? this.resolvePublicFile(url) : undefined;
      if (!filePath) continue;

      try {
        const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        if (hasCwiCaptionData(data)) return { asset, data };
      } catch {
        continue;
      }
    }
    return undefined;
  }

  private findAvailableAudioDescription(context: PlayerContext) {
    for (const asset of this.newestFirst(
      context.assets.filter((item) => item.type === 'audio_description_script')
    )) {
      const segments = getUsableAudioSegments(asset.data, (url) =>
        this.isAudioFileReady(url, context.project.id)
      );
      if (segments) return { asset, data: asset.data, segments };
    }
    return undefined;
  }

  private isTtmlFile(filePath: string): boolean {
    if (!/\.ttml?$|\.xml$/i.test(filePath)) return false;
    const content = fs.readFileSync(filePath, 'utf-8');
    return content.length > 0 && /<tt(?:\s|>)/i.test(content);
  }

  private resolvePublicFile(url: string): string | undefined {
    if (!url.startsWith('/') || url.startsWith('//')) return undefined;

    let relativePath: string;
    try {
      relativePath = decodeURIComponent(url.split(/[?#]/, 1)[0].slice(1));
    } catch {
      return undefined;
    }

    const publicRoot = path.resolve(process.cwd(), 'public');
    const filePath = path.resolve(publicRoot, relativePath);
    const relative = path.relative(publicRoot, filePath);
    if (
      !relative ||
      relative === '..' ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    ) {
      return undefined;
    }

    try {
      return fs.statSync(filePath).isFile() ? filePath : undefined;
    } catch {
      return undefined;
    }
  }

  private isAudioFileReady(url: string, projectId: string): boolean {
    if (!url.startsWith('/') || url.startsWith('//')) return false;

    let pathname: string;
    try {
      const parsed = new URL(url, 'http://player.local');
      if (parsed.origin !== 'http://player.local') return false;
      pathname = decodeURIComponent(parsed.pathname);
    } catch {
      return false;
    }

    const basePath = (process.env.BASE_PATH || '').replace(/\/+$/, '');
    if (basePath && pathname.startsWith(`${basePath}/`)) pathname = pathname.slice(basePath.length);

    let filePath: string | undefined;
    const projectMediaPrefix = `/api/assets/media/${projectId}/outputs/`;
    if (pathname.startsWith(projectMediaPrefix)) {
      const filename = path.basename(pathname.slice(projectMediaPrefix.length));
      if (filename && /\.(mp3|wav|m4a|ogg|aac)$/i.test(filename)) {
        filePath = path.join(localStorageManager.getProjectOutputsDir(projectId), filename);
      }
    } else if (pathname.startsWith('/outputs/')) {
      const filename = path.basename(pathname.slice('/outputs/'.length));
      if (filename && /\.(mp3|wav|m4a|ogg|aac)$/i.test(filename)) {
        filePath = path.join(localStorageManager.getLegacyOutputsDir(), filename);
      }
    }

    if (!filePath) return false;
    try {
      const file = fs.statSync(filePath);
      return file.isFile() && file.size > 0;
    } catch {
      return false;
    }
  }

  private assertGeneratorAvailable(resource: PlayerResourceName): void {
    if (!this.hasGenerator(resource)) {
      throw new PlayerAccessError(503, `O gerador de ${resource.toUpperCase()} não está disponível.`);
    }
  }

  private adoptActiveTasks(context: PlayerContext, onlyResource?: PlayerResourceName): void {
    const resources: PlayerResourceName[] = onlyResource ? [onlyResource] : ['cc', 'ad'];
    for (const resource of resources) {
      const key = this.requestKey(context.project.id, resource);
      const activeId = this.activeRequests.get(key);
      const existingRequest = activeId ? this.requests.get(activeId) : undefined;
      if (existingRequest && this.isActive(existingRequest)) continue;
      const available =
        resource === 'cc'
          ? this.findValidCcAsset(context)
          : this.findAvailableAudioDescription(context);
      if (available) continue;

      const activeTask =
        resource === 'cc'
          ? this.findActiveTask(context, 'subtitle.generate_cc', 'whisper-asr')
          : this.findActiveAdTask(context);
      if (!activeTask) continue;

      const request: PlayerGenerationRequest = {
        id: randomUUID(),
        contentId: context.content.id,
        projectId: context.project.id,
        resource,
        status: 'processing',
        progressPercent: activeTask.progressPercent,
        statusMessage: activeTask.statusMessage || 'A geração já está em andamento',
        createdAt: new Date().toISOString(),
      };
      this.requests.set(request.id, request);
      this.activeRequests.set(key, request.id);
      this.latestRequests.set(key, request.id);
      if (resource === 'cc') void this.generateCc(request, context);
      else void this.generateAudioDescription(request, context);
    }
  }

  private findActiveAdTask(context: PlayerContext): AsyncTask | undefined {
    const scriptTask = this.findActiveTask(
      context,
      'audio_description.generate_script',
      'ai-audio-description'
    );
    if (scriptTask) return scriptTask;

    const scriptAsset = this.findValidScriptAsset(context);
    return scriptAsset ? this.findActiveAudioTask(context, scriptAsset.id) : undefined;
  }

  private hasGenerator(resource: PlayerResourceName): boolean {
    if (resource === 'cc') {
      const whisper = pluginManager.getPlugin('whisper-asr');
      return Boolean(whisper?.metadata.capabilities.includes('subtitle.generate_cc'));
    }
    const script = pluginManager.getPlugin('ai-audio-description');
    const piper = pluginManager.getPlugin('piper-tts');
    return Boolean(
      script?.metadata.capabilities.includes('audio_description.generate_script') &&
        piper?.metadata.capabilities.includes('audio_description.generate_audio')
    );
  }

  private async generateCc(request: PlayerGenerationRequest, context: PlayerContext): Promise<void> {
    request.status = 'processing';
    request.statusMessage = 'Gerando legenda convencional';
    try {
      const task = this.findActiveTask(context, 'subtitle.generate_cc', 'whisper-asr') ??
        taskManager.createTask(
          context.project.id,
          'subtitle.generate_cc',
          [context.video.id],
          'whisper-asr',
          { modelSize: 'small' }
        );
      request.taskId = task.id;
      await this.waitForTask(request, task.id, 0, 100);
      if (task.status !== 'completed' || !this.findValidCcAsset(this.resolveContext(request.contentId))) {
        throw new Error(task.error || 'A legenda gerada não foi persistida como um recurso utilizável.');
      }
      this.completeRequest(request);
    } catch (error) {
      this.failRequest(request, error);
    }
  }

  private async generateAudioDescription(
    request: PlayerGenerationRequest,
    context: PlayerContext
  ): Promise<void> {
    request.status = 'processing';
    try {
      let scriptAsset = this.findValidScriptAsset(context);
      let scriptTask = this.findActiveTask(
        context,
        'audio_description.generate_script',
        'ai-audio-description'
      );
      if (scriptTask) {
        request.statusMessage = 'Gerando roteiro de audiodescrição';
        await this.waitForTask(request, scriptTask.id, 0, 45);
        if (scriptTask.status !== 'completed') {
          throw new Error(scriptTask.error || 'Não foi possível gerar o roteiro de audiodescrição.');
        }
        scriptAsset = this.findValidScriptAsset(this.resolveContext(request.contentId));
        if (!scriptAsset) throw new Error('O roteiro gerado não foi persistido como asset do projeto.');
      } else if (!scriptAsset) {
        request.statusMessage = 'Gerando roteiro de audiodescrição';
        scriptTask = taskManager.createTask(
            context.project.id,
            'audio_description.generate_script',
            [context.video.id],
            'ai-audio-description',
            {}
          );
        await this.waitForTask(request, scriptTask.id, 0, 45);
        if (scriptTask.status !== 'completed') {
          throw new Error(scriptTask.error || 'Não foi possível gerar o roteiro de audiodescrição.');
        }
        scriptAsset = this.findValidScriptAsset(this.resolveContext(request.contentId));
        if (!scriptAsset) throw new Error('O roteiro gerado não foi persistido como asset do projeto.');
      }

      const existingAudioTask = this.findActiveAudioTask(context, scriptAsset.id);
      const audioTask =
        existingAudioTask ??
        taskManager.createTask(
          context.project.id,
          'audio_description.generate_audio',
          [context.video.id, scriptAsset.id],
          'piper-tts',
          {}
        );
      request.statusMessage = 'Sintetizando segmentos de audiodescrição';
      await this.waitForTask(request, audioTask.id, 45, 55);

      if (audioTask.status !== 'completed') {
        throw new Error(audioTask.error || 'Não foi possível sintetizar os segmentos de audiodescrição.');
      }
      if (!this.findAvailableAudioDescription(this.resolveContext(request.contentId))) {
        throw new Error('Nem todos os arquivos de áudio da audiodescrição estão prontos.');
      }
      this.completeRequest(request);
    } catch (error) {
      this.failRequest(request, error);
    }
  }

  private findValidScriptAsset(context: PlayerContext): Asset | undefined {
    return this.newestFirst(
      context.assets.filter(
        (asset) =>
          asset.type === 'audio_description_script' &&
          isRecord(asset.data) &&
          Array.isArray(asset.data.items) &&
          asset.data.items.length > 0 &&
          asset.data.items.every(
            (item: any) =>
              Number.isFinite(item?.begin) &&
              Number.isFinite(item?.end) &&
              item.end > item.begin &&
              typeof item.text === 'string' &&
              item.text.trim().length > 0
          )
      )
    )[0];
  }

  private findActiveTask(
    context: PlayerContext,
    capability: string,
    pluginId: string
  ): AsyncTask | undefined {
    return taskManager
      .listTasks(context.project.id)
      .find(
        (task) =>
          task.capability === capability &&
          (task.status === 'pending' || task.status === 'processing') &&
          task.inputAssetIds.includes(context.video.id) &&
          (task.pluginId === pluginId || task.pluginId === 'auto')
      );
  }

  private findActiveAudioTask(context: PlayerContext, scriptAssetId: string): AsyncTask | undefined {
    return taskManager
      .listTasks(context.project.id)
      .find(
        (task) =>
          task.capability === 'audio_description.generate_audio' &&
          (task.status === 'pending' || task.status === 'processing') &&
          task.inputAssetIds.includes(context.video.id) &&
          task.inputAssetIds.includes(scriptAssetId) &&
          (task.pluginId === 'piper-tts' || task.pluginId === 'auto')
      );
  }

  private async waitForTask(
    request: PlayerGenerationRequest,
    taskId: string,
    progressOffset: number,
    progressRange: number
  ): Promise<void> {
    while (true) {
      const task = taskManager.getTask(taskId);
      if (!task) throw new Error('A tarefa de geração não está mais disponível.');

      request.progressPercent = Math.min(
        99,
        progressOffset + Math.round((task.progressPercent / 100) * progressRange)
      );
      if (task.statusMessage) request.statusMessage = task.statusMessage;
      if (task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled') {
        if (task.status !== 'completed') {
          throw new Error(task.error || task.statusMessage || 'A tarefa de geração falhou.');
        }
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  private completeRequest(request: PlayerGenerationRequest): void {
    request.status = 'completed';
    request.progressPercent = 100;
    request.statusMessage = 'Recurso pronto para reprodução';
    this.releaseActiveRequest(request);
  }

  private failRequest(request: PlayerGenerationRequest, error: unknown): void {
    request.status = 'failed';
    request.statusMessage =
      error instanceof Error ? error.message : 'Falha ao gerar recurso de acessibilidade.';
    request.error = request.statusMessage;
    this.releaseActiveRequest(request);
  }

  private releaseActiveRequest(request: PlayerGenerationRequest): void {
    const key = this.requestKey(request.projectId, request.resource);
    if (this.activeRequests.get(key) === request.id) this.activeRequests.delete(key);
  }

  private publicRequest(
    request: PlayerGenerationRequest,
    currentTime = 0,
    sinceVersion = 0
  ) {
    const task = request.taskId ? taskManager.getTask(request.taskId) : undefined;
    const partialOutput = request.resource === 'cc' ? task?.partialSubtitleOutput : undefined;
    const completed = request.status === 'completed' || task?.status === 'completed';

    return {
      id: request.id,
      contentId: request.contentId,
      resource: request.resource,
      status: request.status,
      progressPercent: request.progressPercent,
      statusMessage: request.statusMessage,
      ...(request.error ? { error: request.error } : {}),
      createdAt: request.createdAt,
      ...(request.resource === 'cc'
        ? {
            partialVersion: partialOutput?.version ?? 0,
            partialUpdates:
              partialOutput?.updates.filter((update) => update.version > sinceVersion) ?? [],
            ...getCcPlaybackWindow(
              partialOutput?.processedUntilSeconds ?? 0,
              currentTime,
              Boolean(completed)
            ),
          }
        : {}),
    };
  }

  private isActive(request: PlayerGenerationRequest): boolean {
    return request.status === 'pending' || request.status === 'processing';
  }

  private requestKey(projectId: string, resource: PlayerResourceName): string {
    return `${projectId}:${resource}`;
  }

  private newestFirst<T extends { createdAt: string }>(assets: T[]): T[] {
    return [...assets].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
}

export const playerAccessibilityService = new PlayerAccessibilityService();
