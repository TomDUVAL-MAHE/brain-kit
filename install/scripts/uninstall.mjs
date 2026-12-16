#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, UsageError, fail, printJson, printLines } from './lib/cli.mjs';
import { homeDir, kitDataDir, isDir, isFile, samePath } from './lib/platform.mjs';
import { readConfig } from './lib/brain.mjs';
import { COPY_MARKER, TOOLS, COMPLETE_BLOCK, removeBlocks, hashPath, readManifest } from './lib/manifest.mjs';
import { windowsTaskExists, deleteWindowsTask } from '../../brain/system/scripts/lib/scheduled-task.mjs';

// Only what the kit writes in ~/.brain-kit. Anything else there (the telemetry plugin's files) is not ours.
const KIT_DATA = ['backup.json', 'backups', 'config.json', 'manifest.json', 'socle.json'];
// The scheduled tasks of the brain scripts, found through their settings file, as their unschedule command does.
const TASKS = [
  { settings: 'backup.json', name: 'brain-kit-sauvegarde' },
  { settings: 'socle.json', name: 'brain-kit-socle' },
];

const LABELS = {
  remove: 'supprimer',
  restore: 'remettre le fichier d\'avant l\'installation',
  'remove-block': 'retirer le bloc du kit, garder le reste',
  'remove-dir': 'supprimer le dossier, vide',
  'keep-modified': 'laissé en place : modifié depuis l\'installation',
  'keep-dir': 'laissé en place : le dossier n\'est pas vide',
  'keep-found': 'laissé en place : copie du kit trouvée sans manifest, à retirer toi-même si tu veux',
  refuse: 'laissé en place : le kit n\'écrit pas à cet endroit, le manifest a été modifié',
  absent: 'déjà absent',
};

function action(target, name, run = null, reason = null) {
  return { path: target, action: name, reason, run };
}

function readText(file) {
  return fs.readFileSync(file, 'utf8');
}

// Decided on content, not on the hash: a later sync refreshes the hash, so a matching hash
// does not mean the person left the file alone.
function planInstructions(file, { created = false, backup = null } = {}) {
  if (!isFile(file)) return action(file, 'absent');
  const text = readText(file);
  const raw = removeBlocks(text);
  // The block and the lines around it are written with \n: a file the person keeps in CRLF stays in CRLF.
  const stripped = text.includes('\r\n') ? raw.replace(/\r?\n/g, '\r\n') : raw;
  if (created && !stripped.trim()) return action(file, 'remove', () => fs.rmSync(file));
  if (backup && isFile(backup) && readText(backup).trimEnd() === stripped.trimEnd()) {
    return action(file, 'restore', () => fs.copyFileSync(backup, file));
  }
  if (raw === text) return action(file, 'keep-modified', null, 'aucun bloc complet du kit trouvé');
  return action(file, 'remove-block', () => fs.writeFileSync(file, stripped));
}

function planSkillCopy(entry) {
  if (!isDir(entry.path)) return action(entry.path, 'absent');
  if (hashPath(entry.path) !== entry.hash) return action(entry.path, 'keep-modified');
  return action(entry.path, 'remove', () => fs.rmSync(entry.path, { recursive: true, force: true }));
}

function planCreatedDirs(entries, actions) {
  const removed = new Set(actions.filter((item) => item.action === 'remove').map((item) => item.path));
  const created = new Set(entries.map((entry) => entry.path));
  const willBeEmpty = (dir) =>
    isDir(dir) &&
    fs.readdirSync(dir).every((name) => {
      const child = path.join(dir, name);
      return removed.has(child) || (created.has(child) && willBeEmpty(child));
    });
  const depth = (p) => p.split(path.sep).length;
  return [...entries]
    .sort((a, b) => depth(b.path) - depth(a.path))
    .map((entry) => {
      if (!isDir(entry.path)) return action(entry.path, 'absent');
      if (!willBeEmpty(entry.path)) return action(entry.path, 'keep-dir');
      return action(entry.path, 'remove-dir', () => {
        if (isDir(entry.path) && fs.readdirSync(entry.path).length === 0) fs.rmdirSync(entry.path);
      });
    });
}

