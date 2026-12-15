import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { homeDir, kitDataDir, isFile } from './platform.mjs';

export const kitRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const brainSource = path.join(kitRoot, 'brain');
export const packsDir = path.join(kitRoot, 'packs');
export const BUILD_TOKENS = ['__BRAIN_NAME__', '__CREATED__', '__PACK__', '__PACK_LABEL__'];

export const BRAIN_LAYER_FILES = [
  { from: ['tool-layers', 'copilot', 'copilot-instructions.md'], to: ['.github', 'copilot-instructions.md'] },
];

const TEXT_EXTENSIONS = new Set(['.md', '.json', '.mjs', '.js', '.txt', '.yml', '.yaml', '.toml', '']);

export function isTextFile(file) {
  const base = path.basename(file);
  if (base === '.gitignore' || base === '.gitattributes') return true;
  return TEXT_EXTENSIONS.has(path.extname(base).toLowerCase());
}

export function listPacks() {
  if (!fs.existsSync(packsDir)) return [];
  return fs
    .readdirSync(packsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && isFile(path.join(packsDir, entry.name, 'pack.json')))
    .map((entry) => entry.name)
    .sort();
}

export function readPack(name) {
  const dir = path.join(packsDir, name);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'pack.json'), 'utf8'));
  return { name, label: meta.label, filesDir: path.join(dir, 'files') };
}

export function listTree(root) {
  const files = [];
  const visit = (dir, rel) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const next = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) visit(path.join(dir, entry.name), next);
      else if (entry.isFile()) files.push(next);
    }
  };
  if (fs.existsSync(root)) visit(root, '');
  return files.sort();
}

// "developer" or "developer,designer,clients": order kept, duplicates dropped.
export function parsePackList(value) {
  const names = String(value || '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  return [...new Set(names)];
}

// Brains built before multi-role support only have "pack".
export function brainPacks(meta) {
  if (!meta) return [];
  if (Array.isArray(meta.packs)) return meta.packs;
  return typeof meta.pack === 'string' ? [meta.pack] : [];
}

export const PACK_HUB = 'system/pack.md';

export function expectedFiles(packNames) {
  const names = Array.isArray(packNames) ? packNames : [packNames];
  const layer = BRAIN_LAYER_FILES.map((item) => item.to.join('/'));
  const packFiles = names.flatMap((name) => listTree(readPack(name).filesDir));
  return [...new Set([...listTree(brainSource), ...packFiles, ...layer, 'system/brain.json'])].sort();
}

// With one pack its own hub is copied as is. With several, one hub lists each pack in its own section,
// built from the "## ..." sections of every pack hub, one heading level down.
export function composePackHub(packs) {
  const lines = [
    '---',
    'type: hub',
    'created: __CREATED__',
    'updated: __CREATED__',
    '---',
    '',
    `# Paquets des métiers : ${packs.map((pack) => pack.label).join(', ')}`,
    '',
    "Ce que tes métiers ajoutent au socle, un métier par partie. Tu crées tes propres skills avec le skill `new-skill`, au fil de tes besoins.",
  ];
  for (const pack of packs) {
    const text = fs.readFileSync(path.join(pack.filesDir, ...PACK_HUB.split('/')), 'utf8');
    const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
    const start = body.search(/^## /m);
    const end = body.search(/^Retour :/m);
    const sections = body.slice(start, end === -1 ? undefined : end).trim().replace(/^## /gm, '### ');
    lines.push('', `## ${pack.label}`, '', sections);
  }
  lines.push('', 'Retour : [[system]]', '');
  return lines.join('\n');
}

export function configPath(home = homeDir()) {
  return path.join(kitDataDir(home), 'config.json');
}

export function readConfig(home = homeDir()) {
  try {
    const config = JSON.parse(fs.readFileSync(configPath(home), 'utf8'));
    return config && typeof config.brain_path === 'string' ? config : null;
  } catch {
    return null;
  }
}

export function writeConfig(brainPath, home = homeDir()) {
  fs.mkdirSync(kitDataDir(home), { recursive: true });
  fs.writeFileSync(configPath(home), `${JSON.stringify({ version: 1, brain_path: brainPath }, null, 2)}\n`);
}

export function readBrainMeta(brainPath) {
  try {
    return JSON.parse(fs.readFileSync(path.join(brainPath, 'system', 'brain.json'), 'utf8'));
  } catch {
    return null;
  }
}

export function today() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
