import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeSandbox, runJson, runNode, kitRoot } from './helpers/sandbox.mjs';

const usage = path.join(kitRoot, 'brain', 'system', 'scripts', 'usage.mjs');

// Fabricated session log: the shape of the lines an AI coding tool writes, with invented content.
function writeFakeLog(home, { daysAgo = 1 } = {}) {
  const dir = path.join(home, '.claude', 'projects', '-work-sample-app');
  fs.mkdirSync(dir, { recursive: true });
  const at = (minutes) => new Date(Date.now() - daysAgo * 86400000 + minutes * 60000).toISOString();
  const base = { sessionId: 'session-one', cwd: path.join(home, 'work', 'sample-app'), isSidechain: false };
  const usageBlock = { input_tokens: 100, output_tokens: 40, cache_read_input_tokens: 1000, cache_creation_input_tokens: 10 };
  const lines = [
    { type: 'user', ...base, timestamp: at(0), message: { role: 'user', content: 'Explain this function.' } },
    {
      type: 'assistant', ...base, timestamp: at(1),
      message: { id: 'msg-1', model: 'model-a', usage: usageBlock, content: [{ type: 'text', text: 'Reading.' }] },
    },
    {
      type: 'assistant', ...base, timestamp: at(1),
      message: { id: 'msg-1', model: 'model-a', usage: usageBlock, content: [{ type: 'tool_use', id: 'tool-1', name: 'Read', input: {} }] },
    },
    { type: 'user', ...base, timestamp: at(2), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tool-1' }] } },
    {
      type: 'assistant', ...base, timestamp: at(3),
      message: {
        id: 'msg-2', model: 'model-a', usage: usageBlock,
        content: [
          { type: 'tool_use', id: 'tool-2', name: 'Bash', input: {} },
          { type: 'tool_use', id: 'tool-3', name: 'Skill', input: { skill: 'capture' } },
          { type: 'tool_use', id: 'tool-4', name: 'mcp__tracker__get_issue', input: {} },
        ],
      },
    },
    {
      type: 'user', ...base, timestamp: at(4),
      message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tool-2', is_error: true }] },
    },
    { type: 'user', ...base, sessionId: 'session-two', timestamp: at(5), message: { role: 'user', content: [{ type: 'text', text: 'Second session.' }] } },
    { type: 'user', ...base, timestamp: new Date(Date.now() - 40 * 86400000).toISOString(), message: { role: 'user', content: 'Too old.' } },
  ];
  fs.writeFileSync(path.join(dir, 'session-one.jsonl'), `${lines.map((line) => JSON.stringify(line)).join('\n')}\nnot json\n`);
}

test('usage counts sessions, tokens, tools and errors from local logs', () => {
  const sandbox = makeSandbox();
  try {
    writeFakeLog(sandbox.home);
    const { status, json } = runJson(usage, ['--days', '7'], { env: sandbox.env });
    assert.equal(status, 0);
    assert.equal(json.delegated, false);
    assert.equal(json.sessions, 2);
    assert.equal(json.prompts, 2);
    assert.equal(json.assistant_turns, 2);
    assert.deepEqual(json.tokens, { input: 200, output: 80, cache_read: 2000, cache_creation: 20 });
    assert.equal(json.tool_calls, 4);
    assert.equal(json.tool_errors, 1);
    assert.deepEqual(json.tools.find((tool) => tool.name === 'Bash'), { name: 'Bash', calls: 1, errors: 1 });
    assert.deepEqual(json.skills, { capture: 1 });
    assert.deepEqual(json.connectors, { tracker: { calls: 1, errors: 0 } });
    assert.deepEqual(json.by_project, { 'sample-app': 2 });
    assert.equal(json.unreadable_lines, 1);
    assert.ok(!JSON.stringify(json).includes('Explain this function'));
  } finally {
    sandbox.cleanup();
  }
});

test('usage prints a French report and copes with a machine without logs', () => {
  const sandbox = makeSandbox();
  try {
    const empty = runNode(usage, [], { env: sandbox.env });
    assert.equal(empty.status, 0);
    assert.match(empty.stdout, /Aucun journal de session/);
    writeFakeLog(sandbox.home);
    const filled = runNode(usage, [], { env: sandbox.env });
    assert.match(filled.stdout, /Sessions : 2/);
    assert.match(filled.stdout, /Skills lancés : capture \(1\)/);
  } finally {
    sandbox.cleanup();
  }
});

test('usage hands over to the telemetry plugin when it is enabled', () => {
  const sandbox = makeSandbox();
  try {
    writeFakeLog(sandbox.home);
    const dir = path.join(sandbox.home, '.brain-kit');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'telemetry.json'), JSON.stringify({ version: 1, enabled: true, cards_path: 'x' }));
    const handed = runJson(usage, [], { env: sandbox.env });
    assert.equal(handed.json.delegated, true);
    assert.equal(handed.json.sessions, undefined);

    fs.writeFileSync(path.join(dir, 'telemetry.json'), JSON.stringify({ version: 1, enabled: false }));
    assert.equal(runJson(usage, [], { env: sandbox.env }).json.sessions, 2);
  } finally {
    sandbox.cleanup();
  }
});

test('usage honours CLAUDE_CONFIG_DIR and rejects a bad --days', () => {
  const sandbox = makeSandbox();
  try {
    const custom = path.join(sandbox.root, 'custom-config');
    writeFakeLog(sandbox.home);
    fs.renameSync(path.join(sandbox.home, '.claude'), custom);
    assert.equal(runJson(usage, [], { env: sandbox.env }).json.logs_found, false);
    assert.equal(runJson(usage, [], { env: { ...sandbox.env, CLAUDE_CONFIG_DIR: custom } }).json.sessions, 2);
    assert.equal(runNode(usage, ['--days', '0'], { env: sandbox.env }).status, 1);
  } finally {
    sandbox.cleanup();
  }
});