function instructionFiles(home) {
  return Object.values(TOOLS).map((tool) => path.join(home, tool.configDir, tool.instructions));
}

function skillFolders(home) {
  return [...new Set(Object.values(TOOLS).map((tool) => path.join(home, ...tool.skills)))];
}

// The folders the sync may create: a tool folder, a skill folder and the folders between it and the home.
function creatableDirs(home) {
  const dirs = Object.values(TOOLS).flatMap((tool) => [
    path.join(home, tool.configDir),
    ...tool.skills.map((_, i) => path.join(home, ...tool.skills.slice(0, i + 1))),
  ]);
  return [...new Set(dirs)];
}

// The manifest is a file anyone can edit: a path outside the places the kit writes is never removed.
function kitPlace(entry, home) {
  const target = path.resolve(entry.path);
  if (entry.type === 'file') return instructionFiles(home).some((file) => samePath(file, target));
  if (entry.kind === 'created') return skillFolders(home).some((folder) => samePath(path.dirname(target), folder));
  return creatableDirs(home).some((dir) => samePath(dir, target));
}

function readTaskName(file, fallback) {
  try {
    return JSON.parse(readText(file)).task_name || fallback;
  } catch {
    return fallback;
  }
}

// Only a task whose settings file is still there: without it, nothing says the kit created the task.
function planTasks(dataDir) {
  if (process.platform !== 'win32') return [];
  return TASKS.filter((task) => isFile(path.join(dataDir, task.settings)))
    .map((task) => ({ name: readTaskName(path.join(dataDir, task.settings), task.name), settings: task.settings, removed: false }))
    .filter((task) => windowsTaskExists(task.name));
}

function plan(home) {
  const manifest = readManifest(home);
  const entries = manifest ? manifest.entries : [];
  const listedAccount = entries.filter((entry) => entry.scope === 'account');
  const account = listedAccount.filter((entry) => kitPlace(entry, home));
  const actions = [
    ...listedAccount
      .filter((entry) => !account.includes(entry))
      .map((entry) => action(entry.path, 'refuse', null, 'hors des dossiers de skills des outils, de leurs fichiers d\'instructions et de ~/.brain-kit')),
    ...account
      .filter((entry) => entry.type === 'file')
      .map((entry) => planInstructions(entry.path, { created: entry.kind === 'created', backup: entry.backup })),
    ...account.filter((entry) => entry.kind === 'created' && entry.type === 'dir').map(planSkillCopy),
  ];
  // Without a manifest, or for a file the manifest does not list, the delimited block is the only trace left.
  const listed = new Set(entries.map((entry) => entry.path));
  for (const file of instructionFiles(home)) {
    if (listed.has(file) || !isFile(file) || !COMPLETE_BLOCK.test(readText(file))) continue;
    actions.push(planInstructions(file, { created: true }));
  }
  if (!manifest) {
    for (const folder of skillFolders(home)) {
      if (!isDir(folder)) continue;
      for (const name of fs.readdirSync(folder).sort()) {
        if (isFile(path.join(folder, name, COPY_MARKER))) actions.push(action(path.join(folder, name), 'keep-found'));
      }
    }
  }
  actions.push(...planCreatedDirs(account.filter((entry) => entry.kind === 'dir-created'), actions));

  const dataDir = kitDataDir(home);
  const contents = isDir(dataDir) ? fs.readdirSync(dataDir).sort() : [];
  const brains = new Set(entries.filter((entry) => entry.scope === 'brain' && entry.type === 'dir').map((entry) => entry.path));
  const configured = readConfig(home)?.brain_path || manifest?.brain_path;
  if (configured) brains.add(configured);
  return {
    manifest: Boolean(manifest),
    actions,
    kit_data: {
      path: dataDir,
      exists: isDir(dataDir),
      contents,
      remove: contents.filter((name) => KIT_DATA.includes(name)),
      keep: contents.filter((name) => !KIT_DATA.includes(name)),
    },
    tasks: planTasks(dataDir),
    brains: [...brains],
    brain_settings: [...brains].map((brain) => path.join(brain, '.claude', 'settings.json')).filter(isFile),
  };
}

