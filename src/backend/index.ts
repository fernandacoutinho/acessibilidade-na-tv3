/**
 * Backend API Core Server Entry Point (Port 3001)
 * 
 * Núcleo da aplicação:
 * - Express REST API
 * - Autenticação por Passphrase
 * - Gestão de Projetos & Assets Isolados
 * - Plugins locais: Whisper, Gemma/Ollama, Chatterbox e Piper
 * - Fila de Tarefas Assíncronas (/api/tasks)
 */

import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { pluginManager } from './plugins/PluginManager';
import { createAIAudioDescriptionPlugins } from '../plugins/ai-audio-description';
import { WhisperAsrPlugin } from '../plugins/whisper-asr';
import { ChatterboxTTSPlugin } from '../plugins/chatterbox-tts';
import { PiperTTSPlugin } from '../plugins/piper-tts';
import { localStorageManager } from './storage/localStorage';
import authRoutes from './routes/authRoutes';
import projectRoutes from './routes/projectRoutes';
import assetRoutes from './routes/assetRoutes';
import taskRoutes from './routes/taskRoutes';
import pluginRoutes from './routes/pluginRoutes';
import playerRoutes from './routes/playerRoutes';
import { initializeCatalogProjects } from './services/catalogProjectBootstrap';

const app = express();
const PORT = process.env.PORT || 3001;

const BASE_PATH = (process.env.BASE_PATH || '').replace(/\/+$/, '');

// Middleware
app.use(express.json({ limit: '500mb' }));
app.use(express.urlencoded({ extended: true, limit: '500mb' }));

// Servir arquivos estáticos de uploads e outputs gerados (compatibilidade legada)
app.use('/uploads', express.static(localStorageManager.getLegacyUploadsDir()));
app.use('/outputs', express.static(localStorageManager.getLegacyOutputsDir()));
if (BASE_PATH) {
  app.use(`${BASE_PATH}/uploads`, express.static(localStorageManager.getLegacyUploadsDir()));
  app.use(`${BASE_PATH}/outputs`, express.static(localStorageManager.getLegacyOutputsDir()));
}

createAIAudioDescriptionPlugins().forEach((plugin) => pluginManager.register(plugin));
pluginManager.register(new WhisperAsrPlugin());
pluginManager.register(new ChatterboxTTSPlugin());
pluginManager.register(new PiperTTSPlugin());
initializeCatalogProjects();

// Rotas de API Unificadas
const apiRouter = express.Router();
apiRouter.use('/auth', authRoutes);
apiRouter.use('/projects', projectRoutes);
apiRouter.use('/assets', assetRoutes);
apiRouter.use('/tasks', taskRoutes);
apiRouter.use('/plugins', pluginRoutes);
apiRouter.use('/player', playerRoutes);

// Endpoint de Status do Servidor e Plugins Registrados
apiRouter.get('/health', (req, res) => {
  res.json({
    status: 'online',
    basePath: BASE_PATH || '/',
    serverTime: new Date().toISOString(),
    plugins: pluginManager.listPlugins(),
  });
});

// Registrar API na raiz e no BASE_PATH se configurado
app.use('/api', apiRouter);
if (BASE_PATH) {
  app.use(`${BASE_PATH}/api`, apiRouter);
}

// Process safety handlers to prevent server crashes on stream/network disconnects
process.on('uncaughtException', (err) => {
  console.error('🔥 [Backend CRITICAL] Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('🔥 [Backend CRITICAL] Unhandled Rejection at:', promise, 'reason:', reason);
});

// Servir arquivos estáticos do frontend de produção (dist) quando disponível
const DIST_DIR = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(DIST_DIR)) {
  if (BASE_PATH) {
    app.use(BASE_PATH, express.static(DIST_DIR));
    app.get(BASE_PATH, (req, res) => {
      res.redirect(`${BASE_PATH}/`);
    });
  }
  app.use(express.static(DIST_DIR));

  app.use((req, res, next) => {
    const isApi = req.path.startsWith('/api') || (BASE_PATH && req.path.startsWith(`${BASE_PATH}/api`));
    const isUploads = req.path.startsWith('/uploads') || (BASE_PATH && req.path.startsWith(`${BASE_PATH}/uploads`));
    const isOutputs = req.path.startsWith('/outputs') || (BASE_PATH && req.path.startsWith(`${BASE_PATH}/outputs`));

    if (isApi || isUploads || isOutputs) {
      return next();
    }

    if (BASE_PATH && !req.path.startsWith(BASE_PATH)) {
      if (req.path === '/') {
        return res.redirect(`${BASE_PATH}/`);
      }
      return next();
    }

    // Do not return index.html for static assets that weren't found
    if (req.path.match(/\.(js|css|json|png|jpg|jpeg|gif|svg|ico|woff|woff2|ttf|eot)(\?.*)?$/)) {
      return res.status(404).send('Asset Not Found');
    }

    // Prevent caching of index.html so the browser always fetches the latest module scripts
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Global Express Error Middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('❌ [Express Global Error]', err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Erro interno no servidor.',
  });
});

const server = app.listen(Number(PORT), '127.0.0.1', (err?: Error) => {
  // Express 5 chama o callback com o erro (ex.: porta ocupada por outra instância) em vez de lançar
  if (err) {
    const inUse = (err as NodeJS.ErrnoException).code === 'EADDRINUSE';
    console.error(
      inUse
        ? `❌ A porta ${PORT} já está em uso — provavelmente outra instância do backend ainda está rodando. Encerre-a e tente de novo.`
        : `❌ Falha ao iniciar o servidor: ${err.message}`
    );
    process.exit(1);
  }
  console.log(`=======================================================`);
  console.log(`🚀 Servidor Backend Núcleo Rodando na Porta ${PORT}`);
  console.log(`📡 URL API: http://localhost:${PORT}/api`);
  console.log(`🔌 Plugins Ativos: ${pluginManager.listPlugins().map((p) => p.name).join(', ')}`);
  console.log(`🔒 Autenticação Passphrase Ativa`);
  console.log(`=======================================================`);
});

// Configura timeouts longos para uploads de vídeos grandes e pipelines de IA
server.timeout = 15 * 60 * 1000; // 15 minutos
server.requestTimeout = 15 * 60 * 1000;
server.headersTimeout = 16 * 60 * 1000;
server.keepAliveTimeout = 65000;

