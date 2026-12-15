import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeSandbox, runJson, scripts } from './helpers/sandbox.mjs';

function fakeKit(sandbox) {
  const kit = path.join(sandbox.root, 'kit copy');
  fs.mkdirSync(kit);
  return kit;
}

function state(sandbox, kit, args) {
  return runJson(scripts.state, [...args, '--kit', kit], { env: sandbox.env });
}

test('state starts in the kit folder with thirteen steps to do', () => {
  const sandbox = makeSandbox();
  try {
    const kit = fakeKit(sandbox);
    assert.equal(state(sandbox, kit, ['show']).status, 1);
    const { status, json } = state(sandbox, kit, ['init']);
    assert.equal(status, 0);
    assert.equal(json.where, 'kit');
    assert.equal(json.steps.length, 13);
    assert.equal(json.current.id, 1);
    assert.ok(fs.existsSync(path.join(kit, '.install-state.json')));
  } finally {
    sandbox.cleanup();
  }
});

test('state refuses to skip a step and asks a reason for blocked steps', () => {
  const sandbox = makeSandbox();
  try {
    const kit = fakeKit(sandbox);
    state(sandbox, kit, ['init']);
    const skipped = state(sandbox, kit, ['set', '2', 'in_progress']);
    assert.equal(skipped.status, 1);
    assert.match(skipped.json.error, /étape 1/);

    assert.equal(state(sandbox, kit, ['set', '1', 'ok']).json.current.id, 2);
    assert.equal(state(sandbox, kit, ['set', '2', 'blocked']).status, 1);
    const blocked = state(sandbox, kit, ['set', '2', 'blocked', '--note', 'git ne peut pas être installé']);
    assert.equal(blocked.status, 0);
    assert.equal(blocked.json.current.id, 3);
    assert.deepEqual(blocked.json.to_retry.map((step) => step.id), [2]);

    assert.equal(state(sandbox, kit, ['set', '3', 'not_for_role', '--note', 'sans objet']).json.current.id, 4);
    assert.equal(state(sandbox, kit, ['set', '2', 'ok']).json.to_retry.length, 0);
    assert.equal(state(sandbox, kit, ['set', '14', 'ok']).status, 2);
    assert.equal(state(sandbox, kit, ['set', '4', 'done']).status, 2);
  } finally {
    sandbox.cleanup();
  }
});

test('state keeps choices but never an absolute path', () => {
  const sandbox = makeSandbox();
  try {
    const kit = fakeKit(sandbox);
    state(sandbox, kit, ['init']);
    assert.equal(state(sandbox, kit, ['choice', 'pack', 'designer']).json.choices.pack, 'designer');
    assert.equal(state(sandbox, kit, ['choice', 'location', sandbox.home]).status, 1);
  } finally {
    sandbox.cleanup();
  }
});

test('state moves into the brain and is found again from a fresh kit copy', () => {
  const sandbox = makeSandbox();
  try {
    const kit = fakeKit(sandbox);
    state(sandbox, kit, ['init']);
    for (const id of ['1', '2', '3']) state(sandbox, kit, ['set', id, 'ok']);
    const built = runJson(scripts.buildBrain, ['--name', 'second-brain', '--pack', 'product'], { env: sandbox.env });
    assert.equal(built.status, 0, built.stdout + built.stderr);
    const brain = path.join(sandbox.home, 'second-brain');

    const moved = state(sandbox, kit, ['move']);
    assert.equal(moved.status, 0, moved.stdout + moved.stderr);
    assert.equal(moved.json.where, 'brain');
    assert.equal(moved.json.current.id, 4);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(kit, '.install-state.json'), 'utf8')), { version: 1, moved: true });
    const stored = fs.readFileSync(path.join(brain, 'system', 'install-state.json'), 'utf8');
    assert.ok(!stored.includes(path.basename(sandbox.root)));

    assert.equal(state(sandbox, kit, ['set', '4', 'ok']).json.current.id, 5);
    const view = fs.readFileSync(path.join(brain, 'system', 'install-state.md'), 'utf8');
    assert.match(view, /\| 4 \| Construction \| ok \|/);

    const freshKit = path.join(sandbox.root, 'second kit copy');
    fs.mkdirSync(freshKit);
    assert.equal(state(sandbox, freshKit, ['show']).json.current.id, 5);

    const verified = runJson(scripts.verify, ['--brain', brain], { env: sandbox.env });
    assert.equal(verified.status, 0, verified.stdout);
  } finally {
    sandbox.cleanup();
  }
});
