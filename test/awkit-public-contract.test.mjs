/**
 * Public-mirror contract tests for @aitherium/awkit (zero external test deps, runs under `node --test`).
 *
 * Pins:
 *  1. `scripts/gen-elements.mjs --check` stays fresh (no drift between src/elements/ and registry.generated.ts).
 *  2. Every subpath in `package.json` `exports` and `publishConfig.exports` matches 1:1 and resolves to real files.
 *  3. Canonical Genesis URL resolver (`dist/lib/genesisUrl.js`) honors precedence and rejects MCP-only gateways.
 *  4. Public WASP stub (`dist/webml/bonsai/wasp.js`) fails closed with `WaspUnavailableError` and `WASP_AVAILABLE === false`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('elements registry is up to date (gen-elements --check)', () => {
  const res = spawnSync(process.execPath, [path.join(root, 'scripts', 'gen-elements.mjs'), '--check'], {
    encoding: 'utf8',
  });
  assert.equal(res.status, 0, res.stderr || res.stdout);
});

test('package.json exports and publishConfig.exports agree 1:1 and point at real source files', () => {
  const expKeys = Object.keys(pkg.exports).sort();
  const pubKeys = Object.keys(pkg.publishConfig.exports).sort();
  assert.deepEqual(expKeys, pubKeys, 'exports and publishConfig.exports must expose identical subpaths');

  for (const [subpath, target] of Object.entries(pkg.exports)) {
    if (subpath.includes('*')) continue;
    const files = typeof target === 'string' ? [target] : Object.values(target).flat();
    for (const rel of files) {
      if (typeof rel !== 'string' || rel.includes('*')) continue;
      assert.ok(fs.existsSync(path.join(root, rel)), `${subpath} -> ${rel} must exist on disk`);
    }
  }
  assert.ok('./webml/bonsai/wasp' in pkg.exports, 'awkit must export ./webml/bonsai/wasp for @aitherium/awasp');
});

test('built dist/ exports exist when dist/ is present', () => {
  const distDir = path.join(root, 'dist');
  if (!fs.existsSync(distDir)) return;
  for (const [subpath, target] of Object.entries(pkg.publishConfig.exports)) {
    if (subpath.includes('*')) continue;
    const files = typeof target === 'string' ? [target] : Object.values(target).flat();
    for (const rel of files) {
      if (typeof rel !== 'string' || rel.includes('*')) continue;
      assert.ok(fs.existsSync(path.join(root, rel)), `published ${subpath} -> ${rel} must exist after build`);
    }
  }
});

test('genesisUrl resolves canonical precedence and rejects MCP-only gateways', async () => {
  const modPath = path.join(root, 'dist', 'lib', 'genesisUrl.js');
  if (!fs.existsSync(modPath)) return;
  const g = await import(pathToFileURL(modPath).href);

  assert.equal(g.resolveGenesisBase({}), 'https://api.aitherium.com/api/genesis');
  assert.equal(g.resolveGenesisDataBase({}), 'https://api.aitherium.com/api/bridge/genesis');
  assert.equal(
    g.resolveGenesisBase({ AITHER_GENESIS_URL: 'https://genesis.internal:8443/' }),
    'https://genesis.internal:8443',
  );
  assert.equal(
    g.resolveGenesisBase({ AITHER_API_URL: 'https://api.custom.test/' }),
    'https://api.custom.test',
  );
  assert.equal(
    g.resolveGenesisBase({ AITHER_PORTAL_URL: 'https://portal.custom.test/' }),
    'https://portal.custom.test/api/genesis',
  );

  // MCP-only hosts and loopback :8182 must NEVER be accepted as Genesis bases.
  assert.equal(g.namesMcpGateway('https://mcp.aitherium.com'), true);
  assert.equal(g.namesMcpGateway('https://gateway.aitherium.com'), true);
  assert.equal(g.namesMcpGateway('http://127.0.0.1:8182'), true);
  assert.equal(g.namesMcpGateway('http://localhost:8182/mcp'), true);
  assert.equal(g.namesMcpGateway('http://127.0.0.1:8001'), false);
  assert.equal(
    g.resolveGenesisBase({ AITHER_API_URL: 'https://mcp.aitherium.com' }),
    'https://api.aitherium.com/api/genesis',
  );
  assert.equal(
    g.resolveGenesisBase({ AITHER_GENESIS_URL: 'http://127.0.0.1:8182' }),
    'https://api.aitherium.com/api/genesis',
  );
  assert.equal(
    g.resolveGenesisBase({
      AITHER_MCP_URL: 'https://custom-mcp.internal:9999',
      AITHER_API_URL: 'https://custom-mcp.internal:9999',
    }),
    'https://api.aitherium.com/api/genesis',
  );
});

test('public webml/bonsai/wasp stub fails closed honestly', async () => {
  const modPath = path.join(root, 'dist', 'webml', 'bonsai', 'wasp.js');
  if (!fs.existsSync(modPath)) return;
  const wasp = await import(pathToFileURL(modPath).href);

  assert.equal(wasp.WASP_AVAILABLE, false);
  assert.throws(() => wasp.deviceBudget(), wasp.WaspUnavailableError);
  await assert.rejects(() => wasp.fetchWaspManifest('https://weights.aitherium.com/x.gguf'), wasp.WaspUnavailableError);
  await assert.rejects(() => wasp.openWaspSource({ urls: ['https://weights.aitherium.com/x.gguf'] }), wasp.WaspUnavailableError);
  await assert.rejects(
    () => wasp.uploadStreaming(null, async () => new Uint8Array(), { name: 't', offset: 0, byteLength: 0 }),
    wasp.WaspUnavailableError,
  );
});
