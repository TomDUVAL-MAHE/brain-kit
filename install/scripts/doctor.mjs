#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, UsageError, fail, printJson, printLines, MARKS } from './lib/cli.mjs';
import {
  isWindows,
  isMac,
  homeDir,
  isDir,
  isFile,
  fold,
  canonical,
  findOnPath,
  run,
  toolVersion,
  parseVersion,
  syncedRoots,
  destinationProblems,
  destinationWarnings,
} from './lib/platform.mjs';

const MIN_NODE_MAJOR = 20;
const LOW_MEMORY_GB = 8;
const REPO_ROOT_NAMES = [
  'Developer', 'dev', 'src', 'code', 'projects', 'repos', 'workspace', 'git', 'work', 'Sites',
  path.join('source', 'repos'),
];
const MAX_REPOS_LISTED = 30;

function gigabytes(bytes) {
  return Math.round((bytes / 1024 ** 3) * 10) / 10;
}

function systemInfo() {
  const info = {
    platform: process.platform,
    release: os.release(),
    arch: process.arch,
    cpus: os.cpus().length,
    memory_total_gb: gigabytes(os.totalmem()),
    memory_free_gb: gigabytes(os.freemem()),
    disk_free_gb: null,
  };
  try {
    const stats = fs.statfsSync(homeDir());
    info.disk_free_gb = gigabytes(stats.bavail * stats.bsize);
  } catch {
    info.disk_free_gb = null;
  }
  return info;
}

function shellInfo(env) {
  if (isWindows) {
    return {
      default: env.ComSpec || null,
      powershell: Boolean(findOnPath('powershell', env)),
      pwsh: Boolean(findOnPath('pwsh', env)),
      bash: Boolean(findOnPath('bash', env)),
    };
  }
  return { default: env.SHELL || null, bash: Boolean(findOnPath('bash', env)) };
}

function obsidianFound(home, env) {
  if (findOnPath('obsidian', env)) return true;
  const candidates = [];
  const root = path.parse(home).root;
  if (isMac) {
    candidates.push(path.join(root, 'Applications', 'Obsidian.app'), path.join(home, 'Applications', 'Obsidian.app'));
  } else if (isWindows) {
    const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    candidates.push(
      path.join(local, 'Obsidian', 'Obsidian.exe'),
      path.join(local, 'Programs', 'Obsidian', 'Obsidian.exe'),
      path.join(local, 'Programs', 'obsidian', 'Obsidian.exe'),
    );
  } else {
    candidates.push(
      path.join(home, '.local', 'share', 'flatpak', 'app', 'md.obsidian.Obsidian'),
      path.join(root, 'var', 'lib', 'flatpak', 'app', 'md.obsidian.Obsidian'),
      path.join(root, 'snap', 'obsidian'),
    );
  }
  return candidates.some((candidate) => fs.existsSync(candidate));
}

function toolsInfo(home, env) {
  return {
    node: { found: true, path: process.execPath, version: process.versions.node },
    git: toolVersion('git', ['--version'], env),
    claude: toolVersion('claude', ['--version'], env),
    copilot: toolVersion('copilot', ['--version'], env),
    codex: toolVersion('codex', ['--version'], env),
    gh: toolVersion('gh', ['--version'], env),
    obsidian: { found: obsidianFound(home, env) },
  };
}

function aiConfigInfo(home, env) {
  const entry = (dir, instructions) => ({
    present: isDir(path.join(home, dir)),
    instructions_file: isFile(path.join(home, dir, instructions)),
    skills_dir: isDir(path.join(home, dir, 'skills')),
  });
  return {
    claude: entry('.claude', 'CLAUDE.md'),
    copilot: entry('.copilot', 'copilot-instructions.md'),
    codex: entry('.codex', 'AGENTS.md'),
    agents_skills_dir: isDir(path.join(home, '.agents', 'skills')),
    inside_ai_session: Boolean(env.CLAUDECODE),
  };
}

function gitIdentity(env) {
  const git = findOnPath('git', env);
  if (!git) return { name: null, email: null };
  const read = (key) => {
    const result = run(git, ['config', '--global', '--get', key], { env });
    return result.ok && result.stdout ? result.stdout : null;
  };
  return { name: read('user.name'), email: read('user.email') };
}

function codeRepositories(home) {
  const roots = [];
  const seen = new Set();
  for (const name of REPO_ROOT_NAMES) {
    const root = path.join(home, name);
    if (!isDir(root)) continue;
    const key = fold(canonical(root));
    if (seen.has(key)) continue;
    seen.add(key);
    const repos = [];
    const visit = (dir, depth) => {
      let entries;
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      if (entries.some((entry) => entry.name === '.git')) {
        repos.push(dir);
        return;
      }
      if (depth === 0) return;
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        visit(path.join(dir, entry.name), depth - 1);
      }
    };
    visit(root, 2);
    roots.push({ path: root, count: repos.length, repositories: repos.slice(0, MAX_REPOS_LISTED) });
  }
  return roots;
}

