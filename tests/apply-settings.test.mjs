import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeSandbox, runJson, runNode, scripts, kitRoot } from './helpers/sandbox.mjs';

const applySettings = path.join(kitRoot, 'install', 'scripts', 'apply-settings.mjs');

function build(sandbox) {
  const built = runJson(scripts.buildBrain, ['--name', 'second-brain', '--pack', 'developer'], { env: sandbox.env });
  assert.equal(built.status, 0, built.stdout);
  return built.json.brain_path;
}

function apply(sandbox, args) {
  const result = runJson(applySettings, args, { env: sandbox.env });
  assert.equal(result.status, 0, result.stdout);
  return result.json;
}

const datedBackups = (brain) =>
  fs.readdirSync(path.join(brain, '.claude')).filter((name) => /^settings\.backup-.+\.json$/.test(name)).sort();

const settingsEntry = (sandbox) =>
  JSON.parse(fs.readFileSync(path.join(sandbox.home, '.brain-kit', 'manifest.json'), 'utf8')).entries.find(
    (entry) => entry.by === 'apply-settings',
  );

test('every --force keeps what it replaces: the settings from before the kit, then each later version', () => {
  const sandbox = makeSandbox();
  try {
    const brain = build(sandbox);
    const target = path.join(brain, '.claude', 'settings.json');
    const origin = path.join(brain, '.claude', 'settings.backup.json');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, '{"A":"before kit"}');

    const first = apply(sandbox, ['--force']);
    assert.equal(first.action, 'replaced');
    assert.equal(first.backup, origin);
    assert.equal(fs.readFileSync(origin, 'utf8'), '{"A":"before kit"}');
    assert.deepEqual(datedBackups(brain), []);
    assert.equal(settingsEntry(sandbox).backup, origin);

    const settings = JSON.parse(fs.readFileSync(target, 'utf8'));
    settings.permissions.allow.push('Bash(npm test)');
    const personal = JSON.stringify(settings);
    fs.writeFileSync(target, personal);
    const human = runNode(applySettings, ['--force', '--guard', 'standard'], { env: sandbox.env });
    assert.equal(human.status, 0, human.stdout);
    const [dated] = datedBackups(brain);
    assert.ok(dated && !dated.includes(':'), 'a dated backup with a name Windows accepts');
    assert.equal(fs.readFileSync(path.join(brain, '.claude', dated), 'utf8'), personal, 'the rule of the person is kept');
    assert.equal(fs.readFileSync(origin, 'utf8'), '{"A":"before kit"}', 'the state before the kit stays');
    assert.ok(human.stdout.includes(path.join(brain, '.claude', dated)), 'the message says where');
    assert.equal(settingsEntry(sandbox).backup, origin);

    // Two --force in the same second: the second backup gets a name of its own.
    fs.writeFileSync(target, `${personal}\n`);
    assert.equal(apply(sandbox, ['--force', '--guard', 'standard']).action, 'replaced');
    fs.writeFileSync(target, `${personal}\n\n`);
    apply(sandbox, ['--force', '--guard', 'standard']);
    assert.equal(datedBackups(brain).length, 3);

    // A version already saved is not saved again, and the message says where it is.
    fs.writeFileSync(target, personal);
    const again = runJson(applySettings, ['--force'], { env: sandbox.env });
    assert.equal(again.json.backup, null);
    assert.equal(again.json.already_saved, path.join(brain, '.claude', dated));
    assert.equal(datedBackups(brain).length, 3);
    assert.equal(apply(sandbox, ['--force']).action, 'unchanged');
  } finally {
    sandbox.cleanup();
  }
});

