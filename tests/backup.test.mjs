import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeSandbox, runJson, runNode, scripts } from './helpers/sandbox.mjs';

const isWindows = process.platform === 'win32';

function gitIn(dir, args, env) {
  return spawnSync('git', ['-C', dir, ...args], { env, encoding: 'utf8' });
}

// A brain whose commits carry an identity, on a machine where git has none at all.
function brainWithoutIdentity(sandbox) {
  const built = runJson(scripts.buildBrain, ['--name', 'second-brain', '--pack', 'developer', '--git-name', 'Sam Example', '--git-email', 'sam@example.com'], {
    env: sandbox.env,
  });
  assert.equal(built.status, 0, built.stdout);
  const brain = path.join(sandbox.home, 'second-brain');
  gitIn(brain, ['config', '--unset', 'user.name'], sandbox.env);
  gitIn(brain, ['config', '--unset', 'user.email'], sandbox.env);
  return brain;
}

function backup(brain, args, sandbox) {
  return runJson(path.join(brain, 'system', 'scripts', 'backup.mjs'), args, { env: sandbox.env, cwd: sandbox.root });
}

test('backup commits pending notes with no git identity anywhere, without touching any git config', () => {
  const sandbox = makeSandbox({ gitIdentity: false });
  try {
    const brain = brainWithoutIdentity(sandbox);
    assert.equal(gitIn(brain, ['config', 'user.name'], sandbox.env).stdout.trim(), '');
    fs.appendFileSync(path.join(brain, 'knowledge', 'inbox.md'), '- 2026-01-15 : une note du jour. Source : moi.\n');
    const globalBefore = fs.readFileSync(sandbox.env.GIT_CONFIG_GLOBAL, 'utf8');
    const localBefore = fs.readFileSync(path.join(brain, '.git', 'config'), 'utf8');

    const target = path.join(sandbox.root, 'drive dé', 'backups');
    const { status, json } = backup(brain, ['run', '--to', target], sandbox);
    assert.equal(status, 0, JSON.stringify(json));
    assert.ok(json.committed);
    assert.equal(gitIn(brain, ['status', '--porcelain'], sandbox.env).stdout.trim(), '');
    assert.match(gitIn(brain, ['log', '-1', '--format=%s'], sandbox.env).stdout, /^Sauvegarde du \d{4}-\d{2}-\d{2}/);
    assert.equal(fs.readFileSync(sandbox.env.GIT_CONFIG_GLOBAL, 'utf8'), globalBefore);
    assert.equal(fs.readFileSync(path.join(brain, '.git', 'config'), 'utf8'), localBefore);

    assert.match(path.basename(json.file), /^cerveau-\d{4}-\d{2}-\d{2}-\d{4}\.bundle$/);
    assert.deepEqual(fs.readdirSync(target), [path.basename(json.file)]);
    assert.equal(gitIn(brain, ['bundle', 'verify', json.file], sandbox.env).status, 0);

    const settings = JSON.parse(fs.readFileSync(path.join(sandbox.home, '.brain-kit', 'backup.json'), 'utf8'));
    assert.equal(settings.last_ok, true);
    assert.equal(settings.last_file, json.file);
  } finally {
    sandbox.cleanup();
  }
});

test('backup keeps the most recent bundles and never deletes a file of its own folder that is not one', () => {
  const sandbox = makeSandbox();
  try {
    const brain = brainWithoutIdentity(sandbox);
    const target = path.join(sandbox.root, 'backups');
    fs.mkdirSync(target);
    const old = ['cerveau-2020-01-01-1700.bundle', 'cerveau-2020-01-02-1700.bundle', 'cerveau-2020-01-03-1700.bundle'];
    for (const name of old) fs.writeFileSync(path.join(target, name), 'old');
    fs.writeFileSync(path.join(target, '.cerveau-2020-01-04-1700.bundle.tmp'), 'half written');
    fs.writeFileSync(path.join(target, 'notes perso.txt'), 'keep me');
    fs.writeFileSync(path.join(target, 'cerveau-copie.bundle'), 'keep me too');

    const { status, json } = backup(brain, ['run', '--to', target, '--keep', '2'], sandbox);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.committed, null);
    assert.deepEqual(json.removed, old.slice(0, 2));
    assert.deepEqual(fs.readdirSync(target).sort(), [old[2], 'cerveau-copie.bundle', path.basename(json.file), 'notes perso.txt'].sort());
  } finally {
    sandbox.cleanup();
  }
});