function writable(dir) {
  try {
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function buildChecks(report, target) {
  const checks = [];
  const add = (id, status, message) => checks.push({ id, status, message });
  const { tools, system, git_identity: identity } = report;

  const nodeMajor = parseVersion(tools.node.version)?.major ?? 0;
  add(
    'node',
    nodeMajor >= MIN_NODE_MAJOR ? 'ok' : 'fail',
    nodeMajor >= MIN_NODE_MAJOR
      ? `Node ${tools.node.version}`
      : `Node ${tools.node.version} est trop ancien : il faut la version ${MIN_NODE_MAJOR} ou plus`,
  );
  add('git', tools.git.found ? 'ok' : 'fail', tools.git.found ? tools.git.version || 'git présent' : 'git est introuvable');
  if (tools.git.found) {
    add(
      'git_identity',
      identity.name && identity.email ? 'ok' : 'warn',
      identity.name && identity.email
        ? `identité git : ${identity.name} <${identity.email}>`
        : "identité git absente : elle sera demandée et réglée dans le cerveau seulement",
    );
  }
  add(
    'home_writable',
    report.home.writable ? 'ok' : 'fail',
    report.home.writable ? 'le dossier personnel est inscriptible' : "pas de droit d'écriture dans le dossier personnel",
  );
  add(
    'memory',
    system.memory_total_gb >= LOW_MEMORY_GB ? 'ok' : 'warn',
    `mémoire du poste : ${system.memory_total_gb} Go`,
  );
  const aiTool = tools.claude.found || report.ai_config.inside_ai_session;
  add(
    'ai_tool',
    aiTool ? 'ok' : 'warn',
    tools.claude.found
      ? `Claude Code : ${tools.claude.version || 'présent'}`
      : report.ai_config.inside_ai_session
        ? "lancé depuis une session d'IA ; la commande claude n'est pas dans le PATH"
        : "la commande claude n'est pas dans le PATH (normal si seule l'application de bureau est installée)",
  );
  for (const name of ['copilot', 'codex', 'gh']) {
    add(name, 'info', tools[name].found ? `${name} : ${tools[name].version || 'présent'}` : `${name} : absent`);
  }
  add('obsidian', 'info', tools.obsidian.found ? 'Obsidian : présent' : 'Obsidian : non trouvé');
  add(
    'synced_folders',
    'info',
    report.synced_folders.length
      ? `dossiers synchronisés à éviter : ${report.synced_folders.map((root) => root.path).join(' ; ')}`
      : 'aucun dossier synchronisé repéré',
  );
  if (target) {
    add(
      'target',
      target.problems.length ? 'fail' : target.warnings.length ? 'warn' : 'ok',
      target.problems.length
        ? `emplacement refusé (${target.path}) : ${target.problems.map((problem) => problem.message).join(' ; ')}`
        : target.warnings.length
          ? `emplacement possible mais déconseillé (${target.path}) : ${target.warnings.map((warning) => warning.message).join(' ; ')}`
          : `emplacement utilisable : ${target.path}`,
    );
  }
  return checks;
}

function humanReport(report) {
  const lines = ['Contrôle du poste (lecture seule)', ''];
  lines.push(`Système : ${report.system.platform} ${report.system.release} (${report.system.arch})`);
  lines.push(`Shell : ${report.shell.default || 'inconnu'}`);
  lines.push(`Dossier personnel : ${report.home.path}`);
  if (report.system.disk_free_gb !== null) lines.push(`Espace libre : ${report.system.disk_free_gb} Go`);
  lines.push('');
  for (const check of report.checks) lines.push(`${MARKS[check.status]} ${check.message}`);
  lines.push('');
  const present = Object.entries({ claude: '.claude', copilot: '.copilot', codex: '.codex' })
    .filter(([key]) => report.ai_config[key].present)
    .map(([, dir]) => dir);
  lines.push(`Configurations d'IA déjà présentes : ${present.length ? present.join(', ') : 'aucune'}`);
  if (report.code_repositories.length) {
    lines.push('Dépôts de code repérés :');
    for (const root of report.code_repositories) lines.push(`  ${root.path} : ${root.count}`);
  } else {
    lines.push('Dépôts de code repérés : aucun dans les dossiers habituels');
  }
  lines.push('');
  lines.push(report.ready ? 'Résultat : le poste est prêt.' : 'Résultat : au moins un point bloquant, voir plus haut.');
  return lines;
}

function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2), { booleans: ['json', 'no-repos', 'help'], strings: ['target'] });
  } catch (error) {
    if (error instanceof UsageError) return fail(error.message, { code: 2 });
    throw error;
  }
  const { options } = parsed;
  if (options.help) {
    return printLines([
      'Usage : node install/scripts/doctor.mjs [--json] [--no-repos] [--target <dossier>]',
      'Contrôle le poste en lecture seule. Code de sortie 0 si le poste est prêt, 1 sinon.',
    ]);
  }

  const env = process.env;
  const home = homeDir();
  const report = {
    version: 1,
    kit_root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'),
    system: systemInfo(),
    shell: shellInfo(env),
    home: { path: home, writable: writable(home) },
    tools: toolsInfo(home, env),
    ai_config: aiConfigInfo(home, env),
    git_identity: gitIdentity(env),
    synced_folders: syncedRoots(home, env),
    code_repositories: options.no_repos ? [] : codeRepositories(home),
  };
  let target = null;
  if (options.target) {
    const targetPath = path.resolve(options.target);
    target = {
      path: targetPath,
      problems: destinationProblems(targetPath, { home, env, kitRoot: report.kit_root }),
      warnings: destinationWarnings(targetPath, { home, env }),
    };
    report.target = target;
  }
  report.checks = buildChecks(report, target);
  report.ready = !report.checks.some((check) => check.status === 'fail');

  if (options.json) printJson(report);
  else printLines(humanReport(report));
  process.exitCode = report.ready ? 0 : 1;
}

const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor < MIN_NODE_MAJOR) {
  process.stderr.write(
    `Erreur : Node ${process.versions.node} est trop ancien. Il faut la version ${MIN_NODE_MAJOR} ou plus.\n`,
  );
  process.exitCode = 1;
} else {
  main();
}
