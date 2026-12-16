import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const isWindows = process.platform === 'win32';
export const isMac = process.platform === 'darwin';

const caseInsensitiveFs = isWindows || isMac;

export function homeDir() {
  return os.homedir();
}

export function kitDataDir(home = homeDir()) {
  return path.join(home, '.brain-kit');
}

export function fold(p) {
  return caseInsensitiveFs ? p.toLowerCase() : p;
}

// Temp folders hide behind aliases (/var -> /private/var, RUNNER~1 short names),
// so two spellings of one folder only compare equal after resolving the part that exists.
export function canonical(p) {
  let current = path.resolve(p);
  const missing = [];
  for (;;) {
    try {
      const real = fs.realpathSync.native(current);
      return missing.length ? path.join(real, ...missing.reverse()) : real;
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return path.resolve(p);
      missing.push(path.basename(current));
      current = parent;
    }
  }
}

export function samePath(a, b) {
  return fold(canonical(a)) === fold(canonical(b));
}

export function isInside(child, parent) {
  const rel = path.relative(fold(canonical(parent)), fold(canonical(child)));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

export function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

export function findOnPath(name, env = process.env) {
  const pathVar = env.PATH || env.Path || '';
  const extensions = isWindows
    ? (env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
    : [''];
  for (const dir of pathVar.split(path.delimiter)) {
    if (!dir) continue;
    for (const ext of extensions) {
      const candidate = path.join(dir, name + ext);
      try {
        if (!fs.statSync(candidate).isFile()) continue;
        if (!isWindows) fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      } catch {
        continue;
      }
    }
  }
  return null;
}

export function run(file, args = [], options = {}) {
  // Node refuses to spawn .cmd and .bat shims without a shell on Windows.
  const needsShell = isWindows && /\.(cmd|bat)$/i.test(file);
  const quote = (arg) => (/[\s"&|<>^]/.test(arg) ? `"${String(arg).replace(/"/g, '""')}"` : arg);
  const result = spawnSync(needsShell ? `"${file}"` : file, needsShell ? args.map(quote) : args, {
    encoding: 'utf8',
    timeout: 20000,
    windowsHide: true,
    shell: needsShell,
    ...options,
  });
  return {
    ok: !result.error && result.status === 0,
    status: result.status,
    stdout: (result.stdout || '').trim(),
    stderr: (result.stderr || '').trim(),
    error: result.error ? result.error.message : null,
  };
}

export function toolVersion(name, args = ['--version'], env = process.env) {
  const file = findOnPath(name, env);
  if (!file) return { found: false, path: null, version: null };
  const result = run(file, args, { env });
  const firstLine = (result.stdout || result.stderr).split(/\r?\n/)[0] || null;
  return { found: true, path: file, version: result.ok ? firstLine : null };
}

export function parseVersion(text) {
  const match = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(text || '');
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3] || 0) };
}

function listDirNames(dir) {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

export function syncedRoots(home = homeDir(), env = process.env) {
  const roots = [];
  const seen = new Set();
  const add = (kind, dir) => {
    if (!dir || !isDir(dir)) return;
    const key = fold(canonical(dir));
    if (seen.has(key)) return;
    seen.add(key);
    roots.push({ kind, path: dir });
  };

  for (const name of ['OneDrive', 'OneDriveCommercial', 'OneDriveConsumer']) {
    add('onedrive', env[name]);
  }
  for (const name of listDirNames(home)) {
    if (/^OneDrive( - .+)?$/i.test(name)) add('onedrive', path.join(home, name));
    else if (/^Dropbox( \(.+\))?$/i.test(name)) add('dropbox', path.join(home, name));
    else if (/^(Google Drive|GoogleDrive|My Drive)$/i.test(name)) add('google-drive', path.join(home, name));
    else if (/^(Nextcloud|ownCloud|pCloudDrive|Box|Box Sync|kDrive)$/i.test(name)) add('other-sync', path.join(home, name));
  }

  if (isMac) {
    const cloudDocs = path.join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs');
    add('icloud', path.join(home, 'Library', 'Mobile Documents'));
    // With "Desktop & Documents" enabled, iCloud syncs these two home folders in place.
    if (isDir(path.join(cloudDocs, 'Desktop'))) add('icloud', path.join(home, 'Desktop'));
    if (isDir(path.join(cloudDocs, 'Documents'))) add('icloud', path.join(home, 'Documents'));
    const cloudStorage = path.join(home, 'Library', 'CloudStorage');
    for (const name of listDirNames(cloudStorage)) {
      const kind = /^OneDrive/i.test(name)
        ? 'onedrive'
        : /^Dropbox/i.test(name)
          ? 'dropbox'
          : /^GoogleDrive/i.test(name)
            ? 'google-drive'
            : 'other-sync';
      add(kind, path.join(cloudStorage, name));
    }
  }
  return roots;
}

export function syncedRootOf(target, home = homeDir(), env = process.env) {
  return syncedRoots(home, env).find((root) => isInside(target, root.path)) || null;
}

export function gitToplevel(dir, env = process.env) {
  let current = path.resolve(dir);
  while (!isDir(current)) {
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
  const git = findOnPath('git', env);
  if (!git) return null;
  const result = run(git, ['-C', current, 'rev-parse', '--show-toplevel'], { env });
  return result.ok && result.stdout ? result.stdout : null;
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function brainNameProblem(name) {
  if (typeof name !== 'string' || !name.trim()) return 'le nom est vide';
  if (name !== name.trim()) return 'le nom commence ou finit par une espace';
  if (name.length > 64) return 'le nom dépasse 64 caractères';
  if (/[<>:"/\\|?*\u0000-\u001f]/.test(name)) return 'le nom contient un caractère interdit dans un nom de dossier';
  if (name.startsWith('.') || name.endsWith('.')) return 'le nom commence ou finit par un point';
  if (WINDOWS_RESERVED.test(name)) return 'ce nom est réservé par Windows';
  return null;
}

const SYNC_LABELS = {
  onedrive: 'OneDrive',
  icloud: 'iCloud',
  dropbox: 'Dropbox',
  'google-drive': 'Google Drive',
  'other-sync': 'le cloud',
};

function homeProposal(target, home) {
  return `choisis un dossier hors de la synchronisation, par exemple ${path.join(home, path.basename(target))}`;
}

// The Desktop and Documents are the folders OneDrive (Windows) and iCloud (macOS) back up,
// often switched on later by the company or the person: the brain would then move to the cloud.
const OFTEN_SYNCED = ['Desktop', 'Bureau', 'Documents'];

export function destinationWarnings(target, { home = homeDir(), env = process.env } = {}) {
  if (syncedRootOf(target, home, env)) return [];
  const folder = OFTEN_SYNCED.map((name) => path.join(home, name)).find((dir) => isInside(target, dir));
  if (!folder) return [];
  const oneDrive = syncedRoots(home, env).some((root) => root.kind === 'onedrive');
  return [
    {
      code: 'often_synced',
      message:
        `l'emplacement est dans ${path.basename(folder)}, un dossier que ` +
        (oneDrive ? 'OneDrive, présent sur ce poste,' : 'OneDrive (Windows) ou iCloud (macOS)') +
        ` peut sauvegarder, maintenant ou plus tard : le cerveau partirait alors dans le cloud ; ${homeProposal(target, home)}`,
    },
  ];
}

export function destinationProblems(target, { home = homeDir(), env = process.env, kitRoot = null } = {}) {
  const problems = [];
  const parent = path.dirname(target);
  if (!isDir(parent)) {
    problems.push({ code: 'parent_missing', message: `le dossier parent n'existe pas : ${parent}` });
    return problems;
  }
  if (fs.existsSync(target)) {
    if (!isDir(target)) {
      problems.push({ code: 'not_a_directory', message: `un fichier porte déjà ce nom : ${target}` });
    } else if (fs.readdirSync(target).length > 0) {
      problems.push({ code: 'not_empty', message: `le dossier existe déjà et n'est pas vide : ${target}` });
    }
  }
  const synced = syncedRootOf(target, home, env);
  if (synced) {
    problems.push({
      code: 'synced_folder',
      message:
        `l'emplacement est dans un dossier synchronisé (${synced.kind}) : ${synced.path}. ` +
        `Le cerveau partirait dans ${SYNC_LABELS[synced.kind]} ; ${homeProposal(target, home)}`,
    });
  }
  if (kitRoot && isInside(target, kitRoot)) {
    problems.push({ code: 'inside_kit', message: "l'emplacement est dans le dossier du kit, qui sera retiré à la fin" });
  }
  const toplevel = gitToplevel(parent, env);
  if (toplevel) {
    problems.push({ code: 'inside_git_repo', message: `l'emplacement est dans un dépôt git existant : ${toplevel}` });
  }
  try {
    fs.accessSync(parent, fs.constants.W_OK);
  } catch {
    problems.push({ code: 'not_writable', message: `pas de droit d'écriture dans : ${parent}` });
  }
  return problems;
}