test('a file the kit created and the person changed is saved before a --force, and the manifest names the backup', () => {
  const sandbox = makeSandbox();
  try {
    const brain = build(sandbox);
    const target = path.join(brain, '.claude', 'settings.json');
    assert.equal(apply(sandbox, []).action, 'created');
    assert.equal(settingsEntry(sandbox).backup, null);

    fs.writeFileSync(target, '{"mine":true}');
    const replaced = apply(sandbox, ['--force', '--guard', 'minimal']);
    assert.equal(replaced.action, 'replaced');
    assert.ok(!fs.existsSync(path.join(brain, '.claude', 'settings.backup.json')), 'nothing came before the kit');
    const [dated] = datedBackups(brain);
    assert.equal(replaced.backup, path.join(brain, '.claude', dated));
    assert.equal(fs.readFileSync(replaced.backup, 'utf8'), '{"mine":true}');
    const entry = settingsEntry(sandbox);
    assert.equal(entry.kind, 'modified-with-backup');
    assert.equal(entry.backup, replaced.backup);
    assert.equal(entry.guard, 'minimal');
  } finally {
    sandbox.cleanup();
  }
});

test('a settings.backup.json the person already had is left alone, and the dated copy is named as the settings from before the kit', () => {
  const sandbox = makeSandbox();
  try {
    const brain = build(sandbox);
    const target = path.join(brain, '.claude', 'settings.json');
    const theirs = path.join(brain, '.claude', 'settings.backup.json');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, '{"A":"before kit"}');
    fs.writeFileSync(theirs, '{"A":"before kit"}');

    const first = runJson(applySettings, ['--force'], { env: sandbox.env });
    assert.equal(first.status, 0, first.stdout);
    const [dated] = datedBackups(brain);
    const copy = path.join(brain, '.claude', dated);
    assert.equal(fs.readFileSync(copy, 'utf8'), '{"A":"before kit"}', 'a copy of its own, even when the bytes match theirs');
    assert.equal(first.json.backup, copy);
    assert.equal(first.json.origin_backup, copy);
    assert.equal(first.json.already_saved, null);
    assert.equal(settingsEntry(sandbox).backup, copy);
    assert.equal(fs.readFileSync(theirs, 'utf8'), '{"A":"before kit"}', 'their file stays as it was');

    // Later, their file is never named as the settings from before the kit.
    fs.writeFileSync(target, '{"B":"changed"}');
    const later = runNode(applySettings, ['--force'], { env: sandbox.env });
    assert.equal(later.status, 0, later.stdout);
    assert.ok(!later.stdout.includes(theirs), later.stdout);
    assert.equal(settingsEntry(sandbox).backup, copy);
    assert.equal(fs.readFileSync(theirs, 'utf8'), '{"A":"before kit"}');

    // The same bytes as their file: the kit points at its own copy, never at theirs.
    fs.writeFileSync(target, '{"A":"before kit"}');
    const same = runJson(applySettings, ['--force'], { env: sandbox.env });
    assert.equal(same.status, 0, same.stdout);
    assert.equal(same.json.backup, null);
    assert.equal(same.json.already_saved, copy);
    fs.writeFileSync(target, '{"A":"before kit"}');
    const sameText = runNode(applySettings, ['--force'], { env: sandbox.env });
    assert.ok(sameText.stdout.includes(copy) && !sameText.stdout.includes(theirs), sameText.stdout);
  } finally {
    sandbox.cleanup();
  }
});

test('when the kit created the settings, a settings.backup.json of the person is not named as the settings from before it', () => {
  const sandbox = makeSandbox();
  try {
    const brain = build(sandbox);
    const target = path.join(brain, '.claude', 'settings.json');
    const theirs = path.join(brain, '.claude', 'settings.backup.json');
    assert.equal(apply(sandbox, []).action, 'created');
    fs.writeFileSync(theirs, '{"their":"own"}');
    fs.writeFileSync(target, '{"mine":true}');

    const replaced = runJson(applySettings, ['--force'], { env: sandbox.env });
    assert.equal(replaced.status, 0, replaced.stdout);
    const [dated] = datedBackups(brain);
    assert.equal(replaced.json.backup, path.join(brain, '.claude', dated));
    assert.equal(replaced.json.origin_backup, null);
    assert.equal(settingsEntry(sandbox).backup, replaced.json.backup);
    fs.writeFileSync(target, '{"mine":2}');
    const text = runNode(applySettings, ['--force'], { env: sandbox.env });
    assert.equal(text.status, 0, text.stdout);
    assert.ok(!text.stdout.includes(theirs), text.stdout);
    assert.equal(fs.readFileSync(theirs, 'utf8'), '{"their":"own"}');
  } finally {
    sandbox.cleanup();
  }
});
