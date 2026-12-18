import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

describe('catalog project bootstrap', () => {
  it('creates portable projects and static assets idempotently in fresh storage', () => {
    const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tv3-catalog-bootstrap-'));
    const storageDir = path.join(testRoot, 'storage');
    const script = `
      import { contents, getContentProjectId } from './src/frontend/data/contents.js';
      import { assetService } from './src/backend/services/assetService.ts';
      import { initializeCatalogProjects } from './src/backend/services/catalogProjectBootstrap.ts';
      import { playerAccessibilityService } from './src/backend/services/playerAccessibilityService.ts';
      import { projectService } from './src/backend/services/projectService.ts';

      initializeCatalogProjects();
      const firstAssetCount = assetService.listAssets().length;
      initializeCatalogProjects();
      const entries = contents.filter((content) => content.videoUrl).map((content) => {
        const projectId = getContentProjectId(content);
        const project = projectService.getProject(projectId);
        const video = project?.activeVideoAssetId
          ? assetService.getAsset(project.activeVideoAssetId)
          : undefined;
        const resources = playerAccessibilityService.getResources(content.id).resources;
        return {
          id: content.id,
          projectId,
          hasProject: Boolean(project),
          hasVideo: video?.type === 'video',
          cc: resources.cc.state,
          cwi: resources.cwi.state,
          assetCount: assetService.listAssets(projectId).length,
        };
      });
      console.log(JSON.stringify({
        entries,
        firstAssetCount,
        secondAssetCount: assetService.listAssets().length,
      }));
    `;

    try {
      const output = execFileSync(
        process.execPath,
        ['--import', 'tsx', '--input-type=module', '-e', script],
        {
          cwd: process.cwd(),
          env: { ...process.env, STORAGE_DIR: storageDir },
          encoding: 'utf-8',
        }
      );
      const result = JSON.parse(output.trim());

      assert.equal(result.entries.length, 2);
      for (const entry of result.entries) {
        assert.equal(entry.hasProject, true, `${entry.id} has a seeded project`);
        assert.equal(entry.hasVideo, true, `${entry.id} has a registered video asset`);
        assert.ok(entry.assetCount >= 1);
      }
      assert.equal(result.secondAssetCount, result.firstAssetCount);
      assert.equal(
        result.entries.find((entry: { id: string }) => entry.id === 'scooby-doo')?.cc,
        'available'
      );
      assert.equal(
        result.entries.find((entry: { id: string }) => entry.id === 'scooby-doo')?.cwi,
        'available'
      );
    } finally {
      fs.rmSync(testRoot, { recursive: true, force: true });
    }
  });
});
