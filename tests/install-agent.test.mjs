import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeSandbox, runJson, runNode, scripts, kitRoot } from './helpers/sandbox.mjs';
import { STEPS } from '../install/scripts/lib/steps.mjs';
import { isTextFile, listTree } from '../install/scripts/lib/brain.mjs';

const applySettings = path.join(kitRoot, 'install', 'scripts', 'apply-settings.mjs');
const read = (...parts) => fs.readFileSync(path.join(kitRoot, ...parts), 'utf8');
// The single source of the proposed model and effort: change them there, then follow this file's tests.
const PROPOSED = JSON.parse(read('tool-layers', 'claude-code', 'settings.json'));

function builtBrain(sandbox) {
  const result = runJson(scripts.buildBrain, ['--name', 'second-brain', '--pack', 'developer'], { env: sandbox.env });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return path.join(sandbox.home, 'second-brain');
}

test('the root instructions start with the guard and keep CLAUDE.md to one import line', () => {
  const agents = read('AGENTS.md');
  const guard = agents.indexOf('**Garde, à lire en premier.**');
  assert.ok(guard !== -1 && guard < agents.indexOf('## Ton rôle'));
  assert.match(agents, /docs\/development\.md/);
  assert.equal(read('CLAUDE.md').trim(), '@AGENTS.md');
  assert.equal(read('brain', 'CLAUDE.md').trim(), '@AGENTS.md');
});

