/**
 * Automated Multi-User & Project Isolation Tests
 * 
 * Executa testes end-to-end nas rotas da API:
 * 1. Acesso sem autenticação (401)
 * 2. Login com passphrase incorreta (401)
 * 3. Login com passphrase correta (200 + token)
 * 4. Logout (revogação de token)
 * 5. Criação de Projeto
 * 6. Listagem de Projetos
 * 7. Obtenção de Projeto e Assets
 * 8. Atualização de metadados do Projeto
 * 9. Isolamento de Diretórios de Armazenamento por Projeto
 * 10. Criação de Tarefas Assíncronas contextualizadas por Projeto
 * 11. Exclusão de Projeto e Limpeza de Dados
 */

import http from 'http';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from '../routes/authRoutes';
import projectRoutes from '../routes/projectRoutes';
import assetRoutes from '../routes/assetRoutes';
import taskRoutes from '../routes/taskRoutes';
import pluginRoutes from '../routes/pluginRoutes';
import { localStorageManager } from '../storage/localStorage';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const apiRouter = express.Router();
apiRouter.use('/auth', authRoutes);
apiRouter.use('/projects', projectRoutes);
apiRouter.use('/assets', assetRoutes);
apiRouter.use('/tasks', taskRoutes);
apiRouter.use('/plugins', pluginRoutes);
apiRouter.get('/health', (req, res) => {
  res.json({ status: 'online' });
});

app.use('/api', apiRouter);
app.use('/test/api', apiRouter);

const TEST_PORT = 3099;
let server: http.Server;
let baseUrl = `http://localhost:${TEST_PORT}/api`;

async function request(
  endpoint: string,
  method: string = 'GET',
  body?: any,
  token?: string
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  return { status: res.status, data };
}

async function runTests() {
  console.log('===========================================================');
  console.log('🧪 Iniciando Bateria de Testes: Autenticação & Projetos');
  console.log('===========================================================');

  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, testName: string) => {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName}`);
      failed++;
    }
  };

  // 1. Acesso sem autenticação
  {
    const res = await request('/projects');
    assert(res.status === 401, '1. Requisição a /api/projects sem token retorna 401');
  }

  // 2. Login com passphrase incorreta
  {
    const res = await request('/auth/login', 'POST', { passphrase: 'senha_errada_123' });
    assert(res.status === 401 && res.data.success === false, '2. Login com passphrase incorreta retorna 401');
  }

  // 3. Login com passphrase correta
  let authToken = '';
  {
    const passphrase = process.env.APP_PASSPHRASE || 'acessibilidade2026';
    const res = await request('/auth/login', 'POST', { passphrase });
    assert(res.status === 200 && res.data.success === true && !!res.data.token, '3. Login com passphrase correta retorna 200 e token');
    authToken = res.data.token;
  }

  // 4. Validação de sessão ativa
  {
    const res = await request('/auth/verify', 'GET', undefined, authToken);
    assert(res.status === 200 && res.data.authenticated === true, '4. Verificação de sessão com token válido retorna 200');
  }

  // 5. Criação de Projeto
  let createdProjectId = '';
  {
    const res = await request('/projects', 'POST', {
      title: 'Projeto de Teste Automatizado',
      description: 'Validação de persistência e isolamento',
    }, authToken);
    assert(res.status === 201 && res.data.success === true && !!res.data.project.id, '5. Criação de projeto retorna 201 e dados do projeto');
    createdProjectId = res.data.project.id;
  }

  // 6. Listagem de Projetos
  {
    const res = await request('/projects', 'GET', undefined, authToken);
    const found = res.data.projects.some((p: any) => p.id === createdProjectId);
    assert(res.status === 200 && found, '6. Listagem de projetos inclui o projeto recém-criado');
  }

  // 7. Obtenção de Projeto e Assets
  {
    const res = await request(`/projects/${createdProjectId}`, 'GET', undefined, authToken);
    assert(res.status === 200 && res.data.project.id === createdProjectId && Array.isArray(res.data.assets), '7. Consulta de projeto por ID retorna dados e lista de assets');
  }

  // 8. Atualização de metadados do Projeto
  {
    const res = await request(`/projects/${createdProjectId}`, 'PUT', {
      title: 'Projeto Atualizado',
    }, authToken);
    assert(res.status === 200 && res.data.project.metadata.title === 'Projeto Atualizado', '8. Atualização de título persiste');
  }

  // 9. Isolamento Físico de Pastas
  {
    const uploadsDir = localStorageManager.getProjectUploadsDir(createdProjectId);
    const outputsDir = localStorageManager.getProjectOutputsDir(createdProjectId);
    assert(fs.existsSync(uploadsDir) && fs.existsSync(outputsDir), '9. Diretórios isolados storage/projects/<id>/uploads e outputs existem fisicamente');
  }

  // 10. Criação de Tarefa Assíncrona vinculada ao Projeto
  let createdTaskId = '';
  {
    const res = await request('/tasks', 'POST', {
      projectId: createdProjectId,
      capability: 'subtitle.generate',
      inputAssetIds: [],
    }, authToken);
    assert(res.status === 202 && res.data.success === true && res.data.task.projectId === createdProjectId, '10. Tarefa assíncrona criada com vínculo ao projectId');
    createdTaskId = res.data.task.id;
  }

  // 11. Consulta de Tarefa
  {
    const res = await request(`/tasks/${createdTaskId}`, 'GET', undefined, authToken);
    assert(res.status === 200 && res.data.task.id === createdTaskId, '11. Consulta de tarefa por ID retorna status');
  }

  // 12. Exclusão de Projeto
  {
    const res = await request(`/projects/${createdProjectId}`, 'DELETE', undefined, authToken);
    assert(res.status === 200 && res.data.success === true, '12. Exclusão de projeto retorna 200');

    // Confirma que não existe mais
    const getRes = await request(`/projects/${createdProjectId}`, 'GET', undefined, authToken);
    assert(getRes.status === 404, '13. Projeto excluído não é mais encontrado (404)');
  }

  // 14. Logout
  {
    const res = await request('/auth/logout', 'POST', undefined, authToken);
    assert(res.status === 200, '14. Logout retorna 200');

    // Token deve estar invalidado
    const verifyRes = await request('/auth/verify', 'GET', undefined, authToken);
    assert(verifyRes.status === 401, '15. Token revogado retorna 401 após logout');
  }

  // 16. Teste de Subcaminho /test/api/health
  {
    const res = await fetch(`http://localhost:${TEST_PORT}/test/api/health`);
    const data = await res.json();
    assert(res.status === 200 && data.status === 'online', '16. Endpoint /test/api/health responde com 200 e status online');
  }

  // 17. Teste de Login sob /test/api/auth/login
  {
    const res = await fetch(`http://localhost:${TEST_PORT}/test/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passphrase: process.env.APP_PASSPHRASE || 'acessibilidade2026' }),
    });
    const data = await res.json();
    assert(res.status === 200 && data.success === true && !!data.token, '17. Login sob /test/api/auth/login retorna 200 e token');
  }

  console.log('===========================================================');
  console.log(`🏁 Resultados: ${passed} passaram, ${failed} falharam.`);
  console.log('===========================================================');

  server.close();
  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

server = app.listen(TEST_PORT, () => {
  runTests();
});
