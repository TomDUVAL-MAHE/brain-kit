#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, UsageError, fail, printJson, printLines } from './lib/cli.mjs';
import {
  homeDir,
  isFile,
  findOnPath,
  run,
  samePath,
  canonical,
  brainNameProblem,
  destinationProblems,
} from './lib/platform.mjs';
import {
  kitRoot,
  brainSource,
  BRAIN_LAYER_FILES,
  isTextFile,
  listPacks,
  readPack,
  parsePackList,
  composePackHub,
  PACK_HUB,
  listTree,
  readConfig,
  writeConfig,
  configPath,
  today,
} from './lib/brain.mjs';
import { hashPath, kitCommit, recordInManifest } from './lib/manifest.mjs';
import { walkFiles } from './lib/markdown.mjs';

const FIRST_COMMIT_MESSAGE = 'Création du second cerveau';

class BuildError extends Error {
  constructor(message, extra = {}) {
    super(message);
    this.extra = extra;
  }
}

function copyTree(sourceRoot, targetRoot, replacements, { refuseOverwrite = false, skip = [] } = {}) {
  const written = [];
  for (const rel of listTree(sourceRoot)) {
    if (skip.includes(rel)) continue;
    const from = path.join(sourceRoot, ...rel.split('/'));
    const to = path.join(targetRoot, ...rel.split('/'));
    if (refuseOverwrite && fs.existsSync(to)) {
      throw new BuildError(`le paquet du métier écrase un fichier déjà écrit : ${rel}`);
    }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (isTextFile(from)) {
      let text = fs.readFileSync(from, 'utf8');
      for (const [token, value] of Object.entries(replacements)) text = text.split(token).join(value);
      fs.writeFileSync(to, text);
    } else {
      fs.copyFileSync(from, to);
    }
    written.push(rel);
  }
  return written;
}

function git(target, args, env) {
  const gitPath = findOnPath('git', env);
  if (!gitPath) throw new BuildError('git est introuvable : installe-le puis relance');
  const result = run(gitPath, ['-C', target, ...args], { env, timeout: 60000 });
  if (!result.ok) {
    throw new BuildError(`git ${args[0]} a échoué : ${result.stderr || result.error || `code ${result.status}`}`);
  }
  return result.stdout;
}

function globalIdentity(env) {
  const gitPath = findOnPath('git', env);
  if (!gitPath) throw new BuildError('git est introuvable : installe-le puis relance');
  const read = (key) => {
    const result = run(gitPath, ['config', '--global', '--get', key], { env });
    return result.ok && result.stdout ? result.stdout : null;
  };
  return { name: read('user.name'), email: read('user.email') };
}

function initRepository(target, options, env) {
  const identity = globalIdentity(env);
  const name = options.git_name || identity.name;
  const email = options.git_email || identity.email;
  if (!name || !email) {
    throw new BuildError("identité git absente : relance avec --git-name et --git-email", { code: 'git_identity_missing' });
  }
  const gitPath = findOnPath('git', env);
  const init = run(gitPath, ['-C', target, 'init', '-b', 'main'], { env });
  if (!init.ok) {
    git(target, ['init'], env);
    git(target, ['symbolic-ref', 'HEAD', 'refs/heads/main'], env);
  }
  const identityWasSet = !identity.name || !identity.email || Boolean(options.git_name || options.git_email);
  if (identityWasSet) {
    git(target, ['config', 'user.name', name], env);
    git(target, ['config', 'user.email', email], env);
  }
  return { name, email, local: identityWasSet };
}

function commitAll(target, env) {
  git(target, ['add', '-A'], env);
  git(target, ['commit', '-m', FIRST_COMMIT_MESSAGE], env);
  return git(target, ['rev-parse', '--short', 'HEAD'], env);
}

function syncProjectSkills(target, env) {
  const script = path.join(target, 'system', 'scripts', 'sync-skills.mjs');
  if (!isFile(script)) return false;
  const result = run(process.execPath, [script, '--project-only', '--json'], { env, timeout: 60000 });
  if (!result.ok) throw new BuildError(`la copie des skills a échoué : ${result.stderr || result.stdout}`);
  return true;
}

function build(options) {
  const env = process.env;
  const home = homeDir();
  const packs = listPacks();
  if (!options.name) throw new UsageError('il manque --name <nom du cerveau>');
  const packNames = parsePackList(options.pack);
  if (!packNames.length) throw new UsageError(`il manque --pack <${packs.join('|')}>, ou plusieurs séparés par des virgules`);
  const unknownPacks = packNames.filter((name) => !packs.includes(name));
  if (unknownPacks.length) throw new UsageError(`paquet inconnu : ${unknownPacks.join(', ')} (attendu : ${packs.join(', ')})`);
  const nameProblem = brainNameProblem(options.name);
  if (nameProblem) throw new BuildError(`nom refusé : ${nameProblem}`, { code: 'bad_name' });
  if (options.date && !/^\d{4}-\d{2}-\d{2}$/.test(options.date)) throw new UsageError('--date attend AAAA-MM-JJ');

  const parent = path.resolve(options.parent || home);
  const target = path.join(parent, options.name);
  const asExample = Boolean(options.as_example);

  let problems = destinationProblems(target, { home, env, kitRoot: asExample ? null : kitRoot });
  if (asExample) problems = problems.filter((problem) => problem.code !== 'inside_git_repo');
  if (problems.length) {
    throw new BuildError(problems.map((problem) => problem.message).join(' ; '), {
      code: problems[0].code,
      problems,
    });
  }

  const previous = asExample ? null : readConfig(home);
  if (previous && !samePath(previous.brain_path, target) && fs.existsSync(previous.brain_path) && !options.replace_config) {
    throw new BuildError(
      `un autre cerveau est déjà déclaré sur ce poste : ${previous.brain_path}. Relance avec --replace-config pour le remplacer dans la configuration.`,
      { code: 'config_exists' },
    );
  }
  if (!asExample) globalIdentityOrFlags(options, env);

  const selected = packNames.map((name) => readPack(name));
  const created = options.date || today();
  const replacements = {
    __BRAIN_NAME__: options.name,
    __CREATED__: created,
    __PACK__: packNames.join(', '),
    __PACK_LABEL__: selected.map((pack) => pack.label).join(', '),
  };

  const existedBefore = fs.existsSync(target);
  try {
    return writeBrain({ target, selected, created, replacements, options, env, home, asExample });
  } catch (error) {
    // The target was absent or empty before this run, so everything in it is ours to remove.
    if (existedBefore) for (const name of fs.readdirSync(target)) fs.rmSync(path.join(target, name), { recursive: true, force: true });
    else fs.rmSync(target, { recursive: true, force: true });
    throw error;
  }
}

