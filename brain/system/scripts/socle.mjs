#!/usr/bin/env node
// Standalone on purpose: the kit is removed after the install, so this file imports nothing from it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readHeader, setHeaderFields } from './lib/frontmatter.mjs';
import { windowsTaskXml, createWindowsTask, windowsTaskExists, deleteWindowsTask, currentWindowsUser } from './lib/scheduled-task.mjs';

const brainRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const scriptPath = fileURLToPath(import.meta.url);
const isWindows = process.platform === 'win32';

const MIRROR_DIR = 'socle';
const MIRROR_STATE = '.socle-miroir.json';
const OUTSIDE_COPY_NOTE = '_hors-copie.md';
const PROPOSALS = '_proposals';
const APPLIED = '_appliquees';
const REJECTED = '_refusees';
const HISTORY = '_history';
const GLOBAL_RIGHTS = 'AUTORISES.md';
const CHANGELOG = 'CHANGELOG.md';
const CHANGELOG_MARKER = '<!-- nouvelles entrées sous cette ligne -->';
const NOT_MIRRORED_DIRS = new Set([PROPOSALS, HISTORY]);
const TEXT_EXTENSIONS = new Set(['.md', '.txt', '.csv', '.json', '.yml', '.yaml']);
const ROOT_FILES = new Set(['README.md', 'AGENTS.md', CHANGELOG, GLOBAL_RIGHTS]);
export const REQUIRED_FIELDS = ['titre', 'resume', 'modifie_le', 'modifie_par', 'autorises', 'referent', 'statut'];
const STATUSES = ['brouillon', 'valide', 'obsolete'];
const DEFAULT_TASK_NAME = 'brain-kit-socle';
const DEFAULT_TIME = '12:00';
const DEFAULT_TIMEOUT_MS = 8000;

class SocleError extends Error {}

const COMMANDS = ['config', 'pull', 'push', 'propose', 'list', 'validate', 'apply', 'reject', 'check', 'status', 'schedule', 'unschedule'];

function parseArgs(argv) {
  const options = { command: null, json: false, dryRun: false, help: false, timeout: DEFAULT_TIMEOUT_MS, time: DEFAULT_TIME, taskName: DEFAULT_TASK_NAME };
  const strings = { '--share': 'share', '--author': 'author', '--doc': 'doc', '--subject': 'subject', '--body': 'body', '--proposal': 'proposal', '--content': 'content', '--reason': 'reason', '--time': 'time', '--task-name': 'taskName', '--timeout': 'timeout' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') options.json = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--help') options.help = true;
    else if (arg === '--mirror') options.mirror = true;
    else if (strings[arg]) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) throw new SocleError(`il manque la valeur de ${arg}`);
      options[strings[arg]] = next;
      i += 1;
    } else if (!arg.startsWith('--') && !options.command) options.command = arg;
    else throw new SocleError(`option inconnue : ${arg}`);
  }
  if (!options.help && !COMMANDS.includes(options.command)) throw new SocleError(`commande attendue : ${COMMANDS.join(', ')}`);
  options.timeout = Number(options.timeout);
  if (!Number.isFinite(options.timeout) || options.timeout < 100) throw new SocleError('--timeout attend un nombre de millisecondes');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(options.time)) throw new SocleError('--time attend une heure au format HH:MM');
  if (!/^[\w-]+$/.test(options.taskName)) throw new SocleError('--task-name attend des lettres, des chiffres et des tirets');
  return options;
}

function kitDataDir() {
  return path.join(os.homedir(), '.brain-kit');
}

function settingsPath() {
  return path.join(kitDataDir(), 'socle.json');
}

function outboxDir() {
  return path.join(kitDataDir(), 'socle-propositions');
}

function readSettings() {
  try {
    const settings = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    return settings && typeof settings === 'object' ? settings : {};
  } catch {
    return {};
  }
}

function writeSettings(settings) {
  fs.mkdirSync(kitDataDir(), { recursive: true });
  fs.writeFileSync(settingsPath(), `${JSON.stringify({ version: 1, ...settings }, null, 2)}\n`);
}

function pad(value) {
  return String(value).padStart(2, '0');
}