test('restore rebuilds the brain from a bundle, with no remote, and tells the machine where it is', () => {
  const sandbox = makeSandbox();
  try {
    const brain = brainWithoutIdentity(sandbox);
    const target = path.join(sandbox.root, 'backups');
    const { json } = backup(brain, ['run', '--to', target], sandbox);
    const head = gitIn(brain, ['rev-parse', 'HEAD'], sandbox.env).stdout.trim();
    fs.rmSync(path.join(sandbox.home, '.brain-kit', 'config.json'));

    const restored = path.join(sandbox.root, 'cerveau restauré');
    const result = backup(brain, ['restore', '--from', json.file, '--to', restored], sandbox);
    assert.equal(result.status, 0, result.stdout);
    assert.equal(gitIn(restored, ['rev-parse', 'HEAD'], sandbox.env).stdout.trim(), head);
    assert.equal(gitIn(restored, ['remote'], sandbox.env).stdout.trim(), '');
    assert.equal(gitIn(restored, ['status', '--porcelain'], sandbox.env).stdout.trim(), '');
    assert.ok(fs.existsSync(path.join(restored, 'me', 'who-i-am.md')));
    const config = JSON.parse(fs.readFileSync(path.join(sandbox.home, '.brain-kit', 'config.json'), 'utf8'));
    assert.equal(config.brain_path, restored);
    assert.equal(result.json.config_written, true);

    const again = backup(brain, ['restore', '--from', json.file, '--to', restored], sandbox);
    assert.equal(again.status, 1);
    assert.match(again.json.error, /pas vide/);
  } finally {
    sandbox.cleanup();
  }
});

test('backup refuses a folder inside the brain and records the failure', () => {
  const sandbox = makeSandbox();
  try {
    const brain = brainWithoutIdentity(sandbox);
    const { status, json } = backup(brain, ['run', '--to', path.join(brain, 'backups')], sandbox);
    assert.equal(status, 1);
    assert.match(json.error, /dans le cerveau/);
    const settings = JSON.parse(fs.readFileSync(path.join(sandbox.home, '.brain-kit', 'backup.json'), 'utf8'));
    assert.equal(settings.last_ok, false);
    assert.match(settings.last_error, /dans le cerveau/);
    assert.equal(backup(brain, ['run'], sandbox).status, 1);

    const blocker = path.join(sandbox.root, 'not a folder');
    fs.writeFileSync(blocker, 'file');
    const unexpected = backup(brain, ['run', '--to', path.join(blocker, 'backups')], sandbox);
    assert.equal(unexpected.status, 1);
    assert.match(unexpected.json.error, /inattendue/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(sandbox.home, '.brain-kit', 'backup.json'), 'utf8')).last_ok, false);
    assert.equal(runNode(path.join(brain, 'system', 'scripts', 'backup.mjs'), ['explode'], { env: sandbox.env }).status, 1);
  } finally {
    sandbox.cleanup();
  }
});

