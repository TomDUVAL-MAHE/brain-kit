import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeSandbox, runJson, runNode, scripts, kitRoot } from './helpers/sandbox.mjs';
import { STEPS } from '../install/scripts/lib/steps.mjs';

const applySettings = path.join(kitRoot, 'install', 'scripts', 'apply-settings.mjs');
const read = (...parts) => fs.readFileSync(path.join(kitRoot, ...parts), 'utf8');

function builtBrain(sandbox) {
  const result = runJson(scripts.buildBrain, ['--name', 'second-brain', '--pack', 'developer'], { env: sandbox.env });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return path.join(sandbox.home, 'second-brain');
}

test('the root instructions start with the guard and keep CLAUDE.md to one import line', () => {
  const agents = read('AGENTS.md');
  const guard = agents.indexOf('**Garde, à lire en premier.**');
  assert.ok(guard !== -1 && guard < agents.indexOf('## Ton rôle'));
  assert.match(agents, /docs\/development\.md/);
  assert.equal(read('CLAUDE.md').trim(), '@AGENTS.md');
  assert.equal(read('brain', 'CLAUDE.md').trim(), '@AGENTS.md');
});

test('steps.md describes the eleven steps of the state script, in order, each with a criterion', () => {
  const steps = read('install', 'steps.md');
  const headings = [...steps.matchAll(/^## Étape (\d+) : (.+)$/gm)].map((match) => [Number(match[1]), match[2]]);
  assert.deepEqual(headings, STEPS.map((step) => [step.id, step.title]));
  const sections = steps.split(/^## Étape \d+ : .+$/m).slice(1);
  for (const [index, section] of sections.entries()) {
    assert.match(section, /\*\*Critère\.\*\*/, `step ${index + 1} has no criterion`);
  }
  const table = [...read('AGENTS.md').matchAll(/^\| (\d+) \| ([^|]+) \|/gm)].map((match) => [Number(match[1]), match[2].trim()]);
  assert.deepEqual(table, STEPS.map((step) => [step.id, step.title]));
});

test('every file and script the install agent is told about exists', () => {
  const texts = [read('AGENTS.md'), read('install', 'steps.md'), read('.claude', 'skills', 'install', 'SKILL.md')].join('\n');
  const mentioned = new Set([...texts.matchAll(/`((?:install|docs)\/[\w./-]+\.(?:md|mjs))`/g)].map((match) => match[1]));
  for (const match of texts.matchAll(/node (install\/scripts\/[\w-]+\.mjs)/g)) mentioned.add(match[1]);
  assert.ok(mentioned.size >= 10);
  for (const rel of mentioned) assert.ok(fs.existsSync(path.join(kitRoot, ...rel.split('/'))), `${rel} is missing`);
  for (const rel of ['os/windows.md', 'os/macos.md', 'os/linux.md', 'tools/claude-code.md', 'tools/copilot.md', 'tools/codex.md']) {
    assert.ok(fs.existsSync(path.join(kitRoot, 'install', ...rel.split('/'))), `${rel} is missing`);
  }
});

test('proposed settings name the model and effort and never remove confirmations', () => {
  for (const parts of [['tool-layers', 'claude-code', 'settings.json'], ['.claude', 'settings.json']]) {
    const settings = JSON.parse(read(...parts));
    assert.equal(settings.model, 'claude-opus-5-5');
    assert.equal(settings.effortLevel, 'medium');
    assert.ok(Array.isArray(settings.permissions.allow) && settings.permissions.allow.length > 0);
    assert.equal(settings.permissions.defaultMode, undefined);
    assert.ok(!JSON.stringify(settings).toLowerCase().includes('bypass'));
    assert.ok(settings.permissions.allow.every((rule) => !/^Bash\(\*?\)$/.test(rule) && rule !== 'Bash'));
  }
});

test('apply-settings shows, writes, and keeps an existing different file unless forced', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const target = path.join(brain, '.claude', 'settings.json');
    const shown = runJson(applySettings, ['--show'], { env: sandbox.env });
    assert.equal(shown.json.written, false);
    assert.ok(!fs.existsSync(target));

    assert.equal(runJson(applySettings, [], { env: sandbox.env }).json.action, 'created');
    assert.deepEqual(JSON.parse(fs.readFileSync(target, 'utf8')), shown.json.settings);
    assert.equal(runJson(applySettings, [], { env: sandbox.env }).json.action, 'unchanged');

    fs.writeFileSync(target, '{"model":"other"}');
    const refused = runJson(applySettings, [], { env: sandbox.env });
    assert.equal(refused.status, 1);
    assert.equal(refused.json.code, 'settings_exist');
    assert.equal(runJson(applySettings, ['--force'], { env: sandbox.env }).json.action, 'replaced');
    assert.equal(fs.readFileSync(path.join(brain, '.claude', 'settings.backup.json'), 'utf8'), '{"model":"other"}');

    fs.writeFileSync(target, '{"model":"changed again"}');
    assert.equal(runJson(applySettings, ['--force'], { env: sandbox.env }).json.action, 'replaced');
    assert.equal(
      fs.readFileSync(path.join(brain, '.claude', 'settings.backup.json'), 'utf8'),
      '{"model":"other"}',
      'the first backup, the state before the kit, is kept',
    );
  } finally {
    sandbox.cleanup();
  }
});

test('verify --require-profile fails on the empty template and passes once the sections are filled', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const empty = runJson(scripts.verify, ['--require-profile'], { env: sandbox.env });
    assert.equal(empty.status, 1);
    assert.equal(empty.json.checks.find((check) => check.id === 'profile').details.length, 5);

    const file = path.join(brain, 'me', 'who-i-am.md');
    const filled = fs.readFileSync(file, 'utf8').replace(/^\*.*\*$/gm, 'Une réponse.');
    fs.writeFileSync(file, filled);
    assert.equal(runJson(scripts.verify, ['--require-profile'], { env: sandbox.env }).status, 0);
  } finally {
    sandbox.cleanup();
  }
});

test('state report writes the install report in the brain, and only there', () => {
  const sandbox = makeSandbox();
  try {
    const kit = path.join(sandbox.root, 'kit');
    fs.mkdirSync(kit);
    const state = (args) => runJson(scripts.state, [...args, '--kit', kit], { env: sandbox.env });
    state(['init']);
    assert.equal(state(['report']).status, 1);
    for (const id of ['1', '2', '3']) state(['set', id, 'ok']);
    const brain = builtBrain(sandbox);
    state(['move']);
    state(['set', '4', 'ok']);
    state(['set', '5', 'blocked', '--note', 'à reprendre']);
    state(['choice', 'pack', 'developer']);
    assert.equal(state(['report']).status, 0);
    const report = fs.readFileSync(path.join(brain, 'system', 'install-report.md'), 'utf8');
    assert.match(report, /\| 4 \| Construction \| ok \|/);
    assert.match(report, /Étape 5, Lecteur de notes : bloquée \(à reprendre\)/);
    assert.match(report, /- pack : developer/);
    assert.equal(runJson(scripts.verify, [], { env: sandbox.env }).status, 0);
  } finally {
    sandbox.cleanup();
  }
});

test('every script answers --help in French without touching anything', () => {
  const sandbox = makeSandbox();
  try {
    for (const script of [...Object.values(scripts), applySettings]) {
      const { status, stdout } = runNode(script, ['--help'], { env: sandbox.env });
      assert.equal(status, 0, script);
      assert.match(stdout, /Usage : node /, script);
    }
    assert.deepEqual(fs.readdirSync(sandbox.home), []);
  } finally {
    sandbox.cleanup();
  }
});