function today(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function timeOfDay(date = new Date()) {
  return `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

export function normalizeName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function slug(text) {
  return normalizeName(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'sans-titre';
}

function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function share() {
  const dir = readSettings().share;
  if (!dir) throw new SocleError("aucun socle réglé : lance d'abord « socle.mjs config --share <dossier> »");
  return dir;
}

function author() {
  const name = readSettings().author;
  if (!name) throw new SocleError("ton nom n'est pas noté : lance « socle.mjs config --author \"Prénom Nom\" »");
  return name;
}

// A network share that does not answer can block for a long time: give it a short delay, then give up.
async function reachable(dir, timeout) {
  let timer;
  const check = fs.promises.stat(dir).then((stats) => stats.isDirectory(), () => false);
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(false), timeout);
  });
  const result = await Promise.race([check, late]);
  clearTimeout(timer);
  return result;
}

// Pointed at a whole company share by mistake, the mirror would copy everything into the brain: a base has its marker.
function requireMarker(dir) {
  if (!isFile(path.join(dir, GLOBAL_RIGHTS))) {
    throw new SocleError(`ce dossier n'est pas un socle (${GLOBAL_RIGHTS} absent à sa racine) : ${dir}. Vérifie le chemin, ou crée le socle avec socle-init.`);
  }
}

async function requireShare(options) {
  const dir = share();
  if (!(await reachable(dir, options.timeout))) throw new SocleError(`le socle est injoignable : ${dir} (hors du réseau de l'entreprise ?)`);
  requireMarker(dir);
  return dir;
}

function safeRelative(rel) {
  const clean = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean || clean.split('/').some((part) => part === '..' || part === '' || part === '.')) {
    throw new SocleError(`chemin de document invalide : ${rel}`);
  }
  if (clean.split('/')[0].startsWith('_') || clean.startsWith('.')) throw new SocleError(`ce dossier du socle ne se modifie pas par une proposition : ${rel}`);
  if (!clean.endsWith('.md')) throw new SocleError(`un document du socle est un fichier .md : ${rel}`);
  return clean;
}

function listShareFiles(root) {
  const files = [];
  const visit = (dir, rel) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const next = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!rel && NOT_MIRRORED_DIRS.has(entry.name)) continue;
        visit(path.join(dir, entry.name), next);
      } else if (entry.isFile()) files.push(next);
    }
  };
  visit(root, '');
  return files.sort();
}

function listLocalFiles(root) {
  const files = [];
  const visit = (dir, rel) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const next = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) visit(path.join(dir, entry.name), next);
      else if (entry.isFile()) files.push(next);
    }
  };
  if (isDir(root)) visit(root, '');
  return files.sort();
}

