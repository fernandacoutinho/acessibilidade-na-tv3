import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const venvDir = path.join(rootDir, '.venv');
const requirements = [
  path.join(
    rootDir,
    'src',
    'plugins',
    'whisper-asr',
    'python',
    'requirements.txt'
  ),
  path.join(
    rootDir,
    'src',
    'plugins',
    'ai-audio-description',
    'python',
    'requirements.txt'
  ),
  path.join(rootDir, 'src', 'plugins', 'piper-tts', 'requirements.txt'),
];

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: false,
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} terminou com código ${result.status}.`);
  }
}

function findPython() {
  const candidates = process.platform === 'win32'
    ? [{ command: 'py', args: ['-3.12'] }, { command: 'python', args: [] }]
    : [{ command: 'python3', args: [] }, { command: 'python', args: [] }];

  for (const candidate of candidates) {
    const result = spawnSync(
      candidate.command,
      [...candidate.args, '-c', 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")'],
      { cwd: rootDir, encoding: 'utf8', shell: false }
    );

    if (result.status !== 0 || result.error) {
      continue;
    }

    const [major, minor] = result.stdout.trim().split('.').map(Number);
    if (major === 3 && minor >= 10 && minor <= 12) {
      return candidate;
    }
  }

  throw new Error(
    'Python 3.10, 3.11 ou 3.12 não foi encontrado. No Windows, instale Python 3.12 e o Python Launcher.'
  );
}

try {
  const python = findPython();
  const venvPython = process.platform === 'win32'
    ? path.join(venvDir, 'Scripts', 'python.exe')
    : path.join(venvDir, 'bin', 'python');

  console.log(`Usando ${python.command} ${python.args.join(' ')} para preparar o ambiente local.`);

  if (!fs.existsSync(venvPython)) {
    run(python.command, [...python.args, '-m', 'venv', venvDir]);
  }

  run(venvPython, ['-m', 'pip', 'install', '--upgrade', 'pip']);
  run(venvPython, ['-m', 'pip', 'install', '--no-cache-dir', ...requirements.flatMap((file) => ['-r', file])]);

  console.log('Ambiente Python local pronto em .venv.');
} catch (error) {
  console.error(`Falha ao configurar o ambiente Python: ${error.message}`);
  process.exitCode = 1;
}
