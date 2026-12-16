# Acessibilidade na TV

Protótipo de player de vídeo com recursos de acessibilidade e pipelines locais de geração:

- Legendas convencionais com faster-whisper.
- Roteiro de audiodescrição com Gemma via Ollama.
- Áudio de audiodescrição com Chatterbox TTS local.
- Exibição de arquivos CWI existentes; a geração de CWI está desativada.

## Executar localmente

Consulte [GUIA_EXECUCAO.md](./GUIA_EXECUCAO.md) para instalar dependências e iniciar a aplicação.

Comandos principais:

```bash
npm install
npm run setup:python
npm run dev:all
```

O Ollama e o modelo Gemma precisam estar instalados para gerar roteiros AD. A síntese de voz
Chatterbox é opcional e usa um ambiente Python separado, preparado com `npm run setup:chatterbox`.

O player em `src/frontend` ainda usa conteúdo de demonstração; ele não está conectado às APIs dos
pipelines.
