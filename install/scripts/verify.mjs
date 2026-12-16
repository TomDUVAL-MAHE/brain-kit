#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, UsageError, fail, printJson, printLines, MARKS } from './lib/cli.mjs';
import { homeDir, isDir, isFile, findOnPath, run, samePath } from './lib/platform.mjs';
import {
  BUILD_TOKENS,
  expectedFiles,
  isTextFile,
  listPacks,
  listTree,
  brainPacks,
  readBrainMeta,
  readConfig,
  configPath,
} from './lib/brain.mjs';
import { brokenLinks, skillProblems, splitFrontmatter, walkFiles } from './lib/markdown.mjs';

const SKIPPABLE = ['git', 'config', 'copies'];
const COPY_TARGETS = [['.claude', 'skills'], ['.agents', 'skills']];
const COPY_MARKER = '.brain-kit-copy';

function checkTree(brain, meta) {
  const missing = expectedFiles(brainPacks(meta)).filter((rel) => !fs.existsSync(path.join(brain, ...rel.split('/'))));
  return missing.length
    ? { status: 'fail', message: `fichiers attendus absents : ${missing.join(', ')}`, details: missing }
    : { status: 'ok', message: 'arborescence complète' };
}

function checkTokens(brain) {
  const leftovers = [];
  for (const rel of walkFiles(brain)) {
    const file = path.join(brain, ...rel.split('/'));
    if (!isTextFile(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (BUILD_TOKENS.some((token) => text.includes(token))) leftovers.push(rel);
  }
  return leftovers.length
    ? { status: 'fail', message: `marqueurs non remplacés dans : ${leftovers.join(', ')}`, details: leftovers }
    : { status: 'ok', message: 'aucun marqueur de construction restant' };
}

function checkLinks(brain) {
  const broken = brokenLinks(brain);
  return broken.length
    ? {
        status: 'fail',
        message: `liens internes cassés : ${broken.map((item) => `${item.file} -> ${item.link}`).join(' ; ')}`,
        details: broken,
      }
    : { status: 'ok', message: 'aucun lien interne cassé' };
}

function checkFrontmatter(brain) {
  const bad = [];
  for (const rel of walkFiles(brain)) {
    if (!rel.endsWith('.md') || rel.endsWith('/SKILL.md') || rel === 'AGENTS.md' || rel === 'CLAUDE.md') continue;
    const { hasFrontmatter, keys } = splitFrontmatter(fs.readFileSync(path.join(brain, ...rel.split('/')), 'utf8'));
    if (!hasFrontmatter || !['type', 'created', 'updated'].every((key) => keys.includes(key))) bad.push(rel);
  }
  return bad.length
    ? { status: 'fail', message: `en-tête incomplet (type, created, updated) dans : ${bad.join(', ')}`, details: bad }
    : { status: 'ok', message: 'chaque note a son en-tête' };
}

function checkSkills(brain) {
  const problems = skillProblems(path.join(brain, 'system', 'skills'));
  return problems.length
    ? {
        status: 'fail',
        message: `skills à corriger : ${problems.map((item) => `${item.skill || 'skills'} (${item.message})`).join(' ; ')}`,
        details: problems,
      }
    : { status: 'ok', message: 'skills au bon format' };
}

function checkCopies(brain) {
  const source = path.join(brain, 'system', 'skills');
  const sourceFiles = listTree(source);
  const differences = [];
  for (const parts of COPY_TARGETS) {
    const target = path.join(brain, ...parts);
    const label = parts.join('/');
    if (!isDir(target)) {
      differences.push(`${label} absent`);
      continue;
    }
    for (const rel of sourceFiles) {
      const copy = path.join(target, ...rel.split('/'));
      if (!isFile(copy)) differences.push(`${label}/${rel} absent`);
      else if (!fs.readFileSync(copy).equals(fs.readFileSync(path.join(source, ...rel.split('/'))))) {
        differences.push(`${label}/${rel} différent de la source`);
      }
    }
    const stale = listTree(target).filter((rel) => !rel.endsWith(COPY_MARKER) && !sourceFiles.includes(rel));
    for (const rel of stale) {
      if (isFile(path.join(target, rel.split('/')[0], COPY_MARKER))) differences.push(`${label}/${rel} n'existe plus dans la source`);
    }
  }
  return differences.length
    ? { status: 'fail', message: `copies de skills à refaire (lance le skill sync) : ${differences.join(' ; ')}`, details: differences }
    : { status: 'ok', message: 'copies de skills identiques à la source' };
}

function checkGit(brain, env) {
  const git = findOnPath('git', env);
  if (!git) return { status: 'fail', message: 'git est introuvable' };
  if (!fs.existsSync(path.join(brain, '.git'))) return { status: 'fail', message: "le cerveau n'est pas un dépôt git" };
  const count = run(git, ['-C', brain, 'rev-list', '--count', 'HEAD'], { env });
  if (!count.ok || Number(count.stdout) < 1) return { status: 'fail', message: 'aucun commit dans le cerveau' };
  const ignored = run(git, ['-C', brain, 'check-ignore', '-q', 'system/telemetry/probe.json'], { env });
  if (ignored.status !== 0) return { status: 'fail', message: "system/telemetry/ n'est pas ignoré par git" };
  const remotes = run(git, ['-C', brain, 'remote'], { env });
  const dirty = run(git, ['-C', brain, 'status', '--porcelain'], { env });
  const notes = [`${count.stdout} commit(s)`];
  if (remotes.stdout) notes.push(`dépôt distant : ${remotes.stdout.split(/\r?\n/).join(', ')}`);
  if (dirty.stdout) notes.push('des changements ne sont pas encore validés');
  return { status: 'ok', message: `dépôt git : ${notes.join(', ')}` };
}

function checkConfig(brain, home) {
  const config = readConfig(home);
  if (!config) return { status: 'fail', message: `fichier de configuration absent ou illisible : ${configPath(home)}` };
  if (config.version !== 1) return { status: 'fail', message: 'version de configuration inattendue' };
  if (!samePath(config.brain_path, brain)) {
    return { status: 'fail', message: `la configuration pointe vers un autre dossier : ${config.brain_path}` };
  }
  return { status: 'ok', message: 'configuration du poste écrite et à jour' };
}

function checkProfile(brain) {
  const file = path.join(brain, 'me', 'who-i-am.md');
  if (!isFile(file)) return { status: 'fail', message: 'me/who-i-am.md est absent' };
  const { body } = splitFrontmatter(fs.readFileSync(file, 'utf8'));
  const empty = [];
  const sections = body.split(/^## /m).slice(1);
  for (const section of sections) {
    const [title, ...rest] = section.split(/\r?\n/);
    const filled = rest
      .join('\n')
      .replace(/<!--[\s\S]*?-->/g, '')
      .split(/\r?\n/)
      .some((line) => line.trim() && !/^\*[^*].*\*$/.test(line.trim()));
    if (!filled) empty.push(title.trim());
  }
  if (!sections.length) return { status: 'fail', message: 'me/who-i-am.md ne contient aucune section' };
  if (empty.length) {
    return { status: 'fail', message: `sections encore vides dans me/who-i-am.md : ${empty.join(', ')}`, details: empty };
  }
  const answers = body
    .split(/\r?\n/)
    .filter((line) => !/^\*[^*].*\*$/.test(line.trim()))
    .join('\n');
  if (!/Je m['’]appelle\s+\S/i.test(answers)) {
    return { status: 'fail', message: "me/who-i-am.md ne dit pas le prénom et le nom : une ligne « Je m'appelle Prénom Nom. » manque" };
  }
  return { status: 'ok', message: 'me/who-i-am.md est rempli' };
}

function main() {
  let options = {};
  try {
    ({ options } = parseArgs(process.argv.slice(2), { booleans: ['json', 'help', 'require-profile'], strings: ['brain', 'skip'] }));
  } catch (error) {
    if (error instanceof UsageError) return fail(error.message, { code: 2 });
    throw error;
  }
  if (options.help) {
    return printLines([
      'Usage : node install/scripts/verify.mjs [--brain <dossier>] [--skip git,config,copies] [--require-profile] [--json]',
      'Vérifie un cerveau construit. Code de sortie 0 si tout est bon, 1 sinon.',
    ]);
  }
  const skip = (options.skip || '').split(',').filter(Boolean);
  const unknown = skip.filter((name) => !SKIPPABLE.includes(name));
  if (unknown.length) return fail(`--skip ne connaît pas : ${unknown.join(', ')}`, { json: options.json, code: 2 });

  const env = process.env;
  const home = homeDir();
  const brain = options.brain ? path.resolve(options.brain) : readConfig(home)?.brain_path;
  if (!brain) return fail('aucun cerveau indiqué : passe --brain <dossier>', { json: options.json, code: 2 });
  if (!isDir(brain)) return fail(`dossier introuvable : ${brain}`, { json: options.json });

  const checks = [];
  const add = (id, result) => checks.push({ id, ...result });
  const meta = readBrainMeta(brain);
  const packs = brainPacks(meta);
  if (!meta || !packs.length || !packs.every((name) => listPacks().includes(name))) {
    add('meta', { status: 'fail', message: 'system/brain.json absent, illisible ou paquet inconnu' });
  } else {
    add('meta', { status: 'ok', message: `cerveau "${meta.name}", ${packs.length > 1 ? 'paquets' : 'paquet'} ${packs.join(', ')}` });
    add('tree', checkTree(brain, meta));
  }
  add('tokens', checkTokens(brain));
  add('links', checkLinks(brain));
  add('frontmatter', checkFrontmatter(brain));
  add('skills', checkSkills(brain));
  if (!skip.includes('copies')) add('copies', checkCopies(brain));
  if (!skip.includes('git')) add('git', checkGit(brain, env));
  if (!skip.includes('config')) add('config', checkConfig(brain, home));
  if (options.require_profile) add('profile', checkProfile(brain));

  const ok = !checks.some((check) => check.status === 'fail');
  if (options.json) printJson({ ok, brain_path: brain, skipped: skip, checks });
  else {
    printLines([
      `Vérification du cerveau : ${brain}`,
      '',
      ...checks.map((check) => `${MARKS[check.status]} ${check.message}`),
      '',
      ok ? 'Résultat : le cerveau est conforme.' : 'Résultat : au moins un contrôle a échoué.',
    ]);
  }
  process.exitCode = ok ? 0 : 1;
}

main();
