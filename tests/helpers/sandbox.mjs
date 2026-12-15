import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const kitRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const scripts = {
  doctor: path.join(kitRoot, 'install', 'scripts', 'doctor.mjs'),
  buildBrain: path.join(kitRoot, 'install', 'scripts', 'build-brain.mjs'),
  verify: path.join(kitRoot, 'install', 'scripts', 'verify.mjs'),
  state: path.join(kitRoot, 'install', 'scripts', 'state.mjs'),
  syncSkills: path.join(kitRoot, 'install', 'scripts', 'sync-skills.mjs'),
  uninstall: path.join(kitRoot, 'install', 'scripts', 'uninstall.mjs'),
  socleInit: path.join(kitRoot, 'install', 'scripts', 'socle-init.mjs'),
};

const SYNC_ENV_NAMES = ['OneDrive', 'OneDriveCommercial', 'OneDriveConsumer'];

export function makeSandbox({ gitIdentity = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brain-kit-'));
  // Spaces and accents on purpose: Windows profile folders often have both.
  const home = path.join(root, 'home dir é');
  fs.mkdirSync(home, { recursive: true });
  const gitConfig = path.join(root, 'gitconfig');
  fs.writeFileSync(
    gitConfig,
    gitIdentity ? '[user]\n\tname = Test Person\n\temail = test.person@example.com\n' : '',
  );
  const env = { ...process.env };
  for (const name of Object.keys(env)) {
    if (SYNC_ENV_NAMES.some((syncName) => syncName.toLowerCase() === name.toLowerCase())) delete env[name];
  }
  Object.assign(env, {
    HOME: home,
    USERPROFILE: home,
    GIT_CONFIG_GLOBAL: gitConfig,
    GIT_CONFIG_NOSYSTEM: '1',
  });
  delete env.CLAUDE_CONFIG_DIR;
  delete env.XDG_CONFIG_HOME;
  return {
    root,
    home,
    env,
    cleanup() {
      fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

export function runNode(script, args = [], { env = process.env, cwd = kitRoot } = {}) {
  const result = spawnSync(process.execPath, [script, ...args], { env, cwd, encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout || '', stderr: result.stderr || '' };
}

export function runJson(script, args = [], options = {}) {
  const result = runNode(script, [...args, '--json'], options);
  let json = null;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    json = null;
  }
  return { ...result, json };
}
