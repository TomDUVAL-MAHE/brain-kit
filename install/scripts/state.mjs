#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, UsageError, fail, printJson, printLines } from './lib/cli.mjs';
import { homeDir, isDir, isFile } from './lib/platform.mjs';
import { kitRoot, readConfig } from './lib/brain.mjs';
import { STEPS, STATUSES, SETTLED, NEEDS_REASON, STATUS_LABELS } from './lib/steps.mjs';

const KIT_STATE_FILE = '.install-state.json';
const BRAIN_STATE = ['system', 'install-state.json'];
const BRAIN_STATE_VIEW = ['system', 'install-state.md'];
const BRAIN_REPORT = ['system', 'install-report.md'];

class StateError extends Error {}

function kitStatePath(kit) {
  return path.join(kit, KIT_STATE_FILE);
}

function brainStatePath(brain) {
  return path.join(brain, ...BRAIN_STATE);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

// The state starts in the kit folder, then lives in the brain: the kit is removed at the end.
function locate(kit, home) {
  const kitState = readJson(kitStatePath(kit));
  if (kitState && !kitState.moved) return { file: kitStatePath(kit), state: kitState, where: 'kit' };
  const brain = readConfig(home)?.brain_path;
  if (brain && isFile(brainStatePath(brain))) {
    return { file: brainStatePath(brain), state: readJson(brainStatePath(brain)), where: 'brain', brain };
  }
  if (kitState && kitState.moved) {
    throw new StateError("l'état a déménagé dans le cerveau, mais le cerveau est introuvable : vérifie le fichier de configuration du poste");
  }
  return null;
}

function freshState() {
  return {
    version: 1,
    started: new Date().toISOString(),
    choices: {},
    steps: STEPS.map((step) => ({ id: step.id, key: step.key, status: 'todo', note: '', updated: null })),
  };
}

function renderView(state) {
  const lines = [
    '---',
    'type: system',
    `created: ${state.started.slice(0, 10)}`,
    `updated: ${new Date().toISOString().slice(0, 10)}`,
    '---',
    '',
    "# État de l'installation",
    '',
    "Cette note est générée à partir de `install-state.json`. Ne la modifie pas à la main.",
    '',
    '| # | Étape | État | Note |',
    '|---|---|---|---|',
  ];
  for (const step of state.steps) {
    const title = STEPS.find((item) => item.id === step.id).title;
    lines.push(`| ${step.id} | ${title} | ${STATUS_LABELS[step.status]} | ${(step.note || '').replace(/\|/g, '/')} |`);
  }
  const choices = Object.entries(state.choices);
  if (choices.length) {
    lines.push('', '## Choix notés', '');
    for (const [key, value] of choices) lines.push(`- ${key} : ${value}`);
  }
  lines.push('', 'Retour : [[system]]', '');
  return lines.join('\n');
}

function renderReport(state) {
  const today = new Date().toISOString().slice(0, 10);
  const lines = [
    '---',
    'type: system',
    `created: ${today}`,
    `updated: ${today}`,
    '---',
    '',
    "# Compte rendu de l'installation",
    '',
    `Installation commencée le ${state.started.slice(0, 10)}, compte rendu écrit le ${today}.`,
    '',
    '## Étapes',
    '',
    '| # | Étape | État | Note |',
    '|---|---|---|---|',
  ];
  for (const step of state.steps) {
    const title = STEPS.find((item) => item.id === step.id).title;
    lines.push(`| ${step.id} | ${title} | ${STATUS_LABELS[step.status]} | ${(step.note || '').replace(/\|/g, '/')} |`);
  }
  const open = state.steps.filter((step) => step.status !== 'ok');
  lines.push('', '## À reprendre', '');
  if (open.length) {
    for (const step of open) {
      const title = STEPS.find((item) => item.id === step.id).title;
      lines.push(`- Étape ${step.id}, ${title} : ${STATUS_LABELS[step.status]}${step.note ? ` (${step.note})` : ''}`);
    }
  } else {
    lines.push('Rien : toutes les étapes sont validées.');
  }
  const choices = Object.entries(state.choices);
  lines.push('', '## Choix notés', '');
  if (choices.length) for (const [key, value] of choices) lines.push(`- ${key} : ${value}`);
  else lines.push('Aucun.');
  lines.push(
    '',
    '## Au quotidien',
    '',
    '- Ouvre une session dans ce dossier et parle au concierge : il lit tes notes avant de répondre.',
    '- Pour un chantier qui dure, ouvre un cockpit avec le skill `cockpit`.',
    '- En fin de journée, lance `end-of-day` : il écrit la note du jour et fait un commit local.',
    '- Pour un besoin qui revient, crée un skill avec `new-skill`, ou un agent avec `new-agent`.',
    '- Les règles de ton assistant sont dans `AGENTS.md` : change-les quand tu veux.',
    '',
    'Retour : [[system]]',
    '',
  );
  return lines.join('\n');
}

function save(located) {
  fs.writeFileSync(located.file, `${JSON.stringify(located.state, null, 2)}\n`);
  if (located.where === 'brain') {
    fs.writeFileSync(path.join(located.brain, ...BRAIN_STATE_VIEW), renderView(located.state));
  }
}

function summary(located) {
  const { state } = located;
  const current = state.steps.find((step) => !SETTLED.includes(step.status)) || null;
  const pending = state.steps.filter((step) => step.status === 'blocked');
  return {
    ok: true,
    where: located.where,
    file: located.file,
    done: !current,
    current: current ? { ...current, title: STEPS.find((item) => item.id === current.id).title } : null,
    to_retry: pending.map((step) => ({ id: step.id, title: STEPS.find((item) => item.id === step.id).title, note: step.note })),
    choices: state.choices,
    steps: state.steps.map((step) => ({ ...step, title: STEPS.find((item) => item.id === step.id).title })),
  };
}

function humanSummary(result) {
  const lines = [`État de l'installation (${result.where === 'kit' ? 'dans le dossier du kit' : 'dans le cerveau'})`, ''];
  for (const step of result.steps) {
    lines.push(`${String(step.id).padStart(2, ' ')}. ${step.title} : ${STATUS_LABELS[step.status]}${step.note ? ` (${step.note})` : ''}`);
  }
  lines.push('');
  if (result.done) lines.push('Toutes les étapes sont réglées.');
  else lines.push(`Étape en cours : ${result.current.id} sur ${STEPS.length}, ${result.current.title}`);
  if (result.to_retry.length) {
    lines.push(`À reproposer : ${result.to_retry.map((step) => `${step.id} (${step.title})`).join(', ')}`);
  }
  return lines;
}

function setStep(located, idText, status, note) {
  const id = Number(idText);
  const step = located.state.steps.find((item) => item.id === id);
  if (!step) throw new UsageError(`étape inconnue : ${idText} (de 1 à ${STEPS.length})`);
  if (!STATUSES.includes(status) || status === 'todo') {
    throw new UsageError(`état inconnu : ${status} (attendu : in_progress, ok, blocked, not_for_role)`);
  }
  if (NEEDS_REASON.includes(status) && !note) {
    throw new StateError(`l'état "${status}" demande une raison : ajoute --note "..."`);
  }
  const unsettled = located.state.steps.find((item) => item.id < id && !SETTLED.includes(item.status));
  if (unsettled) {
    throw new StateError(
      `l'étape ${unsettled.id} n'est pas réglée : elle doit être ok, bloquée ou "pas pour mon métier" avant de passer à l'étape ${id}`,
    );
  }
  step.status = status;
  step.note = note || '';
  step.updated = new Date().toISOString();
}

function move(located, kit, brainArg, home) {
  if (located.where === 'brain') return located;
  const brain = brainArg ? path.resolve(brainArg) : readConfig(home)?.brain_path;
  if (!brain || !isDir(path.join(brain, 'system'))) {
    throw new StateError('cerveau introuvable : passe --brain <dossier> après la construction');
  }
  const moved = { file: brainStatePath(brain), state: located.state, where: 'brain', brain };
  save(moved);
  fs.writeFileSync(kitStatePath(kit), `${JSON.stringify({ version: 1, moved: true }, null, 2)}\n`);
  return moved;
}

function main() {
  let options = {};
  try {
    const parsed = parseArgs(process.argv.slice(2), {
      booleans: ['json', 'help'],
      strings: ['kit', 'brain', 'note'],
    });
    options = parsed.options;
    const [command = 'show', ...rest] = parsed.positionals;
    if (options.help) {
      return printLines([
        'Usage : node install/scripts/state.mjs <commande> [--json]',
        '  init                              crée l\'état si aucun n\'existe',
        '  show                              affiche les étapes et l\'étape en cours',
        '  set <n> <état> [--note "..."]     états : in_progress, ok, blocked, not_for_role',
        '  choice <clé> <valeur>             note un choix de la personne',
        '  move [--brain <dossier>]          déménage l\'état dans le cerveau',
        '  report                            écrit system/install-report.md dans le cerveau',
      ]);
    }
    const home = homeDir();
    const kit = path.resolve(options.kit || kitRoot);
    let located = locate(kit, home);

    if (command === 'init') {
      if (!located) {
        located = { file: kitStatePath(kit), state: freshState(), where: 'kit' };
        save(located);
      }
    } else if (!located) {
      throw new StateError("aucun état d'installation : lance d'abord la commande init");
    } else if (command === 'set') {
      setStep(located, rest[0], rest[1], options.note);
      save(located);
    } else if (command === 'choice') {
      if (!rest[0] || rest[1] === undefined) throw new UsageError('choice attend une clé et une valeur');
      if (path.isAbsolute(rest[1])) throw new StateError("un chemin absolu ne se note pas dans l'état : il est déjà dans la configuration du poste");
      located.state.choices[rest[0]] = rest[1];
      save(located);
    } else if (command === 'move') {
      located = move(located, kit, options.brain, home);
    } else if (command === 'report') {
      if (located.where !== 'brain') throw new StateError("le compte rendu s'écrit dans le cerveau : lance d'abord la commande move");
      fs.writeFileSync(path.join(located.brain, ...BRAIN_REPORT), renderReport(located.state));
    } else if (command !== 'show') {
      throw new UsageError(`commande inconnue : ${command}`);
    }

    const result = summary(located);
    if (options.json) printJson(result);
    else printLines(humanSummary(result));
  } catch (error) {
    if (error instanceof UsageError) return fail(error.message, { json: options.json, code: 2 });
    if (error instanceof StateError) return fail(error.message, { json: options.json });
    throw error;
  }
}

main();
