import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeSandbox, runJson, runNode, scripts, kitRoot } from './helpers/sandbox.mjs';

const guardSource = path.join(kitRoot, 'brain', 'system', 'scripts', 'guard.mjs');
const applySettings = path.join(kitRoot, 'install', 'scripts', 'apply-settings.mjs');
const proposed = path.join(kitRoot, 'tool-layers', 'claude-code', 'settings.json');

// Fake secrets, built at run time so that no file of the repository holds one.
const FAKE = {
  openai: `sk-${'a1'.repeat(24)}`,
  github: `ghp_${'B2'.repeat(20)}`,
  slack: `xoxb-${'1234567890-'.repeat(2)}abcdef`,
  aws: `AKIA${'Z9'.repeat(8)}`,
  jwt: `eyJ${'h'.repeat(16)}.eyJ${'p'.repeat(16)}.${'s'.repeat(16)}`,
  bearer: `Authorization: Bearer ${'t0'.repeat(16)}`,
  password: `password=${'Pa55'.repeat(3)}`,
  french: `mot de passe : ${'Soleil'}2026!`,
  json: `{ "password": "${'Pa55'.repeat(3)}" }`,
  openaiKey: `OPENAI_API_KEY=${'Ab3'.repeat(8)}`,
  myToken: `MY_TOKEN: ${'Ab3'.repeat(8)}`,
  awsSecret: `aws_secret_access_key = ${'Ab3'.repeat(8)}`,
  apiKey: `api_key = "${'Ab3'.repeat(8)}"`,
  token: `token: ${'Ab3'.repeat(8)}`,
  clientSecret: `CLIENT_SECRET=${'x9Y'.repeat(7)}`,
  url: `git clone https://marie:${'S3cr'.repeat(3)}@git.example.com/notes.git`,
};

