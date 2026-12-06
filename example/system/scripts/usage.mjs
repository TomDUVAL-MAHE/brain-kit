#!/usr/bin/env node
// Standalone on purpose: the kit is removed after the install, so this file imports nothing from it.
// It reads the session logs Claude Code keeps on this machine. That format is not a documented
// contract, so every field is read defensively and nothing is ever sent anywhere.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

function parseArgs(argv) {
  const options = { days: 7, json: false, logs: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') options.json = true;
    else if (arg === '--help') options.help = true;
    else if (arg === '--days') options.days = Number(argv[(i += 1)]);
    else if (arg.startsWith('--days=')) options.days = Number(arg.slice(7));
    else if (arg === '--logs') options.logs = argv[(i += 1)];
    else if (arg.startsWith('--logs=')) options.logs = arg.slice(7);
    else throw new Error(`option inconnue : ${arg}`);
  }
  if (!Number.isFinite(options.days) || options.days <= 0 || options.days > 366) {
    throw new Error('--days attend un nombre de jours entre 1 et 366');
  }
  return options;
}

function pluginIsActive(home) {
  try {
    const state = JSON.parse(fs.readFileSync(path.join(home, '.brain-kit', 'telemetry.json'), 'utf8'));
    return state && state.enabled === true;
  } catch {
    return false;
  }
}

function logsDir(home, override) {
  if (override) return path.resolve(override);
  const configDir = process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  return path.join(configDir, 'projects');
}

function recentLogFiles(root, since) {
  const files = [];
  let projects;
  try {
    projects = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const project of projects) {
    if (!project.isDirectory()) continue;
    const dir = path.join(root, project.name);
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.jsonl')) continue;
      const file = path.join(dir, entry.name);
      try {
        if (fs.statSync(file).mtimeMs >= since) files.push(file);
      } catch {
        continue;
      }
    }
  }
  return files;
}

function localDay(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function emptyTokens() {
  return { input: 0, output: 0, cache_read: 0, cache_creation: 0 };
}

function addTokens(target, usage) {
  target.input += Number(usage.input_tokens) || 0;
  target.output += Number(usage.output_tokens) || 0;
  target.cache_read += Number(usage.cache_read_input_tokens) || 0;
  target.cache_creation += Number(usage.cache_creation_input_tokens) || 0;
}

function isPrompt(entry) {
  if (entry.type !== 'user' || entry.isSidechain || entry.isMeta) return false;
  const content = entry.message && entry.message.content;
  if (typeof content === 'string') return content.trim().length > 0;
  return Array.isArray(content) && content.some((block) => block && block.type === 'text');
}

async function readLog(file, since, totals) {
  const lines = readline.createInterface({ input: fs.createReadStream(file, 'utf8'), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      totals.unreadable_lines += 1;
      continue;
    }
    if (!entry || typeof entry !== 'object' || !entry.timestamp) continue;
    const time = Date.parse(entry.timestamp);
    if (!Number.isFinite(time) || time < since) continue;
    const day = localDay(new Date(time));
    const dayTotals = (totals.by_day[day] ||= { sessions: new Set(), prompts: 0, tokens: emptyTokens() });
    const message = entry.message && typeof entry.message === 'object' ? entry.message : null;

    if (isPrompt(entry)) {
      totals.prompts += 1;
      dayTotals.prompts += 1;
      if (entry.sessionId) {
        totals.sessions.add(entry.sessionId);
        dayTotals.sessions.add(entry.sessionId);
      }
      if (entry.cwd) {
        const project = path.basename(String(entry.cwd).replace(/[\\/]+$/, '')) || 'inconnu';
        (totals.project_sessions[project] ||= new Set()).add(entry.sessionId || file);
      }
    }

    if (entry.type === 'assistant' && message) {
      // One reply is written on several lines that repeat the same usage block.
      const messageId = message.id || entry.uuid;
      if (message.usage && !totals.seen_messages.has(messageId)) {
        totals.seen_messages.add(messageId);
        totals.assistant_turns += 1;
        const model = message.model || 'inconnu';
        addTokens((totals.tokens_by_model[model] ||= emptyTokens()), message.usage);
        addTokens(totals.tokens, message.usage);
        addTokens(dayTotals.tokens, message.usage);
      }
      for (const block of Array.isArray(message.content) ? message.content : []) {
        if (!block || block.type !== 'tool_use' || totals.seen_tool_uses.has(block.id)) continue;
        totals.seen_tool_uses.set(block.id, block.name);
        const tool = (totals.tools[block.name] ||= { calls: 0, errors: 0 });
        tool.calls += 1;
        if (block.name === 'Skill' && block.input && typeof block.input.skill === 'string') {
          totals.skills[block.input.skill] = (totals.skills[block.input.skill] || 0) + 1;
        }
      }
    }

    if (entry.type === 'user' && message && Array.isArray(message.content)) {
      for (const block of message.content) {
        if (!block || block.type !== 'tool_result' || block.is_error !== true) continue;
        const name = totals.seen_tool_uses.get(block.tool_use_id) || 'inconnu';
        (totals.tools[name] ||= { calls: 0, errors: 0 }).errors += 1;
        totals.tool_errors += 1;
      }
    }
  }
}

function summarize(totals, options, root, fileCount) {
  const tools = Object.entries(totals.tools)
    .map(([name, value]) => ({ name, ...value }))
    .sort((a, b) => b.calls - a.calls || a.name.localeCompare(b.name));
  const connectors = {};
  for (const tool of tools) {
    const match = /^mcp__(.+?)__/.exec(tool.name);
    if (!match) continue;
    const connector = (connectors[match[1]] ||= { calls: 0, errors: 0 });
    connector.calls += tool.calls;
    connector.errors += tool.errors;
  }
  return {
    ok: true,
    delegated: false,
    source: 'claude-code',
    days: options.days,
    logs_found: fs.existsSync(root),
    files_read: fileCount,
    sessions: totals.sessions.size,
    prompts: totals.prompts,
    assistant_turns: totals.assistant_turns,
    tokens: totals.tokens,
    tokens_by_model: totals.tokens_by_model,
    tool_calls: tools.reduce((sum, tool) => sum + tool.calls, 0),
    tool_errors: totals.tool_errors,
    tools,
    connectors,
    skills: totals.skills,
    by_day: Object.fromEntries(
      Object.entries(totals.by_day)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, value]) => [day, { sessions: value.sessions.size, prompts: value.prompts, tokens: value.tokens }]),
    ),
    by_project: Object.fromEntries(
      Object.entries(totals.project_sessions)
        .map(([project, sessions]) => [project, sessions.size])
        .sort((a, b) => b[1] - a[1]),
    ),
    unreadable_lines: totals.unreadable_lines,
  };
}

