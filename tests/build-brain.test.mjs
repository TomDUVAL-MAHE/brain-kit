import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeSandbox, runJson, runNode, scripts, kitRoot } from './helpers/sandbox.mjs';

const DATE = '2026-01-15';

function build(sandbox, extra = [], { name = 'second-brain', pack = 'developer' } = {}) {
  return runJson(scripts.buildBrain, ['--name', name, '--pack', pack, '--date', DATE, ...extra], { env: sandbox.env });
}

function gitIn(dir, args, env) {
  return spawnSync('git', ['-C', dir, ...args], { env, encoding: 'utf8' });
}

test('build-brain creates the brain, the first commit and the machine config', () => {
  const sandbox = makeSandbox();
  try {
    const { status, json } = build(sandbox);
    assert.equal(status, 0, JSON.stringify(json));
    const brain = path.join(sandbox.home, 'second-brain');
    for (const rel of ['AGENTS.md', 'CLAUDE.md', 'Home.md', 'me/who-i-am.md', 'system/pack.md', 'system/brain.json', '.gitignore']) {
      assert.ok(fs.existsSync(path.join(brain, ...rel.split('/'))), `${rel} should exist`);
    }
    assert.match(fs.readFileSync(path.join(brain, 'AGENTS.md'), 'utf8'), /^# second-brain : /);
    assert.match(fs.readFileSync(path.join(brain, 'Home.md'), 'utf8'), new RegExp(`created: ${DATE}`));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(brain, 'system', 'brain.json'), 'utf8')), {
      version: 1,
      name: 'second-brain',
      pack: 'developer',
      created: DATE,
    });
    assert.equal(gitIn(brain, ['rev-list', '--count', 'HEAD'], sandbox.env).stdout.trim(), '1');
    assert.equal(gitIn(brain, ['status', '--porcelain'], sandbox.env).stdout.trim(), '');
    assert.equal(gitIn(brain, ['remote'], sandbox.env).stdout.trim(), '');

    const config = JSON.parse(fs.readFileSync(path.join(sandbox.home, '.brain-kit', 'config.json'), 'utf8'));
    assert.deepEqual(Object.keys(config), ['version', 'brain_path']);
    assert.equal(config.version, 1);
    assert.equal(fs.realpathSync.native(config.brain_path), fs.realpathSync.native(brain));
  } finally {
    sandbox.cleanup();
  }
});

test('build-brain stores no absolute path inside the brain', () => {
  const sandbox = makeSandbox();
  try {
    assert.equal(build(sandbox).status, 0);
    const brain = path.join(sandbox.home, 'second-brain');
    const needle = path.basename(sandbox.root);
    const visit = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === '.git') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) visit(full);
        else assert.ok(!fs.readFileSync(full, 'utf8').includes(needle), `${full} holds an absolute path`);
      }
    };
    visit(brain);
  } finally {
    sandbox.cleanup();
  }
});

test('build-brain accepts a parent folder and a name with spaces and accents', () => {
  const sandbox = makeSandbox();
  try {
    const parent = path.join(sandbox.home, 'Mes notes');
    fs.mkdirSync(parent);
    const { status, json } = build(sandbox, ['--parent', parent], { name: 'Cerveau de Zoé', pack: 'designer' });
    assert.equal(status, 0, JSON.stringify(json));
    assert.ok(fs.existsSync(path.join(parent, 'Cerveau de Zoé', 'templates', 'design-brief.md')));
  } finally {
    sandbox.cleanup();
  }
});

test('build-brain sets the git identity in the brain only when the machine has none', () => {
  const sandbox = makeSandbox({ gitIdentity: false });
  try {
    const refused = build(sandbox);
    assert.equal(refused.status, 1);
    assert.equal(refused.json.code, 'git_identity_missing');
    assert.ok(!fs.existsSync(path.join(sandbox.home, 'second-brain')));

    const { status, json } = build(sandbox, ['--git-name', 'Sam Example', '--git-email', 'sam@example.com']);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.git.identity_set_in_brain, true);
    const brain = path.join(sandbox.home, 'second-brain');
    assert.equal(gitIn(brain, ['config', '--local', 'user.email'], sandbox.env).stdout.trim(), 'sam@example.com');
    assert.equal(fs.readFileSync(sandbox.env.GIT_CONFIG_GLOBAL, 'utf8'), '');
  } finally {
    sandbox.cleanup();
  }
});

test('build-brain refuses a non-empty folder, a synced folder, the kit folder and a git repository', () => {
  const sandbox = makeSandbox();
  try {
    const taken = path.join(sandbox.home, 'taken');
    fs.mkdirSync(taken);
    fs.writeFileSync(path.join(taken, 'note.txt'), 'mine');
    assert.equal(build(sandbox, [], { name: 'taken' }).json.code, 'not_empty');
    assert.equal(fs.readFileSync(path.join(taken, 'note.txt'), 'utf8'), 'mine');

    const synced = path.join(sandbox.home, 'OneDrive - Example');
    fs.mkdirSync(synced);
    assert.equal(build(sandbox, ['--parent', synced]).json.code, 'synced_folder');

    const inKit = build(sandbox, ['--parent', path.join(kitRoot, 'install')]);
    assert.equal(inKit.status, 1);
    assert.ok(inKit.json.problems.some((problem) => problem.code === 'inside_kit'));
    assert.ok(!fs.existsSync(path.join(kitRoot, 'install', 'second-brain')));

    const repo = path.join(sandbox.home, 'repo');
    fs.mkdirSync(repo);
    spawnSync('git', ['-C', repo, 'init'], { env: sandbox.env });
    assert.equal(build(sandbox, ['--parent', repo]).json.code, 'inside_git_repo');
  } finally {
    sandbox.cleanup();
  }
});

test('build-brain refuses bad names and unknown packs', () => {
  const sandbox = makeSandbox();
  try {
    assert.equal(build(sandbox, [], { name: 'bad/name' }).json.code, 'bad_name');
    assert.equal(build(sandbox, [], { name: 'CON' }).json.code, 'bad_name');
    assert.equal(build(sandbox, [], { pack: 'astronaut' }).status, 2);
    assert.equal(runNode(scripts.buildBrain, ['--pack', 'developer'], { env: sandbox.env }).status, 2);
  } finally {
    sandbox.cleanup();
  }
});

test('build-brain does not replace the declared brain without --replace-config', () => {
  const sandbox = makeSandbox();
  try {
    assert.equal(build(sandbox).status, 0);
    assert.equal(build(sandbox, [], { name: 'other-brain' }).json.code, 'config_exists');
    assert.ok(!fs.existsSync(path.join(sandbox.home, 'other-brain')));
    assert.equal(build(sandbox, ['--replace-config'], { name: 'other-brain' }).status, 0);
    const config = JSON.parse(fs.readFileSync(path.join(sandbox.home, '.brain-kit', 'config.json'), 'utf8'));
    assert.equal(path.basename(config.brain_path), 'other-brain');
  } finally {
    sandbox.cleanup();
  }
});
