import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeSandbox, runJson, runNode, scripts } from './helpers/sandbox.mjs';

function builtBrain(sandbox) {
  const result = runJson(scripts.buildBrain, ['--name', 'second-brain', '--pack', 'developer'], { env: sandbox.env });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return path.join(sandbox.home, 'second-brain');
}

function sync(sandbox, brain, args = []) {
  return runJson(path.join(brain, 'system', 'scripts', 'sync-skills.mjs'), args, { env: sandbox.env, cwd: brain });
}

test('the build already holds project copies of every skill for both skill folders', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const skills = fs.readdirSync(path.join(brain, 'system', 'skills'));
    assert.ok(skills.length >= 12);
    for (const target of [['.claude', 'skills'], ['.agents', 'skills']]) {
      for (const skill of skills) {
        const copy = path.join(brain, ...target, skill, 'SKILL.md');
        assert.equal(
          fs.readFileSync(copy, 'utf8'),
          fs.readFileSync(path.join(brain, 'system', 'skills', skill, 'SKILL.md'), 'utf8'),
        );
      }
    }
  } finally {
    sandbox.cleanup();
  }
});

test('sync writes nothing at account level when no AI tool is present', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const { status, json } = sync(sandbox, brain);
    assert.equal(status, 0);
    assert.deepEqual(json.tools, []);
    assert.deepEqual(fs.readdirSync(sandbox.home).sort(), ['.brain-kit', 'second-brain']);
  } finally {
    sandbox.cleanup();
  }
});

test('sync copies skills and writes the account instructions for each tool present', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    fs.mkdirSync(path.join(sandbox.home, '.claude'));
    fs.mkdirSync(path.join(sandbox.home, '.codex'));
    const { status, json } = sync(sandbox, brain);
    assert.equal(status, 0);
    assert.deepEqual(json.tools, ['claude-code', 'codex']);
    assert.ok(fs.existsSync(path.join(sandbox.home, '.claude', 'skills', 'capture', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(sandbox.home, '.agents', 'skills', 'capture', 'SKILL.md')));
    assert.ok(!fs.existsSync(path.join(sandbox.home, '.copilot')));

    for (const file of [path.join('.claude', 'CLAUDE.md'), path.join('.codex', 'AGENTS.md')]) {
      const text = fs.readFileSync(path.join(sandbox.home, file), 'utf8');
      assert.match(text, /<!-- brain-kit:start -->/);
      assert.ok(text.includes(brain) || text.includes(fs.realpathSync.native(brain)));
      assert.ok(!text.includes('__BRAIN_PATH__'));
    }

    const again = sync(sandbox, brain);
    assert.ok(again.json.instructions.every((item) => item.action === 'unchanged'));
    assert.ok(again.json.account.every((report) => report.copied.length === 0));
  } finally {
    sandbox.cleanup();
  }
});

test('sync keeps existing account instructions, backs them up and replaces only its own block', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const file = path.join(sandbox.home, '.claude', 'CLAUDE.md');
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, '# My own rules\n\nAlways answer briefly.\n');

    const first = sync(sandbox, brain);
    const item = first.json.instructions[0];
    assert.equal(item.action, 'updated');
    assert.equal(fs.readFileSync(item.backup, 'utf8'), '# My own rules\n\nAlways answer briefly.\n');
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(text.startsWith('# My own rules\n\nAlways answer briefly.\n\n<!-- brain-kit:start -->'));

    const note = path.join(brain, 'system', 'account-instructions.md');
    fs.appendFileSync(note, '\n- Une règle de plus.\n');
    sync(sandbox, brain);
    const updated = fs.readFileSync(file, 'utf8');
    assert.match(updated, /Une règle de plus\./);
    assert.equal(updated.match(/brain-kit:start/g).length, 1);
    assert.ok(updated.startsWith('# My own rules\n\nAlways answer briefly.\n'));
  } finally {
    sandbox.cleanup();
  }
});

