import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { kitRoot } from './helpers/sandbox.mjs';
import { skillProblems, splitFrontmatter } from '../install/scripts/lib/markdown.mjs';
import { isTextFile, listTree, listPacks, brainSource, BUILD_TOKENS } from '../install/scripts/lib/brain.mjs';

const EM_DASH = String.fromCharCode(0x2014);
const EXPECTED_SKILLS = [
  'backup', 'capture', 'checkpoint', 'cockpit', 'end-of-day', 'learn', 'meeting-notes', 'my-usage', 'new-agent',
  'new-skill', 'search', 'socle', 'sync', 'update-person', 'weekly-review', 'write-like-me',
];

function repoFiles() {
  return listTree(kitRoot).filter((rel) => !rel.startsWith('.git/') && !rel.startsWith('node_modules/'));
}

test('no text file uses an em dash, except the license', () => {
  const offenders = repoFiles().filter((rel) => {
    if (rel === 'LICENSE') return false;
    const file = path.join(kitRoot, ...rel.split('/'));
    return isTextFile(file) && fs.readFileSync(file, 'utf8').includes(EM_DASH);
  });
  assert.deepEqual(offenders, []);
});

test('the brain template ships the common skills in the open format', () => {
  const skillsDir = path.join(brainSource, 'system', 'skills');
  assert.deepEqual(fs.readdirSync(skillsDir).sort(), EXPECTED_SKILLS);
  assert.deepEqual(skillProblems(skillsDir), []);
});

test('every note of the template and of the packs has the minimal frontmatter', () => {
  const roots = [brainSource, ...listPacks().map((pack) => path.join(kitRoot, 'packs', pack, 'files'))];
  const bad = [];
  for (const root of roots) {
    for (const rel of listTree(root)) {
      if (!rel.endsWith('.md') || rel.endsWith('SKILL.md') || rel === 'AGENTS.md' || rel === 'CLAUDE.md') continue;
      const { keys } = splitFrontmatter(fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8'));
      if (!['type', 'created', 'updated'].every((key) => keys.includes(key))) bad.push(rel);
    }
  }
  assert.deepEqual(bad, []);
});

test('packs never override a file of the template', () => {
  const base = new Set(listTree(brainSource));
  for (const pack of listPacks()) {
    const clashes = listTree(path.join(kitRoot, 'packs', pack, 'files')).filter((rel) => base.has(rel));
    assert.deepEqual(clashes, [], `pack ${pack}`);
  }
  assert.deepEqual(listPacks(), ['clients', 'designer', 'developer', 'product']);
});

test('build tokens only appear where the build replaces them', () => {
  const offenders = repoFiles().filter((rel) => {
    if (rel.startsWith('brain/') || rel.startsWith('packs/') || rel.startsWith('install/scripts/') || rel.startsWith('tests/')) return false;
    const file = path.join(kitRoot, ...rel.split('/'));
    return isTextFile(file) && BUILD_TOKENS.some((token) => fs.readFileSync(file, 'utf8').includes(token));
  });
  assert.deepEqual(offenders, []);
});

test('the example is a valid brain kept in step with the template', async () => {
  const { runJson, scripts } = await import('./helpers/sandbox.mjs');
  const example = path.join(kitRoot, 'example');
  const verified = runJson(scripts.verify, ['--brain', example, '--skip', 'git,config', '--require-profile']);
  assert.equal(verified.status, 0, verified.stdout);
  for (const dir of ['system/skills', 'system/scripts', 'templates']) {
    const source = path.join(brainSource, ...dir.split('/'));
    for (const rel of listTree(source)) {
      const template = fs.readFileSync(path.join(source, ...rel.split('/')), 'utf8');
      if (BUILD_TOKENS.some((token) => template.includes(token))) continue;
      assert.equal(
        fs.readFileSync(path.join(example, ...dir.split('/'), ...rel.split('/')), 'utf8'),
        template,
        `example/${dir}/${rel} differs from the template`,
      );
    }
  }
  assert.match(fs.readFileSync(path.join(example, 'Home.md'), 'utf8'), /Exemple fictif/);
  assert.ok(!fs.existsSync(path.join(example, '.git')));
});
