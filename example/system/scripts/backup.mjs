#!/usr/bin/env node
// Standalone on purpose: the kit is removed after the install, so this file imports nothing from it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const brainRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const scriptPath = fileURLToPath(import.meta.url);
const isWindows = process.platform === 'win32';

const DEFAULT_KEEP = 7;
const DEFAULT_TIME = '17:00';
const DEFAULT_TASK_NAME = 'brain-kit-sauvegarde';
const BACKUPS_FOLDER = 'brain-kit-backups';
const BUNDLE_PREFIX = 'cerveau-';
const BUNDLE_PATTERN = /^cerveau-\d{4}-\d{2}-\d{2}-\d{4}\.bundle$/;
const TEMP_PATTERN = /^\.cerveau-\d{4}-\d{2}-\d{2}-\d{4}\.bundle\.tmp$/;
// Used only for the backup commit, only when no git identity is set, and never written to any git config.
const FALLBACK_IDENTITY = { name: 'Sauvegarde du cerveau', email: 'sauvegarde@second-brain.invalid' };

class BackupError extends Error {}

const COMMANDS = ['run', 'schedule', 'unschedule', 'status', 'restore'];

function parseArgs(argv) {
  const options = { command: null, to: null, from: null, keep: DEFAULT_KEEP, time: DEFAULT_TIME, taskName: DEFAULT_TASK_NAME, json: false, dryRun: false, help: false };
  const value = (i, name) => {
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) throw new BackupError(`il manque la valeur de ${name}`);
    return next;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') options.json = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--help') options.help = true;
    else if (arg === '--to') options.to = value(i++, arg);
    else if (arg === '--from') options.from = value(i++, arg);
    else if (arg === '--keep') options.keep = Number(value(i++, arg));
    else if (arg === '--time') options.time = value(i++, arg);
    else if (arg === '--task-name') options.taskName = value(i++, arg);
    else if (!arg.startsWith('--') && !options.command) options.command = arg;
    else throw new BackupError(`option inconnue : ${arg}`);
  }
  if (!options.help && !COMMANDS.includes(options.command)) {
    throw new BackupError(`commande attendue : ${COMMANDS.join(', ')}`);
  }
  if (!Number.isInteger(options.keep) || options.keep < 1 || options.keep > 365) {
    throw new BackupError('--keep attend un nombre entier entre 1 et 365');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(options.time)) throw new BackupError("--time attend une heure au format HH:MM, par exemple 17:00");
  if (!/^[\w-]+$/.test(options.taskName)) throw new BackupError('--task-name attend des lettres, des chiffres et des tirets');
  return options;
}

function homeDir() {
  return os.homedir();
}

function kitDataDir() {
  return path.join(homeDir(), '.brain-kit');
}

function settingsPath() {
  return path.join(kitDataDir(), 'backup.json');
}

function readSettings() {
  try {
    const settings = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    return settings && typeof settings === 'object' ? settings : null;
  } catch {
    return null;
  }
}

function writeSettings(settings) {
  fs.mkdirSync(kitDataDir(), { recursive: true });
  fs.writeFileSync(settingsPath(), `${JSON.stringify(settings, null, 2)}\n`);
}

function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

// Temp and profile folders hide behind aliases (/var -> /private/var, 8.3 names): resolve the part that exists.
function canonical(p) {
  let current = path.resolve(p);
  const missing = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(current), ...missing.reverse());
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return path.resolve(p);
      missing.push(path.basename(current));
      current = parent;
    }
  }
}

