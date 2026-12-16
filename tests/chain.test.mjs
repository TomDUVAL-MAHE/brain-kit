import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeSandbox, runJson, scripts } from './helpers/sandbox.mjs';

test('the whole chain runs in a redirected home: doctor, build-brain, sync-skills, verify', () => {
  const sandbox = makeSandbox({ gitIdentity: false });
  try {
    fs.mkdirSync(path.join(sandbox.home, '.claude'));
    const target = path.join(sandbox.home, 'Mon cerveau');

    const doctor = runJson(scripts.doctor, ['--target', target], { env: sandbox.env });
    assert.equal(doctor.status, 0, doctor.stdout);
    assert.equal(doctor.json.ready, true);

    const build = runJson(
      scripts.buildBrain,
      ['--name', 'Mon cerveau', '--pack', 'designer', '--git-name', 'Sam Example', '--git-email', 'sam@example.com'],
      { env: sandbox.env },
    );
    assert.equal(build.status, 0, build.stdout + build.stderr);

    const sync = runJson(scripts.syncSkills, [], { env: sandbox.env });
    assert.equal(sync.status, 0, sync.stdout + sync.stderr);
    assert.deepEqual(sync.json.tools, ['claude-code']);
    assert.deepEqual(sync.json.conflicts, []);

    const verify = runJson(scripts.verify, [], { env: sandbox.env });
    assert.equal(verify.status, 0, verify.stdout);
    assert.equal(verify.json.ok, true);

    const again = runJson(scripts.doctor, ['--target', target], { env: sandbox.env });
    assert.equal(again.status, 1);
    assert.deepEqual(again.json.target.problems.map((problem) => problem.code), ['not_empty']);
  } finally {
    sandbox.cleanup();
  }
});

test('the thirteen steps can be played end to end with the commands steps.md gives', () => {
  const sandbox = makeSandbox();
  try {
    fs.mkdirSync(path.join(sandbox.home, '.claude'));
    const kit = path.join(sandbox.root, 'kit');
    fs.mkdirSync(kit);
    const options = { env: sandbox.env };
    const state = (...args) => {
      const result = runJson(scripts.state, [...args, '--kit', kit], options);
      assert.equal(result.status, 0, `state ${args.join(' ')}: ${result.stdout}${result.stderr}`);
      return result.json;
    };
    const ok = (script, args = []) => {
      const result = runJson(script, args, options);
      assert.equal(result.status, 0, `${path.basename(script)} ${args.join(' ')}: ${result.stdout}${result.stderr}`);
      return result.json;
    };
    const brain = path.join(sandbox.home, 'second-brain');

    state('init');
    state('choice', 'comfort', 'guided');
    state('set', '1', 'ok');

    assert.equal(ok(scripts.doctor).ready, true);
    state('set', '2', 'ok');

    ok(scripts.doctor, ['--target', brain]);
    state('choice', 'pack', 'developer');
    state('choice', 'brain_name', 'second-brain');
    state('set', '3', 'ok');

    ok(scripts.buildBrain, ['--name', 'second-brain', '--pack', 'developer']);
    assert.equal(ok(scripts.syncSkills, ['--dry-run']).dry_run, true);
    assert.ok(!fs.existsSync(path.join(sandbox.home, '.claude', 'CLAUDE.md')));
    ok(scripts.syncSkills);
    assert.equal(state('move').where, 'brain');
    assert.equal(ok(scripts.verify).ok, true);
    state('set', '4', 'ok');

    state('choice', 'reader', 'other');
    state('set', '5', 'ok');

    const applySettings = path.join(path.dirname(scripts.verify), 'apply-settings.mjs');
    ok(applySettings, ['--show']);
    ok(applySettings);
    state('choice', 'adhd_plugin', 'refused');
    state('set', '6', 'ok');

    state('set', '7', 'not_for_role', '--note', "aucun de ces outils n'est utilisé");

    const socle = path.join(sandbox.root, 'partage', 'socle-ia');
    fs.mkdirSync(path.dirname(socle));
    const socleScript = path.join(brain, 'system', 'scripts', 'socle.mjs');
    ok(scripts.socleInit, ['--to', socle, '--admin', 'Sam Example', '--dry-run']);
    assert.ok(!fs.existsSync(socle));
    ok(scripts.socleInit, ['--to', socle, '--admin', 'Sam Example']);
    ok(socleScript, ['config', '--share', socle]);
    ok(socleScript, ['pull']);
    assert.ok(fs.existsSync(path.join(brain, 'socle', 'README.md')));
    assert.ok(ok(socleScript, ['status']).mirror_files > 0);
    assert.equal(ok(socleScript, ['schedule', '--dry-run']).dry_run, true);
    state('choice', 'socle_refresh', 'manual');
    state('set', '8', 'ok');

    ok(socleScript, ['config', '--author', 'Sam Example']);
    const body = path.join(sandbox.root, 'essai.md');
    fs.writeFileSync(body, '## Ce qui change\n\nUne ligne.\n');
    assert.equal(ok(socleScript, ['propose', '--doc', 'apps/essai.md', '--subject', 'Essai', '--body', body, '--dry-run']).dry_run, true);
    assert.deepEqual(fs.readdirSync(path.join(socle, '_proposals')), ['README.md']);
    assert.equal(ok(socleScript, ['status']).author, 'Sam Example');
    state('set', '9', 'ok');

    const profile = path.join(brain, 'me', 'who-i-am.md');
    const answered = fs.readFileSync(profile, 'utf8').replace(/^\*.*\*$/gm, "Une réponse donnée pendant l'entretien.");
    fs.writeFileSync(profile, answered.replace('## Mon poste\n\n', "## Mon poste\n\nJe m'appelle Alex Exemple. "));
    ok(scripts.verify, ['--require-profile']);
    state('set', '10', 'ok');

    assert.equal(ok(path.join(brain, 'system', 'scripts', 'usage.mjs')).delegated, false);
    state('choice', 'telemetry_plugin', 'refused');
    state('choice', 'usage_sharing', 'accepted');
    state('choice', 'weekly_review', 'manual');
    state('set', '11', 'ok');

    state('set', '12', 'ok', '--note', 'tests 1 à 4, 7 et 8 passés ; 5 et 6 non faits : pas de connecteur');

    const end = state('set', '13', 'ok');
    assert.equal(end.done, true);
    assert.deepEqual(end.to_retry, []);
    state('report');
    for (const args of [['add', '-A'], ['commit', '-m', "Fin de l'installation"]]) {
      const git = spawnSync('git', ['-C', brain, ...args], { env: sandbox.env, encoding: 'utf8' });
      assert.equal(git.status, 0, git.stderr);
    }

    const final = ok(scripts.verify, ['--require-profile']);
    assert.match(final.checks.find((check) => check.id === 'git').message, /^dépôt git : 2 commit\(s\)$/);
    assert.ok(fs.existsSync(path.join(brain, 'system', 'install-report.md')));
  } finally {
    sandbox.cleanup();
  }
});
