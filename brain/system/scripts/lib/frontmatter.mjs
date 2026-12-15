// A small reader and writer for the YAML header of a note: scalars, inline lists [a, b] and block lists.
// Enough for the headers the brain and the company base use; any other YAML is kept as written.
const HEADER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

function unquote(value) {
  const trimmed = value.trim();
  const match = /^(["'])(.*)\1$/.exec(trimmed);
  return match ? match[2] : trimmed;
}

function parseValue(raw) {
  const value = raw.trim();
  if (value.startsWith('[') && value.endsWith(']')) {
    return value
      .slice(1, -1)
      .split(',')
      .map(unquote)
      .filter(Boolean);
  }
  return unquote(value);
}

export function readHeader(text) {
  const match = HEADER.exec(text);
  if (!match) return { hasHeader: false, data: {}, body: text };
  const data = {};
  let listKey = null;
  for (const line of match[1].split(/\r?\n/)) {
    const item = /^\s+-\s*(.*)$/.exec(line);
    if (listKey && /^\s+\S/.test(line)) {
      // A nested map or a multi-line value: not read here, and kept untouched by setHeaderFields.
      if (!item || data[listKey] === null) data[listKey] = null;
      else data[listKey].push(unquote(item[1]));
      continue;
    }
    const pair = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!pair) continue;
    listKey = pair[2].trim() === '' ? pair[1] : null;
    data[pair[1]] = listKey ? [] : parseValue(pair[2]);
  }
  return { hasHeader: true, data, body: text.slice(match[0].length) };
}

function formatValue(value) {
  if (Array.isArray(value)) return `[${value.map((item) => formatScalar(item)).join(', ')}]`;
  return formatScalar(value);
}

function formatScalar(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /^[\s[\]{}&*!|>'"%@`#,]|:\s|\s#|,/.test(text) ? `"${text.replace(/"/g, '\\"')}"` : text;
}

// Replaces the given keys where they are, adds the missing ones at the end, removes those set to undefined,
// and keeps every other line as written.
export function setHeaderFields(text, fields) {
  const match = HEADER.exec(text);
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = match ? match[1].split(/\r?\n/) : [];
  const done = new Set();
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const pair = /^([A-Za-z_][\w-]*):/.exec(lines[i]);
    if (pair && Object.hasOwn(fields, pair[1])) {
      if (fields[pair[1]] !== undefined) out.push(`${pair[1]}: ${formatValue(fields[pair[1]])}`);
      done.add(pair[1]);
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) i += 1;
      continue;
    }
    out.push(lines[i]);
  }
  for (const [key, value] of Object.entries(fields)) if (!done.has(key) && value !== undefined) out.push(`${key}: ${formatValue(value)}`);
  const body = match ? text.slice(match[0].length) : text;
  return `---${newline}${out.join(newline)}${newline}---${newline}${body}`;
}