function removeEmptyDirs(dir, keepRoot = true) {
  if (!isDir(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) removeEmptyDirs(path.join(dir, entry.name), false);
  }
  if (!keepRoot && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
}

function makeWritable(file) {
  try {
    fs.chmodSync(file, 0o644);
  } catch {
    // Missing file: nothing to unlock.
  }
}

function mirror(shareDir) {
  const target = path.join(brainRoot, MIRROR_DIR);
  fs.mkdirSync(target, { recursive: true });
  const all = listShareFiles(shareDir);
  const copied = all.filter((rel) => TEXT_EXTENSIONS.has(path.extname(rel).toLowerCase()));
  const outside = all.filter((rel) => !copied.includes(rel));
  const wanted = new Set([...copied, MIRROR_STATE, ...(outside.length ? [OUTSIDE_COPY_NOTE] : [])]);
  const changes = { added: [], updated: [], removed: [] };

  for (const rel of copied) {
    const from = path.join(shareDir, ...rel.split('/'));
    const to = path.join(target, ...rel.split('/'));
    const source = fs.statSync(from);
    let local = null;
    try {
      local = fs.statSync(to);
    } catch {
      local = null;
    }
    if (local && local.size === source.size && Math.abs(local.mtimeMs - source.mtimeMs) < 2000) continue;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    makeWritable(to);
    fs.copyFileSync(from, to);
    fs.utimesSync(to, source.atime, source.mtime);
    fs.chmodSync(to, 0o444);
    (local ? changes.updated : changes.added).push(rel);
  }
  for (const rel of listLocalFiles(target)) {
    if (wanted.has(rel)) continue;
    const file = path.join(target, ...rel.split('/'));
    makeWritable(file);
    fs.rmSync(file, { force: true });
    changes.removed.push(rel);
  }
  removeEmptyDirs(target);

  const note = path.join(target, OUTSIDE_COPY_NOTE);
  makeWritable(note);
  if (outside.length) {
    const lines = [
      '---',
      'type: socle-index',
      `created: ${today()}`,
      `updated: ${today()}`,
      '---',
      '',
      '# Fichiers du socle restés sur le partage',
      '',
      "Cette note est générée à chaque mise à jour de la copie. Ces fichiers ne sont pas du texte : ils ne sont pas copiés sur le poste. Ouvre-les sur le partage.",
      '',
      'Leur chemin part du dossier du socle sur le partage (`socle.mjs status` le donne).',
      '',
      ...outside.map((rel) => `- \`${rel}\``),
      '',
    ];
    fs.writeFileSync(note, lines.join('\n'));
    fs.chmodSync(note, 0o444);
  }
  const state = path.join(target, MIRROR_STATE);
  makeWritable(state);
  fs.writeFileSync(state, `${JSON.stringify({ version: 1, pulled_at: new Date().toISOString(), files: copied.length, outside: outside.length }, null, 2)}\n`);
  return { ...changes, files: copied.length, outside: outside.length, mirror: target };
}

function uniqueTarget(dir, name) {
  let candidate = path.join(dir, name);
  for (let n = 2; fs.existsSync(candidate); n += 1) candidate = path.join(dir, name.replace(/\.md$/, `-${n}.md`));
  return candidate;
}

function pushPending(shareDir) {
  const pending = isDir(outboxDir()) ? fs.readdirSync(outboxDir()).filter((name) => name.endsWith('.md')).sort() : [];
  const sent = [];
  if (!pending.length) return sent;
  const dir = path.join(shareDir, PROPOSALS);
  fs.mkdirSync(dir, { recursive: true });
  for (const name of pending) {
    const to = uniqueTarget(dir, name);
    fs.copyFileSync(path.join(outboxDir(), name), to);
    fs.rmSync(path.join(outboxDir(), name));
    sent.push(path.basename(to));
  }
  return sent;
}

function recordPull(result) {
  const settings = readSettings();
  writeSettings({
    ...settings,
    last_pull: new Date().toISOString(),
    last_pull_ok: result.ok,
    last_error: result.ok ? null : result.error,
  });
}

async function pull(options) {
  const dir = share();
  if (!(await reachable(dir, options.timeout))) {
    const kept = isFile(path.join(brainRoot, MIRROR_DIR, MIRROR_STATE));
    throw new SocleError(`le socle est injoignable : ${dir}. ${kept ? 'La dernière copie reste lisible dans socle/.' : "Aucune copie n'existe encore."}`);
  }
  requireMarker(dir);
  const sent = pushPending(dir);
  return { ok: true, ...mirror(dir), proposals_sent: sent };
}

async function push(options) {
  const dir = await requireShare(options);
  return { ok: true, proposals_sent: pushPending(dir) };
}

// Checked before anything leaves the machine: the base is read by the whole company.
const SENSITIVE = [
  { kind: 'mot de passe', pattern: /\b(mot de passe|mdp|password|passwd|pwd)\s*[:=]/i },
  { kind: 'jeton ou clé', pattern: /\b(api[_-]?key|token|jeton|secret|cl[ée] d'api)\s*[:=]\s*\S+/i },
  { kind: 'clé privée', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { kind: 'jeton', pattern: /\b(sk|pk|rk)-[A-Za-z0-9_-]{16,}|\bghp_[A-Za-z0-9]{20,}|\bAKIA[0-9A-Z]{16}\b|\bxox[bpas]-[A-Za-z0-9-]{10,}/ },
  { kind: 'numéro de sécurité sociale', pattern: /\b[12][\s.]?\d{2}[\s.]?(0[1-9]|1[0-2]|[2-9]\d)[\s.]?(\d{2}|2[AB])[\s.]?\d{3}[\s.]?\d{3}[\s.]?\d{2}\b/ },
  { kind: 'IBAN', pattern: /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b/ },
  { kind: 'numéro de téléphone', pattern: /(?:\+33\s?|\b0)[1-9](?:[\s.-]?\d{2}){4}\b/ },
  { kind: 'adresse e-mail', pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/ },
];

export function sensitiveFindings(text) {
  const findings = [];
  for (const { kind, pattern } of SENSITIVE) {
    const match = pattern.exec(text);
    if (match) findings.push({ kind, extrait: match[0].slice(0, 40) });
  }
  return findings;
}

function readBody(file) {
  if (!file) throw new SocleError('il manque --body <fichier> : le texte de la proposition');
  if (!isFile(file)) throw new SocleError(`fichier introuvable : ${file}`);
  return fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
}

async function propose(options) {
  const name = author();
  const doc = safeRelative(options.doc);
  if (!options.subject) throw new SocleError('il manque --subject "<sujet en quelques mots>"');
  const body = readBody(options.body).trim();
  const findings = sensitiveFindings(`${options.subject}\n${body}`);
  if (findings.length) {
    throw new SocleError(`la proposition contient des données à retirer avant de l'envoyer : ${findings.map((item) => `${item.kind} (« ${item.extrait} »)`).join(', ')}`);
  }
  const date = today();
  const fileName = `${date}-${slug(name)}-${slug(options.subject)}.md`;
  const text = [
    '---',
    'type: proposition',
    `document: ${doc}`,
    `sujet: "${options.subject.replace(/"/g, "'")}"`,
    `auteur: ${name}`,
    `propose_le: ${date}`,
    'statut: en_attente',
    '---',
    '',
    `# Proposition : ${options.subject}`,
    '',
    `Document visé : \`${doc}\``,
    '',
    body,
    '',
  ].join('\n');
  if (options.dryRun) return { ok: true, dry_run: true, file: fileName, text };
  const dir = share();
  if (await reachable(dir, options.timeout)) {
    requireMarker(dir);
    const folder = path.join(dir, PROPOSALS);
    fs.mkdirSync(folder, { recursive: true });
    const target = uniqueTarget(folder, fileName);
    fs.writeFileSync(target, text);
    return { ok: true, sent: true, file: target };
  }
  fs.mkdirSync(outboxDir(), { recursive: true });
  const target = uniqueTarget(outboxDir(), fileName);
  fs.writeFileSync(target, text);
  return { ok: true, sent: false, file: target, message: 'le socle est injoignable : la proposition attend sur le poste et partira à la prochaine mise à jour' };
}

function proposalPath(shareDir, name) {
  if (!name) throw new SocleError('il manque --proposal <nom du fichier de proposition>');
  const file = path.join(shareDir, PROPOSALS, path.basename(name));
  if (!isFile(file)) throw new SocleError(`proposition introuvable dans ${PROPOSALS} : ${name}`);
  return file;
}

function readRights(shareDir) {
  const file = path.join(shareDir, GLOBAL_RIGHTS);
  return isFile(file) ? asList(readHeader(fs.readFileSync(file, 'utf8')).data.autorises) : [];
}

function asList(value) {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

function includesName(list, name) {
  return list.some((item) => normalizeName(item) === normalizeName(name));
}

export function authorization({ person, docRights, globalRights, proposal }) {
  const allowed = [...globalRights, ...docRights];
  if (includesName(allowed, person)) return { ok: true, how: 'autorise' };
  const validator = proposal?.valide_par;
  if (validator && proposal?.valide_le && includesName(allowed, validator)) return { ok: true, how: 'valide', validator };
  return {
    ok: false,
    reason: validator
      ? `${validator} a validé la proposition, mais ne figure pas parmi les personnes autorisées pour ce document`
      : `${person} ne figure pas parmi les personnes autorisées pour ce document, et aucune personne autorisée n'a validé la proposition`,
    allowed,
  };
}

function targetDoc(shareDir, proposal) {
  const doc = safeRelative(proposal.document);
  const file = path.join(shareDir, ...doc.split('/'));
  const exists = isFile(file);
  const text = exists ? fs.readFileSync(file, 'utf8') : '';
  const header = exists ? readHeader(text).data : {};
  // The referent of a document may always change it, as the people listed in autorises.
  const rights = [...asList(header.autorises), ...asList(header.referent)];
  return { doc, file, exists, text, header, rights };
}

function list(dir) {
  const folder = path.join(dir, PROPOSALS);
  if (!isDir(folder)) return [];
  return fs
    .readdirSync(folder)
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .sort()
    .map((name) => {
      const data = readHeader(fs.readFileSync(path.join(folder, name), 'utf8')).data;
      return { file: name, document: data.document || null, sujet: data.sujet || null, auteur: data.auteur || null, valide_par: data.valide_par || null };
    });
}

async function listCommand(options) {
  const pending = isDir(outboxDir()) ? fs.readdirSync(outboxDir()).filter((name) => name.endsWith('.md')).sort() : [];
  const dir = share();
  const online = await reachable(dir, options.timeout);
  return { ok: true, reachable: online, proposals: online ? list(dir) : null, waiting_on_this_machine: pending };
}

async function validate(options) {
  const dir = await requireShare(options);
  const person = author();
  const file = proposalPath(dir, options.proposal);
  const text = fs.readFileSync(file, 'utf8');
  const proposal = readHeader(text).data;
  const target = targetDoc(dir, proposal);
  const rights = authorization({ person, docRights: target.rights, globalRights: readRights(dir), proposal: null });
  if (!rights.ok) throw new SocleError(`validation refusée : ${rights.reason}`);
  if (options.dryRun) return { ok: true, dry_run: true, proposal: path.basename(file), valide_par: person };
  fs.writeFileSync(file, setHeaderFields(text, { valide_par: person, valide_le: today() }));
  return { ok: true, proposal: path.basename(file), valide_par: person, valide_le: today() };
}

function nextVersion(value) {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) ? number + 1 : 1;
}

function addChangelogLine(dir, line) {
  const file = path.join(dir, CHANGELOG);
  const text = isFile(file) ? fs.readFileSync(file, 'utf8') : `# Journal des modifications du socle\n\n${CHANGELOG_MARKER}\n`;
  const updated = text.includes(CHANGELOG_MARKER)
    ? text.replace(CHANGELOG_MARKER, `${CHANGELOG_MARKER}\n${line}`)
    : `${text.replace(/\s*$/, '')}\n${line}\n`;
  fs.writeFileSync(file, updated);
}

// _history/<folder>/<name>--YYYY-MM-DD.md, with -HHMMSS when the day already has a version of the document.
function historyPath(dir, doc, date = new Date()) {
  const parts = doc.replace(/\.md$/, '').split('/');
  const base = path.join(dir, HISTORY, ...parts.slice(0, -1), `${parts.at(-1)}--${today(date)}`);
  return isFile(`${base}.md`) ? `${base}-${timeOfDay(date)}.md` : `${base}.md`;
}

async function apply(options) {
  const dir = await requireShare(options);
  const person = author();
  const file = proposalPath(dir, options.proposal);
  const proposalText = fs.readFileSync(file, 'utf8');
  const proposal = readHeader(proposalText).data;
  const target = targetDoc(dir, proposal);
  const globalRights = readRights(dir);
  // A new document has no rights of its own yet: only the people allowed on the whole base may create one.
  const rights = authorization({ person, docRights: target.rights, globalRights, proposal });
  if (!rights.ok) throw new SocleError(`modification refusée : ${rights.reason}`);
  if (!options.content) throw new SocleError('il manque --content <fichier> : le document complet, tel qu\'il doit devenir');
  if (!isFile(options.content)) throw new SocleError(`fichier introuvable : ${options.content}`);
  const content = fs.readFileSync(options.content, 'utf8').replace(/^﻿/, '');
  const incoming = readHeader(content);
  // Only what the proposal adds is filtered: a line already in the document was accepted before.
  const known = new Set(readHeader(target.text).body.split(/\r?\n/).map((line) => line.trim()));
  const added = incoming.body.split(/\r?\n/).filter((line) => !known.has(line.trim())).join('\n');
  const findings = sensitiveFindings(added);
  if (findings.length) throw new SocleError(`les lignes ajoutées contiennent des données à retirer : ${findings.map((item) => `${item.kind} (« ${item.extrait} »)`).join(', ')}`);

  const date = today();
  const oldHeaderBlock = target.exists ? /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(target.text) : null;
  const base = incoming.hasHeader || !oldHeaderBlock ? content : `${oldHeaderBlock[0]}${content}`;
  const updates = { modifie_le: date, modifie_par: person, version: nextVersion(target.header.version) };
  for (const key of REQUIRED_FIELDS) if (!(key in incoming.data) && key in target.header && !(key in updates)) updates[key] = target.header[key];
  // Rights and the referent only change by the hand of someone allowed on the whole base.
  if (target.exists && !includesName(globalRights, person)) {
    for (const key of ['autorises', 'referent']) updates[key] = key in target.header ? target.header[key] : undefined;
  }
  const newText = setHeaderFields(base, updates);
  const fields = readHeader(newText).data;
  const missing = REQUIRED_FIELDS.filter((key) => fields[key] === undefined || fields[key] === null || fields[key] === '' || (Array.isArray(fields[key]) && !fields[key].length));
  if (missing.length) throw new SocleError(`en-tête incomplet, champs à remplir : ${missing.join(', ')}`);
  if (!STATUSES.includes(fields.statut)) throw new SocleError(`statut inconnu : ${fields.statut} (attendu : ${STATUSES.join(', ')})`);

  const historyFile = target.exists ? historyPath(dir, target.doc) : null;
  const how = rights.how === 'valide' ? `, validé par ${rights.validator}` : '';
  const changelogLine = `- ${date}, \`${target.doc}\`, ${proposal.sujet || 'sans sujet'} : proposé par ${proposal.auteur || 'inconnu'}, appliqué par ${person}${how}, version ${fields.version}.`;
  const appliedFile = path.join(dir, PROPOSALS, APPLIED, path.basename(file));
  const plan = { document: target.doc, created: !target.exists, history: historyFile, changelog: changelogLine, proposal_moved_to: appliedFile, authorized: rights.how };
  if (options.dryRun) return { ok: true, dry_run: true, ...plan };

  if (historyFile) {
    fs.mkdirSync(path.dirname(historyFile), { recursive: true });
    // Never over an older version, even two applications in the same second.
    fs.copyFileSync(target.file, historyFile, fs.constants.COPYFILE_EXCL);
  }
  fs.mkdirSync(path.dirname(target.file), { recursive: true });
  fs.writeFileSync(target.file, newText);
  addChangelogLine(dir, changelogLine);
  fs.mkdirSync(path.dirname(appliedFile), { recursive: true });
  fs.writeFileSync(appliedFile, setHeaderFields(proposalText, { statut: 'appliquee', applique_par: person, applique_le: date }));
  fs.rmSync(file);
  return { ok: true, ...plan };
}

async function reject(options) {
  const dir = await requireShare(options);
  const person = author();
  const file = proposalPath(dir, options.proposal);
  const text = fs.readFileSync(file, 'utf8');
  const target = targetDoc(dir, readHeader(text).data);
  const rights = authorization({ person, docRights: target.rights, globalRights: readRights(dir), proposal: null });
  if (!rights.ok) throw new SocleError(`refus impossible : ${rights.reason}`);
  if (!options.reason) throw new SocleError('il manque --reason "<pourquoi>"');
  const moved = path.join(dir, PROPOSALS, REJECTED, path.basename(file));
  if (options.dryRun) return { ok: true, dry_run: true, proposal_moved_to: moved };
  fs.mkdirSync(path.dirname(moved), { recursive: true });
  fs.writeFileSync(moved, setHeaderFields(text, { statut: 'refusee', refuse_par: person, refuse_le: today(), raison: options.reason }));
  fs.rmSync(file);
  return { ok: true, proposal_moved_to: moved };
}

export function headerProblems(root) {
  const problems = [];
  for (const rel of listLocalFiles(root)) {
    const top = rel.split('/')[0];
    if (!rel.endsWith('.md') || top.startsWith('_') || top.startsWith('.') || (!rel.includes('/') && ROOT_FILES.has(rel))) continue;
    if (rel.split('/').pop() === 'README.md') continue;
    const { hasHeader, data } = readHeader(fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8'));
    if (!hasHeader) {
      problems.push({ file: rel, missing: REQUIRED_FIELDS });
      continue;
    }
    const missing = REQUIRED_FIELDS.filter((key) => data[key] === undefined || data[key] === '' || (Array.isArray(data[key]) && !data[key].length));
    const badStatus = data.statut && !STATUSES.includes(data.statut);
    if (missing.length || badStatus) problems.push({ file: rel, missing, ...(badStatus ? { statut: data.statut } : {}) });
  }
  return problems;
}

async function check(options) {
  const root = options.mirror ? path.join(brainRoot, MIRROR_DIR) : await requireShare(options);
  const problems = headerProblems(root);
  return { ok: problems.length === 0, root, problems };
}

async function status(options) {
  const settings = readSettings();
  const pending = isDir(outboxDir()) ? fs.readdirSync(outboxDir()).filter((name) => name.endsWith('.md')).length : 0;
  let mirrorState = null;
  try {
    mirrorState = JSON.parse(fs.readFileSync(path.join(brainRoot, MIRROR_DIR, MIRROR_STATE), 'utf8'));
  } catch {
    mirrorState = null;
  }
  return {
    ok: true,
    share: settings.share || null,
    author: settings.author || null,
    reachable: settings.share ? await reachable(settings.share, options.timeout) : null,
    mirror_files: mirrorState ? mirrorState.files : 0,
    mirror_updated: mirrorState ? mirrorState.pulled_at : null,
    last_pull: settings.last_pull || null,
    last_pull_ok: settings.last_pull_ok ?? null,
    last_error: settings.last_error || null,
    waiting_on_this_machine: pending,
    task_present: isWindows ? windowsTaskExists(settings.task_name || options.taskName) : null,
  };
}

function config(options) {
  const settings = readSettings();
  if (options.share) settings.share = path.resolve(options.share);
  if (options.author !== undefined) {
    if (!options.author.trim()) throw new SocleError('le nom est vide');
    settings.author = options.author.trim();
  }
  if (!options.share && options.author === undefined) throw new SocleError('passe --share <dossier du socle> et/ou --author "Prénom Nom"');
  writeSettings(settings);
  return { ok: true, share: settings.share || null, author: settings.author || null, settings_file: settingsPath() };
}

function taskXml(options, logonUser) {
  return windowsTaskXml({
    description: "Mise à jour de la copie locale du socle de l'entreprise, créée par brain-kit.",
    nodePath: process.execPath,
    script: scriptPath,
    args: ['pull'],
    workingDir: brainRoot,
    daily: options.time,
    startDate: today(),
    logonUser,
  });
}

function schedule(options) {
  share();
  const logonUser = isWindows ? currentWindowsUser() : 'DOMAINE\\utilisateur';
  const xml = taskXml(options, logonUser);
  const plan = { task_name: options.taskName, time: options.time, at_logon: Boolean(logonUser), automatic: isWindows, windows_task_xml: xml };
  if (options.dryRun) return { ok: true, dry_run: true, ...plan };
  if (!isWindows) return { ok: true, scheduled: false, ...plan, message: "planification automatique : Windows seulement pour l'instant. Lance « socle.mjs pull » à la main." };
  let created = createWindowsTask(options.taskName, xml);
  let atLogon = Boolean(logonUser);
  if (!created.ok && logonUser) {
    // Some company policies refuse logon triggers to standard users: the daily run with catch-up still covers the need.
    created = createWindowsTask(options.taskName, taskXml(options, null));
    atLogon = false;
  }
  if (!created.ok) throw new SocleError(`la tâche planifiée n'a pas pu être créée : ${created.stderr || created.stdout}`);
  writeSettings({ ...readSettings(), task_name: options.taskName });
  return { ok: true, scheduled: true, ...plan, at_logon: atLogon };
}

function unschedule(options) {
  const taskName = readSettings().task_name || options.taskName;
  if (!isWindows) return { ok: true, task_removed: false, task_name: taskName };
  const deleted = deleteWindowsTask(taskName);
  if (!deleted.ok) throw new SocleError(`la tâche planifiée n'a pas pu être supprimée : ${deleted.stderr}`);
  return { ok: true, task_removed: deleted.removed, task_name: taskName };
}

function human(command, result) {
  switch (command) {
    case 'config':
      return [`Socle : ${result.share || 'non réglé'}`, `Ton nom : ${result.author || 'non noté'}`];
    case 'pull':
      return [
        `Copie du socle à jour dans ${result.mirror} : ${result.files} fichier(s)`,
        `Ajoutés : ${result.added.length}, modifiés : ${result.updated.length}, retirés : ${result.removed.length}`,
        result.outside ? `${result.outside} fichier(s) non textuels restent sur le partage (voir socle/${OUTSIDE_COPY_NOTE})` : '',
        result.proposals_sent.length ? `Propositions envoyées : ${result.proposals_sent.join(', ')}` : '',
      ].filter(Boolean);
    case 'push':
      return [result.proposals_sent.length ? `Propositions envoyées : ${result.proposals_sent.join(', ')}` : 'Aucune proposition en attente.'];
    case 'propose':
      if (result.dry_run) return ['Rien n\'est envoyé (--dry-run). Proposition préparée :', '', result.text];
      return [result.sent ? `Proposition envoyée : ${result.file}` : `Proposition gardée sur le poste : ${result.file}`, result.message || ''].filter(Boolean);
    case 'list':
      return [
        result.reachable ? `Propositions en attente sur le socle : ${result.proposals.length}` : 'Socle injoignable.',
        ...(result.proposals || []).map((item) => `- ${item.file} : ${item.document}, par ${item.auteur}${item.valide_par ? `, validée par ${item.valide_par}` : ''}`),
        result.waiting_on_this_machine.length ? `En attente sur ce poste : ${result.waiting_on_this_machine.join(', ')}` : '',
      ].filter(Boolean);
    case 'validate':
      return [result.dry_run ? `Validation possible par ${result.valide_par} (--dry-run, rien n'est écrit).` : `Proposition ${result.proposal} validée par ${result.valide_par}.`];
    case 'apply':
      return [
        result.dry_run ? 'Rien n\'est écrit (--dry-run). Ce qui serait fait :' : 'Proposition appliquée :',
        `- document : ${result.document}${result.created ? ' (nouveau)' : ''}`,
        result.history ? `- ancienne version gardée : ${result.history}` : '',
        `- journal : ${result.changelog}`,
        `- proposition rangée : ${result.proposal_moved_to}`,
      ].filter(Boolean);
    case 'reject':
      return [`Proposition rangée parmi les refusées : ${result.proposal_moved_to}`];
    case 'check':
      return result.ok
        ? [`Tous les documents de ${result.root} ont un en-tête complet.`]
        : [`En-têtes à compléter dans ${result.root} :`, ...result.problems.map((item) => `- ${item.file} : ${[...item.missing, ...(item.statut ? [`statut « ${item.statut} »`] : [])].join(', ')}`)];
    case 'status':
      return [
        `Socle : ${result.share || 'non réglé'}${result.share ? (result.reachable ? ' (joignable)' : ' (injoignable)') : ''}`,
        `Ton nom : ${result.author || 'non noté'}`,
        `Copie locale : ${result.mirror_files} fichier(s)${result.mirror_updated ? `, mise à jour le ${result.mirror_updated}` : ''}`,
        result.last_pull ? `Dernière mise à jour : ${result.last_pull}, ${result.last_pull_ok ? 'réussie' : `en échec : ${result.last_error}`}` : '',
        `Propositions en attente sur ce poste : ${result.waiting_on_this_machine}`,
        result.task_present === null ? 'Tâche planifiée : Windows seulement' : `Tâche planifiée : ${result.task_present ? 'présente' : 'absente'}`,
      ].filter(Boolean);
    case 'schedule':
      if (result.dry_run) return ['Rien n\'est écrit (--dry-run).', result.automatic ? `Tâche planifiée Windows ${result.task_name} : à l'ouverture de session et chaque jour à ${result.time}, sans fenêtre.` : 'Pas de tâche automatique sur ce système.'];
      if (!result.scheduled) return [result.message];
      return [`Tâche planifiée créée : ${result.task_name}, chaque jour à ${result.time}${result.at_logon ? " et à l'ouverture de session" : " (l'ouverture de session a été refusée par le poste)"}.`];
    case 'unschedule':
      return [result.task_removed ? `Tâche planifiée supprimée : ${result.task_name}.` : 'Aucune tâche planifiée à supprimer.'];
    default:
      return [];
  }
}

const HELP = [
  'Usage : node system/scripts/socle.mjs <commande> [options]',
  '  config --share <dossier> --author "Prénom Nom"   règle le socle et ton nom',
  "  pull                                    met à jour la copie en lecture seule dans socle/, envoie les propositions en attente",
  '  propose --doc <chemin.md> --subject "<sujet>" --body <fichier> [--dry-run]   propose une modification',
  '  push                                    envoie les propositions restées sur le poste',
  '  list                                    liste les propositions en attente',
  '  validate --proposal <fichier>           valide une proposition (personne autorisée)',
  '  apply --proposal <fichier> --content <fichier> [--dry-run]   applique une proposition (personne autorisée)',
  '  reject --proposal <fichier> --reason "<pourquoi>"            refuse une proposition',
  '  check [--mirror]                        vérifie les en-têtes des documents',
  '  status | schedule [--time 12:00] [--dry-run] | unschedule',
  'Option commune : --json',
  '',
];

async function main() {
  let options = { json: process.argv.includes('--json') };
  try {
    options = parseArgs(process.argv.slice(2));
    if (options.help) {
      return { code: 0, out: HELP.join('\n') };
    }
    const handlers = { config, pull, push, propose, list: listCommand, validate, apply, reject, check, status, schedule, unschedule };
    let result;
    try {
      result = await handlers[options.command](options);
    } catch (error) {
      if (options.command === 'pull') recordPull({ ok: false, error: error.message });
      throw error;
    }
    if (options.command === 'pull') recordPull(result);
    return { code: result.ok ? 0 : 1, out: options.json ? `${JSON.stringify(result, null, 2)}\n` : `${human(options.command, result).join('\n')}\n` };
  } catch (error) {
    const message = error instanceof SocleError ? error.message : `erreur inattendue : ${error.message}`;
    if (options.json) return { code: 1, out: `${JSON.stringify({ ok: false, error: message }, null, 2)}\n` };
    return { code: 1, out: '', err: `Erreur : ${message}\n` };
  }
}

function isEntryPoint() {
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(scriptPath);
  } catch {
    return false;
  }
}

// A share that never answers leaves a pending file system call: exit once the answer is written.
if (isEntryPoint()) {
  main().then(({ code, out, err }) => {
    if (err) process.stderr.write(err);
    process.stdout.write(out, () => process.exit(code));
  });
}
