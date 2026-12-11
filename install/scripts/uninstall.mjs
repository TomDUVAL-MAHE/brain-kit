#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, UsageError, fail, printJson, printLines } from './lib/cli.mjs';
import { homeDir, kitDataDir, isDir, isFile } from './lib/platform.mjs';
import { readConfig } from './lib/brain.mjs';
import { COPY_MARKER, TOOLS, COMPLETE_BLOCK, removeBlocks, hashPath, readManifest } from './lib/manifest.mjs';

const LABELS = {
  remove: 'supprimer',
  restore: 'remettre le fichier d\'avant l\'installation',
  'remove-block': 'retirer le bloc du kit, garder le reste',
  'remove-dir': 'supprimer le dossier, vide',
  'keep-modified': 'laissé en place : modifié depuis l\'installation',
  'keep-dir': 'laissé en place : le dossier n\'est pas vide',
  'keep-found': 'laissé en place : copie du kit trouvée sans manifest, à retirer toi-même si tu veux',
  absent: 'déjà absent',
};

function action(target, name, run = null, reason = null) {
  return { path: target, action: name, reason, run };
}

function readText(file) {
  return fs.readFileSync(file, 'utf8');
}

// An instruction file the person did not touch goes back to its saved state; otherwise only the block goes.
function planInstructions(entry) {
  if (!isFile(entry.path)) return action(entry.path, 'absent');
  if (entry.hash && hashPath(entry.path) === entry.hash) {
    if (entry.kind === 'created') return action(entry.path, 'remove', () => fs.rmSync(entry.path));
    if (entry.backup && isFile(entry.backup)) {
      return action(entry.path, 'restore', () => fs.copyFileSync(entry.backup, entry.path));
    }
  }
  return planBlockRemoval(entry.path, entry.kind === 'created');
}

function planBlockRemoval(file, removeIfEmpty) {
  const text = readText(file);
  const stripped = removeBlocks(text);
  if (stripped === text) return action(file, 'keep-modified', null, 'aucun bloc complet du kit trouvé');
  if (removeIfEmpty && !stripped.trim()) return action(file, 'remove', () => fs.rmSync(file));
  return action(file, 'remove-block', () => fs.writeFileSync(file, stripped));
}

function planSkillCopy(entry) {
  if (!isDir(entry.path)) return action(entry.path, 'absent');
  if (hashPath(entry.path) !== entry.hash) return action(entry.path, 'keep-modified');
  return action(entry.path, 'remove', () => fs.rmSync(entry.path, { recursive: true, force: true }));
}

// Settings live in the brain: they are undone only when untouched, the rest of the brain stays.
function planSettings(entry) {
  const reason = 'réglages posés par le kit dans le cerveau';
  if (!isFile(entry.path)) return action(entry.path, 'absent');
  if (hashPath(entry.path) !== entry.hash) return action(entry.path, 'keep-modified', null, reason);
  if (entry.kind === 'modified-with-backup') {
    if (!entry.backup || !isFile(entry.backup)) return action(entry.path, 'keep-modified', null, 'sauvegarde introuvable');
    return action(entry.path, 'restore', () => {
      fs.copyFileSync(entry.backup, entry.path);
      fs.rmSync(entry.backup);
    }, reason);
  }
  return action(entry.path, 'remove', () => fs.rmSync(entry.path), reason);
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

function plan(home) {
  const manifest = readManifest(home);
  const entries = manifest ? manifest.entries : [];
  const account = entries.filter((entry) => entry.scope === 'account');
  const actions = [
    ...account.filter((entry) => entry.type === 'file').map(planInstructions),
    ...account.filter((entry) => entry.kind === 'created' && entry.type === 'dir').map(planSkillCopy),
    ...entries.filter((entry) => entry.scope === 'brain' && entry.type === 'file').map(planSettings),
  ];
  // Without a manifest, or for a file the manifest does not list, the delimited block is the only trace left.
  const listed = new Set(entries.map((entry) => entry.path));
  for (const file of instructionFiles(home)) {
    if (listed.has(file) || !isFile(file) || !COMPLETE_BLOCK.test(readText(file))) continue;
    actions.push(planBlockRemoval(file, true));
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
    kit_data: { path: dataDir, exists: isDir(dataDir), contents },
    brains: [...brains],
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
  if (result.kit_data.exists) {
    lines.push(`- supprimer le dossier du kit : ${result.kit_data.path} (${result.kit_data.contents.join(', ') || 'vide'})`);
    if (result.kit_data.contents.includes('telemetry.json')) {
      lines.push('  telemetry.json appartient au plugin de télémétrie : il part avec ce dossier.');
    }
  }
  if (!result.actions.length && !result.kit_data.exists) lines.push('Rien à retirer : le kit n\'a rien laissé hors du cerveau.');
  for (const brain of result.brains) {
    lines.push('', `Le dossier de ton cerveau reste en place : ${brain}. Tu peux le garder, ou le supprimer toi-même.`);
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
      'Retire ce que le kit a posé hors du cerveau : skills copiés, blocs d\'instructions, réglages, dossier .brain-kit.',
      'Sans --apply, affiche seulement ce qui serait fait. Le dossier du cerveau n\'est jamais supprimé.',
    ]);
  }
  const home = homeDir();
  const planned = plan(home);
  if (options.apply) {
    for (const item of planned.actions) if (item.run) item.run();
    if (planned.kit_data.exists) fs.rmSync(planned.kit_data.path, { recursive: true, force: true });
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