test('schedule --dry-run writes nothing and describes a hidden daily task that catches up', () => {
  const sandbox = makeSandbox();
  try {
    const brain = brainWithoutIdentity(sandbox);
    const drive = path.join(sandbox.home, 'OneDrive - Exemple & Cie');
    fs.mkdirSync(drive);
    const env = { ...sandbox.env, OneDriveCommercial: drive };
    const { status, json } = runJson(path.join(brain, 'system', 'scripts', 'backup.mjs'), ['schedule', '--dry-run'], { env });
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.dir, path.join(drive, 'brain-kit-backups', 'second-brain'));
    assert.ok(!fs.existsSync(path.join(sandbox.home, '.brain-kit', 'backup.json')));
    assert.ok(!fs.existsSync(path.join(drive, 'brain-kit-backups')));

    const xml = json.windows_task_xml;
    assert.match(xml, /<StartBoundary>\d{4}-\d{2}-\d{2}T17:00:00<\/StartBoundary>/);
    assert.match(xml, /<DaysInterval>1<\/DaysInterval>/);
    assert.match(xml, /<StartWhenAvailable>true<\/StartWhenAvailable>/);
    assert.match(xml, /<DisallowStartIfOnBatteries>false<\/DisallowStartIfOnBatteries>/);
    assert.match(xml, /<LogonType>InteractiveToken<\/LogonType>/);
    assert.match(xml, /<RunLevel>LeastPrivilege<\/RunLevel>/);
    assert.match(xml, /<Command>[^<]*conhost\.exe<\/Command>/);
    assert.match(xml, /<Arguments>--headless &quot;[^<]+&quot; &quot;[^<]*backup\.mjs&quot; run<\/Arguments>/);
    assert.ok(!/wscript|cscript|\.vbs/i.test(xml));
    const opened = (xml.match(/<(\w+)[ >]/g) || []).length;
    const closed = (xml.match(/<\/\w+>/g) || []).length;
    assert.equal(opened, closed);

    const later = runJson(path.join(brain, 'system', 'scripts', 'backup.mjs'), ['schedule', '--dry-run', '--time', '18:30'], { env });
    assert.match(later.json.windows_task_xml, /T18:30:00</);
    assert.equal(runJson(path.join(brain, 'system', 'scripts', 'backup.mjs'), ['schedule', '--time', '25:00'], { env }).status, 1);
  } finally {
    sandbox.cleanup();
  }
});

// Registering a real task is only done on CI runners: a developer's Windows machine keeps its scheduler untouched.
test('schedule stores the folder, and creates then removes the Windows task', { skip: isWindows && !process.env.CI }, () => {
  const sandbox = makeSandbox();
  const taskName = `brain-kit-test-${process.pid}`;
  try {
    const brain = brainWithoutIdentity(sandbox);
    const target = path.join(sandbox.root, 'backups');
    const scheduled = backup(brain, ['schedule', '--to', target, '--task-name', taskName], sandbox);
    assert.equal(scheduled.status, 0, scheduled.stdout);
    assert.equal(scheduled.json.scheduled, isWindows);
    const settings = JSON.parse(fs.readFileSync(path.join(sandbox.home, '.brain-kit', 'backup.json'), 'utf8'));
    assert.equal(settings.dir, target);
    assert.equal(settings.task_name, taskName);
    assert.ok(fs.statSync(settings.git).isFile());

    const status = backup(brain, ['status'], sandbox);
    assert.equal(status.json.dir, target);
    assert.equal(status.json.task_present, isWindows ? true : null);
    // The task may run with a Path that has no git on it: the stored path is enough.
    const noPath = runJson(path.join(brain, 'system', 'scripts', 'backup.mjs'), ['run'], { env: { ...sandbox.env, PATH: '', Path: '' }, cwd: sandbox.root });
    assert.equal(noPath.status, 0, noPath.stdout);
    assert.equal(backup(brain, ['status'], sandbox).json.bundles.length, 1);

    const removed = backup(brain, ['unschedule'], sandbox);
    assert.equal(removed.status, 0, removed.stdout);
    assert.equal(removed.json.task_removed, isWindows);
    if (isWindows) assert.equal(backup(brain, ['status'], sandbox).json.task_present, false);
    assert.equal(fs.readdirSync(target).length, 1);
  } finally {
    if (isWindows) spawnSync('schtasks.exe', ['/Delete', '/TN', taskName, '/F'], { encoding: 'utf8' });
    sandbox.cleanup();
  }
});
