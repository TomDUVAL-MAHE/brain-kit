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

export function expectedFiles(packName) {
  const pack = readPack(packName);
  const layer = BRAIN_LAYER_FILES.map((item) => item.to.join('/'));
  return [...new Set([...listTree(brainSource), ...listTree(pack.filesDir), ...layer, 'system/brain.json'])].sort();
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
