# Geracao local de roteiro AD

Este plugin usa o engine `aiad_engine` para criar um roteiro de audiodescricao a partir de um video.
As falas vêm de uma legenda convencional ou, se não houver legenda, do faster-whisper local. O
Gemma analisa os frames e gera descrições para as pausas.

## Dependencias

- Ollama em `http://127.0.0.1:11434`, com o modelo configurado em `AIAD_LOCAL_MODEL`.
- Ambiente `.venv` criado por `npm run setup:python`.
- FFmpeg disponível no `PATH`.

O Ollama é acessado pela API compatível com OpenAI em `/v1`, mas não exige chave de API. Os frames
permanecem na máquina local. O áudio falado é gerado separadamente pelo plugin Chatterbox TTS.

Variáveis opcionais em `.env`:

| Variável | Padrão | Uso |
|---|---|---|
| `AIAD_LOCAL_BASE_URL` | `http://127.0.0.1:11434/v1` | Endereço local do Ollama |
| `AIAD_LOCAL_MODEL` | `gemma3:4b` | Modelo multimodal |
| `AIAD_LOCAL_MAX_FRAMES` | `4` | Limite de frames por pausa |
| `AIAD_LOCAL_TEMPERATURE` | `0.2` | Temperatura de geração |
| `AIAD_WHISPER_MODEL` | `small` | Whisper usado sem legenda |
| `AIAD_WORDS_PER_SECOND` | `3.2` | Tamanho aproximado das descrições |
| `AIAD_MIN_GAP` | `1.2` | Pausa mínima para inserir uma descrição |

O roteiro gerado deve ser revisado: modelos locais podem omitir detalhes ou descrever incorretamente
uma cena. Os testes do engine podem ser executados com `python -m unittest tests` dentro da pasta
`python`.

`python/aiad_engine/` contém código derivado do projeto MIT
[microsoft/ai-audio-descriptions](https://github.com/microsoft/ai-audio-descriptions); consulte
`LICENSE.md` e `NOTICE.md` antes de alterá-lo.