test('sync never overwrites a skill it did not write and removes its own stale copies', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const foreign = path.join(sandbox.home, '.claude', 'skills', 'capture');
    fs.mkdirSync(foreign, { recursive: true });
    fs.writeFileSync(path.join(foreign, 'SKILL.md'), 'my own capture skill');

    const first = sync(sandbox, brain);
    assert.equal(fs.readFileSync(path.join(foreign, 'SKILL.md'), 'utf8'), 'my own capture skill');
    assert.equal(first.json.conflicts.length, 1);

    const extra = path.join(brain, 'system', 'skills', 'my-extra');
    fs.mkdirSync(extra);
    fs.writeFileSync(path.join(extra, 'SKILL.md'), '---\nname: my-extra\ndescription: Un essai.\n---\n\nCorps.\n');
    sync(sandbox, brain);
    assert.ok(fs.existsSync(path.join(sandbox.home, '.claude', 'skills', 'my-extra', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(brain, '.agents', 'skills', 'my-extra', 'SKILL.md')));

    fs.rmSync(extra, { recursive: true });
    const last = sync(sandbox, brain);
    assert.ok(!fs.existsSync(path.join(sandbox.home, '.claude', 'skills', 'my-extra')));
    assert.ok(!fs.existsSync(path.join(brain, '.claude', 'skills', 'my-extra')));
    assert.ok(last.json.project.every((report) => report.removed.includes('my-extra')));
  } finally {
    sandbox.cleanup();
  }
});

test('sync --project-only and --dry-run leave the account untouched', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    fs.mkdirSync(path.join(sandbox.home, '.copilot'));
    sync(sandbox, brain, ['--project-only']);
    sync(sandbox, brain, ['--dry-run']);
    assert.deepEqual(fs.readdirSync(path.join(sandbox.home, '.copilot')), []);
    assert.ok(!fs.existsSync(path.join(sandbox.home, '.agents')));
    const real = sync(sandbox, brain);
    assert.deepEqual(real.json.tools, ['copilot']);
    assert.ok(fs.existsSync(path.join(sandbox.home, '.copilot', 'copilot-instructions.md')));
    assert.ok(fs.existsSync(path.join(sandbox.home, '.agents', 'skills', 'search', 'SKILL.md')));
  } finally {
    sandbox.cleanup();
  }
});

test('the kit launcher finds the brain through the machine config', () => {
  const sandbox = makeSandbox();
  try {
    builtBrain(sandbox);
    const { status, stdout } = runNode(scripts.syncSkills, ['--project-only'], { env: sandbox.env });
    assert.equal(status, 0);
    assert.match(stdout, /Skills du cerveau/);
    const missing = makeSandbox();
    try {
      assert.equal(runNode(scripts.syncSkills, [], { env: missing.env }).status, 1);
    } finally {
      missing.cleanup();
    }
  } finally {
    sandbox.cleanup();
  }
});

test('sync never drops text when a stray start marker was left in the account instructions', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const file = path.join(sandbox.home, '.claude', 'CLAUDE.md');
    fs.mkdirSync(path.dirname(file));
    const mine = 'Rule A.\n<!-- brain-kit:start -->\nan old block without its end\nRule B, important.\n';
    fs.writeFileSync(file, mine);
    sync(sandbox, brain);
    sync(sandbox, brain);
    fs.appendFileSync(path.join(brain, 'system', 'account-instructions.md'), '\n- Une règle de plus.\n');
    sync(sandbox, brain);
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(text.startsWith(mine));
    assert.match(text, /Une règle de plus\./);
    assert.equal(text.match(/brain-kit:end/g).length, 1);
  } finally {
    sandbox.cleanup();
  }
});

const START = '<!-- brain-kit:start -->';
const END = '<!-- brain-kit:end -->';
const MARKER_STATES = {
  'an empty file': '',
  'a stray end marker': `Rule A.\n${END}\nRule B.\n`,
  'a stray end marker before a real block': `Rule A.\n${END}\nRule B.\n${START}\nold\n${END}\nRule C.\n`,
  'a stray start marker before a real block': `Rule A.\n${START}\nRule B.\n${START}\nold\n${END}\nRule C.\n`,
  'two complete blocks': `Rule A.\n${START}\nold\n${END}\nRule B.\n${START}\nolder\n${END}\nRule C.\n`,
};

