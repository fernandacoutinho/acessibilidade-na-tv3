# aiad_engine

Código copiado de [microsoft/ai-audio-descriptions](https://github.com/microsoft/ai-audio-descriptions),
commit `be76687` (2026-08-31), pasta `engine/`. Licença MIT (ver `LICENSE.md`).

Mantido o mais próximo possível do original para facilitar atualizações:

- `ad.py`, `ffmpeg.py`, `vtt.py`: sem alterações além dos imports (`engine` → `aiad_engine`).
- `vlm.py`: é o `engine/openai.py` original, renomeado para não confundir com o pacote `openai`.
- `speech.py` (Azure Speech) **não** foi copiado: a transcrição usa `../local_asr.py` (faster-whisper).

Idioma do prompt e número de frames são configurados em `../generate_script.py`
sobrescrevendo as constantes do módulo (`SYSTEM_PROMPT`, `MAX_GAP_FRAMES`, `MAX_CATCHUP_FRAMES`).

Por ser código de terceiros, esta pasta está isenta do limite de 350 linhas do AGENTS.md.
