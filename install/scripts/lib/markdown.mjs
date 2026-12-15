import fs from 'node:fs';
import path from 'node:path';

const SKIPPED_DIRS = new Set(['.git', '.claude', '.agents', '.github', '.obsidian', 'node_modules']);
// socle/ is a read-only copy of the company base: its notes follow the base's rules, not the brain's.
const SKIPPED_PATHS = new Set(['system/telemetry', 'socle']);
const LINK_TARGET_SKIPPED_PATHS = new Set(['system/telemetry']);

export function splitFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) return { hasFrontmatter: false, data: {}, keys: [], body: text };
  const data = {};
  const keys = [];
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!pair) continue;
    keys.push(pair[1]);
    data[pair[1]] = pair[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return { hasFrontmatter: true, data, keys, body: text.slice(match[0].length) };
}

export function stripCode(text) {
  return text
    .replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, '')
    .replace(/`[^`\n]*`/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

export function wikiLinkTargets(text) {
  const targets = [];
  for (const match of stripCode(text).matchAll(/\[\[([^\]\n]+)\]\]/g)) {
    const target = match[1].split('|')[0].split('#')[0].trim();
    if (target && !target.includes('{{')) targets.push(target);
  }
  return targets;
}

export function relativeLinkTargets(text) {
  const targets = [];
  for (const match of stripCode(text).matchAll(/(?<!!)\[[^\]\n]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = match[1].split('#')[0];
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.includes('{{')) continue;
    targets.push(decodeURI(target));
  }
  return targets;
}

export function walkFiles(root, { skipDirs = SKIPPED_DIRS, skipPaths = SKIPPED_PATHS } = {}) {
  const files = [];
  const visit = (dir, relDir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name) || skipPaths.has(rel)) continue;
        visit(path.join(dir, entry.name), rel);
      } else if (entry.isFile()) {
        files.push(rel);
      }
    }
  };
  visit(root, '');
  return files.sort();
}

export function brokenLinks(root) {
  const files = walkFiles(root);
  // A note may link to a document of socle/, so its files count as link targets.
  const targets = walkFiles(root, { skipPaths: LINK_TARGET_SKIPPED_PATHS });
  const all = new Set(targets);
  const byBasename = new Map();
  for (const rel of targets) {
    const base = path.posix.basename(rel);
    for (const key of [base, base.replace(/\.md$/, '')]) {
      if (!byBasename.has(key)) byBasename.set(key, []);
      byBasename.get(key).push(rel);
    }
  }
  const broken = [];
  for (const rel of files.filter((file) => file.endsWith('.md'))) {
    const text = fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8');
    for (const target of wikiLinkTargets(text)) {
      const found = target.includes('/')
        ? all.has(target) || all.has(`${target}.md`)
        : byBasename.has(target);
      if (!found) broken.push({ file: rel, link: `[[${target}]]` });
    }
    for (const target of relativeLinkTargets(text)) {
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(rel), target));
      const exists = fs.existsSync(path.join(root, ...resolved.split('/')));
      if (!exists) broken.push({ file: rel, link: target });
    }
  }
  return broken;
}

export function skillProblems(skillsDir) {
  const problems = [];
  if (!fs.existsSync(skillsDir)) return [{ skill: null, message: 'le dossier des skills est absent' }];
  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = path.join(skillsDir, entry.name, 'SKILL.md');
    if (!fs.existsSync(file)) {
      problems.push({ skill: entry.name, message: 'SKILL.md absent' });
      continue;
    }
    const { hasFrontmatter, keys, data } = splitFrontmatter(fs.readFileSync(file, 'utf8'));
    if (!hasFrontmatter) {
      problems.push({ skill: entry.name, message: "pas d'en-tête" });
      continue;
    }
    if (keys.slice().sort().join(',') !== 'description,name') {
      problems.push({ skill: entry.name, message: `clés attendues : name et description ; trouvées : ${keys.join(', ')}` });
    }
    if (data.name !== entry.name) {
      problems.push({ skill: entry.name, message: `name vaut "${data.name}" au lieu du nom du dossier` });
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entry.name)) {
      problems.push({ skill: entry.name, message: 'le nom doit être en minuscules, chiffres et tirets' });
    }
    if (!data.description) problems.push({ skill: entry.name, message: 'description vide' });
  }
  return problems;
}