// The hook finds the brain from its own place, so each test gets a brain of its own.
function fakeBrain(sandbox) {
  const brain = path.join(sandbox.root, 'second-brain');
  fs.mkdirSync(path.join(brain, 'system', 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(brain, 'journal'));
  fs.copyFileSync(guardSource, path.join(brain, 'system', 'scripts', 'guard.mjs'));
  return brain;
}

function hook(brain, input, profile, extraEnv = {}) {
  const env = { ...process.env };
  delete env.BRAIN_HOOKS;
  if (profile !== undefined) env.BRAIN_HOOKS = profile;
  for (const [name, value] of Object.entries(extraEnv)) {
    if (value === undefined) delete env[name];
    else env[name] = value;
  }
  const result = spawnSync(process.execPath, [path.join(brain, 'system', 'scripts', 'guard.mjs')], {
    input: typeof input === 'string' ? input : JSON.stringify({ hook_event_name: 'PreToolUse', cwd: brain, ...input }),
    env,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  if (!result.stdout.trim()) return null;
  const output = JSON.parse(result.stdout).hookSpecificOutput;
  assert.equal(output.hookEventName, 'PreToolUse');
  return output;
}

const write = (file, content) => ({ tool_name: 'Write', tool_input: { file_path: file, content } });
const edit = (file, oldString, newString) => ({
  tool_name: 'Edit',
  tool_input: { file_path: file, old_string: oldString, new_string: newString },
});
const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const powershell = (command) => ({ tool_name: 'PowerShell', tool_input: { command } });

test('the guard refuses every recognisable secret written in the brain, without repeating it', () => {
  const sandbox = makeSandbox();
  try {
    const brain = fakeBrain(sandbox);
    for (const [kind, secret] of Object.entries(FAKE)) {
      const output = hook(brain, write('journal/today.md', `# Notes\n\n${secret}\n`));
      assert.equal(output?.permissionDecision, 'deny', kind);
      assert.match(output.permissionDecisionReason, /secret/);
      assert.match(output.permissionDecisionReason, /BRAIN_HOOKS/);
      assert.ok(!output.permissionDecisionReason.includes(secret), `${kind}: the reason repeats the secret`);
    }
    assert.equal(hook(brain, edit(path.join(brain, 'journal', 'today.md'), 'x', FAKE.openai)).permissionDecision, 'deny');
    const multi = { tool_name: 'MultiEdit', tool_input: { file_path: 'journal/today.md', edits: [{ old_string: 'a', new_string: FAKE.github }] } };
    assert.equal(hook(brain, multi).permissionDecision, 'deny');
  } finally {
    sandbox.cleanup();
  }
});

test('the guard lets normal text, files outside the brain and secrets already there go through silently', () => {
  const sandbox = makeSandbox();
  try {
    const brain = fakeBrain(sandbox);
    const normal = [
      'Réunion avec Naïma : on garde la liste d’attente.',
      'Le mot de passe : à demander à Bastien.',
      'Mot de passe changé hier, voir le gestionnaire.',
      'password: ******** et password=$DB_PASSWORD',
      'Le skill sk-learn ne compte pas, ni une clé sk-courte.',
      'tokens : 120000 sur la semaine',
      'pwd: /home/marie/notes',
      'password: process.env.DB_PASS',
      'password=os.getenv("DB_PASS")',
      "password: ENV['DB_PASS']",
      'mot de passe : dans-Bitwarden',
      'mdp=op://Equipe/serveur/password',
      'token: ${{ secrets.GITHUB_TOKEN }}',
      'api_key = config.apiKey',
      'access_token: process.env.ACCESS_TOKEN_2026',
      'Clone https://git.example.com/notes.git, ou https://marie@git.example.com/notes.git',
      'Exemple : https://user:pass@host et https://user:<mot-de-passe>@host',
    ].join('\n');
    assert.equal(hook(brain, write('journal/today.md', normal)), null);
    assert.equal(hook(brain, write(path.join(sandbox.root, 'elsewhere.md'), FAKE.openai)), null);
    fs.writeFileSync(path.join(brain, 'journal', 'old.md'), `${FAKE.aws}\n`);
    assert.equal(hook(brain, edit('journal/old.md', 'a', `${FAKE.aws} moved`)), null);
    assert.equal(hook(brain, { tool_name: 'Read', tool_input: { file_path: 'journal/old.md' } }), null);
    assert.equal(hook(brain, 'not json'), null);
  } finally {
    sandbox.cleanup();
  }
});

test('the guard does nothing at all when BRAIN_HOOKS is off', () => {
  const sandbox = makeSandbox();
  try {
    const brain = fakeBrain(sandbox);
    assert.equal(hook(brain, write('journal/today.md', FAKE.openai), 'off'), null);
    assert.equal(hook(brain, edit('AGENTS.md', 'a', 'b'), 'off'), null);
    assert.equal(hook(brain, bash('rm -rf journal'), 'off'), null);
    assert.equal(hook(brain, powershell('Remove-Item -Recurse journal'), 'off'), null);
    assert.equal(hook(brain, write('journal/today.md', FAKE.openai), 'unknown').permissionDecision, 'deny');
  } finally {
    sandbox.cleanup();
  }
});

test('the standard profile asks before changing the rules, the settings, or removing and force-pushing the brain', () => {
  const sandbox = makeSandbox();
  try {
    const brain = fakeBrain(sandbox);
    const asks = [
      edit('AGENTS.md', 'a', 'b'),
      write(path.join(brain, '.claude', 'settings.json'), '{}'),
      bash('rm -rf journal'),
      bash('rm -r -- ./journal'),
      bash(`cd .. && rm -rf ${path.basename(brain)}`),
      bash(`rm -Rf "${sandbox.root}"`),
      bash('git push --force origin main'),
      bash('git push -f'),
      bash(`git -C "${brain}" push --force-with-lease`),
      bash('git push origin +main'),
      bash('rmdir /s /q journal'),
      bash('RD /S journal'),
      bash('Remove-Item -Recurse -Force journal'),
      bash('remove-item journal -r'),
      bash(`Remove-Item -Path "${brain}" -Recurse:$true`),
      bash('cmd /c "rmdir /s /q journal"'),
      bash('cmd //c rd /s /q journal'),
      bash('powershell -NoProfile -Command "Remove-Item -Path journal -Recurse"'),
      bash(`pwsh -c "cd ..; Remove-Item -Recurse ${path.basename(brain)}"`),
      powershell('Remove-Item -Recurse -Force journal'),
      powershell(`Remove-Item -Path "${brain}" -Recurse`),
      // Read as a PowerShell line, the backslash is a path separator and the semicolon still splits.
      powershell('Get-ChildItem .\\; Remove-Item -Recurse journal'),
      powershell(`cd ..; Remove-Item -Recurse ${path.basename(brain)}`),
      powershell('rm -rf journal'),
      bash('pwsh -c "rm -rf journal"'),
      bash('cmd /c "rm -rf journal"'),
      bash('for d in journal; do rm -rf "$d"; done'),
      bash('if true; then rm -rf journal; fi'),
    ];
    for (const input of asks) {
      const output = hook(brain, input, 'standard');
      assert.equal(output?.permissionDecision, 'ask', JSON.stringify(input.tool_input));
      assert.match(output.permissionDecisionReason, /Confirme/);
    }
    const silent = [
      edit('journal/today.md', 'a', 'b'),
      bash('rm journal/old.md'),
      bash(`rm -rf "${path.join(sandbox.root, 'elsewhere')}"`),
      bash('git push origin main'),
      bash('git commit -m "fix; rm -rf journal"'),
      bash(`cd "${sandbox.root}" && git push --force`),
      bash('rmdir journal'),
      bash('rd journal'),
      bash('Remove-Item journal/old.md'),
      bash(`rmdir /s /q "${path.join(sandbox.root, 'elsewhere')}"`),
      bash(`powershell -Command "Remove-Item -Recurse '${path.join(sandbox.root, 'elsewhere')}'"`),
      bash('cmd /c "dir /s journal"'),
      powershell('Remove-Item journal\\old.md'),
      powershell(`Remove-Item -Recurse "${path.join(sandbox.root, 'elsewhere')}"`),
      powershell('Get-ChildItem -Recurse journal'),
      powershell('rm -Force journal/old.md'),
    ];
    for (const input of silent) assert.equal(hook(brain, input, 'standard'), null, JSON.stringify(input.tool_input));
    assert.equal(hook(brain, write('journal/today.md', FAKE.slack), 'standard').permissionDecision, 'deny');
    for (const input of asks.slice(0, 3)) assert.equal(hook(brain, input, 'minimal'), null, 'minimal never asks');
    assert.equal(hook(brain, powershell('Remove-Item -Recurse journal'), 'minimal'), null, 'minimal never asks');
    assert.equal(hook(brain, edit('AGENTS.md', 'a', 'b')), null, 'minimal is the default');
  } finally {
    sandbox.cleanup();
  }
});

// The brain sits in the home folder of these tests, as ~/second-brain, and HOME is not set,
// as on Windows: ~, $HOME and $env:HOME must then follow USERPROFILE.
test('the standard profile asks before every recursive delete it can trace to the brain', () => {
  const sandbox = makeSandbox();
  try {
    const brain = fakeBrain(sandbox);
    const elsewhere = path.join(sandbox.root, 'elsewhere');
    fs.mkdirSync(elsewhere);
    const env = { HOME: undefined, USERPROFILE: sandbox.root };
    const from = (cwd, input) => ({ ...input, cwd });
    const asks = [
      powershell('Remove-Item -Recurse $env:USERPROFILE/second-brain'),
      powershell('Remove-Item -Recurse -Force "$env:HOME\\second-brain\\journal"'),
      powershell('Remove-Item -Recurse ${env:userprofile}\\second-brain'),
      powershell('Remove-Item -Recurse $HOME/second-brain'),
      powershell('Remove-Item -Recurse ~/second-brain'),
      bash('rm -rf ~/second-brain/journal'),
      bash('rm -rf "$HOME/second-brain"'),
      bash('rm -rf ${HOME}/second-brain'),
      powershell('Get-ChildItem ~/second-brain/journal | Remove-Item -Recurse -Force'),
      powershell('Get-ChildItem -Path ~/second-brain -Filter *.md | ri -r'),
      powershell('ri -r -fo ~/second-brain'),
      powershell('rm -r ~/second-brain'),
      powershell('del -Recurse ~/second-brain'),
      powershell('erase -rec ~/second-brain/journal'),
      powershell('rd -Recurse ~/second-brain'),
      powershell('rmdir -Recurse:$true ~/second-brain'),
      powershell('Set-Location ~/second-brain; Remove-Item -Recurse journal'),
      powershell('sl ~/second-brain; ri -r journal'),
      bash('cmd /c "rmdir /s /q %USERPROFILE%\\second-brain"'),
      bash('cmd /c "del /s /q %userprofile%\\second-brain\\journal"'),
      bash('bash -c "rm -rf ~/second-brain/journal"'),
      bash("sh -c 'rm -rf ~/second-brain'"),
      bash("bash -lc 'cd ~/second-brain && rm -rf journal'"),
      bash('find ~/second-brain -name "*.md" -delete'),
      bash('cd ~/second-brain && find -delete'),
      bash('echo ~/second-brain | xargs rm -rf'),
      bash('cd ~/second-brain && ls | xargs -n 1 rm -r'),
      bash('cd ~/second-brain && git push --force'),
      bash('cd ~/second-brain && git push --mirror'),
      bash('cd ~/second-brain && git push origin --delete old'),
      bash('cd ~/second-brain && git push origin -d old'),
      bash('cd ~/second-brain && git push origin :old'),
      // Unknown before the shell runs, while the command runs in the brain: the guard asks.
      from(brain, bash('rm -rf "$(cat folders.txt)"')),
      from(brain, bash('rm -rf "/tmp/$BRAIN_KIT_UNSET_VARIABLE"')),
      from(brain, powershell('Remove-Item -Recurse $target')),
      from(path.join(brain, 'journal'), powershell('Get-ChildItem | Remove-Item -Recurse')),
      // A redirection is not a separator: the pipeline and what flows down it stay whole.
      powershell('Get-ChildItem ~/second-brain 2>&1 | Remove-Item -Recurse -Force'),
      powershell('Get-ChildItem ~/second-brain *>&1 | Remove-Item -Recurse'),
      powershell('Get-ChildItem ~/second-brain 2>$null | Remove-Item -Recurse -Force'),
      bash('find ~/second-brain -type d 2>&1 | xargs rm -rf'),
      bash('find ~/second-brain -type d 2>&- | xargs rm -rf'),
      bash('find ~/second-brain -type d |& xargs rm -rf'),
      bash('find ~/second-brain -type d 2>/dev/null | xargs rm -rf'),
      bash('find ~/second-brain -type d 2> /dev/null | xargs rm -rf'),
      // Groups and script blocks are read as commands.
      bash('{ rm -rf ~/second-brain; }'),
      bash('true && { cd ~/second-brain; rm -rf journal; }'),
      powershell('& { Remove-Item -Recurse ~/second-brain }'),
      powershell('&{Remove-Item -Recurse ~/second-brain}'),
      powershell('gci ~/elsewhere | %{ Remove-Item -Recurse ~/second-brain }'),
      powershell('gci ~/elsewhere | ?{ Remove-Item -Recurse ~/second-brain }'),
      powershell('try{ Remove-Item -Recurse ~/second-brain }catch{}'),
      powershell('Get-ChildItem ~/second-brain | Where-Object { $_.Name -like "*.md" } | Remove-Item -Recurse'),
      from(brain, powershell('Get-ChildItem | ForEach-Object { Remove-Item -Recurse $_ }')),
      // A delete fed by a recursive listing of the brain removes a whole tree, even without -r.
      powershell('gci -Recurse ~/second-brain | Remove-Item -Force'),
      powershell('Get-ChildItem -Path ~/second-brain -Recurse -File | Where-Object { $_.Length -gt 0 } | ri'),
      bash('find ~/second-brain -type f | xargs rm -f'),
      bash('find ~/second-brain -name "*.md" -print0 | xargs -0 rm'),
      bash('ls -R ~/second-brain | xargs rm'),
    ];
    for (const input of asks) {
      const output = hook(brain, { cwd: elsewhere, ...input }, 'standard', env);
      assert.equal(output?.permissionDecision, 'ask', JSON.stringify(input.tool_input));
      assert.match(output.permissionDecisionReason, /Confirme/);
    }
    const silent = [
      powershell('Remove-Item -Recurse $env:USERPROFILE/elsewhere'),
      bash('rm -rf ~/elsewhere'),
      bash('rm ~/second-brain/journal/old.md'),
      powershell('rm ~/second-brain/journal/old.md'),
      powershell('rm -Force ~/second-brain/journal/old.md'),
      powershell('Get-ChildItem ~/second-brain/journal | Remove-Item'),
      powershell('Get-ChildItem ~/elsewhere | Remove-Item -Recurse'),
      bash('echo ~/elsewhere | xargs rm -rf'),
      bash('find ~/elsewhere -delete'),
      bash('find ~/second-brain -name "*.md"'),
      bash('sh -c "rm -rf ~/elsewhere"'),
      bash('cmd /c "rmdir /s /q %USERPROFILE%\\elsewhere"'),
      bash('cd ~/second-brain && git push origin main'),
      bash('git push --mirror'),
      bash('rm -rf "$(cat folders.txt)"'),
      powershell('Remove-Item -Recurse $target'),
      // A redirection target is not a path to delete, even when the command runs in the brain.
      from(brain, bash('rm -rf ~/elsewhere 2>/dev/null')),
      from(brain, bash('rm -rf ~/elsewhere 2>&1')),
      from(brain, bash('rm -rf ~/elsewhere >&2')),
      from(brain, bash('rm -rf ~/elsewhere &>/dev/null')),
      from(brain, powershell('Remove-Item -Recurse ~/elsewhere 2>$null')),
      from(brain, powershell('Remove-Item -Recurse ~/elsewhere *>&1')),
      // rm does not read its input: the paths named upstream are not its targets.
      bash('cat ~/second-brain/list.txt | rm -rf ~/elsewhere/x'),
      bash('find ~/second-brain -name "*.md" | rm -rf ~/elsewhere/x'),
      bash('{ rm -rf ~/elsewhere; }'),
      powershell('& { Remove-Item -Recurse ~/elsewhere }'),
      powershell('try{ Remove-Item -Recurse ~/elsewhere }catch{}'),
      powershell('$h = @{ Path = "~/second-brain" }; Remove-Item -Recurse ${env:USERPROFILE}/elsewhere'),
      powershell('Get-ChildItem ~/second-brain | ForEach-Object { Remove-Item -Recurse $_ }'),
      powershell('Get-ChildItem -Recurse ~/elsewhere | Remove-Item -Force'),
      bash('find ~/elsewhere -type f | xargs rm -f'),
      bash('find ~/second-brain -name "*.md" | xargs grep todo'),
      bash('ls ~/second-brain | xargs rm'),
    ];
    for (const input of silent) {
      assert.equal(hook(brain, { cwd: elsewhere, ...input }, 'standard', env), null, JSON.stringify(input.tool_input));
    }
  } finally {
    sandbox.cleanup();
  }
});

test('the standard profile reads Git Bash paths as Windows paths', { skip: process.platform !== 'win32' && 'Git Bash paths exist only on Windows' }, () => {
  const sandbox = makeSandbox();
  try {
    const brain = fakeBrain(sandbox);
    const gitBash = (p) => `/${p[0].toLowerCase()}${p.slice(2).replace(/\\/g, '/')}`;
    assert.equal(hook(brain, bash(`rm -rf "${gitBash(brain)}/journal"`), 'standard')?.permissionDecision, 'ask');
    assert.equal(hook(brain, bash(`cd "${gitBash(brain)}" && git push --force`), 'standard')?.permissionDecision, 'ask');
    assert.equal(hook(brain, bash(`rm -rf "${gitBash(path.join(sandbox.root, 'elsewhere'))}"`), 'standard'), null);
  } finally {
    sandbox.cleanup();
  }
});

test('apply-settings branches the guard only when asked, without an absolute path, and the manifest records it', () => {
  const sandbox = makeSandbox();
  try {
    const built = runJson(scripts.buildBrain, ['--name', 'second-brain', '--pack', 'developer'], { env: sandbox.env });
    assert.equal(built.status, 0, built.stdout);
    const brain = path.join(sandbox.home, 'second-brain');
    const target = path.join(brain, '.claude', 'settings.json');
    assert.ok(fs.existsSync(path.join(brain, 'system', 'scripts', 'guard.mjs')), 'the guard lives in the brain');
    const settingsEntry = () =>
      JSON.parse(fs.readFileSync(path.join(sandbox.home, '.brain-kit', 'manifest.json'), 'utf8')).entries.find(
        (entry) => entry.by === 'apply-settings',
      );

    const plain = runJson(applySettings, [], { env: sandbox.env });
    assert.equal(plain.json.guard, null);
    assert.equal(fs.readFileSync(target, 'utf8'), fs.readFileSync(proposed, 'utf8'));
    assert.equal(settingsEntry().guard, null);
    assert.match(runNode(applySettings, [], { env: sandbox.env }).stdout, /Garde-fou du cerveau non branché/);

    const shown = runJson(applySettings, ['--show', '--guard', 'minimal'], { env: sandbox.env }).json.settings;
    assert.equal(shown.env.BRAIN_HOOKS, 'minimal');
    const replaced = runJson(applySettings, ['--guard', 'minimal', '--force'], { env: sandbox.env });
    assert.equal(replaced.json.action, 'replaced');
    const settings = JSON.parse(fs.readFileSync(target, 'utf8'));
    assert.deepEqual(settings, shown);
    assert.equal(settings.model, JSON.parse(fs.readFileSync(proposed, 'utf8')).model);
    const [group] = settings.hooks.PreToolUse;
    assert.match(group.matcher, /Write/);
    assert.match(group.matcher, /Bash/);
    assert.match(group.matcher, /PowerShell/);
    assert.match(group.hooks[0].command, /\$CLAUDE_PROJECT_DIR\/system\/scripts\/guard\.mjs/);
    const text = fs.readFileSync(target, 'utf8');
    assert.ok(!text.includes(sandbox.root) && !text.includes(fs.realpathSync.native(sandbox.root)), 'no absolute path');
    assert.equal(settingsEntry().guard, 'minimal');

    const wrong = runJson(applySettings, ['--guard', 'strict'], { env: sandbox.env });
    assert.equal(wrong.status, 2);
    assert.match(wrong.json.error, /profil du garde-fou inconnu/);
  } finally {
    sandbox.cleanup();
  }
});
