import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
