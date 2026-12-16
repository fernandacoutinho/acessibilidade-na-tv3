import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { localStorageManager } from '../storage/localStorage';

describe('isolamento do storage nos testes', () => {
  it('usa um diretório temporário em vez do storage/ real', () => {
    const baseDir = localStorageManager.getBaseStorageDir();

    expect(baseDir).not.toBe(path.resolve(process.cwd(), 'storage'));
    expect(baseDir.startsWith(path.resolve(os.tmpdir()))).toBe(true);
  });
});
