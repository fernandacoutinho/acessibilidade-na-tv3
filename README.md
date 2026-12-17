# Acessibilidade na TV

Protótipo de player de vídeo com recursos de acessibilidade e pipelines locais de geração:

- Legendas convencionais com faster-whisper.
- Roteiro de audiodescrição com Gemma via Ollama.
- Áudio de audiodescrição com Piper TTS local; Chatterbox está disponível como alternativa opcional.
- Exibição de arquivos CWI existentes; a geração de CWI está desativada.

## Executar localmente

Consulte [GUIA_EXECUCAO.md](./GUIA_EXECUCAO.md) para instalar dependências e iniciar a aplicação.

Comandos principais:

```bash
npm install
npm run setup:python
npm run dev:all
```

O Ollama e o modelo Gemma precisam estar instalados para gerar roteiros AD. O Piper usa o ambiente
Python principal; o modelo de voz pt-BR está incluído no projeto. O Chatterbox é opcional e usa um
ambiente Python separado, preparado com `npm run setup:chatterbox`.

O player TV 3.0 em `src/frontend` consulta a API para os recursos de acessibilidade dos conteúdos e
permite solicitar geração de CC e AD. CWI pode ser exibida quando já existe, mas não é gerada.
