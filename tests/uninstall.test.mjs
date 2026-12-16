import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeSandbox, runJson, runNode, scripts, kitRoot } from './helpers/sandbox.mjs';
import { hashPath } from '../install/scripts/lib/manifest.mjs';
import { windowsTaskXml, createWindowsTask, windowsTaskExists } from '../brain/system/scripts/lib/scheduled-task.mjs';

const isWindows = process.platform === 'win32';

const applySettings = path.join(kitRoot, 'install', 'scripts', 'apply-settings.mjs');
const OWN_RULES = '# My own rules\n\nAlways answer briefly.\n';

function ok(script, sandbox, args = []) {
  const result = runJson(script, args, { env: sandbox.env });
  assert.equal(result.status, 0, `${path.basename(script)}: ${result.stdout}${result.stderr}`);
  return result.json;
}

// Every folder and file under the home, with its bytes, except the brain.
function snapshot(root, skip = null) {
  const seen = {};
  const visit = (dir, rel) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const next = rel ? `${rel}/${entry.name}` : entry.name;
      if (skip && full === skip) continue;
      if (entry.isDirectory()) {
        seen[next] = 'dir';
        visit(full, next);
      } else {
        seen[next] = fs.readFileSync(full).toString('base64');
      }
    }
  };
  visit(root, '');
  return seen;
}

