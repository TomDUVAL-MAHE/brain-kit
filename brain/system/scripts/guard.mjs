#!/usr/bin/env node
// Standalone on purpose: the kit is removed after the install, so this file imports nothing from it.
// Claude Code PreToolUse hook. Silent when it lets an action through, never "allow": the usual
// permissions still decide. Its own errors let the action through: a safety net, not a lock.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const brainRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROFILES = ['off', 'minimal', 'standard'];
const SETTINGS_HINT = 'Pour régler le garde-fou : la valeur BRAIN_HOOKS (off, minimal, standard) dans .claude/settings.json du cerveau.';

// The default file systems of Windows and macOS ignore case.
const caseInsensitiveFs = process.platform === 'win32' || process.platform === 'darwin';

// Where a secret lives is not the secret: a variable, a secret manager, a path.
const REFERENCE = /^[$<{%]|\benv\b|environ|getenv|secrets?[-_ ]?manager|vault|keychain|keyring|bitwarden|1password|keepass|lastpass|dashlane|op:\/\/|gestionnaire/i;
const PATH_LIKE = /^(?:~|\.{1,2}|[A-Za-z]:)?[\\/]/;
const plausible = (value) => !REFERENCE.test(value) && !PATH_LIKE.test(value) && !/^(.)\1*$/.test(value);
const PLACEHOLDER = /^(?:pass(?:word|wd)?|pwd|mdp|mot-?de-?passe|secret|token)$/i;

const SECRETS = [
  { label: "une clé d'API (sk-...)", pattern: /\bsk-[A-Za-z0-9_-]{20,}/g },
  { label: 'un jeton GitHub', pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/g },
  { label: 'un jeton Slack (xox...)', pattern: /\bxox[abposr]-[A-Za-z0-9-]{10,}/g },
  { label: "une clé d'accès AWS", pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { label: 'un jeton JWT', pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
  { label: 'un jeton Bearer', pattern: /\bBearer\s+[A-Za-z0-9._~+/-]{20,}=*/g },
  { label: 'une clé privée', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  {
    label: 'un mot de passe',
    pattern: /(?:\b(?:password|passwd|pwd|mdp)|\bmot de passe)["']?\s*[:=]\s*["']?([^\s"'<>]{6,})/gi,
    // A word alone ("changé", "oublié") or a placeholder ($VAR, <...>, ******) is not a password.
    accept: (value) => plausible(value) && /[^\p{L}]/u.test(value),
  },
  {
    label: 'une clé ou un jeton',
    pattern:
      /(?<![A-Za-z0-9])(?:api[_-]?key|access[_-]?key|secret[_-]?key|client[_-]?secret|(?:access|auth|refresh|api)[_-]?token|token|secret)["']?\s*[:=]\s*["']?([A-Za-z0-9_\-+/=.]{16,})/gi,
    // A value that looks drawn at random: letters and digits, at least sixteen characters.
    accept: (value) => plausible(value) && /\p{L}/u.test(value) && /\d/.test(value),
  },
  {
    label: 'un mot de passe dans une adresse',
    pattern: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:([^\s/@]+)@/gi,
    accept: (value) => plausible(value) && !PLACEHOLDER.test(value),
  },
];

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

function isInside(child, parent) {
  const rel = path.relative(canonical(parent), canonical(child));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

// Only what the write adds counts: a secret already in the file is not reported again.
function findSecret(added, previous) {
  for (const { label, pattern, accept } of SECRETS) {
    for (const match of added.matchAll(pattern)) {
      if (accept && !accept(match[1])) continue;
      if (!previous.includes(match[0])) return label;
    }
  }
  return null;
}

function fileWrite(tool, input) {
  const target = input.file_path || input.notebook_path;
  if (typeof target !== 'string') return null;
  if (tool === 'Write') return { target, added: input.content };
  if (tool === 'Edit') return { target, added: input.new_string };
  if (tool === 'MultiEdit' && Array.isArray(input.edits)) {
    return { target, added: input.edits.map((edit) => edit.new_string).join('\n') };
  }
  if (tool === 'NotebookEdit') return { target, added: input.new_source };
  return null;
}

// Splits a shell command into simple commands, word by word, honouring quotes,
// so that a quoted "a; rm -rf b" inside a commit message stays one word.
// In a cmd or PowerShell line (windows), a backslash is a path separator, never an escape.
// A command that reads the output of the previous one through a single | is marked piped.
function commands(line, windows = false) {
  const result = [{ words: [], piped: false }];
  let word = null;
  let quote = null;
  const push = () => {
    if (word !== null) result[result.length - 1].words.push(word);
    word = null;
  };
  const next = (piped) => {
    push();
    const last = result[result.length - 1];
    if (last.words.length) result.push({ words: [], piped });
    else last.piped = piped;
  };
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = null;
      // As in bash: inside double quotes a backslash escapes only these, so C:\Users stays whole.
      else if (!windows && c === '\\' && quote === '"' && '"\\$`'.includes(line[i + 1] ?? '')) word += line[(i += 1)];
      else word += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      word = word ?? '';
    } else if (!windows && c === '\\' && i + 1 < line.length) {
      word = (word ?? '') + line[(i += 1)];
    } else if (c === '|') {
      const double = line[i + 1] === '|';
      if (double) i += 1;
      next(!double);
    } else if (';&\n()'.includes(c)) {
      next(false);
    } else if (/\s/.test(c)) {
      push();
    } else {
      word = (word ?? '') + c;
    }
  }
  push();
  return result.filter((command) => command.words.length);
}

// The home folder as the shells see it: HOME, then USERPROFILE (Windows), then the system.
const homeDir = () => process.env.HOME || process.env.USERPROFILE || os.homedir();

function envValue(name, windows) {
  if (name.toUpperCase() === 'HOME') return homeDir();
  if (process.env[name] !== undefined || !windows) return process.env[name];
  // PowerShell and cmd ignore the case of a variable name.
  return Object.entries(process.env).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
}

const VARIABLE = /\$\{env:(\w+)\}|\$env:(\w+)|\$\{(\w+)\}|\$(\w+)|%(\w+)%/gi;

// A path the guard cannot know before the shell runs: an unknown variable, a command substitution.
function resolveWord(word, cwd, windows) {
  let unresolved = false;
  let value = word.replace(/^~(?=$|[\\/])/, homeDir());
  value = value.replace(VARIABLE, (all, ...names) => {
    const found = envValue(names.slice(0, 5).find(Boolean), windows);
    if (found === undefined) unresolved = true;
    return found ?? all;
  });
  if (/[$`]/.test(value)) unresolved = true;
  if (windows && process.platform !== 'win32') value = value.replace(/\\/g, '/');
  // Git Bash writes C:\Users as /c/Users.
  if (process.platform === 'win32') value = value.replace(/^\/([a-zA-Z])(?=$|\/)/, (all, drive) => `${drive.toUpperCase()}:\\`);
  const glob = value.search(/[*?[]/);
  if (glob !== -1) value = value.slice(0, Math.max(value.lastIndexOf('/', glob), value.lastIndexOf('\\', glob)) + 1) || '.';
  return { path: path.resolve(cwd, value), unresolved };
}

const PREFIXES = new Set(['sudo', 'command', 'exec', 'env', 'nohup', 'time', 'if', 'then', 'else', 'elif', 'do', 'while', 'until', '!']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash']);
// cmd commands and PowerShell aliases of Remove-Item; rm is one too in a PowerShell line.
const WINDOWS_DELETE = new Set(['rd', 'rmdir', 'remove-item', 'ri', 'del', 'erase']);
const WINDOWS_CD = new Set(['cd', 'chdir', 'set-location', 'sl', 'pushd', 'push-location']);
const XARGS_VALUE = new Set(['-I', '-n', '-P', '-L', '-d', '-E', '-s', '-a']);

// A target the guard cannot resolve counts when the command runs inside the brain: better ask for nothing.
const touchesBrain = (targets, cwd, windows) =>
  targets.some((arg) => {
    const { path: p, unresolved } = resolveWord(arg, cwd, windows);
    return (unresolved && isInside(cwd, brainRoot)) || isInside(p, brainRoot) || isInside(brainRoot, p);
  });

// PowerShell accepts any prefix of a parameter name: -r, -rec, -Recurse, -Recurse:$true.
const isRecurse = (arg) => {
  const match = /^-([a-z]+)(?::\$?true)?$/i.exec(arg);
  return Boolean(match) && 'recurse'.startsWith(match[1].toLowerCase());
};

// The command handed to cmd /c or powershell -Command: one quoted word, or the words that follow.
const innerLine = (rest) => (rest.length === 1 ? rest[0] : rest.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)).join(' '));

// What a recursive delete removes, with the name shown to the person; null when the command is not one.
function recursiveDelete(name, args, windows) {
  const shell = name.toLowerCase().replace(/\.exe$/, '');
  if (name === 'rm' && !windows) {
    const end = args.indexOf('--');
    const options = end === -1 ? args.filter((arg) => arg.startsWith('-')) : args.slice(0, end);
    const targets = end === -1 ? args.filter((arg) => !arg.startsWith('-')) : args.slice(end + 1);
    const recursive = options.some((arg) => arg === '--recursive' || /^-[^-]*[rR]/.test(arg));
    return recursive ? { targets, label: 'rm -r' } : null;
  }
  if (WINDOWS_DELETE.has(shell) || (windows && shell === 'rm')) {
    const slash = args.some((arg) => /^\/s$/i.test(arg));
    // In a Windows line rm may still be Git's rm.exe or the one of pwsh on macOS and Linux: -rf counts, -Force does not.
    const unix = shell === 'rm' && args.some((arg) => arg === '--recursive' || /^-[rRfivdI]*[rR][rRfivdI]*$/.test(arg));
    if (!slash && !unix && !args.some(isRecurse)) return null;
    const targets = args.filter((arg) => !/^\/[a-z]$/i.test(arg) && !arg.startsWith('-'));
    return { targets, label: slash ? `${shell} /s` : `${shell === 'remove-item' ? 'Remove-Item' : shell} -Recurse` };
  }
  if (name === 'find' && args.includes('-delete')) {
    const first = args.findIndex((arg) => /^[-(!]/.test(arg));
    return { targets: args.slice(0, first), label: 'find -delete' };
  }
  return null;
}

function riskyCommand(line, start, windows = false) {
  let cwd = start;
  let upstream = [];
  for (const { words, piped } of commands(line, windows)) {
    if (!piped) upstream = [];
    const risk = riskyWords(words, cwd, windows, piped ? upstream : null);
    if (risk && typeof risk === 'object') cwd = risk.cwd;
    else if (risk) return risk;
    // What flows down a pipeline is unknown: the paths named upstream stand for it.
    upstream = upstream.concat(words.slice(1).filter((arg) => !arg.startsWith('-')));
  }
  return null;
}

// Returns the reason to ask, { cwd } after a change of folder, or null.
function riskyWords(words, cwd, windows, input) {
  let i = 0;
  while (i < words.length && (PREFIXES.has(words[i]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i]))) i += 1;
  const name = (words[i] || '').split(/[\\/]/).pop();
  const args = words.slice(i + 1);
  // cmd and PowerShell ignore case.
  const shell = name.toLowerCase().replace(/\.exe$/, '');
  if (windows ? WINDOWS_CD.has(shell) : name === 'cd' || name === 'pushd') {
    const dest = args.find((arg) => !arg.startsWith('-') && !(windows && /^\/d$/i.test(arg)));
    return { cwd: dest ? resolveWord(dest, cwd, windows).path : homeDir() };
  }
  const removal = recursiveDelete(name, args, windows);
  if (removal) {
    const targets = input ? removal.targets.concat(input) : removal.targets;
    if (touchesBrain(targets.length ? targets : ['.'], cwd, windows)) {
      return `cette commande supprime tout un dossier dans ton cerveau (${removal.label})`;
    }
    return null;
  }
  if (name === 'xargs') {
    let j = 0;
    while (j < args.length && args[j].startsWith('-')) j += XARGS_VALUE.has(args[j]) ? 2 : 1;
    const risk = riskyWords(args.slice(j), cwd, false, input ?? []);
    return typeof risk === 'string' ? risk : null;
  }
  if (SHELLS.has(shell)) {
    const k = args.findIndex((arg) => /^-[a-z]*c[a-z]*$/i.test(arg));
    return k === -1 || args[k + 1] === undefined ? null : riskyCommand(args[k + 1], cwd, false);
  }
  if (shell === 'cmd') {
    const k = args.findIndex((arg) => /^\/+[ck]$/i.test(arg));
    return k === -1 ? null : riskyCommand(innerLine(args.slice(k + 1)), cwd, true);
  }
  if (shell === 'powershell' || shell === 'pwsh') {
    const k = args.findIndex((arg) => /^-(c|command)$/i.test(arg));
    return k === -1 ? null : riskyCommand(innerLine(args.slice(k + 1)), cwd, true);
  }
  if (name === 'git') {
    let repo = cwd;
    let j = 0;
    while (j < args.length && args[j].startsWith('-')) {
      if (args[j] === '-C' && args[j + 1]) repo = resolveWord(args[j + 1], repo, windows).path;
      j += ['-C', '-c'].includes(args[j]) ? 2 : 1;
    }
    if (args[j] !== 'push') return null;
    const rest = args.slice(j + 1);
    // --force, -f, +ref rewrite the remote history; --mirror, --delete, -d, :ref can delete remote branches.
    const rewrite = rest.some(
      (arg) =>
        /^--(force(-with-lease|-if-includes)?|mirror|delete)(=|$)/.test(arg) || /^-[a-zA-Z]*[fd]/.test(arg) || /^[+:]/.test(arg),
    );
    if (rewrite && isInside(repo, brainRoot)) {
      return "cette commande réécrit ou supprime l'historique distant de ton cerveau (git push --force, --mirror ou --delete)";
    }
  }
  return null;
}

function decide(input, profile) {
  const tool = input.tool_name;
  const toolInput = input.tool_input || {};
  const cwd = typeof input.cwd === 'string' ? input.cwd : process.cwd();
  if (tool === 'Bash' || tool === 'PowerShell') {
    if (profile !== 'standard' || typeof toolInput.command !== 'string') return null;
    const risk = riskyCommand(toolInput.command, cwd, tool === 'PowerShell');
    return risk ? { decision: 'ask', reason: `Garde-fou du cerveau : ${risk}. Confirme si c'est voulu.` } : null;
  }
  const write = fileWrite(tool, toolInput);
  if (!write) return null;
  const file = path.resolve(cwd, write.target);
  if (!isInside(file, brainRoot)) return null;
  const shown = path.relative(brainRoot, file);
  const rel = shown && !shown.startsWith('..') ? shown : path.basename(file);
  const secret = typeof write.added === 'string' ? findSecret(write.added, readText(file)) : null;
  if (secret) {
    return {
      decision: 'deny',
      reason:
        `Garde-fou du cerveau : le texte ajouté à ${rel} contient ce qui ressemble à ${secret}. ` +
        "Un secret ne s'écrit jamais dans le cerveau : il reste dans un gestionnaire de mots de passe. " +
        `Si c'est une fausse alerte, écris la note sans la valeur. ${SETTINGS_HINT}`,
    };
  }
  if (profile !== 'standard') return null;
  const protectedFiles = {
    'AGENTS.md': 'AGENTS.md, les règles de ton assistant',
    [path.join('.claude', 'settings.json')]: ".claude/settings.json, les réglages de l'outil pour ce cerveau",
  };
  for (const [name, label] of Object.entries(protectedFiles)) {
    if (canonical(file) === canonical(path.join(brainRoot, name))) {
      return { decision: 'ask', reason: `Garde-fou du cerveau : cette modification touche ${label}. Confirme si c'est voulu.` };
    }
  }
  return null;
}

function main() {
  if (process.argv.includes('--help')) {
    process.stdout.write(
      [
        'Usage : branché par Claude Code avant chaque outil (hook PreToolUse), il lit la demande sur son entrée.',
        "Profils, par la variable BRAIN_HOOKS (dans .claude/settings.json du cerveau, clé env) :",
        '  off       ne fait rien',
        "  minimal   refuse d'écrire un secret dans le cerveau (par défaut)",
        '  standard  minimal, et demande confirmation avant de modifier AGENTS.md ou .claude/settings.json,',
        '            avant une suppression récursive dans le cerveau (rm -r, rmdir /s, Remove-Item -Recurse et ses alias,',
        '            find -delete, xargs rm -r, aussi dans bash -c, cmd /c et powershell -Command)',
        '            et avant git push --force, --mirror ou --delete du cerveau',
        '',
      ].join('\n'),
    );
    return;
  }
  const wanted = (process.env.BRAIN_HOOKS || 'minimal').trim().toLowerCase();
  const profile = PROFILES.includes(wanted) ? wanted : 'minimal';
  if (profile === 'off') return;
  let input;
  try {
    input = JSON.parse(fs.readFileSync(0, 'utf8'));
  } catch {
    return;
  }
  const result = input && typeof input === 'object' ? decide(input, profile) : null;
  if (!result) return;
  process.stdout.write(
    `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: result.decision,
        permissionDecisionReason: result.reason,
      },
    })}\n`,
  );
}

try {
  main();
} catch {
  // Let the action through: the usual permissions still apply.
}
