import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run, findOnPath, canonical, samePath, isInside, brainNameProblem } from '../install/scripts/lib/platform.mjs';

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'brain-kit-platform-'));
}

test('run passes arguments with spaces intact to a script shim stored in a folder with a space', () => {
  const root = tempDir();
  try {
    const bin = path.join(root, 'tools dir');
    fs.mkdirSync(bin);
    let shim;
    if (process.platform === 'win32') {
      shim = path.join(bin, 'show-args.cmd');
      fs.writeFileSync(shim, '@echo off\r\necho [%~1][%~2][%~3]\r\n');
    } else {
      shim = path.join(bin, 'show-args');
      fs.writeFileSync(shim, '#!/bin/sh\necho "[$1][$2][$3]"\n', { mode: 0o755 });
    }
    const result = run(shim, ['-C', path.join(root, 'Mon cerveau'), 'x y']);
    assert.equal(result.ok, true, result.stderr || result.error);
    assert.equal(result.stdout, `[-C][${path.join(root, 'Mon cerveau')}][x y]`);
    assert.equal(findOnPath('show-args', { PATH: bin, PATHEXT: '.CMD' }).toLowerCase(), shim.toLowerCase());
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('paths compare through aliases and missing tails', () => {
  const root = tempDir();
  try {
    const real = fs.realpathSync.native(root);
    assert.ok(samePath(root, real));
    assert.ok(samePath(path.join(root, 'not', 'yet'), path.join(real, 'not', 'yet')));
    assert.ok(isInside(path.join(root, 'a', 'b'), real));
    assert.ok(!isInside(real, path.join(root, 'a')));
    assert.ok(!isInside(`${real}-sibling`, real));
    assert.equal(canonical(path.join(root, 'x')), path.join(real, 'x'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('brain names are checked for every system, whatever the current one', () => {
  for (const bad of ['', ' x', 'a/b', 'a\\b', 'a:b', 'nul', 'COM1', '.hidden', 'end.', 'x'.repeat(65)]) {
    assert.ok(brainNameProblem(bad), `should refuse "${bad}"`);
  }
  for (const good of ['second-brain', 'Mon cerveau', 'Cerveau de Zoé', 'brain_2']) {
    assert.equal(brainNameProblem(good), null, good);
  }
});
