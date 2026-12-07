import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeSandbox, runJson, runNode, scripts } from './helpers/sandbox.mjs';

function builtBrain(sandbox, pack = 'developer') {
  const result = runJson(scripts.buildBrain, ['--name', 'second-brain', '--pack', pack, '--date', '2026-01-15'], {
    env: sandbox.env,
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return path.join(sandbox.home, 'second-brain');
}

function failedIds(json) {
  return json.checks.filter((check) => check.status === 'fail').map((check) => check.id);
}

for (const pack of ['developer', 'designer', 'product']) {
  test(`verify accepts a freshly built ${pack} brain`, () => {
    const sandbox = makeSandbox();
    try {
      const brain = builtBrain(sandbox, pack);
      const { status, json } = runJson(scripts.verify, ['--brain', brain], { env: sandbox.env });
      assert.deepEqual(failedIds(json), []);
      assert.equal(status, 0);
      assert.equal(json.ok, true);
    } finally {
      sandbox.cleanup();
    }
  });
}

test('verify finds the brain through the machine config and prints French', () => {
  const sandbox = makeSandbox();
  try {
    builtBrain(sandbox);
    const { status, stdout } = runNode(scripts.verify, [], { env: sandbox.env });
    assert.equal(status, 0, stdout);
    assert.match(stdout, /Résultat : le cerveau est conforme\./);
  } finally {
    sandbox.cleanup();
  }
});

test('verify reports a broken link, a missing file and a stale skill copy', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    fs.appendFileSync(path.join(brain, 'Home.md'), '\nVoir [[note-qui-n-existe-pas]].\n');
    fs.rmSync(path.join(brain, 'templates', 'meeting.md'));
    fs.appendFileSync(path.join(brain, 'system', 'skills', 'capture', 'SKILL.md'), '\nUne ligne de plus.\n');
    const { status, json } = runJson(scripts.verify, ['--brain', brain], { env: sandbox.env });
    assert.equal(status, 1);
    assert.deepEqual(failedIds(json).sort(), ['copies', 'links', 'tree']);
  } finally {
    sandbox.cleanup();
  }
});

test('verify reports a skill with an extra frontmatter key', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const skill = path.join(brain, 'system', 'skills', 'capture', 'SKILL.md');
    fs.writeFileSync(skill, fs.readFileSync(skill, 'utf8').replace('---\n', '---\nmodel: fast\n'));
    const { json } = runJson(scripts.verify, ['--brain', brain, '--skip', 'copies'], { env: sandbox.env });
    assert.deepEqual(failedIds(json), ['skills']);
  } finally {
    sandbox.cleanup();
  }
});

test('verify fails when the machine config is missing or points elsewhere', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const config = path.join(sandbox.home, '.brain-kit', 'config.json');
    fs.writeFileSync(config, JSON.stringify({ version: 1, brain_path: path.join(sandbox.home, 'elsewhere') }));
    assert.deepEqual(failedIds(runJson(scripts.verify, ['--brain', brain], { env: sandbox.env }).json), ['config']);
    fs.rmSync(config);
    assert.deepEqual(failedIds(runJson(scripts.verify, ['--brain', brain], { env: sandbox.env }).json), ['config']);
    assert.equal(runJson(scripts.verify, ['--brain', brain, '--skip', 'config'], { env: sandbox.env }).status, 0);
  } finally {
    sandbox.cleanup();
  }
});

test('verify fails on a folder that is not a brain', () => {
  const sandbox = makeSandbox();
  try {
    const empty = path.join(sandbox.home, 'empty');
    fs.mkdirSync(empty);
    const { status, json } = runJson(scripts.verify, ['--brain', empty], { env: sandbox.env });
    assert.equal(status, 1);
    assert.ok(failedIds(json).includes('meta'));
  } finally {
    sandbox.cleanup();
  }
});
