
"""Worker local de síntese em lote com Piper TTS.

Emite um evento JSON por linha no stdout:
  {"event": "loading"} / {"event": "loaded", "device": "cpu"}
  {"event": "log", "message": "..."}
  {"event": "item", "id": "...", "success": true, "duration": 2.4, "tempo": 1.0}
  {"event": "done"}

Jobs: [{"id": "...", "text": "...", "output": "/abs/ad_x.mp3", "window": 3.2}]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
import wave

MAX_ATEMPO = 1.15
FIT_TOLERANCE = 0.05
EDGE_SILENCE = 'silenceremove=start_periods=1:start_threshold=-50dB'
TRIM_EDGES = f'{EDGE_SILENCE},areverse,{EDGE_SILENCE},areverse'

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
    """Mede o loudness da fala, já sem o silêncio das pontas."""
    try:
        res = subprocess.run(
            ['ffmpeg', '-hide_banner', '-nostats', '-i', wav_path,
             '-af', f'{TRIM_EDGES},{_loudnorm()}', '-f', 'null', '-'],
            capture_output=True, text=True, check=True,
        )
        data = json.loads(res.stderr[res.stderr.rindex('{'):res.stderr.rindex('}') + 1])
        measured = {
            key: float(data[key])
            for key in ('input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset')
        }
    except (subprocess.CalledProcessError, ValueError, KeyError):
        return None

    if not all(map(math.isfinite, measured.values())) or measured['input_i'] < SILENCE_LUFS:
        return None

    return measured


def encode_mp3(
    wav_path: str,
    mp3_path: str,
    tempo: float = 1.0,
    loudness: dict | None = None,
    sample_rate: int = 22050,
) -> None:
    """Corta silêncios, acelera opcionalmente, ajusta o volume e grava MP3."""
    filters = TRIM_EDGES

    if tempo > 1.001:
        filters += f',atempo={tempo:.3f}'

    if loudness:
        filters += ',' + _loudnorm(
            f":measured_I={loudness['input_i']}:measured_TP={loudness['input_tp']}"
            f":measured_LRA={loudness['input_lra']}:measured_thresh={loudness['input_thresh']}"
            f":offset={loudness['target_offset']}:linear=true"
        )

    subprocess.run(
        ['ffmpeg', '-y', '-v', 'error', '-i', wav_path, '-af', filters,
         '-ar', str(sample_rate), '-codec:a', 'libmp3lame', '-q:a', '3', mp3_path],
        check=True, capture_output=True,
    )


def load_model(model_path: str, config_path: str, device: str):
    from piper import PiperVoice

    use_cuda = device == 'cuda'

    try:
        voice = PiperVoice.load(
            model_path,
            config_path=config_path,
            use_cuda=use_cuda,
        )
        return voice, 'cuda' if use_cuda else 'cpu'
    except Exception as err:
        if not use_cuda:
            raise

        emit(
            event='log',
            message=f'GPU indisponível para o Piper ({err}); usando CPU.'
        )
        voice = PiperVoice.load(
            model_path,
            config_path=config_path,
            use_cuda=False,
        )
        return voice, 'cpu'


def synthesize(voice, job: dict) -> dict:
    wav_path = job['output'] + '.raw.wav'

    try:
        # O Piper escreve diretamente o WAV usando a configuração do modelo.
        with wave.open(wav_path, 'wb') as wav_file:
            voice.synthesize_wav(job['text'], wav_file)

        sample_rate = voice.config.sample_rate
        loudness = measure_loudness(wav_path)

        encode_mp3(
            wav_path,
            job['output'],
            loudness=loudness,
            sample_rate=sample_rate,
        )

        duration = probe_duration(job['output'])
        tempo = 1.0
        window = float(job.get('window') or 0)

        # Se a fala ultrapassar a janela, acelera até o limite de 1,15x.
        if window > 0 and duration > window + FIT_TOLERANCE:
            tempo = min(MAX_ATEMPO, duration / window)

            encode_mp3(
                wav_path,
                job['output'],
                tempo=tempo,
                loudness=loudness,
                sample_rate=sample_rate,
            )

            duration = probe_duration(job['output'])

        if not os.path.exists(job['output']) or os.path.getsize(job['output']) == 0:
            raise RuntimeError('Arquivo de áudio gerado está vazio.')

        return {
            'success': True,
            'duration': round(duration, 1),
            'tempo': round(tempo, 3),
        }

    finally:
        if os.path.exists(wav_path):
            os.remove(wav_path)


class Synthesizer:
    """Mantém o modelo Piper carregado durante toda a síntese em lote."""

    def __init__(self, model_path: str, config_path: str, device: str):
        self.voice, self.device = load_model(model_path, config_path, device)

    def run_batch(self, jobs: list) -> None:
        for job in jobs:
            try:
                result = synthesize(self.voice, job)
            except Exception as err:
                result = {'success': False, 'error': str(err)}

            emit(event='item', id=job['id'], **result)

        emit(event='done')


def main() -> None:
    parser = argparse.ArgumentParser(description='Piper TTS Worker')
    parser.add_argument('--jobs', required=True, help='Arquivo JSON com os blocos a sintetizar')
    parser.add_argument('--model', required=True, help='Caminho do modelo Piper (.onnx)')
    parser.add_argument('--config', required=True, help='Caminho da configuração do modelo Piper (.json)')
    parser.add_argument('--device', default='cpu', choices=['cpu', 'cuda'])
    args = parser.parse_args()

    try:
        emit(event='loading')
        synth = Synthesizer(args.model, args.config, args.device)
        emit(event='loaded', device=synth.device)
    except Exception as err:
        emit(event='fatal', error=f'Falha ao carregar o Piper: {err}')
        sys.exit(1)

    with open(args.jobs, encoding='utf-8') as fh:
        jobs = json.load(fh)

    synth.run_batch(jobs)


if __name__ == '__main__':
    main()