for (const [label, initial] of Object.entries(MARKER_STATES)) {
  test(`sync keeps every line of the person and settles after one run with ${label}`, () => {
    const sandbox = makeSandbox();
    try {
      const brain = builtBrain(sandbox);
      const file = path.join(sandbox.home, '.claude', 'CLAUDE.md');
      fs.mkdirSync(path.dirname(file));
      fs.writeFileSync(file, initial);
      sync(sandbox, brain);
      const afterFirst = fs.readFileSync(file, 'utf8');
      assert.equal(sync(sandbox, brain).json.instructions[0].action, 'unchanged');
      assert.equal(fs.readFileSync(file, 'utf8'), afterFirst);

      fs.appendFileSync(path.join(brain, 'system', 'account-instructions.md'), '\n- Une règle de plus.\n');
      sync(sandbox, brain);
      const text = fs.readFileSync(file, 'utf8');
      for (const line of initial.split('\n').filter((item) => item.startsWith('Rule'))) {
        assert.ok(text.includes(line), `lost: ${line}`);
      }
      assert.equal(text.match(/Une règle de plus\./g).length, 1);
      assert.equal(text.split(START).length, afterFirst.split(START).length);
      assert.equal(text.split(END).length, afterFirst.split(END).length);
    } finally {
      sandbox.cleanup();
    }
  });
}

test('two syncs in the same second keep the backup of the original file', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    const file = path.join(sandbox.home, '.claude', 'CLAUDE.md');
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, 'Original rules.\n');
    const first = sync(sandbox, brain).json.instructions[0].backup;
    fs.appendFileSync(path.join(brain, 'system', 'account-instructions.md'), '\n- Une règle de plus.\n');
    const second = sync(sandbox, brain).json.instructions[0].backup;
    assert.notEqual(first, second);
    assert.equal(fs.readFileSync(first, 'utf8'), 'Original rules.\n');
  } finally {
    sandbox.cleanup();
  }
});

function writeConfig(sandbox, brainPath) {
  fs.writeFileSync(path.join(sandbox.home, '.brain-kit', 'config.json'), `${JSON.stringify({ version: 1, brain_path: brainPath })}\n`);
}

function manifestPaths(sandbox) {
  const file = path.join(sandbox.home, '.brain-kit', 'manifest.json');
  return JSON.parse(fs.readFileSync(file, 'utf8')).entries.map((entry) => entry.path);
}

test('sync says in one line, and in --json, that it keeps no manifest for a brain other than the declared one', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    fs.mkdirSync(path.join(sandbox.home, '.claude'));
    const other = path.join(sandbox.home, 'another-brain');
    fs.mkdirSync(other);
    writeConfig(sandbox, other);
    const json = sync(sandbox, brain).json;
    assert.equal(json.manifest.recorded, false);
    assert.equal(json.manifest.declared_brain, other);
    assert.ok(!manifestPaths(sandbox).includes(path.join(sandbox.home, '.claude', 'CLAUDE.md')));
    const lines = runNode(path.join(brain, 'system', 'scripts', 'sync-skills.mjs'), [], { env: sandbox.env, cwd: brain })
      .stdout.split('\n')
      .filter((line) => line.includes('manifest'));
    assert.equal(lines.length, 1);
    assert.match(lines[0], /pas celui déclaré sur ce poste/);
    assert.ok(lines[0].includes(other));
  } finally {
    sandbox.cleanup();
  }
});

test('sync recognises the declared brain through another spelling of its path', () => {
  const sandbox = makeSandbox();
  try {
    const brain = builtBrain(sandbox);
    fs.mkdirSync(path.join(sandbox.home, '.claude'));
    const spellings = [path.join(brain, 'system', '..')];
    if (process.platform === 'win32' || process.platform === 'darwin') spellings.push(brain.toUpperCase());
    if (process.platform !== 'win32') {
      const link = path.join(sandbox.root, 'brain-link');
      fs.symlinkSync(brain, link, 'dir');
      spellings.push(link);
    }
    for (const spelling of spellings) {
      fs.rmSync(path.join(sandbox.home, '.brain-kit', 'manifest.json'), { force: true });
      writeConfig(sandbox, spelling);
      const json = sync(sandbox, brain).json;
      assert.equal(json.manifest.recorded, true, spelling);
      assert.ok(manifestPaths(sandbox).includes(path.join(sandbox.home, '.claude', 'CLAUDE.md')), spelling);
    }
  } finally {
    sandbox.cleanup();
  }
});
