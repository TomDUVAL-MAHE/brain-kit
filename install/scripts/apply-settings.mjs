#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, UsageError, fail, printJson, printLines } from './lib/cli.mjs';
import { homeDir, isDir } from './lib/platform.mjs';
import { kitRoot, readConfig } from './lib/brain.mjs';
import { hashPath, kitCommit, recordInManifest } from './lib/manifest.mjs';

const SOURCE = path.join(kitRoot, 'tool-layers', 'claude-code', 'settings.json');
const TARGET = ['.claude', 'settings.json'];
const BACKUP = ['.claude', 'settings.backup.json'];

function main() {
  let options = {};
  try {
    ({ options } = parseArgs(process.argv.slice(2), { booleans: ['json', 'help', 'show', 'force'], strings: ['brain'] }));
  } catch (error) {
    if (error instanceof UsageError) return fail(error.message, { code: 2 });
    throw error;
  }
  if (options.help) {
    return printLines([
      'Usage : node install/scripts/apply-settings.mjs [--brain <dossier>] [--show] [--force] [--json]',
      'Pose dans le cerveau les réglages proposés pour Claude Code (.claude/settings.json).',
      '--show affiche les réglages sans rien écrire.',
    ]);
  }
  const proposed = fs.readFileSync(SOURCE, 'utf8');
  if (options.show) {
    if (options.json) return printJson({ ok: true, written: false, settings: JSON.parse(proposed) });
    return printLines(['Réglages proposés pour le cerveau (.claude/settings.json) :', '', proposed.trimEnd()]);
  }
  const brain = options.brain ? path.resolve(options.brain) : readConfig(homeDir())?.brain_path;
  if (!brain || !isDir(brain)) {
    return fail('cerveau introuvable : passe --brain <dossier>, ou construis le cerveau avant', { json: options.json });
  }
  const target = path.join(brain, ...TARGET);
  let action = 'created';
  if (fs.existsSync(target)) {
    const current = fs.readFileSync(target, 'utf8');
    if (current === proposed) action = 'unchanged';
    else if (!options.force) {
      return fail(
        `des réglages différents existent déjà : ${target}. Relance avec --force pour les remplacer (l'ancien fichier sera gardé à côté).`,
        { json: options.json, extra: { code: 'settings_exist' } },
      );
    } else {
      fs.copyFileSync(target, path.join(brain, ...BACKUP));
      action = 'replaced';
    }
  }
  if (action !== 'unchanged') {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, proposed);
    const replaced = action === 'replaced';
    recordInManifest({
      home: homeDir(),
      brainPath: brain,
      kitCommit: kitCommit(),
      entries: [{
        path: target,
        scope: 'brain',
        kind: replaced ? 'modified-with-backup' : 'created',
        type: 'file',
        hash: hashPath(target),
        backup: replaced ? path.join(brain, ...BACKUP) : null,
        by: 'apply-settings',
      }],
    });
  }
  if (options.json) return printJson({ ok: true, written: action !== 'unchanged', action, path: target });
  const label = { created: 'écrits', replaced: 'remplacés (ancien fichier gardé à côté)', unchanged: 'déjà en place' }[action];
  printLines([`Réglages ${label} : ${target}`]);
}

main();
