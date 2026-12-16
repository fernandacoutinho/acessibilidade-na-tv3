/**
 * Cria o ambiente Python dedicado do plugin chatterbox-tts (.venv-chatterbox).
 *
 * Mantém as dependências do Chatterbox isoladas das do Whisper e da geração de roteiro AD.
 * Instala torch com CUDA 12.4 quando há GPU NVIDIA; senão, a build de CPU.
 */

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const VENV_DIR = path.join(ROOT_DIR, '.venv-chatterbox');
const REQUIREMENTS = path.join(ROOT_DIR, 'src', 'plugins', 'chatterbox-tts', 'requirements.txt');
const isWin = process.platform === 'win32';

function works(cmd) {
  try {
    execSync(cmd, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function findBasePython() {
  const candidates = isWin
    ? ['py -3.11', 'py -3.12', 'python3.11', 'python3.12']
    : ['python3.11', 'python3.12'];
  return candidates.find((c) => works(`${c} --version`));
}

const venvPython = isWin ? path.join(VENV_DIR, 'Scripts', 'python.exe') : path.join(VENV_DIR, 'bin', 'python');

console.log('🗣️  Configurando ambiente do Chatterbox-Multilingual (.venv-chatterbox)');

if (!fs.existsSync(venvPython)) {
  const basePython = findBasePython();
  if (!basePython) {
    console.error('❌ Python 3.11 ou 3.12 não encontrado. Instale um deles e rode novamente.');
    process.exit(1);
  }
  console.log(`📦 Criando venv com: ${basePython}`);
  execSync(`${basePython} -m venv "${VENV_DIR}"`, { stdio: 'inherit', cwd: ROOT_DIR });
}

const pip = `"${venvPython}" -m pip`;
execSync(`${pip} install --upgrade pip`, { stdio: 'inherit' });

const hasNvidia = works('nvidia-smi');
const torchIndex = hasNvidia ? 'https://download.pytorch.org/whl/cu124' : 'https://download.pytorch.org/whl/cpu';
console.log(`🔥 Instalando torch 2.6.0 (${hasNvidia ? 'CUDA 12.4' : 'CPU'})...`);
execSync(`${pip} install torch==2.6.0 torchaudio==2.6.0 --index-url ${torchIndex}`, { stdio: 'inherit' });

console.log('📥 Instalando chatterbox-tts...');
execSync(`${pip} install -r "${REQUIREMENTS}"`, { stdio: 'inherit' });

console.log('\n✅ Pronto! O plugin "Chatterbox Multilingual (Local)" usará este ambiente automaticamente.');
console.log('   O primeiro uso baixa os pesos do modelo (~3 GB) do Hugging Face.');
