"""Worker local de síntese em lote com Chatterbox-Multilingual (Resemble AI).

Emite um evento JSON por linha no stdout:
  {"event": "loading"} / {"event": "loaded", "device": "cuda"}
  {"event": "log", "message": "..."}
  {"event": "item", "id": "...", "success": true, "duration": 2.4, "tempo": 1.0}
  {"event": "done"}

Jobs: [{"id": "...", "text": "...", "output": "/abs/ad_x.mp3", "window": 3.2}, ...]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys

MAX_ATEMPO = 1.15  # mesma aceleração máxima do gerador de roteiro (aiad_engine)
FIT_TOLERANCE = 0.05
EDGE_SILENCE = 'silenceremove=start_periods=1:start_threshold=-50dB'
TRIM_EDGES = f'{EDGE_SILENCE},areverse,{EDGE_SILENCE},areverse'
# Normaliza o volume das locuções geradas para manter um nível consistente.
TARGET_LUFS = -18.0
TARGET_TRUE_PEAK = -1.5
TARGET_LRA = 11.0
SILENCE_LUFS = -70.0


def emit(**payload) -> None:
    print(json.dumps(payload, ensure_ascii=False), flush=True)


def probe_duration(path: str) -> float:
    try:
        res = subprocess.run(
            ['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
             '-of', 'default=noprint_wrappers=1:nokey=1', path],
            capture_output=True, text=True, check=True,
        )
        return float(res.stdout.strip())
    except (FileNotFoundError, subprocess.SubprocessError, ValueError) as error:
        raise RuntimeError(f'Não foi possível medir a duração do áudio: {error}') from error


def _loudnorm(extra: str = '') -> str:
    return (f'loudnorm=I={TARGET_LUFS}:TP={TARGET_TRUE_PEAK}:LRA={TARGET_LRA}'
            f'{extra}:print_format=json')


def measure_loudness(wav_path: str) -> dict | None:
    """Mede o loudness da fala (já sem o silêncio das pontas). None se não der para medir."""
    try:
        res = subprocess.run(
            ['ffmpeg', '-hide_banner', '-nostats', '-i', wav_path,
             '-af', f'{TRIM_EDGES},{_loudnorm()}', '-f', 'null', '-'],
            capture_output=True, text=True, check=True,
        )
        data = json.loads(res.stderr[res.stderr.rindex('{'):res.stderr.rindex('}') + 1])
        measured = {key: float(data[key]) for key in ('input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset')}
    except (subprocess.CalledProcessError, ValueError, KeyError):
        return None
    # Trecho curto ou mudo demais: o loudnorm devolve -inf, e é melhor não mexer
    if not all(map(math.isfinite, measured.values())) or measured['input_i'] < SILENCE_LUFS:
        return None
    return measured


def encode_mp3(wav_path: str, mp3_path: str, tempo: float = 1.0, loudness: dict | None = None,
               sample_rate: int = 24000) -> None:
    """Corta o silêncio das pontas, aplica aceleração opcional, ajusta o volume e grava MP3."""
    filters = TRIM_EDGES
    if tempo > 1.001:
        filters += f',atempo={tempo:.3f}'
    if loudness:
        # Ganho linear (duas passadas): só sobe ou desce o volume, sem comprimir a fala
        filters += ',' + _loudnorm(
            f":measured_I={loudness['input_i']}:measured_TP={loudness['input_tp']}"
            f":measured_LRA={loudness['input_lra']}:measured_thresh={loudness['input_thresh']}"
            f":offset={loudness['target_offset']}:linear=true"
        )
    subprocess.run(
        ['ffmpeg', '-y', '-v', 'error', '-i', wav_path, '-af', filters, '-ar', str(sample_rate),
         '-codec:a', 'libmp3lame', '-q:a', '3', mp3_path],
        check=True, capture_output=True,
    )


def is_cuda_oom(err: Exception) -> bool:
    return 'out of memory' in str(err).lower()


def load_model(device: str):
    import torch
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS

    if device == 'auto':
        device = 'cuda' if torch.cuda.is_available() else 'cpu'
    try:
        return ChatterboxMultilingualTTS.from_pretrained(device=device), device
    except Exception as err:  # GPU pequena (ex.: 4 GB) pode não comportar o modelo
        if device != 'cuda':
            raise
        emit(event='log', message=f'GPU indisponível para o Chatterbox ({err}); usando CPU (mais lento).')
        torch.cuda.empty_cache()
        return ChatterboxMultilingualTTS.from_pretrained(device='cpu'), 'cpu'


def synthesize(model, job: dict, params: dict) -> dict:
    import soundfile as sf

    wav_path = job['output'] + '.raw.wav'
    try:
        wav = model.generate(
            job['text'],
            language_id=params.get('language') or 'pt',
            exaggeration=float(params.get('exaggeration', 0.5)),
            cfg_weight=float(params.get('cfg_weight', 0.5)),
        )
        sf.write(wav_path, wav.squeeze(0).detach().cpu().numpy(), model.sr)

        loudness = measure_loudness(wav_path)
        encode_mp3(wav_path, job['output'], loudness=loudness, sample_rate=model.sr)
        duration = probe_duration(job['output'])
        tempo = 1.0
        window = float(job.get('window') or 0)
        # Fala mais longa que a pausa: acelera (até MAX_ATEMPO) em vez de atropelar o diálogo
        if window > 0 and duration > window + FIT_TOLERANCE:
            tempo = min(MAX_ATEMPO, duration / window)
            encode_mp3(wav_path, job['output'], tempo, loudness=loudness, sample_rate=model.sr)
            duration = probe_duration(job['output'])

        if not os.path.exists(job['output']) or os.path.getsize(job['output']) == 0:
            raise RuntimeError('Arquivo de áudio gerado está vazio.')
        return {'success': True, 'duration': round(duration, 1), 'tempo': round(tempo, 3)}
    finally:
        if os.path.exists(wav_path):
            os.remove(wav_path)


class Synthesizer:
    """Mantém o modelo carregado e cai para a CPU se a GPU ficar sem memória."""

    def __init__(self, device: str):
        self.model, self.device = load_model(device)

    def run_batch(self, jobs: list, params: dict) -> None:
        for job in jobs:
            try:
                result = synthesize(self.model, job, params)
            except Exception as err:
                if self.device == 'cuda' and is_cuda_oom(err):
                    import torch
                    torch.cuda.empty_cache()
                    emit(event='log', message='GPU sem memória durante a síntese; recarregando o modelo na CPU.')
                    self.model, self.device = load_model('cpu')
                    try:
                        result = synthesize(self.model, job, params)
                    except Exception as retry_err:
                        result = {'success': False, 'error': str(retry_err)}
                else:
                    result = {'success': False, 'error': str(err)}
            emit(event='item', id=job['id'], **result)
        emit(event='done')


def main() -> None:
    parser = argparse.ArgumentParser(description='Chatterbox-Multilingual TTS Worker')
    parser.add_argument('--jobs', required=True, help='Arquivo JSON com os blocos a sintetizar')
    parser.add_argument('--language', default='pt', help='Código do idioma (pt, en, es...)')
    parser.add_argument('--device', default='auto', choices=['auto', 'cuda', 'cpu'])
    parser.add_argument('--exaggeration', type=float, default=0.5)
    parser.add_argument('--cfg-weight', type=float, default=0.5)
    args = parser.parse_args()

    try:
        emit(event='loading')
        synth = Synthesizer(args.device)
        emit(event='loaded', device=synth.device)
    except Exception as err:
        emit(event='fatal', error=f'Falha ao carregar o Chatterbox-Multilingual: {err}')
        sys.exit(1)

    with open(args.jobs, encoding='utf-8') as fh:
        jobs = json.load(fh)
    synth.run_batch(jobs, {
        'language': args.language,
        'exaggeration': args.exaggeration,
        'cfg_weight': args.cfg_weight,
    })


if __name__ == '__main__':
    main()
