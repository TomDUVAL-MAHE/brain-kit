#!/usr/bin/env node
// Standalone on purpose: the kit is removed after the install, so this file imports nothing from it.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const brainRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sourceDir = path.join(brainRoot, 'system', 'skills');
const instructionsNote = path.join(brainRoot, 'system', 'account-instructions.md');

export const COPY_MARKER = '.brain-kit-copy';
const COPY_MARKER_TEXT =
  'Copie générée par le skill sync. Ne modifie pas ce dossier : la source est dans system/skills/ du second cerveau.\n';
const BLOCK_START = '<!-- brain-kit:start -->';
const BLOCK_END = '<!-- brain-kit:end -->';
const PATH_TOKEN = '__BRAIN_PATH__';
export const COMPLETE_BLOCK = new RegExp(`${BLOCK_START}(?:(?!${BLOCK_START})[\\s\\S])*?${BLOCK_END}`);
const MANIFEST_VERSION = 1;

export const TOOLS = {
  'claude-code': { configDir: '.claude', instructions: 'CLAUDE.md', skills: ['.claude', 'skills'] },
  copilot: { configDir: '.copilot', instructions: 'copilot-instructions.md', skills: ['.agents', 'skills'] },
  codex: { configDir: '.codex', instructions: 'AGENTS.md', skills: ['.agents', 'skills'] },
};
const PROJECT_TARGETS = [['.claude', 'skills'], ['.agents', 'skills']];

function parseArgs(argv) {
  const options = { projectOnly: false, json: false, dryRun: false, tools: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--project-only') options.projectOnly = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--help') options.help = true;
    else if (arg === '--tools') options.tools = (argv[(i += 1)] || '').split(',').filter(Boolean);
    else if (arg.startsWith('--tools=')) options.tools = arg.slice(8).split(',').filter(Boolean);
    else throw new Error(`option inconnue : ${arg}`);
  }
  if (options.tools) {
    const unknown = options.tools.filter((tool) => !TOOLS[tool]);
    if (unknown.length) throw new Error(`outil inconnu : ${unknown.join(', ')} (attendu : ${Object.keys(TOOLS).join(', ')})`);
  }
  return options;
}

function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function listFiles(root) {
  const files = [];
  const visit = (dir, rel) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const next = rel ? path.join(rel, entry.name) : entry.name;
      if (entry.isDirectory()) visit(path.join(dir, entry.name), next);
      else if (entry.isFile()) files.push(next);
    }
  };
  visit(root, '');
  return files.sort();
}

function readSkills() {
  if (!isDir(sourceDir)) throw new Error(`dossier des skills introuvable : ${sourceDir}`);
  const skills = [];
  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entry.name)) {
      throw new Error(`nom de skill refusé (minuscules, chiffres et tirets) : ${entry.name}`);
    }
    if (!fs.existsSync(path.join(sourceDir, entry.name, 'SKILL.md'))) {
      throw new Error(`SKILL.md absent dans : ${entry.name}`);
    }
    skills.push(entry.name);
  }
  return skills.sort();
}

function sameContent(skill, targetSkillDir) {
  const source = path.join(sourceDir, skill);
  const sourceFiles = listFiles(source);
  const targetFiles = listFiles(targetSkillDir).filter((rel) => rel !== COPY_MARKER);
  if (sourceFiles.join('\n') !== targetFiles.join('\n')) return false;
  return sourceFiles.every((rel) =>
    fs.readFileSync(path.join(source, rel)).equals(fs.readFileSync(path.join(targetSkillDir, rel))),
  );
}

function copySkill(skill, targetSkillDir) {
  fs.rmSync(targetSkillDir, { recursive: true, force: true });
  const source = path.join(sourceDir, skill);
  for (const rel of listFiles(source)) {
    const to = path.join(targetSkillDir, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(source, rel), to);
  }
  fs.writeFileSync(path.join(targetSkillDir, COPY_MARKER), COPY_MARKER_TEXT);
}