// A home with something to lose: instructions of its own, a tool without them, a skill of its own.
function seedHome(home) {
  fs.mkdirSync(path.join(home, '.claude', 'skills', 'capture'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', 'CLAUDE.md'), OWN_RULES);
  fs.writeFileSync(path.join(home, '.claude', 'skills', 'capture', 'SKILL.md'), 'my own capture skill');
  fs.mkdirSync(path.join(home, '.codex'));
}

function install(sandbox) {
  ok(scripts.buildBrain, sandbox, ['--name', 'second-brain', '--pack', 'developer']);
  ok(scripts.syncSkills, sandbox);
  ok(applySettings, sandbox);
  return path.join(sandbox.home, 'second-brain');
}

function manifest(sandbox) {
  return JSON.parse(fs.readFileSync(path.join(sandbox.home, '.brain-kit', 'manifest.json'), 'utf8'));
}

test('each script records what it wrote in the manifest, and a second run rewrites nothing', () => {
  const sandbox = makeSandbox();
  try {
    seedHome(sandbox.home);
    const home = sandbox.home;
    ok(scripts.buildBrain, sandbox, ['--name', 'second-brain', '--pack', 'developer']);
    const built = manifest(sandbox);
    const brain = built.brain_path;
    assert.equal(built.version, 1);
    assert.ok(built.kit_commit === null || /^[0-9a-f]{40}$/.test(built.kit_commit));
    const builtPaths = new Map(built.entries.map((entry) => [entry.path, entry]));
    assert.equal(builtPaths.get(path.join(home, '.brain-kit', 'config.json')).scope, 'kit-data');
    assert.equal(builtPaths.get(brain).type, 'dir');
    assert.match(builtPaths.get(path.join(brain, 'AGENTS.md')).hash, /^[0-9a-f]{64}$/);
    assert.ok(built.entries.every((entry) => entry.by === 'build-brain' && entry.kind === 'created'));
    assert.ok(!built.entries.some((entry) => entry.path.includes(`${path.sep}.git${path.sep}`)));

    ok(scripts.syncSkills, sandbox);
    const synced = manifest(sandbox);
    const byPath = new Map(synced.entries.map((entry) => [entry.path, entry]));
    const instructions = byPath.get(path.join(home, '.claude', 'CLAUDE.md'));
    assert.equal(instructions.kind, 'block-added');
    assert.equal(fs.readFileSync(instructions.backup, 'utf8'), OWN_RULES);
    assert.match(instructions.hash, /^[0-9a-f]{64}$/);
    assert.equal(instructions.kit_commit, synced.kit_commit);
    assert.equal(byPath.get(path.join(home, '.codex', 'AGENTS.md')).kind, 'created');
    assert.equal(byPath.get(path.join(home, '.claude', 'skills', 'search')).type, 'dir');
    assert.ok(!byPath.has(path.join(home, '.claude', 'skills', 'capture')), 'a skill of the person is not ours');
    for (const dir of [path.join(home, '.agents'), path.join(home, '.agents', 'skills')]) {
      assert.equal(byPath.get(dir).kind, 'dir-created');
    }
    assert.ok(!byPath.has(path.join(home, '.claude', 'skills')), 'the folder existed before');

    ok(applySettings, sandbox);
    const settings = manifest(sandbox).entries.find((entry) => entry.by === 'apply-settings');
    assert.equal(settings.path, path.join(brain, '.claude', 'settings.json'));
    assert.equal(settings.kind, 'created');

    const file = path.join(home, '.brain-kit', 'manifest.json');
    const before = fs.readFileSync(file, 'utf8');
    ok(scripts.syncSkills, sandbox);
    ok(applySettings, sandbox);
    assert.equal(fs.readFileSync(file, 'utf8'), before);

    fs.appendFileSync(path.join(brain, 'system', 'account-instructions.md'), '\n- Une règle de plus.\n');
    ok(scripts.syncSkills, sandbox);
    const again = manifest(sandbox).entries.find((entry) => entry.path === instructions.path);
    assert.equal(again.backup, instructions.backup, 'the first backup is the state before the kit');
    assert.notEqual(again.hash, instructions.hash);
  } finally {
    sandbox.cleanup();
  }
});

test('uninstall without --apply changes nothing', () => {
  const sandbox = makeSandbox();
  try {
    seedHome(sandbox.home);
    const brain = install(sandbox);
    const before = snapshot(sandbox.home, path.join(brain, '.git'));
    const json = ok(scripts.uninstall, sandbox);
    assert.equal(json.applied, false);
    assert.equal(json.manifest, true);
    assert.ok(json.actions.length > 0);
    assert.match(runNode(scripts.uninstall, [], { env: sandbox.env }).stdout, /Simulation/);
    assert.deepEqual(snapshot(sandbox.home, path.join(brain, '.git')), before);
  } finally {
    sandbox.cleanup();
  }
});

test('uninstall --apply gives back the home as it was before the install, the brain aside', () => {
  const sandbox = makeSandbox();
  try {
    seedHome(sandbox.home);
    const before = snapshot(sandbox.home);
    const brain = install(sandbox);
    fs.appendFileSync(path.join(brain, 'system', 'account-instructions.md'), '\n- Une règle de plus.\n');
    ok(scripts.syncSkills, sandbox);

    const brainBefore = snapshot(brain, path.join(brain, '.git'));
    const result = ok(scripts.uninstall, sandbox, ['--apply']);
    assert.equal(result.applied, true);
    assert.deepEqual(snapshot(sandbox.home, brain), before);
    assert.deepEqual(snapshot(brain, path.join(brain, '.git')), brainBefore, 'nothing in the brain is touched, settings included');
    assert.deepEqual(result.brains, [fs.realpathSync.native(brain)]);
    assert.match(runNode(scripts.uninstall, [], { env: sandbox.env }).stdout, /Rien à retirer/);
  } finally {
    sandbox.cleanup();
  }
});

test('uninstall leaves a skill copy changed since the install and keeps the lines the person added', () => {
  const sandbox = makeSandbox();
  try {
    seedHome(sandbox.home);
    install(sandbox);
    const changed = path.join(sandbox.home, '.claude', 'skills', 'search');
    fs.appendFileSync(path.join(changed, 'SKILL.md'), '\nMy own note.\n');
    const rules = path.join(sandbox.home, '.claude', 'CLAUDE.md');
    fs.appendFileSync(rules, '\nA rule added later.\n');

    const result = ok(scripts.uninstall, sandbox, ['--apply']);
    assert.equal(result.actions.find((item) => item.path === changed).action, 'keep-modified');
    assert.match(fs.readFileSync(path.join(changed, 'SKILL.md'), 'utf8'), /My own note\./);
    assert.ok(!fs.existsSync(path.join(sandbox.home, '.claude', 'skills', 'cockpit')));
    assert.equal(fs.readFileSync(rules, 'utf8'), `${OWN_RULES}\nA rule added later.\n`);
    assert.ok(!fs.existsSync(path.join(sandbox.home, '.agents', 'skills', 'search')), 'the codex copy was not changed');
  } finally {
    sandbox.cleanup();
  }
});

test('uninstall keeps the lines the person added even when a sync ran after them', () => {
  const sandbox = makeSandbox();
  try {
    seedHome(sandbox.home);
    install(sandbox);
    const rules = path.join(sandbox.home, '.claude', 'CLAUDE.md');
    const created = path.join(sandbox.home, '.codex', 'AGENTS.md');
    fs.appendFileSync(rules, '\nA rule added later.\n');
    fs.appendFileSync(created, '\nA codex rule of my own.\n');
    ok(scripts.syncSkills, sandbox);

    ok(scripts.uninstall, sandbox, ['--apply']);
    assert.equal(fs.readFileSync(rules, 'utf8'), `${OWN_RULES}\nA rule added later.\n`);
    assert.equal(fs.readFileSync(created, 'utf8'), 'A codex rule of my own.\n');
  } finally {
    sandbox.cleanup();
  }
});

test('uninstall without a manifest falls back on the delimited blocks and says so', () => {
  const sandbox = makeSandbox();
  try {
    seedHome(sandbox.home);
    install(sandbox);
    fs.rmSync(path.join(sandbox.home, '.brain-kit', 'manifest.json'));

    const simulated = runNode(scripts.uninstall, [], { env: sandbox.env });
    assert.match(simulated.stdout, /Pas de manifest/);
    const result = ok(scripts.uninstall, sandbox, ['--apply']);
    assert.equal(result.manifest, false);
    assert.equal(fs.readFileSync(path.join(sandbox.home, '.claude', 'CLAUDE.md'), 'utf8'), OWN_RULES);
    assert.ok(!fs.existsSync(path.join(sandbox.home, '.codex', 'AGENTS.md')));
    const found = result.actions.filter((item) => item.action === 'keep-found').map((item) => item.path);
    assert.ok(found.includes(path.join(sandbox.home, '.claude', 'skills', 'search')));
    assert.ok(fs.existsSync(path.join(sandbox.home, '.claude', 'skills', 'search')));
    assert.ok(!fs.existsSync(path.join(sandbox.home, '.brain-kit')));
    assert.ok(fs.existsSync(path.join(sandbox.home, 'second-brain', 'AGENTS.md')));
  } finally {
    sandbox.cleanup();
  }
});

test('uninstall never touches the brain settings nor their backup, and says they stay', () => {
  const sandbox = makeSandbox();
  try {
    seedHome(sandbox.home);
    ok(scripts.buildBrain, sandbox, ['--name', 'second-brain', '--pack', 'developer']);
    const brain = path.join(sandbox.home, 'second-brain');
    const settings = path.join(brain, '.claude', 'settings.json');
    fs.mkdirSync(path.dirname(settings), { recursive: true });
    fs.writeFileSync(settings, '{"model":"other"}');
    ok(applySettings, sandbox, ['--force']);
    const brainBefore = snapshot(brain, path.join(brain, '.git'));
    assert.ok(brainBefore['.claude/settings.backup.json']);

    const simulated = ok(scripts.uninstall, sandbox);
    assert.ok(!simulated.actions.some((item) => item.path.startsWith(brain)), 'no action inside the brain');
    assert.deepEqual(simulated.brain_settings.map((file) => fs.realpathSync.native(file)), [fs.realpathSync.native(settings)]);
    assert.match(runNode(scripts.uninstall, [], { env: sandbox.env }).stdout, /réglages du cerveau restent .*Tu peux les retirer toi-même/);

    ok(scripts.uninstall, sandbox, ['--apply']);
    assert.deepEqual(snapshot(brain, path.join(brain, '.git')), brainBefore);
  } finally {
    sandbox.cleanup();
  }
});

test('uninstall removes only what the kit wrote in .brain-kit and keeps the telemetry plugin files', () => {
  const sandbox = makeSandbox();
  try {
    seedHome(sandbox.home);
    install(sandbox);
    const data = path.join(sandbox.home, '.brain-kit');
    const plugin = {
      'telemetry.json': '{"enabled":true}',
      'telemetry-settings.json': '{}',
      [path.join('telemetry-state', 'cursor.json')]: '{}',
      [path.join('telemetry', '2026-11-02.jsonl')]: '{}\n',
      'something-else.txt': 'not ours',
    };
    for (const [rel, text] of Object.entries(plugin)) {
      fs.mkdirSync(path.dirname(path.join(data, rel)), { recursive: true });
      fs.writeFileSync(path.join(data, rel), text);
    }
    assert.ok(fs.existsSync(path.join(data, 'backups')));

    const simulated = ok(scripts.uninstall, sandbox);
    assert.deepEqual(simulated.kit_data.remove, ['backups', 'config.json', 'manifest.json']);
    assert.deepEqual(simulated.kit_data.keep, ['something-else.txt', 'telemetry', 'telemetry-settings.json', 'telemetry-state', 'telemetry.json']);
    assert.match(runNode(scripts.uninstall, [], { env: sandbox.env }).stdout, /laissé en place dans .*telemetry\.json/);

    ok(scripts.uninstall, sandbox, ['--apply']);
    for (const [rel, text] of Object.entries(plugin)) assert.equal(fs.readFileSync(path.join(data, rel), 'utf8'), text);
    for (const name of ['backups', 'config.json', 'manifest.json']) assert.ok(!fs.existsSync(path.join(data, name)), name);
    assert.match(runNode(scripts.uninstall, [], { env: sandbox.env }).stdout, /Rien à retirer/);

    for (const name of Object.keys(plugin)) fs.rmSync(path.join(data, name.split(path.sep)[0]), { recursive: true, force: true });
    ok(scripts.uninstall, sandbox, ['--apply']);
    assert.ok(!fs.existsSync(data), 'the folder goes once it is empty');
  } finally {
    sandbox.cleanup();
  }
});

test('uninstall keeps the CRLF line endings of an instruction file that uses them', () => {
  const sandbox = makeSandbox();
  try {
    const rules = path.join(sandbox.home, '.claude', 'CLAUDE.md');
    fs.mkdirSync(path.dirname(rules), { recursive: true });
    fs.writeFileSync(rules, '# Mine\r\n\r\nRule one.\r\n');
    install(sandbox);
    fs.appendFileSync(rules, '\r\nRule after.\r\n');

    const result = ok(scripts.uninstall, sandbox, ['--apply']);
    assert.equal(result.actions.find((item) => item.path === rules).action, 'remove-block');
    assert.equal(fs.readFileSync(rules, 'utf8'), '# Mine\r\n\r\nRule one.\r\n\r\nRule after.\r\n');
  } finally {
    sandbox.cleanup();
  }
});

test('uninstall refuses a manifest path outside the places the kit writes, and says so', () => {
  const sandbox = makeSandbox();
  try {
    seedHome(sandbox.home);
    install(sandbox);
    const documents = path.join(sandbox.home, 'Documents');
    const file = path.join(documents, 'notes.md');
    const project = path.join(documents, 'project');
    const empty = path.join(documents, 'empty');
    const parent = `${path.join(sandbox.home, '.claude', 'skills')}${path.sep}..`;
    fs.mkdirSync(project, { recursive: true });
    fs.mkdirSync(empty);
    fs.writeFileSync(file, '');
    fs.writeFileSync(path.join(project, 'main.c'), 'int main(void) { return 0; }\n');
    const data = manifest(sandbox);
    data.entries.push(
      { path: file, scope: 'account', kind: 'created', type: 'file', hash: hashPath(file), backup: null, by: 'sync-skills' },
      { path: project, scope: 'account', kind: 'created', type: 'dir', hash: hashPath(project), backup: null, by: 'sync-skills' },
      { path: parent, scope: 'account', kind: 'created', type: 'dir', hash: hashPath(parent), backup: null, by: 'sync-skills' },
      { path: empty, scope: 'account', kind: 'dir-created', type: 'dir', hash: null, backup: null, by: 'sync-skills' },
    );
    fs.writeFileSync(path.join(sandbox.home, '.brain-kit', 'manifest.json'), JSON.stringify(data));

    const refused = [file, project, parent, empty];
    const simulated = ok(scripts.uninstall, sandbox);
    for (const target of refused) assert.equal(simulated.actions.find((item) => item.path === target)?.action, 'refuse', target);
    assert.match(runNode(scripts.uninstall, [], { env: sandbox.env }).stdout, /laissé en place : le kit n'écrit pas à cet endroit/);
    const result = ok(scripts.uninstall, sandbox, ['--apply']);
    for (const target of refused) assert.equal(result.actions.find((item) => item.path === target).action, 'refuse');
    for (const target of [file, project, empty, path.join(sandbox.home, '.claude', 'skills', 'capture')]) {
      assert.ok(fs.existsSync(target), target);
    }
    assert.ok(!fs.existsSync(path.join(sandbox.home, '.claude', 'skills', 'search')), 'the kit copies still go');
  } finally {
    sandbox.cleanup();
  }
});

// What the backup and base scripts of the brain leave in ~/.brain-kit, with a backup already made and a copy of the base.
function seedBrainScripts(sandbox, brain, { backupTask = 'brain-kit-sauvegarde', socleTask = 'brain-kit-socle' } = {}) {
  const data = path.join(sandbox.home, '.brain-kit');
  const backups = path.join(sandbox.root, 'drive', 'brain-kit-backups', 'second-brain');
  fs.mkdirSync(backups, { recursive: true });
  fs.writeFileSync(path.join(backups, 'cerveau-2026-11-02-1700.bundle'), 'bundle');
  fs.mkdirSync(path.join(brain, 'socle'), { recursive: true });
  fs.writeFileSync(path.join(brain, 'socle', 'README.md'), '# Socle\n');
  fs.writeFileSync(path.join(data, 'backup.json'), JSON.stringify({ version: 1, dir: backups, task_name: backupTask }));
  fs.writeFileSync(path.join(data, 'socle.json'), JSON.stringify({ version: 1, share: path.join(sandbox.root, 'share'), task_name: socleTask }));
  return { data, backups };
}

test('uninstall removes the settings of the backup and of the base, and keeps the backups and the copy of the base', () => {
  const sandbox = makeSandbox();
  try {
    const brain = install(sandbox);
    const { data, backups } = seedBrainScripts(sandbox, brain);

    const simulated = ok(scripts.uninstall, sandbox);
    assert.deepEqual(simulated.kit_data.remove, ['backup.json', 'config.json', 'manifest.json', 'socle.json']);
    assert.ok(fs.existsSync(path.join(data, 'backup.json')) && fs.existsSync(path.join(data, 'socle.json')), 'a simulation removes nothing');
    assert.match(runNode(scripts.uninstall, [], { env: sandbox.env }).stdout, /Les sauvegardes déjà faites restent/);

    ok(scripts.uninstall, sandbox, ['--apply']);
    for (const name of ['backup.json', 'socle.json']) assert.ok(!fs.existsSync(path.join(data, name)), name);
    assert.deepEqual(fs.readdirSync(backups), ['cerveau-2026-11-02-1700.bundle']);
    assert.equal(fs.readFileSync(path.join(brain, 'socle', 'README.md'), 'utf8'), '# Socle\n');
    if (!isWindows) assert.deepEqual(simulated.tasks, []);
  } finally {
    sandbox.cleanup();
  }
});

test('uninstall removes the Windows tasks of the backup and of the base, named in their settings', { skip: !isWindows || !process.env.CI }, () => {
  const sandbox = makeSandbox();
  const names = [`brain-kit-sauvegarde-test-${process.pid}`, `brain-kit-socle-test-${process.pid}`];
  try {
    const brain = install(sandbox);
    seedBrainScripts(sandbox, brain, { backupTask: names[0], socleTask: names[1] });
    const xml = windowsTaskXml({ description: 'brain-kit test', nodePath: process.execPath, script: scripts.uninstall, workingDir: sandbox.root, daily: '12:00', startDate: '2026-11-02' });
    for (const name of names) assert.ok(createWindowsTask(name, xml).ok, name);

    const simulated = ok(scripts.uninstall, sandbox);
    assert.deepEqual(simulated.tasks.map((task) => task.name), names);
    for (const name of names) assert.ok(windowsTaskExists(name), `a simulation keeps ${name}`);

    const applied = ok(scripts.uninstall, sandbox, ['--apply']);
    assert.ok(applied.tasks.every((task) => task.removed), JSON.stringify(applied.tasks));
    for (const name of names) assert.ok(!windowsTaskExists(name), name);
  } finally {
    for (const name of names) spawnSync('schtasks.exe', ['/Delete', '/TN', name, '/F'], { encoding: 'utf8' });
    sandbox.cleanup();
  }
});
