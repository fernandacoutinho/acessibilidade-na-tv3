# Execucao local

Este projeto mantém o player de demonstração e uma API local para os pipelines de acessibilidade.
O backend escuta somente em `127.0.0.1`.

## Estrutura do código

- `src/frontend/`: player e interface.
- `src/backend/`: API, serviços, modelos e gerenciamento dos plugins.
- `src/plugins/`: implementações locais de Whisper, audiodescrição com Ollama/Gemma e síntese com Chatterbox.

## Requisitos

- Node.js 20.19+ ou 22.12+ e npm.
- Python 3.10–3.12 para Whisper e geração do roteiro AD.
- FFmpeg disponível no `PATH`.
- Ollama e o modelo Gemma para gerar roteiros AD.

Para gerar áudio AD, também é necessário instalar o ambiente separado do Chatterbox. A instalação
baixa dependências grandes e o modelo ocupa cerca de 3 GB no primeiro uso.

## Configuração

Na raiz do projeto:

```powershell
npm install
Copy-Item .env.example .env (ou cp .env.example .env)
npm run setup:python
```

Edite `.env` se necessário. Ollama não precisa de API key. Instale e inicie o Ollama e baixe o
modelo configurado:

```powershell
ollama pull gemma3:4b
```

O Ollama deve responder em `http://127.0.0.1:11434`. O modelo Whisper é baixado na primeira
transcrição.

Para habilitar a síntese local com Chatterbox, instale Python 3.11 ou 3.12 e rode:

```powershell
npm run setup:chatterbox
```

Esse comando cria `.venv-chatterbox` separado do ambiente Whisper/AD. O Chatterbox pode usar CUDA
quando encontra uma GPU NVIDIA compatível; sem isso, usa CPU e pode ser lento.

## Iniciar

```powershell
npm run dev:all
```

- Player de demonstração: <http://localhost:5173>
- API e plugins: <http://localhost:3001/api/health>

O endpoint de health lista os plugins disponíveis. A API exige a passphrase configurada em
`APP_PASSPHRASE`. O player ainda usa dados de demonstração e não aciona os pipelines.

## Pastas locais

`storage/`, `uploads/`, `outputs/`, `.venv/` e `.venv-chatterbox/` são gerados localmente e não devem
ser commitados.
