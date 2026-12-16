import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeSandbox, runNode, runJson, scripts } from './helpers/sandbox.mjs';

test('doctor reports a ready machine as JSON and exits 0', () => {
  const sandbox = makeSandbox();
  try {
    const { status, json } = runJson(scripts.doctor, [], { env: sandbox.env });
    assert.equal(status, 0);
    assert.equal(json.ready, true);
    assert.equal(json.tools.git.found, true);
    assert.equal(json.git_identity.email, 'test.person@example.com');
    assert.equal(json.ai_config.claude.present, false);
    assert.deepEqual(json.synced_folders, []);
    assert.ok(json.system.memory_total_gb > 0);
  } finally {
    sandbox.cleanup();
  }
});

test('doctor prints a French human report', () => {
  const sandbox = makeSandbox();
  try {
    const { status, stdout } = runNode(scripts.doctor, [], { env: sandbox.env });
    assert.equal(status, 0);
    assert.match(stdout, /Contrôle du poste/);
    assert.match(stdout, /Résultat : le poste est prêt\./);
  } finally {
    sandbox.cleanup();
  }
});

test('doctor warns when the git identity is missing', () => {
  const sandbox = makeSandbox({ gitIdentity: false });
  try {
    const { status, json } = runJson(scripts.doctor, [], { env: sandbox.env });
    assert.equal(status, 0);
    assert.equal(json.checks.find((check) => check.id === 'git_identity').status, 'warn');
  } finally {
    sandbox.cleanup();
  }
});

test('doctor sees AI configuration folders and synced folders without reading them', () => {
  const sandbox = makeSandbox();
  try {
    fs.mkdirSync(path.join(sandbox.home, '.claude', 'skills'), { recursive: true });
    fs.writeFileSync(path.join(sandbox.home, '.claude', 'CLAUDE.md'), 'private rules');
    fs.mkdirSync(path.join(sandbox.home, 'OneDrive - Example'));
    fs.mkdirSync(path.join(sandbox.home, 'Dropbox'));
    const { json } = runJson(scripts.doctor, [], { env: sandbox.env });
    assert.deepEqual(json.ai_config.claude, { present: true, instructions_file: true, skills_dir: true });
    assert.deepEqual(json.synced_folders.map((root) => root.kind).sort(), ['dropbox', 'onedrive']);
    assert.ok(!JSON.stringify(json).includes('private rules'));
  } finally {
    sandbox.cleanup();
  }
});

test('doctor refuses a target inside a synced folder and exits 1', () => {
  const sandbox = makeSandbox();
  try {
    const synced = path.join(sandbox.home, 'OneDrive');
    fs.mkdirSync(synced);
    const { status, json } = runJson(scripts.doctor, ['--target', path.join(synced, 'second-brain')], {
      env: sandbox.env,
    });
    assert.equal(status, 1);
    assert.equal(json.ready, false);
    assert.deepEqual(json.target.problems.map((problem) => problem.code), ['synced_folder']);
  } finally {
    sandbox.cleanup();
  }
});

test('doctor says a target under a synced Desktop goes to OneDrive and proposes the home folder', () => {
  const sandbox = makeSandbox();
  try {
    const desktop = path.join(sandbox.home, 'OneDrive - Example', 'Bureau');
    fs.mkdirSync(desktop, { recursive: true });
    const { status, json } = runJson(scripts.doctor, ['--target', path.join(desktop, 'Notes')], { env: sandbox.env });
    assert.equal(status, 1);
    const [problem] = json.target.problems;
    assert.equal(problem.code, 'synced_folder');
    assert.match(problem.message, /partirait dans OneDrive/);
    assert.ok(problem.message.includes(path.join(sandbox.home, 'Notes')), problem.message);
  } finally {
    sandbox.cleanup();
  }
});

test('doctor warns that the Desktop or Documents can be synced later, and proposes the home folder', () => {
  const sandbox = makeSandbox();
  try {
    fs.mkdirSync(path.join(sandbox.home, 'Desktop'));
    fs.mkdirSync(path.join(sandbox.home, 'Documents'));
    fs.mkdirSync(path.join(sandbox.home, 'OneDrive - Example'));
    for (const folder of ['Desktop', 'Documents']) {
      const { status, json } = runJson(scripts.doctor, ['--target', path.join(sandbox.home, folder, 'Notes')], {
        env: sandbox.env,
      });
      assert.equal(status, 0, 'a warning does not block');
      assert.deepEqual(json.target.problems, []);
      assert.deepEqual(json.target.warnings.map((warning) => warning.code), ['often_synced']);
      const check = json.checks.find((item) => item.id === 'target');
      assert.equal(check.status, 'warn');
      assert.match(check.message, /OneDrive/);
      assert.ok(check.message.includes(path.join(sandbox.home, 'Notes')), check.message);
    }
    const free = runJson(scripts.doctor, ['--target', path.join(sandbox.home, 'Notes')], { env: sandbox.env });
    assert.deepEqual(free.json.target.warnings, []);
    assert.equal(free.json.checks.find((item) => item.id === 'target').status, 'ok');
  } finally {
    sandbox.cleanup();
  }
});

test('doctor accepts a free target in the home folder', () => {
  const sandbox = makeSandbox();
  try {
    const { status, json } = runJson(scripts.doctor, ['--target', path.join(sandbox.home, 'second-brain')], {
      env: sandbox.env,
    });
    assert.equal(status, 0);
    assert.deepEqual(json.target.problems, []);
  } finally {
    sandbox.cleanup();
  }
});

test('doctor counts code repositories in the usual folders only', () => {
  const sandbox = makeSandbox();
  try {
    fs.mkdirSync(path.join(sandbox.home, 'projects', 'alpha', '.git'), { recursive: true });
    fs.mkdirSync(path.join(sandbox.home, 'projects', 'group', 'beta', '.git'), { recursive: true });
    fs.mkdirSync(path.join(sandbox.home, 'Documents', 'private', '.git'), { recursive: true });
    const { json } = runJson(scripts.doctor, [], { env: sandbox.env });
    assert.equal(json.code_repositories.length, 1);
    assert.equal(json.code_repositories[0].count, 2);
    assert.ok(!JSON.stringify(json.code_repositories).includes('private'));
  } finally {
    sandbox.cleanup();
  }
});

test('doctor rejects an unknown option with exit code 2', () => {
  const { status, stderr } = runNode(scripts.doctor, ['--nope']);
  assert.equal(status, 2);
  assert.match(stderr, /option inconnue/);
});

test('doctor reads the version of a tool installed as a script shim in a folder with a space', () => {
  const sandbox = makeSandbox();
  try {
    const bin = path.join(sandbox.root, 'tools dir');
    fs.mkdirSync(bin);
    if (process.platform === 'win32') {
      fs.writeFileSync(path.join(bin, 'copilot.cmd'), '@echo off\r\necho 9.9.9\r\n');
    } else {
      fs.writeFileSync(path.join(bin, 'copilot'), '#!/bin/sh\necho 9.9.9\n', { mode: 0o755 });
    }
    const pathKey = Object.keys(sandbox.env).find((key) => key.toLowerCase() === 'path') || 'PATH';
    const env = { ...sandbox.env, [pathKey]: bin + path.delimiter + sandbox.env[pathKey] };
    const { status, json } = runJson(scripts.doctor, ['--no-repos'], { env });
    assert.equal(status, 0);
    assert.equal(json.tools.copilot.found, true);
    assert.equal(json.tools.copilot.version, '9.9.9');
  } finally {
    sandbox.cleanup();
  }
});