function isInside(child, parent) {
  const fold = (p) => (isWindows || process.platform === 'darwin' ? p.toLowerCase() : p);
  const rel = path.relative(fold(canonical(parent)), fold(canonical(child)));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

// A scheduled task may not see a Path edited minutes earlier (portable Git): schedule stores git's full path.
function findGit() {
  const saved = readSettings()?.git;
  if (saved) {
    try {
      if (fs.statSync(saved).isFile()) return saved;
    } catch {
      // Moved or removed since: fall back to the Path.
    }
  }
  const pathVar = process.env.PATH || process.env.Path || '';
  const extensions = isWindows ? (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean) : [''];
  for (const dir of pathVar.split(path.delimiter)) {
    if (!dir) continue;
    for (const ext of extensions) {
      const candidate = path.join(dir, `git${ext}`);
      try {
        if (fs.statSync(candidate).isFile()) return candidate;
      } catch {
        continue;
      }
    }
  }
  throw new BackupError('git est introuvable');
}

function git(args, { cwd = brainRoot, allowFail = false } = {}) {
  const result = spawnSync(findGit(), args, { cwd, encoding: 'utf8', windowsHide: true, timeout: 300000 });
  const out = { ok: !result.error && result.status === 0, stdout: (result.stdout || '').trim(), stderr: (result.stderr || '').trim() };
  if (!out.ok && !allowFail) throw new BackupError(`git ${args[0]} a échoué : ${out.stderr || (result.error && result.error.message) || `code ${result.status}`}`);
  return out;
}

function pad(value) {
  return String(value).padStart(2, '0');
}

function stamp(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

// OneDrive for work first, then personal OneDrive, as Windows declares them.
export function defaultDestination(env = process.env, home = homeDir()) {
  const roots = [env.OneDriveCommercial, env.OneDrive, env.OneDriveConsumer].filter(Boolean);
  if (!roots.length) {
    try {
      for (const name of fs.readdirSync(home)) if (/^OneDrive( - .+)?$/i.test(name)) roots.push(path.join(home, name));
    } catch {
      return null;
    }
  }
  const root = roots.find((dir) => isDir(dir));
  return root ? path.join(root, BACKUPS_FOLDER, path.basename(brainRoot)) : null;
}

function destination(options) {
  const dir = options.to || readSettings()?.dir || null;
  if (!dir) throw new BackupError('aucun dossier de sauvegarde : passe --to <dossier>');
  const resolved = path.resolve(dir);
  if (isInside(resolved, brainRoot)) throw new BackupError('le dossier de sauvegarde ne peut pas être dans le cerveau');
  return resolved;
}

function hasIdentity() {
  const name = git(['config', 'user.name'], { allowFail: true }).stdout;
  const email = git(['config', 'user.email'], { allowFail: true }).stdout;
  return Boolean(name && email);
}

// Notes not yet committed are not in a bundle, so the backup commits them first.
function commitPending(date) {
  if (!git(['status', '--porcelain']).stdout) return null;
  git(['add', '-A']);
  const identity = hasIdentity() ? [] : ['-c', `user.name=${FALLBACK_IDENTITY.name}`, '-c', `user.email=${FALLBACK_IDENTITY.email}`];
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  git([...identity, 'commit', '-m', `Sauvegarde du ${day}`]);
  return git(['rev-parse', '--short', 'HEAD']).stdout;
}

function listBundles(dir) {
  try {
    return fs.readdirSync(dir).filter((name) => BUNDLE_PATTERN.test(name)).sort();
  } catch {
    return [];
  }
}

function rotate(dir, keep) {
  for (const name of fs.readdirSync(dir).filter((item) => TEMP_PATTERN.test(item))) {
    fs.rmSync(path.join(dir, name), { force: true });
  }
  const bundles = listBundles(dir);
  const removed = bundles.slice(0, Math.max(0, bundles.length - keep));
  for (const name of removed) fs.rmSync(path.join(dir, name), { force: true });
  return removed;
}

function runBackup(options) {
  const date = new Date();
  const dir = destination(options);
  if (!fs.existsSync(path.join(brainRoot, '.git'))) throw new BackupError("le cerveau n'est pas un dépôt git");
  fs.mkdirSync(dir, { recursive: true });
  const committed = commitPending(date);
  if (!git(['rev-parse', '--verify', 'HEAD'], { allowFail: true }).ok) throw new BackupError('le cerveau n\'a encore aucun commit');

  const name = `${BUNDLE_PREFIX}${stamp(date)}.bundle`;
  const temp = path.join(dir, `.${name}.tmp`);
  const final = path.join(dir, name);
  // Written under a temporary name, then renamed: the drive never syncs a half-written file.
  git(['bundle', 'create', temp, '--all']);
  const verified = git(['bundle', 'verify', temp], { allowFail: true });
  if (!verified.ok) {
    fs.rmSync(temp, { force: true });
    throw new BackupError(`le fichier de sauvegarde est invalide : ${verified.stderr}`);
  }
  fs.rmSync(final, { force: true });
  fs.renameSync(temp, final);
  const removed = rotate(dir, options.keep);
  return { ok: true, file: final, dir, committed, removed, kept: listBundles(dir).length };
}

function recordRun(result) {
  const settings = readSettings() || { version: 1 };
  settings.last_run = new Date().toISOString();
  settings.last_ok = result.ok;
  settings.last_file = result.ok ? result.file : settings.last_file || null;
  settings.last_error = result.ok ? null : result.error;
  writeSettings(settings);
}

function xmlEscape(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// The task starts conhost in headless mode, which runs Node without opening any window.
// It needs no administrator right and no script host (VBScript is being retired from Windows).
export function windowsTaskXml({ nodePath, script, workingDir, time, startDate }) {
  const systemRoot = process.env.SystemRoot || 'C:\\Windows';
  const conhost = path.win32.join(systemRoot, 'System32', 'conhost.exe');
  const args = `--headless "${nodePath}" "${script}" run`;
  return [
    '<?xml version="1.0" encoding="UTF-16"?>',
    '<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">',
    '  <RegistrationInfo>',
    '    <Description>Sauvegarde quotidienne du second cerveau (git bundle), créée par brain-kit.</Description>',
    '  </RegistrationInfo>',
    '  <Triggers>',
    '    <CalendarTrigger>',
    `      <StartBoundary>${startDate}T${time}:00</StartBoundary>`,
    '      <Enabled>true</Enabled>',
    '      <ScheduleByDay>',
    '        <DaysInterval>1</DaysInterval>',
    '      </ScheduleByDay>',
    '    </CalendarTrigger>',
    '  </Triggers>',
    '  <Principals>',
    '    <Principal id="Author">',
    '      <LogonType>InteractiveToken</LogonType>',
    '      <RunLevel>LeastPrivilege</RunLevel>',
    '    </Principal>',
    '  </Principals>',
    '  <Settings>',
    '    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>',
    '    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>',
    '    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>',
    '    <StartWhenAvailable>true</StartWhenAvailable>',
    '    <RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable>',
    '    <IdleSettings>',
    '      <StopOnIdleEnd>false</StopOnIdleEnd>',
    '      <RestartOnIdle>false</RestartOnIdle>',
    '    </IdleSettings>',
    '    <AllowStartOnDemand>true</AllowStartOnDemand>',
    '    <Enabled>true</Enabled>',
    '    <Hidden>false</Hidden>',
    '    <ExecutionTimeLimit>PT30M</ExecutionTimeLimit>',
    '    <Priority>7</Priority>',
    '  </Settings>',
    '  <Actions Context="Author">',
    '    <Exec>',
    `      <Command>${xmlEscape(conhost)}</Command>`,
    `      <Arguments>${xmlEscape(args)}</Arguments>`,
    `      <WorkingDirectory>${xmlEscape(workingDir)}</WorkingDirectory>`,
    '    </Exec>',
    '  </Actions>',
    '</Task>',
    '',
  ].join('\r\n');
}

function schtasks(args) {
  const result = spawnSync('schtasks.exe', args, { encoding: 'utf8', windowsHide: true, timeout: 60000 });
  return { ok: !result.error && result.status === 0, stdout: (result.stdout || '').trim(), stderr: (result.stderr || '').trim() };
}

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function schedule(options) {
  const dir = destination({ ...options, to: options.to || readSettings()?.dir || defaultDestination() });
  const xml = windowsTaskXml({ nodePath: process.execPath, script: scriptPath, workingDir: brainRoot, time: options.time, startDate: today() });
  const plan = {
    dir,
    time: options.time,
    keep: options.keep,
    task_name: options.taskName,
    settings_file: settingsPath(),
    automatic: isWindows,
    windows_task_xml: xml,
  };
  if (options.dryRun) return { ok: true, dry_run: true, ...plan };

  fs.mkdirSync(dir, { recursive: true });
  const settings = { ...(readSettings() || {}), version: 1, dir, time: options.time, keep: options.keep, task_name: options.taskName, git: findGit() };
  if (!isWindows) {
    settings.scheduled = false;
    writeSettings(settings);
    return { ok: true, scheduled: false, ...plan, message: 'planification automatique : Windows seulement pour l\'instant. Lance « backup.mjs run » à la main.' };
  }
  const xmlFile = path.join(os.tmpdir(), `${options.taskName}-${process.pid}.xml`);
  // schtasks reads task files as UTF-16 with a byte order mark.
  fs.writeFileSync(xmlFile, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(xml, 'utf16le')]));
  try {
    const created = schtasks(['/Create', '/TN', options.taskName, '/XML', xmlFile, '/F']);
    if (!created.ok) throw new BackupError(`la tâche planifiée n'a pas pu être créée : ${created.stderr || created.stdout}`);
  } finally {
    fs.rmSync(xmlFile, { force: true });
  }
  settings.scheduled = true;
  writeSettings(settings);
  return { ok: true, scheduled: true, ...plan };
}

function unschedule(options) {
  const settings = readSettings();
  const taskName = settings?.task_name || options.taskName;
  let removed = false;
  if (isWindows) {
    const exists = schtasks(['/Query', '/TN', taskName]).ok;
    if (exists) {
      const deleted = schtasks(['/Delete', '/TN', taskName, '/F']);
      if (!deleted.ok) throw new BackupError(`la tâche planifiée n'a pas pu être supprimée : ${deleted.stderr || deleted.stdout}`);
      removed = true;
    }
  }
  if (settings) writeSettings({ ...settings, scheduled: false });
  return { ok: true, task_removed: removed, task_name: taskName, kept_files: settings?.dir || null };
}

function status(options) {
  const settings = readSettings();
  const dir = options.to || settings?.dir || null;
  const taskName = settings?.task_name || options.taskName;
  const task = isWindows ? schtasks(['/Query', '/TN', taskName]).ok : null;
  return {
    ok: true,
    configured: Boolean(settings?.dir),
    dir,
    suggested_dir: dir ? null : defaultDestination(),
    task_name: taskName,
    task_present: task,
    last_run: settings?.last_run || null,
    last_ok: settings?.last_ok ?? null,
    last_file: settings?.last_file || null,
    last_error: settings?.last_error || null,
    bundles: dir ? listBundles(dir) : [],
  };
}

function restore(options) {
  if (!options.from) throw new BackupError('il manque --from <fichier .bundle>');
  if (!options.to) throw new BackupError('il manque --to <dossier du cerveau restauré>');
  const from = path.resolve(options.from);
  const to = path.resolve(options.to);
  if (!fs.existsSync(from)) throw new BackupError(`fichier introuvable : ${from}`);
  if (fs.existsSync(to) && (!isDir(to) || fs.readdirSync(to).length)) throw new BackupError(`le dossier existe déjà et n'est pas vide : ${to}`);
  const parent = path.dirname(to);
  // "bundle verify" needs a repository; "list-heads" reads the file without one.
  if (!git(['bundle', 'list-heads', from], { cwd: parent, allowFail: true }).ok) throw new BackupError(`ce fichier n'est pas une sauvegarde lisible : ${from}`);
  git(['clone', from, to], { cwd: parent });
  // The clone points back to the backup file: the restored brain keeps no remote.
  git(['remote', 'remove', 'origin'], { cwd: to, allowFail: true });
  const head = git(['rev-parse', '--short', 'HEAD'], { cwd: to }).stdout;
  return {
    ok: true,
    brain_path: to,
    head,
    config_written: pointConfigAt(to),
    next_steps: [
      `node "${path.join(to, 'system', 'scripts', 'sync-skills.mjs')}"`,
      `node "${path.join(to, 'system', 'scripts', 'backup.mjs')}" schedule`,
    ],
  };
}

// Same contract as the kit: { version, brain_path }. Only written when it is missing or points to a brain that is gone.
function pointConfigAt(brain) {
  const file = path.join(kitDataDir(), 'config.json');
  try {
    const config = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (config && typeof config.brain_path === 'string' && isDir(config.brain_path)) return false;
  } catch {
    // Missing or unreadable: written below.
  }
  fs.mkdirSync(kitDataDir(), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ version: 1, brain_path: brain }, null, 2)}\n`);
  return true;
}

function human(command, result) {
  if (command === 'run') {
    return [
      `Sauvegarde écrite : ${result.file}`,
      result.committed ? `Notes en attente validées d'abord (commit ${result.committed}).` : 'Aucune note en attente.',
      `${result.kept} sauvegarde(s) gardée(s) dans ${result.dir}`,
    ];
  }
  if (command === 'schedule') {
    if (result.dry_run) {
      return [
        'Rien n\'est écrit (--dry-run). Ce qui serait fait :',
        `- dossier de sauvegarde : ${result.dir}`,
        `- chaque jour à ${result.time}, ${result.keep} fichiers gardés`,
        `- réglage écrit dans : ${result.settings_file}`,
        result.automatic ? `- tâche planifiée Windows : ${result.task_name}, lancée dès que possible si le poste était éteint, sans fenêtre` : '- pas de tâche automatique sur ce système : sauvegarde à la main',
      ];
    }
    return result.scheduled
      ? [`Tâche planifiée créée : ${result.task_name}, chaque jour à ${result.time}.`, `Dossier de sauvegarde : ${result.dir}`]
      : [result.message, `Dossier de sauvegarde noté : ${result.dir}`];
  }
  if (command === 'unschedule') {
    return [
      result.task_removed ? `Tâche planifiée supprimée : ${result.task_name}.` : 'Aucune tâche planifiée à supprimer.',
      result.kept_files ? `Les sauvegardes déjà faites restent dans : ${result.kept_files}` : '',
    ].filter(Boolean);
  }
  if (command === 'status') {
    return [
      result.configured ? `Dossier de sauvegarde : ${result.dir}` : `Sauvegarde non réglée.${result.suggested_dir ? ` Dossier proposé : ${result.suggested_dir}` : ''}`,
      result.task_present === null ? 'Tâche planifiée : Windows seulement' : `Tâche planifiée : ${result.task_present ? 'présente' : 'absente'}`,
      result.last_run ? `Dernière sauvegarde : ${result.last_run}, ${result.last_ok ? 'réussie' : `en échec : ${result.last_error}`}` : 'Aucune sauvegarde lancée pour l\'instant.',
      `${result.bundles.length} fichier(s) de sauvegarde${result.bundles.length ? `, le plus récent : ${result.bundles[result.bundles.length - 1]}` : ''}`,
    ];
  }
  return [
    `Cerveau restauré : ${result.brain_path} (commit ${result.head})`,
    result.config_written ? 'Le poste sait maintenant où est ce cerveau (.brain-kit/config.json).' : '',
    'Pour finir, depuis ce dossier :',
    ...result.next_steps.map((step) => `- ${step}`),
  ].filter(Boolean);
}