function writeBrain({ target, selected, created, replacements, options, env, home, asExample }) {
  fs.mkdirSync(target, { recursive: true });
  const files = copyTree(brainSource, target, replacements);
  const several = selected.length > 1;
  for (const pack of selected) {
    files.push(...copyTree(pack.filesDir, target, replacements, { refuseOverwrite: true, skip: several ? [PACK_HUB] : [] }));
  }
  if (several) {
    let hub = composePackHub(selected);
    for (const [token, value] of Object.entries(replacements)) hub = hub.split(token).join(value);
    fs.writeFileSync(path.join(target, ...PACK_HUB.split('/')), hub);
    files.push(PACK_HUB);
  }
  const packNames = selected.map((pack) => pack.name);
  // One pack keeps the original shape of brain.json; several add the list.
  const meta = several
    ? { version: 1, name: options.name, pack: packNames.join(','), packs: packNames, created }
    : { version: 1, name: options.name, pack: packNames[0], created };
  for (const item of BRAIN_LAYER_FILES) {
    const from = path.join(kitRoot, ...item.from);
    const to = path.join(target, ...item.to);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    files.push(item.to.join('/'));
  }
  fs.writeFileSync(
    path.join(target, 'system', 'brain.json'),
    `${JSON.stringify(meta, null, 2)}\n`,
  );
  const skillsSynced = syncProjectSkills(target, env);

  const result = {
    ok: true,
    brain_path: canonical(target),
    name: options.name,
    pack: packNames.join(','),
    packs: packNames,
    created,
    files: files.length + 1,
    skills_synced: skillsSynced,
    git: null,
    config_written: false,
  };
  if (!asExample) {
    const identity = initRepository(target, options, env);
    const commit = commitAll(target, env);
    result.git = { commit, identity_set_in_brain: identity.local };
    writeConfig(result.brain_path, home);
    result.config_written = true;
    recordInManifest({
      home,
      brainPath: result.brain_path,
      kitCommit: kitCommit(env),
      entries: [
        { path: result.brain_path, scope: 'brain', kind: 'created', type: 'dir', by: 'build-brain' },
        // Never walk into .git: git may repack its loose objects in the background meanwhile.
        ...walkFiles(result.brain_path, { skipDirs: new Set(['.git']), skipPaths: new Set() })
          .map((rel) => path.join(result.brain_path, ...rel.split('/')))
          .map((file) => ({ path: file, scope: 'brain', kind: 'created', type: 'file', hash: hashPath(file), by: 'build-brain' })),
        { path: configPath(home), scope: 'kit-data', kind: 'created', type: 'file', hash: hashPath(configPath(home)), by: 'build-brain' },
      ],
    });
  }
  return result;
}

function globalIdentityOrFlags(options, env) {
  const identity = globalIdentity(env);
  if ((!identity.name && !options.git_name) || (!identity.email && !options.git_email)) {
    throw new BuildError("identité git absente : relance avec --git-name et --git-email", { code: 'git_identity_missing' });
  }
}

function main() {
  let options = {};
  try {
    ({ options } = parseArgs(process.argv.slice(2), {
      booleans: ['json', 'help', 'as-example', 'replace-config'],
      strings: ['name', 'parent', 'pack', 'git-name', 'git-email', 'date'],
    }));
    if (options.help) {
      return printLines([
        'Usage : node install/scripts/build-brain.mjs --name <nom> --pack <métier>[,<métier>...]',
        '        [--parent <dossier parent>] [--git-name <nom>] [--git-email <mail>] [--replace-config] [--json]',
        `Métiers : ${listPacks().join(', ')}. Plusieurs se combinent, séparés par des virgules : --pack developer,clients`,
        'Crée le cerveau dans <dossier parent>/<nom> (par défaut dans le dossier personnel).',
      ]);
    }
    const result = build(options);
    if (options.json) return printJson(result);
    printLines([
      `Cerveau créé : ${result.brain_path}`,
      `${result.packs.length > 1 ? 'Paquets' : 'Paquet'} : ${result.packs.join(', ')}, ${result.files} fichiers`,
      result.git ? `Premier commit : ${result.git.commit}` : 'Sans dépôt git (mode exemple)',
      result.git && result.git.identity_set_in_brain ? 'Identité git réglée dans ce cerveau seulement.' : '',
    ].filter(Boolean));
  } catch (error) {
    if (error instanceof UsageError) return fail(error.message, { json: options.json, code: 2 });
    if (error instanceof BuildError) return fail(error.message, { json: options.json, extra: error.extra });
    throw error;
  }
}

main();
