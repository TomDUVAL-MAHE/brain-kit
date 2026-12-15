import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeSandbox, runJson, scripts, kitRoot } from './helpers/sandbox.mjs';
import { listPacks, listTree, parsePackList, brainPacks } from '../install/scripts/lib/brain.mjs';

const DATE = '2026-01-15';

function buildExample(sandbox, pack, name = 'brain') {
  return runJson(scripts.buildBrain, ['--name', name, '--parent', sandbox.home, '--pack', pack, '--as-example', '--date', DATE], {
    env: sandbox.env,
  });
}

function combinations(items) {
  const result = [];
  for (let mask = 1; mask < 2 ** items.length; mask += 1) result.push(items.filter((_, i) => mask & (2 ** i)));
  return result;
}

test('pack lists keep their order and drop duplicates and blanks', () => {
  assert.deepEqual(parsePackList('developer'), ['developer']);
  assert.deepEqual(parsePackList(' developer, clients ,developer,,'), ['developer', 'clients']);
  assert.deepEqual(parsePackList(''), []);
  assert.deepEqual(brainPacks({ pack: 'designer' }), ['designer']);
  assert.deepEqual(brainPacks({ pack: 'designer,clients', packs: ['designer', 'clients'] }), ['designer', 'clients']);
  assert.deepEqual(brainPacks(null), []);
});

test('packs share no file except their hub', () => {
  const owners = new Map();
  for (const pack of listPacks()) {
    for (const rel of listTree(path.join(kitRoot, 'packs', pack, 'files'))) {
      if (rel === 'system/pack.md') continue;
      assert.ok(!owners.has(rel), `${rel} is in both ${owners.get(rel)} and ${pack}`);
      owners.set(rel, pack);
    }
  }
});

test('a single pack builds exactly as before', () => {
  const sandbox = makeSandbox();
  try {
    const { status, json } = buildExample(sandbox, 'developer');
    assert.equal(status, 0, JSON.stringify(json));
    const brain = path.join(sandbox.home, 'brain');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(brain, 'system', 'brain.json'), 'utf8')), {
      version: 1,
      name: 'brain',
      pack: 'developer',
      created: DATE,
    });
    const source = fs.readFileSync(path.join(kitRoot, 'packs', 'developer', 'files', 'system', 'pack.md'), 'utf8');
    const expected = source.split('__CREATED__').join(DATE).split('__PACK_LABEL__').join('Développeur');
    assert.equal(fs.readFileSync(path.join(brain, 'system', 'pack.md'), 'utf8'), expected);
  } finally {
    sandbox.cleanup();
  }
});

test('every combination of packs builds a valid brain', () => {
  const sandbox = makeSandbox();
  try {
    for (const combo of combinations(listPacks())) {
      const name = `brain-${combo.join('-')}`;
      const { status, json } = buildExample(sandbox, combo.join(','), name);
      assert.equal(status, 0, `${combo}: ${JSON.stringify(json)}`);
      assert.deepEqual(json.packs, combo);
      const brain = path.join(sandbox.home, name);
      const verified = runJson(scripts.verify, ['--brain', brain, '--skip', 'git,config'], { env: sandbox.env });
      assert.equal(verified.status, 0, `${combo}: ${verified.stdout}`);
      const hub = fs.readFileSync(path.join(brain, 'system', 'pack.md'), 'utf8');
      if (combo.length > 1) {
        const meta = JSON.parse(fs.readFileSync(path.join(brain, 'system', 'brain.json'), 'utf8'));
        assert.deepEqual(meta.packs, combo);
        assert.match(hub, /^# Paquets des métiers : /m);
        assert.equal((hub.match(/^## /gm) || []).length, combo.length);
      }
    }
  } finally {
    sandbox.cleanup();
  }
});

test('the clients pack brings its folder, its templates and its skill', () => {
  const sandbox = makeSandbox();
  try {
    assert.equal(buildExample(sandbox, 'developer,designer,product,clients').status, 0);
    const brain = path.join(sandbox.home, 'brain');
    for (const rel of ['clients/clients.md', 'templates/client.md', 'templates/client-request.md', 'system/skills/client-log/SKILL.md', '.claude/skills/client-log/SKILL.md']) {
      assert.ok(fs.existsSync(path.join(brain, ...rel.split('/'))), `${rel} should exist`);
    }
    assert.match(fs.readFileSync(path.join(brain, 'system', 'pack.md'), 'utf8'), /## Relation client/);
  } finally {
    sandbox.cleanup();
  }
});

test('build-brain refuses a list holding an unknown pack', () => {
  const sandbox = makeSandbox();
  try {
    const { status, stdout } = buildExample(sandbox, 'developer,astronaut');
    assert.equal(status, 2);
    assert.match(stdout, /astronaut/);
    assert.ok(!fs.existsSync(path.join(sandbox.home, 'brain')));
  } finally {
    sandbox.cleanup();
  }
});