// A skill folder without the marker was put there by the person or by another tool: it is never overwritten.
function syncTarget(targetDir, skills, dryRun) {
  const report = { path: targetDir, copied: [], unchanged: [], removed: [], conflicts: [] };
  for (const skill of skills) {
    const targetSkillDir = path.join(targetDir, skill);
    const exists = isDir(targetSkillDir);
    const ours = exists && fs.existsSync(path.join(targetSkillDir, COPY_MARKER));
    if (exists && !ours) {
      if (sameContent(skill, targetSkillDir)) report.unchanged.push(skill);
      else report.conflicts.push(skill);
      continue;
    }
    if (ours && sameContent(skill, targetSkillDir)) {
      report.unchanged.push(skill);
      continue;
    }
    if (!dryRun) copySkill(skill, targetSkillDir);
    report.copied.push(skill);
  }
  if (isDir(targetDir)) {
    for (const entry of fs.readdirSync(targetDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || skills.includes(entry.name)) continue;
      const stale = path.join(targetDir, entry.name);
      if (!fs.existsSync(path.join(stale, COPY_MARKER))) continue;
      if (!dryRun) fs.rmSync(stale, { recursive: true, force: true });
      report.removed.push(entry.name);
    }
  }
  return report;
}

function instructionsBlock() {
  const note = fs.readFileSync(instructionsNote, 'utf8').replace(/\r\n/g, '\n');
  const body = note.replace(/^---\n[\s\S]*?\n---\n/, '');
  const separator = body.indexOf('\n---\n');
  if (separator === -1) throw new Error('system/account-instructions.md : la ligne de séparation --- est absente');
  const text = body.slice(separator + 5).trim().split(PATH_TOKEN).join(brainRoot);
  return `${BLOCK_START}\n${text}\n${BLOCK_END}`;
}

// Removes every complete block and the blank lines the sync put around it; stray markers stay.
export function removeBlocks(text) {
  let current = text;
  for (let match = COMPLETE_BLOCK.exec(current); match; match = COMPLETE_BLOCK.exec(current)) {
    const before = current.slice(0, match.index).replace(/\s*$/, '');
    const after = current.slice(match.index + match[0].length).replace(/^\s*/, '');
    current = before && after ? `${before}\n\n${after}` : `${before}${after}`;
    if (current && !current.endsWith('\n')) current += '\n';
  }
  return current;
}

export function hashPath(target) {
  const hash = crypto.createHash('sha256');
  if (isDir(target)) {
    for (const rel of listFiles(target)) {
      hash.update(`${rel.split(path.sep).join('/')}\0`);
      hash.update(fs.readFileSync(path.join(target, rel)));
      hash.update('\0');
    }
  } else {
    hash.update(fs.readFileSync(target));
  }
  return hash.digest('hex');
}

export function manifestPath(home = os.homedir()) {
  return path.join(home, '.brain-kit', 'manifest.json');
}

export function readManifest(home = os.homedir()) {
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath(home), 'utf8'));
    return manifest && Array.isArray(manifest.entries) ? manifest : null;
  } catch {
    return null;
  }
}