function formatNumber(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function humanReport(report) {
  if (!report.logs_found) {
    return ["Aucun journal de session Claude Code trouvé sur ce poste : rien à relever pour l'instant."];
  }
  const lines = [`Mon usage sur ${report.days} jour(s), relevé sur ce poste (rien n'est envoyé)`, ''];
  lines.push(`Sessions : ${report.sessions}`);
  lines.push(`Demandes : ${report.prompts}`);
  lines.push(`Réponses de l'assistant : ${report.assistant_turns}`);
  lines.push(
    `Tokens : ${formatNumber(report.tokens.input)} en entrée, ${formatNumber(report.tokens.output)} en sortie, ` +
      `${formatNumber(report.tokens.cache_read)} relus du cache, ${formatNumber(report.tokens.cache_creation)} écrits dans le cache`,
  );
  for (const [model, tokens] of Object.entries(report.tokens_by_model)) {
    lines.push(`  ${model} : ${formatNumber(tokens.input + tokens.output)} en entrée et sortie`);
  }
  lines.push('', `Outils : ${report.tool_calls} appel(s), ${report.tool_errors} erreur(s)`);
  for (const tool of report.tools.slice(0, 10)) {
    lines.push(`  ${tool.name} : ${tool.calls}${tool.errors ? `, dont ${tool.errors} en erreur` : ''}`);
  }
  const skills = Object.entries(report.skills).sort((a, b) => b[1] - a[1]);
  lines.push('', `Skills lancés : ${skills.length ? skills.map(([name, count]) => `${name} (${count})`).join(', ') : 'aucun'}`);
  const projects = Object.entries(report.by_project).slice(0, 5);
  if (projects.length) lines.push(`Dossiers de travail : ${projects.map(([name, count]) => `${name} (${count})`).join(', ')}`);
  lines.push('', 'Par jour :');
  for (const [day, value] of Object.entries(report.by_day)) {
    lines.push(`  ${day} : ${value.sessions} session(s), ${value.prompts} demande(s)`);
  }
  lines.push('', 'Copilot et Codex ne sont pas relevés dans cette version.');
  return lines;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(
      [
        'Usage : node system/scripts/usage.mjs [--days <n>] [--json]',
        'Relève, à la demande, sessions, tokens, outils et erreurs dans les journaux de session du poste.',
        '',
      ].join('\n'),
    );
    return;
  }
  const home = os.homedir();
  if (pluginIsActive(home)) {
    const report = {
      ok: true,
      delegated: true,
      message: 'Le plugin de télémétrie est actif sur ce poste : passe par son skill my-usage. Ce script ne calcule rien.',
    };
    process.stdout.write(options.json ? `${JSON.stringify(report, null, 2)}\n` : `${report.message}\n`);
    return;
  }
  const since = Date.now() - options.days * 24 * 60 * 60 * 1000;
  const root = logsDir(home, options.logs);
  const files = recentLogFiles(root, since);
  const totals = {
    sessions: new Set(),
    prompts: 0,
    assistant_turns: 0,
    tokens: emptyTokens(),
    tokens_by_model: {},
    tools: {},
    tool_errors: 0,
    skills: {},
    by_day: {},
    project_sessions: {},
    seen_messages: new Set(),
    seen_tool_uses: new Map(),
    unreadable_lines: 0,
  };
  for (const file of files) await readLog(file, since, totals);
  const report = summarize(totals, options, root, files.length);
  process.stdout.write(options.json ? `${JSON.stringify(report, null, 2)}\n` : `${humanReport(report).join('\n')}\n`);
}

main().catch((error) => {
  process.stderr.write(`Erreur : ${error.message}\n`);
  process.exitCode = 1;
});
