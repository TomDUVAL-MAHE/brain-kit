#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, UsageError, fail, printJson, printLines } from './lib/cli.mjs';
import { homeDir, isDir } from './lib/platform.mjs';
import { kitRoot, readConfig } from './lib/brain.mjs';
import { hashPath, kitCommit, readManifest, recordInManifest } from './lib/manifest.mjs';

const SOURCE = path.join(kitRoot, 'tool-layers', 'claude-code', 'settings.json');
const GUARD = path.join(kitRoot, 'tool-layers', 'claude-code', 'guard.json');
const GUARD_PROFILES = ['minimal', 'standard'];
const TARGET = ['.claude', 'settings.json'];
const ORIGIN_BACKUP = 'settings.backup.json';
const DATED_BACKUP = /^settings\.backup-.+\.json$/;

// Without the guard, the file is written byte for byte as proposed.
function proposedSettings(guard) {
  const text = fs.readFileSync(SOURCE, 'utf8');
  if (!guard) return text;
  const settings = JSON.parse(text);
  settings.env = { ...settings.env, BRAIN_HOOKS: guard };
  settings.hooks = JSON.parse(fs.readFileSync(GUARD, 'utf8')).hooks;
  return `${JSON.stringify(settings, null, 2)}\n`;
}

// No colon in the name: Windows refuses it.
function datedBackupPath(dir) {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const base = path.join(dir, `settings.backup-${stamp}`);
  let candidate = `${base}.json`;
  for (let n = 2; fs.existsSync(candidate); n += 1) candidate = `${base}-${n}.json`;
  return candidate;
}

// settings.backup.json holds the settings from before the kit, written once; when the person already has a file
// of that name, they go to a dated copy instead. Every later --force saves the replaced file under a dated name,
// unless that exact content is already in a backup.
function saveBeforeReplace(target, current, previous) {
  const dir = path.dirname(target);
  const origin = path.join(dir, ORIGIN_BACKUP);
  if (!previous) {
    const saved = fs.existsSync(origin) ? datedBackupPath(dir) : origin;
    fs.copyFileSync(target, saved);
    return { origin: saved, saved, alreadySaved: null };
  }
  // settings.backup.json holds the settings from before the kit only when the manifest says the kit wrote it.
  const known = previous.backup === origin && fs.existsSync(origin) ? origin : null;
  const backups = [...(known ? [known] : []), ...fs.readdirSync(dir).filter((name) => DATED_BACKUP.test(name)).sort().map((name) => path.join(dir, name))];
  const same = backups.find((file) => fs.readFileSync(file, 'utf8') === current);
  if (same) return { origin: known, saved: null, alreadySaved: same };
  const saved = datedBackupPath(dir);
  fs.copyFileSync(target, saved);
  return { origin: known, saved, alreadySaved: null };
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
  const previous = readManifest(homeDir())?.entries.find((entry) => entry.path === target) ?? null;
  let action = 'created';
  let backup = null;
  if (fs.existsSync(target)) {
    const current = fs.readFileSync(target, 'utf8');
    if (current === proposed) action = 'unchanged';
    else if (!options.force) {
      return fail(
        `des réglages différents existent déjà : ${target}. Relance avec --force pour les remplacer (le fichier actuel est sauvegardé à côté avant).`,
        { json: options.json, extra: { code: 'settings_exist' } },
      );
    } else {
      backup = saveBeforeReplace(target, current, previous);
      action = 'replaced';
    }
  }
  if (action !== 'unchanged') {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, proposed);
    // The manifest names the first backup: the settings from before the kit, or the first file a --force replaced.
    const recordedBackup = previous?.backup ?? backup?.origin ?? backup?.saved ?? null;
    recordInManifest({
      home: homeDir(),
      brainPath: brain,
      kitCommit: kitCommit(),
      // recordInManifest keeps the kind and backup of a known path: a first backup replaces the entry.
      removed: previous && !previous.backup && recordedBackup ? [target] : [],
      entries: [{
        path: target,
        scope: 'brain',
        kind: recordedBackup ? 'modified-with-backup' : 'created',
        type: 'file',
        hash: hashPath(target),
        backup: recordedBackup,
        guard,
        by: 'apply-settings',
      }],
    });
  }
  if (options.json) {
    return printJson({
      ok: true,
      written: action !== 'unchanged',
      action,
      path: target,
      guard,
      backup: backup?.saved ?? null,
      already_saved: backup?.alreadySaved ?? null,
      origin_backup: backup?.origin ?? null,
    });
  }
  const label = { created: 'écrits', replaced: 'remplacés', unchanged: 'déjà en place' }[action];
  const lines = [`Réglages ${label} : ${target}`];
  if (backup?.saved && backup.saved === backup.origin) {
    lines.push(`Le fichier d'avant le kit est sauvegardé dans ${backup.saved}.`);
  } else if (backup) {
    lines.push(
      backup.saved
        ? `Le fichier remplacé est sauvegardé dans ${backup.saved}.`
        : `Le fichier remplacé était déjà sauvegardé, à l'identique, dans ${backup.alreadySaved}.`,
    );
    if (backup.origin) lines.push(`Les réglages d'avant le kit restent dans ${backup.origin}.`);
  }
  lines.push(guard ? `Garde-fou du cerveau branché, profil ${guard}.` : 'Garde-fou du cerveau non branché.');
  printLines(lines);
}

main();
