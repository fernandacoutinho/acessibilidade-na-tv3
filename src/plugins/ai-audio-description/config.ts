export interface LocalModelConfig {
  provider: 'local';
  baseUrl: string;
  model: string;
  maxFrames: number;
  temperature: number;
  whisperModel: string;
}

const env = (name: string, fallback = ''): string => process.env[name]?.trim() || fallback;
const temperature = (): number => {
  const raw = process.env.AIAD_LOCAL_TEMPERATURE?.trim();
  if (!raw) return 0.2;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : 0.2;
};

export function resolveLocalModelConfig(): LocalModelConfig {
  const maxFrames = Number(env('AIAD_LOCAL_MAX_FRAMES', '4'));
  return {
    provider: 'local',
    baseUrl: env('AIAD_LOCAL_BASE_URL', 'http://127.0.0.1:11434/v1'),
    model: env('AIAD_LOCAL_MODEL', 'gemma3:4b'),
    maxFrames: Number.isFinite(maxFrames) && maxFrames >= 2 ? Math.round(maxFrames) : 4,
    temperature: temperature(),
    whisperModel: env('AIAD_WHISPER_MODEL', 'small'),
  };
}
