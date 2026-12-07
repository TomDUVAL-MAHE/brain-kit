export function parseArgs(argv, { booleans = [], strings = [] } = {}) {
  const options = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      positionals.push(arg);
      continue;
    }
    const [rawKey, inlineValue] = arg.slice(2).split(/=(.*)/s);
    const key = rawKey.replace(/-/g, '_');
    if (booleans.includes(rawKey)) {
      options[key] = true;
    } else if (strings.includes(rawKey)) {
      const value = inlineValue !== undefined ? inlineValue : argv[(i += 1)];
      if (value === undefined) throw new UsageError(`l'option --${rawKey} attend une valeur`);
      options[key] = value;
    } else {
      throw new UsageError(`option inconnue : --${rawKey}`);
    }
  }
  return { options, positionals };
}

export class UsageError extends Error {}

export function fail(message, { json = false, code = 1, extra = {} } = {}) {
  if (json) {
    process.stdout.write(`${JSON.stringify({ ok: false, error: message, ...extra }, null, 2)}\n`);
  } else {
    process.stderr.write(`Erreur : ${message}\n`);
  }
  process.exitCode = code;
}

export function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

export function printLines(lines) {
  process.stdout.write(`${lines.join('\n')}\n`);
}

export const MARKS = { ok: '[ok]', warn: '[attention]', fail: '[bloquant]', info: '[info]' };