function main() {
  let options = { json: process.argv.includes('--json') };
  try {
    options = parseArgs(process.argv.slice(2));
    if (options.help) {
      process.stdout.write(
        [
          'Usage : node system/scripts/backup.mjs <commande> [options]',
          '  run [--to <dossier>] [--keep 7]          écrit une sauvegarde (git bundle) et garde les plus récentes',
          '  schedule [--to <dossier>] [--time 17:00] [--dry-run]   règle la sauvegarde quotidienne (tâche Windows)',
          '  unschedule                               supprime la tâche planifiée, garde les sauvegardes',
          '  status                                   dit où sont les sauvegardes et comment s\'est passée la dernière',
          '  restore --from <fichier.bundle> --to <dossier>         recrée le cerveau depuis une sauvegarde',
          'Option commune : --json',
          '',
        ].join('\n'),
      );
      return;
    }
    const handlers = { run: runBackup, schedule, unschedule, status, restore };
    let result;
    try {
      result = handlers[options.command](options);
    } catch (error) {
      // Nobody watches the 17h run: every failure is recorded, not only the expected ones.
      if (options.command === 'run') recordRun({ ok: false, error: error.message });
      throw error;
    }
    if (options.command === 'run') recordRun(result);
    process.stdout.write(options.json ? `${JSON.stringify(result, null, 2)}\n` : `${human(options.command, result).join('\n')}\n`);
  } catch (error) {
    const message = error instanceof BackupError ? error.message : `erreur inattendue : ${error.message}`;
    if (options.json) process.stdout.write(`${JSON.stringify({ ok: false, error: message }, null, 2)}\n`);
    else process.stderr.write(`Erreur : ${message}\n`);
    process.exitCode = 1;
  }
}

function isEntryPoint() {
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(scriptPath);
  } catch {
    return false;
  }
}

if (isEntryPoint()) main();