test('steps.md describes the thirteen steps of the state script, in order, each with a criterion', () => {
  const steps = read('install', 'steps.md');
  const headings = [...steps.matchAll(/^## Étape (\d+) : (.+)$/gm)].map((match) => [Number(match[1]), match[2]]);
  assert.deepEqual(headings, STEPS.map((step) => [step.id, step.title]));
  const sections = steps.split(/^## Étape \d+ : .+$/m).slice(1);
  for (const [index, section] of sections.entries()) {
    assert.match(section, /\*\*Critère\.\*\*/, `step ${index + 1} has no criterion`);
  }
  const table = [...read('AGENTS.md').matchAll(/^\| (\d+) \| ([^|]+) \|/gm)].map((match) => [Number(match[1]), match[2].trim()]);
  assert.deepEqual(table, STEPS.map((step) => [step.id, step.title]));
});

test('every file and script the install agent is told about exists', () => {
  const texts = [read('AGENTS.md'), read('install', 'steps.md'), read('.claude', 'skills', 'install', 'SKILL.md')].join('\n');
  const mentioned = new Set([...texts.matchAll(/`((?:install|docs)\/[\w./-]+\.(?:md|mjs))`/g)].map((match) => match[1]));
  for (const match of texts.matchAll(/node (install\/scripts\/[\w-]+\.mjs)/g)) mentioned.add(match[1]);
  assert.ok(mentioned.size >= 10);
  for (const rel of mentioned) assert.ok(fs.existsSync(path.join(kitRoot, ...rel.split('/'))), `${rel} is missing`);
  for (const rel of ['os/windows.md', 'os/macos.md', 'os/linux.md', 'tools/claude-code.md', 'tools/copilot.md', 'tools/codex.md']) {
    assert.ok(fs.existsSync(path.join(kitRoot, 'install', ...rel.split('/'))), `${rel} is missing`);
  }
});

test('proposed settings name the model and effort and never remove confirmations', () => {
  for (const parts of [['tool-layers', 'claude-code', 'settings.json'], ['.claude', 'settings.json']]) {
    const settings = JSON.parse(read(...parts));
    assert.equal(settings.model, PROPOSED.model);
    assert.equal(settings.effortLevel, PROPOSED.effortLevel);
    assert.ok(Array.isArray(settings.permissions.allow) && settings.permissions.allow.length > 0);
    assert.equal(settings.permissions.defaultMode, undefined);
    assert.ok(!JSON.stringify(settings).toLowerCase().includes('bypass'));
    assert.ok(settings.permissions.allow.every((rule) => !/^Bash\(\*?\)$/.test(rule) && rule !== 'Bash'));
  }
});

test('every mention of the proposed model and effort follows tool-layers/claude-code/settings.json', () => {
  // A model id such as claude-<family>-<major>-<minor> is shown to the person as "<Family> <major>.<minor>".
  const [family, ...version] = PROPOSED.model.replace(/^claude-/, '').split('-');
  const label = `${family[0].toUpperCase()}${family.slice(1)} ${version.join('.')}`;
  const effort = { low: 'faible', medium: 'moyen', high: 'élevé' }[PROPOSED.effortLevel];
  assert.ok(effort, `add the French name of the effort ${PROPOSED.effortLevel} to this test`);

  const offenders = [];
  const kit = JSON.parse(read('.claude', 'settings.json'));
  if (kit.model !== PROPOSED.model || kit.effortLevel !== PROPOSED.effortLevel) offenders.push('.claude/settings.json');
  const expected = {
    'install/tools/claude-code.md': `\`model\` : \`${PROPOSED.model}\`, et \`effortLevel\` : \`${PROPOSED.effortLevel}\``,
    'AGENTS.md': `7. **Modèle.** Le réglage proposé est ${label}, effort ${effort}.`,
    'install/steps.md': `le modèle ${label} en effort ${effort}.`,
  };
  for (const [rel, text] of Object.entries(expected)) if (!read(...rel.split('/')).includes(text)) offenders.push(rel);

  const ids = /\bclaude-(?:opus|sonnet|haiku)-[\w-]+/gi;
  const labels = /\b(?:Opus|Sonnet|Haiku) \d+(?:\.\d+)?/g;
  for (const rel of listTree(kitRoot).filter((name) => !name.startsWith('.git/') && !name.startsWith('node_modules/'))) {
    const file = path.join(kitRoot, ...rel.split('/'));
    if (!isTextFile(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const stray = [...text.matchAll(ids)].some(([found]) => found !== PROPOSED.model)
      || [...text.matchAll(labels)].some(([found]) => found !== label);
    if (stray && !offenders.includes(rel)) offenders.push(rel);
  }
  assert.deepEqual(offenders.sort(), []);
});

test('apply-settings shows, writes, and keeps an existing different file unless forced', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const target = path.join(brain, '.claude', 'settings.json');
    const shown = runJson(applySettings, ['--show'], { env: sandbox.env });
    assert.equal(shown.json.written, false);
    assert.ok(!fs.existsSync(target));

    assert.equal(runJson(applySettings, [], { env: sandbox.env }).json.action, 'created');
    assert.deepEqual(JSON.parse(fs.readFileSync(target, 'utf8')), shown.json.settings);
    assert.equal(runJson(applySettings, [], { env: sandbox.env }).json.action, 'unchanged');

    fs.writeFileSync(target, '{"model":"other"}');
    const refused = runJson(applySettings, [], { env: sandbox.env });
    assert.equal(refused.status, 1);
    assert.equal(refused.json.code, 'settings_exist');
    const forced = runJson(applySettings, ['--force'], { env: sandbox.env }).json;
    assert.equal(forced.action, 'replaced');
    assert.equal(fs.readFileSync(forced.backup, 'utf8'), '{"model":"other"}');
    assert.ok(!fs.existsSync(path.join(brain, '.claude', 'settings.backup.json')), 'the kit wrote the file: nothing came before it');

    fs.writeFileSync(target, '{"model":"changed again"}');
    const again = runJson(applySettings, ['--force'], { env: sandbox.env }).json;
    assert.equal(again.action, 'replaced');
    assert.equal(fs.readFileSync(again.backup, 'utf8'), '{"model":"changed again"}');
    assert.equal(fs.readFileSync(forced.backup, 'utf8'), '{"model":"other"}', 'an earlier backup is kept');
  } finally {
    sandbox.cleanup();
  }
});

test('verify --require-profile fails on the empty template and passes once the sections are filled', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const empty = runJson(scripts.verify, ['--require-profile'], { env: sandbox.env });
    assert.equal(empty.status, 1);
    assert.equal(empty.json.checks.find((check) => check.id === 'profile').details.length, 5);

    const file = path.join(brain, 'me', 'who-i-am.md');
    const template = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, template.replace(/^\*.*\*$/gm, 'Une réponse.'));
    const nameless = runJson(scripts.verify, ['--require-profile'], { env: sandbox.env });
    assert.equal(nameless.status, 1, 'the first name and last name given at the interview must be written');
    assert.match(nameless.json.checks.find((check) => check.id === 'profile').message, /Je m'appelle/);

    const helpLeft = template.replace(/^\*.*\*$/gm, (line) => `${line}\n\nUne réponse.`);
    fs.writeFileSync(file, helpLeft);
    assert.equal(runJson(scripts.verify, ['--require-profile'], { env: sandbox.env }).status, 1, 'the help line is not a name');

    const named = template.replace(/^\*.*\*$/gm, 'Une réponse.').replace('Une réponse.', "Je m’appelle Alex Exemple. Une réponse.");
    fs.writeFileSync(file, named.replace('## Mon équipe\n\nUne réponse.', '## Mon équipe\n\n- [[sam-exemple]] : développeur.'));
    const unlinked = runJson(scripts.verify, ['--require-profile'], { env: sandbox.env });
    assert.equal(unlinked.status, 1, 'a colleague named in the profile needs a note in people/');
    fs.writeFileSync(path.join(brain, 'people', 'sam-exemple.md'), '---\ntype: person\ncreated: 2026-01-01\nupdated: 2026-01-01\n---\n\n# Sam Exemple\n');
    assert.equal(runJson(scripts.verify, ['--require-profile'], { env: sandbox.env }).status, 0);
  } finally {
    sandbox.cleanup();
  }
});

test('the interview asks the name and writes a note in people/ for every colleague named, without waiting', () => {
  const interview = read('install', 'interview.md');
  assert.match(interview, /Comment tu t'appelles/);
  assert.match(interview, /Je m'appelle/);
  assert.match(interview, /une fiche dans `people\/` pour chaque personne citée/);
  assert.doesNotMatch(interview, /Propose ensuite une fiche/);
  assert.doesNotMatch(interview, /fiches `people\/` et `projects\/` acceptées/);
  assert.match(read('brain', 'me', 'who-i-am.md'), /Je m'appelle/);
  assert.match(read('install', 'steps.md'), /une fiche dans `people\/` pour chaque personne citée/);
});

test('the welcome step asks the job first and keeps the terminal away from people who do not code', () => {
  const steps = read('install', 'steps.md');
  const welcome = steps.slice(steps.indexOf('## Étape 1 :'), steps.indexOf('## Étape 2 :'));
  const job = welcome.indexOf('ton métier');
  assert.ok(job !== -1 && job < welcome.indexOf('terminal'), 'the job is asked before the terminal');
  assert.match(welcome, /designer ou produit[^\n]*choice comfort guided`[^\n]*sans poser la question du terminal/);
  assert.match(read('AGENTS.md'), /pas d'ouvrir PowerShell ou un terminal en premier/);
  const windows = read('install', 'os', 'windows.md');
  assert.match(windows, /n'est pas développeuse[^\n]*application Claude/);
});

test('the company base steps stay optional while there is none, and resume later with one sentence', () => {
  const steps = read('install', 'steps.md');
  const resume = '« branche mon cerveau au socle »';
  const companyBase = steps.slice(steps.indexOf('## Étape 8 :'), steps.indexOf('## Étape 10 :'));
  assert.match(companyBase, /facultative tant que le socle n'existe pas/);
  assert.ok(companyBase.includes(resume));
  assert.match(steps.slice(steps.indexOf('## Étape 12 :')), /ne dépend du socle/);
  assert.match(read('install', 'tests.md'), /Aucun test ne dépend du socle/);
  const skill = read('brain', 'system', 'skills', 'socle', 'SKILL.md');
  assert.match(skill.split('\n').find((line) => line.startsWith('description:')), /branche mon cerveau au socle/);
  assert.match(skill, /## Brancher le socle/);
});

test('state report writes the install report in the brain, and only there', () => {
  const sandbox = makeSandbox();
  try {
    const kit = path.join(sandbox.root, 'kit');
    fs.mkdirSync(kit);
    const state = (args) => runJson(scripts.state, [...args, '--kit', kit], { env: sandbox.env });
    state(['init']);
    assert.equal(state(['report']).status, 1);
    for (const id of ['1', '2', '3']) state(['set', id, 'ok']);
    const brain = builtBrain(sandbox);
    state(['move']);
    state(['set', '4', 'ok']);
    state(['set', '5', 'blocked', '--note', 'à reprendre']);
    state(['choice', 'pack', 'developer']);
    assert.equal(state(['report']).status, 0);
    const report = fs.readFileSync(path.join(brain, 'system', 'install-report.md'), 'utf8');
    assert.match(report, /\| 4 \| Construction \| ok \|/);
    assert.match(report, /Étape 5, Lecteur de notes : bloquée \(à reprendre\)/);
    assert.match(report, /- pack : developer/);
    assert.equal(runJson(scripts.verify, [], { env: sandbox.env }).status, 0);
  } finally {
    sandbox.cleanup();
  }
});

test('every script answers --help in French without touching anything', () => {
  const sandbox = makeSandbox();
  try {
    for (const script of [...Object.values(scripts), applySettings]) {
      const { status, stdout } = runNode(script, ['--help'], { env: sandbox.env });
      assert.equal(status, 0, script);
      assert.match(stdout, /Usage : node /, script);
    }
    assert.deepEqual(fs.readdirSync(sandbox.home), []);
  } finally {
    sandbox.cleanup();
  }
});