function humanReport(result) {
  const lines = [
    result.applied ? 'Désinstallation faite.' : 'Simulation : rien n\'est modifié. Relance avec --apply pour exécuter.',
    '',
  ];
  if (!result.manifest) {
    lines.push(
      'Pas de manifest : l\'installation est antérieure à son ajout. Seuls les blocs délimités des fichiers d\'instructions sont retirés.',
      '',
    );
  }
  for (const item of result.actions) {
    lines.push(`- ${LABELS[item.action]}${item.reason ? ` (${item.reason})` : ''} : ${item.path}`);
  }
  for (const task of result.tasks) {
    const label = task.error ? `la tâche planifiée n'a pas pu être supprimée (${task.error})` : 'supprimer la tâche planifiée';
    lines.push(`- ${label} : ${task.name}`);
  }
  const data = result.kit_data;
  if (data.remove.length) lines.push(`- supprimer ce que le kit a écrit dans ${data.path} : ${data.remove.join(', ')}`);
  if (data.keep.length) {
    lines.push(`- laissé en place dans ${data.path} : ${data.keep.join(', ')} (n'appartient pas au kit, le plugin de télémétrie par exemple)`);
  } else if (data.exists) {
    lines.push(`- supprimer le dossier ${data.path}, vide`);
  }
  if (!result.actions.length && !result.tasks.length && !data.remove.length && !(data.exists && !data.keep.length)) {
    lines.push('Rien à retirer : le kit n\'a rien laissé hors du cerveau.');
  }
  for (const brain of result.brains) {
    lines.push('', `Le dossier de ton cerveau reste en place : ${brain}. Tu peux le garder, ou le supprimer toi-même.`);
  }
  if (data.remove.includes('backup.json')) lines.push('Les sauvegardes déjà faites restent dans leur dossier.');
  for (const file of result.brain_settings) {
    lines.push(`Les réglages du cerveau restent aussi : ${file}. Tu peux les retirer toi-même.`);
  }
  return lines;
}

function main() {
  let options = {};
  try {
    ({ options } = parseArgs(process.argv.slice(2), { booleans: ['json', 'help', 'apply'] }));
  } catch (error) {
    if (error instanceof UsageError) return fail(error.message, { code: 2 });
    throw error;
  }
  if (options.help) {
    return printLines([
      'Usage : node install/scripts/uninstall.mjs [--apply] [--json]',
      'Retire ce que le kit a posé hors du cerveau : skills copiés, blocs d\'instructions, fichiers du kit dans .brain-kit, tâches planifiées sous Windows.',
      'Sans --apply, affiche seulement ce qui serait fait. Rien n\'est touché dans le dossier du cerveau, réglages compris.',
    ]);
  }
  const home = homeDir();
  const planned = plan(home);
  if (options.apply) {
    for (const item of planned.actions) if (item.run) item.run();
    // The task names come from the settings files: the tasks go before the files.
    for (const task of planned.tasks) {
      const deleted = deleteWindowsTask(task.name);
      task.removed = deleted.removed;
      if (!deleted.ok) task.error = deleted.stderr;
    }
    const data = planned.kit_data;
    // A task that could not be removed keeps its settings file, so that a second run still finds its name.
    const kept = new Set(planned.tasks.filter((task) => task.error).map((task) => task.settings));
    for (const name of data.remove) if (!kept.has(name)) fs.rmSync(path.join(data.path, name), { recursive: true, force: true });
    if (data.exists && fs.readdirSync(data.path).length === 0) fs.rmdirSync(data.path);
  }
  const result = {
    ok: true,
    applied: Boolean(options.apply),
    ...planned,
    actions: planned.actions.map(({ run, ...item }) => item),
  };
  if (options.json) return printJson(result);
  printLines(humanReport(result));
}

main();