// One entry per path. The first record keeps its kind and backup (the state before the kit),
// later runs only refresh the hash, and the guard profile of the settings. No timestamp, so a run that changes nothing rewrites nothing.
export function recordInManifest({ home = os.homedir(), brainPath, kitCommit, entries = [], removed = [] }) {
  const manifest = readManifest(home) || { version: MANIFEST_VERSION, brain_path: brainPath, kit_commit: null, entries: [] };
  const before = JSON.stringify(manifest);
  manifest.brain_path = brainPath;
  if (kitCommit && !manifest.kit_commit) manifest.kit_commit = kitCommit;
  const byPath = new Map(manifest.entries.map((entry) => [entry.path, entry]));
  for (const gone of removed) byPath.delete(gone);
  for (const entry of entries) {
    const existing = byPath.get(entry.path);
    if (existing) {
      existing.hash = entry.hash;
      if (entry.guard !== undefined) existing.guard = entry.guard;
    }
    else byPath.set(entry.path, { backup: null, hash: null, ...entry, kit_commit: kitCommit || manifest.kit_commit || null });
  }
  manifest.entries = [...byPath.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  if (JSON.stringify(manifest) === before && fs.existsSync(manifestPath(home))) return;
  fs.mkdirSync(path.dirname(manifestPath(home)), { recursive: true });
  fs.writeFileSync(manifestPath(home), `${JSON.stringify(manifest, null, 2)}\n`);
}

// The folders a write is about to create, deepest last, so that the uninstall can remove only those.
function missingDirs(dir) {
  const missing = [];
  for (let current = dir; !fs.existsSync(current); current = path.dirname(current)) {
    if (path.dirname(current) === current) break;
    missing.unshift(current);
  }
  return missing;
}

// The default file systems of Windows and macOS ignore case.
const caseInsensitiveFs = process.platform === 'win32' || process.platform === 'darwin';

// Resolves the part of the path that exists, so that aliases (/var and /private/var, a symbolic link,
// a short Windows name) and a different case name the same folder.
function canonical(p) {
  let current = path.resolve(p);
  const missing = [];
  for (;;) {
    try {
      const real = fs.realpathSync.native(current);
      const full = missing.length ? path.join(real, ...missing.reverse()) : real;
      return caseInsensitiveFs ? full.toLowerCase() : full;
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return caseInsensitiveFs ? path.resolve(p).toLowerCase() : path.resolve(p);
      missing.push(path.basename(current));
      current = parent;
    }
  }
}

// Only the brain declared on this machine keeps the manifest, so the example and a copy never write to it.
function declaredBrain(home) {
  try {
    const config = JSON.parse(fs.readFileSync(path.join(home, '.brain-kit', 'config.json'), 'utf8'));
    return typeof config.brain_path === 'string' ? config.brain_path : null;
  } catch {
    return null;
  }
}

function accountEntries(result, createdDirs) {
  const entries = createdDirs
    .filter((dir) => isDir(dir))
    .map((dir) => ({ path: dir, scope: 'account', kind: 'dir-created', type: 'dir', by: 'sync-skills' }));
  const removed = [];
  for (const report of result.account) {
    for (const skill of [...report.copied, ...report.unchanged]) {
      const dir = path.join(report.path, skill);
      if (!fs.existsSync(path.join(dir, COPY_MARKER))) continue;
      entries.push({ path: dir, scope: 'account', kind: 'created', type: 'dir', hash: hashPath(dir), by: 'sync-skills' });
    }
    removed.push(...report.removed.map((skill) => path.join(report.path, skill)));
  }
  for (const item of result.instructions) {
    if (!fs.existsSync(item.path)) continue;
    entries.push({
      path: item.path,
      scope: 'account',
      kind: item.action === 'created' ? 'created' : 'block-added',
      type: 'file',
      hash: hashPath(item.path),
      backup: item.backup,
      by: 'sync-skills',
    });
  }
  return { entries, removed };
}

function timestamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function freeBackupDir(parent) {
  const base = path.join(parent, timestamp());
  let candidate = base;
  for (let n = 2; fs.existsSync(candidate); n += 1) candidate = `${base}-${n}`;
  return candidate;
}

function writeInstructions(tool, home, block, backupRoot, dryRun) {
  const file = path.join(home, TOOLS[tool].configDir, TOOLS[tool].instructions);
  const report = { tool, path: file, action: 'unchanged', backup: null };
  const exists = fs.existsSync(file);
  const current = exists ? fs.readFileSync(file, 'utf8') : '';
  // Only a complete block is ever replaced: a stray marker left by hand must never make
  // the text around it disappear, nor make a new block pile up at every run.
  const existing = COMPLETE_BLOCK.exec(current);
  let next;
  if (existing) {
    next = current.slice(0, existing.index) + block + current.slice(existing.index + existing[0].length);
  } else if (current.trim()) {
    next = `${current.replace(/\s*$/, '')}\n\n${block}\n`;
  } else {
    next = `${block}\n`;
  }
  if (next === current) return report;
  report.action = exists ? 'updated' : 'created';
  if (dryRun) return report;
  if (exists) {
    const backup = path.join(backupRoot, tool, TOOLS[tool].instructions);
    fs.mkdirSync(path.dirname(backup), { recursive: true });
    fs.copyFileSync(file, backup);
    report.backup = backup;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, next);
  return report;
}

function humanReport(result) {
  const lines = [`Skills du cerveau : ${result.skills.length} (${result.skills.join(', ')})`, ''];
  const describe = (report) => {
    lines.push(`${report.path}`);
    lines.push(`  copiés : ${report.copied.length}, inchangés : ${report.unchanged.length}, retirés : ${report.removed.length}`);
    if (report.conflicts.length) {
      lines.push(`  non écrasés (un skill du même nom existait déjà, il n'est pas à nous) : ${report.conflicts.join(', ')}`);
    }
  };
  result.project.forEach(describe);
  if (result.project_only) {
    lines.push('', 'Niveau du compte : non touché (--project-only).');
  } else {
    lines.push('', `Outils pris en compte : ${result.tools.length ? result.tools.join(', ') : 'aucun'}`);
    result.account.forEach(describe);
    for (const item of result.instructions) {
      const label = { created: 'créé', updated: 'mis à jour', unchanged: 'inchangé' }[item.action];
      lines.push(`${item.path} : ${label}${item.backup ? ` (ancien fichier sauvegardé : ${item.backup})` : ''}`);
    }
  }
  if (result.manifest && !result.manifest.recorded && result.manifest.declared_brain) {
    lines.push(
      '',
      `Rien noté dans le manifest : ce cerveau n'est pas celui déclaré sur ce poste (${result.manifest.declared_brain}), la désinstallation ne défera pas ces écritures.`,
    );
  }
  if (result.dry_run) lines.push('', "Essai à blanc : rien n'a été écrit.");
  return lines;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(
      [
        'Usage : node system/scripts/sync-skills.mjs [--project-only] [--tools claude-code,copilot,codex] [--dry-run] [--json]',
        "Recopie system/skills/ là où chaque outil d'IA lit les skills, et met à jour le bloc d'instructions du compte.",
        '',
      ].join('\n'),
    );
    return;
  }
  const skills = readSkills();
  const result = {
    ok: true,
    skills,
    project_only: options.projectOnly,
    dry_run: options.dryRun,
    project: PROJECT_TARGETS.map((parts) => syncTarget(path.join(brainRoot, ...parts), skills, options.dryRun)),
    tools: [],
    account: [],
    instructions: [],
    manifest: null,
  };
  if (!options.projectOnly) {
    const home = os.homedir();
    result.tools = options.tools || Object.keys(TOOLS).filter((tool) => isDir(path.join(home, TOOLS[tool].configDir)));
    const targets = [...new Set(result.tools.map((tool) => path.join(home, ...TOOLS[tool].skills)))];
    const createdDirs = [
      ...targets,
      ...result.tools.map((tool) => path.join(home, TOOLS[tool].configDir)),
    ].flatMap((dir) => missingDirs(dir));
    result.account = targets.map((target) => syncTarget(target, skills, options.dryRun));
    const block = instructionsBlock();
    const backupRoot = freeBackupDir(path.join(home, '.brain-kit', 'backups'));
    result.instructions = result.tools.map((tool) => writeInstructions(tool, home, block, backupRoot, options.dryRun));
    if (!options.dryRun) {
      const declared = declaredBrain(home);
      const recorded = Boolean(declared) && canonical(declared) === canonical(brainRoot);
      if (recorded) recordInManifest({ home, brainPath: brainRoot, ...accountEntries(result, [...new Set(createdDirs)]) });
      result.manifest = { recorded, declared_brain: declared };
    }
  }
  result.conflicts = [...result.project, ...result.account].flatMap((report) =>
    report.conflicts.map((skill) => path.join(report.path, skill)),
  );
  if (options.json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else process.stdout.write(`${humanReport(result).join('\n')}\n`);
}

// The kit imports this file for the marker pairing and the manifest: run only when launched directly.
function launchedDirectly() {
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (launchedDirectly()) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`Erreur : ${error.message}\n`);
    process.exitCode = 1;
  }
}
