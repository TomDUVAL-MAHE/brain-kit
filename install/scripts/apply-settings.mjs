#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, UsageError, fail, printJson, printLines } from './lib/cli.mjs';
import { homeDir, isDir } from './lib/platform.mjs';
import { kitRoot, readConfig } from './lib/brain.mjs';
import { hashPath, kitCommit, recordInManifest } from './lib/manifest.mjs';

const SOURCE = path.join(kitRoot, 'tool-layers', 'claude-code', 'settings.json');
const GUARD = path.join(kitRoot, 'tool-layers', 'claude-code', 'guard.json');
const GUARD_PROFILES = ['minimal', 'standard'];
const TARGET = ['.claude', 'settings.json'];
const BACKUP = ['.claude', 'settings.backup.json'];

// Without the guard, the file is written byte for byte as proposed.
function proposedSettings(guard) {
  const text = fs.readFileSync(SOURCE, 'utf8');
  if (!guard) return text;
  const settings = JSON.parse(text);
  settings.env = { ...settings.env, BRAIN_HOOKS: guard };
  settings.hooks = JSON.parse(fs.readFileSync(GUARD, 'utf8')).hooks;
  return `${JSON.stringify(settings, null, 2)}\n`;
}

function main() {
  let options = {};
  try {
    ({ options } = parseArgs(process.argv.slice(2), { booleans: ['json', 'help', 'show', 'force'], strings: ['brain', 'guard'] }));
  } catch (error) {
    if (error instanceof UsageError) return fail(error.message, { code: 2 });
    throw error;
  }
  if (options.help) {
    return printLines([
      'Usage : node install/scripts/apply-settings.mjs [--brain <dossier>] [--guard minimal|standard] [--show] [--force] [--json]',
      'Pose dans le cerveau les réglages proposés pour Claude Code (.claude/settings.json).',
      '--guard branche aussi le garde-fou du cerveau (system/scripts/guard.mjs) avec ce profil.',
      '--show affiche les réglages sans rien écrire.',
    ]);
  }
  const guard = options.guard ?? null;
  if (guard !== null && !GUARD_PROFILES.includes(guard)) {
    return fail(`profil du garde-fou inconnu : ${guard} (attendu : ${GUARD_PROFILES.join(', ')})`, { json: options.json, code: 2 });
  }
  const proposed = proposedSettings(guard);
  if (options.show) {
    if (options.json) return printJson({ ok: true, written: false, guard, settings: JSON.parse(proposed) });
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
        `des réglages différents existent déjà : ${target}. Relance avec --force pour les remplacer (le fichier d'origine reste sauvegardé à côté).`,
        { json: options.json, extra: { code: 'settings_exist' } },
      );
    } else {
      // The first backup holds the settings from before the kit: a later --force keeps it.
      const backup = path.join(brain, ...BACKUP);
      if (!fs.existsSync(backup)) fs.copyFileSync(target, backup);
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
        guard,
        by: 'apply-settings',
      }],
    });
  }
  if (options.json) return printJson({ ok: true, written: action !== 'unchanged', action, path: target, guard });
  const label = { created: 'écrits', replaced: "remplacés (le fichier d'origine reste sauvegardé à côté, settings.backup.json)", unchanged: 'déjà en place' }[action];
  printLines([`Réglages ${label} : ${target}`, guard ? `Garde-fou du cerveau branché, profil ${guard}.` : 'Garde-fou du cerveau non branché.']);
}

main();
