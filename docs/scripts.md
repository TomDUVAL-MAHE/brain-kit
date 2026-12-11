# Script reference

All scripts are ES modules for Node 20 or later, without dependencies. Each one accepts `--help` and `--json`. Human output is in French because the person installing reads it; JSON keys are in English.

## `install/scripts/doctor.mjs`

Read-only check of the machine. Runs on its own, outside any AI session.

```
node install/scripts/doctor.mjs [--json] [--no-repos] [--target <folder>]
```

Reports the system, the shell, the versions of Node, git, the AI tools and `gh`, whether Obsidian and the AI configuration folders exist, synced folders, write access to the home folder, the global git identity, memory, free disk space, and code repositories found in the usual code folders. `--target` checks a destination for the brain. Exit code 0 when nothing blocks, 1 otherwise, 2 on a usage error. It never opens personal documents, browsers or mail, and never reads the content of an AI configuration file. The script writes nothing itself, but it asks each tool for its version (`<tool> --version`), and a tool may create its own working folders in the home folder when it is launched.

## `install/scripts/build-brain.mjs`

```
node install/scripts/build-brain.mjs --name <name> --pack <developer|designer|product>
    [--parent <folder>] [--git-name <name>] [--git-email <email>] [--replace-config] [--date YYYY-MM-DD] [--json]
```

Creates `<parent>/<name>` (the home folder by default) from `brain/`, the role pack and the Copilot instruction file, replaces the build tokens, writes `system/brain.json`, generates the skill copies, initialises git and makes the first commit, then writes `~/.brain-kit/config.json` and records the brain folder, every brain file outside `.git` and the config in the manifest (see `uninstall.mjs`). It refuses a non-empty destination, a synced folder, a destination inside the kit or inside a git repository, an invalid name, and a machine where another brain is already declared (unless `--replace-config`). When no global git identity exists it needs `--git-name` and `--git-email` and sets them in the brain repository only. A failed build removes what it wrote. `--as-example` builds without git and without the machine config; it exists only to rebuild `example/`.

## `install/scripts/sync-skills.mjs`

Launcher for `system/scripts/sync-skills.mjs` inside the brain (`--brain <folder>`, or the brain declared in the machine config). Other options are passed through.

```
node system/scripts/sync-skills.mjs [--project-only] [--tools claude-code,copilot,codex] [--dry-run] [--json]
```

Copies `system/skills/` to `.claude/skills/` and `.agents/skills/` in the brain, then, unless `--project-only`, to the account-level skill folders of the tools present, and writes a marked block into each tool's account instruction file. An existing instruction file is backed up under `~/.brain-kit/backups/<timestamp>/` and only the marked block is added or replaced. A skill folder the script did not write (no `.brain-kit-copy` marker) is never overwritten; it is reported as a conflict. When it writes at account level for the brain declared in `~/.brain-kit/config.json`, it records each account skill copy, instruction file and created folder in the manifest; `--project-only` and `--dry-run` record nothing. The declared brain is compared after resolving links and aliases, ignoring case on Windows and macOS; when another brain is declared, the script records nothing and says so in one line (`manifest.recorded: false` and `manifest.declared_brain` in `--json`).

## `install/scripts/apply-settings.mjs`

```
node install/scripts/apply-settings.mjs [--brain <folder>] [--guard minimal|standard] [--show] [--force] [--json]
```

Copies `tool-layers/claude-code/settings.json` to `.claude/settings.json` in the brain. Without `--guard` the file is copied byte for byte. With `--guard <profile>` it adds the hooks of `tool-layers/claude-code/guard.json` (a `PreToolUse` hook running `node "$CLAUDE_PROJECT_DIR/system/scripts/guard.mjs"`, so no absolute path) and `env.BRAIN_HOOKS` set to the profile; the agent passes it only when the person accepts the guard at step 6. `--show` prints the proposal and writes nothing. The proposal allows the skill copy inside the brain only (`--project-only`); syncing to the account keeps asking for confirmation. An existing, different file is kept unless `--force`. Before replacing it, `--force` saves it next to the new one: the settings from before the kit go to `settings.backup.json`, written once and never overwritten; any later version (a file the kit wrote, changed by the person or not) goes to `settings.backup-<YYYYMMDD-HHMMSS>.json`, with `-2`, `-3` appended when the name is taken, unless the same bytes are already in one of these backups. The output names the backup written (`backup` in `--json`), or the one that already holds the file (`already_saved`), and the backup from before the kit (`origin_backup`). A written file is recorded in the manifest with its `guard` profile (null without the guard), refreshed on every write, and with its first backup: `settings.backup.json`, or the first dated backup when the kit had created the file.

## `install/scripts/verify.mjs`

```
node install/scripts/verify.mjs [--brain <folder>] [--skip git,config,copies] [--require-profile] [--json]
```

Checks a built brain: expected files, no build token left, no broken internal link, frontmatter on every note, skill format, skill copies identical to their source, a git repository with a commit and `system/telemetry/` ignored, and the machine config pointing at this brain. `--require-profile` also checks that every section of `me/who-i-am.md` is filled in. Exit code 0 when every check passes, 1 otherwise.

## `install/scripts/uninstall.mjs`

```
node install/scripts/uninstall.mjs [--apply] [--json]
```

Undoes the installation outside the brain. Without `--apply` it only prints what it would do. It reads `~/.brain-kit/manifest.json`, which `build-brain`, `sync-skills` and `apply-settings` keep up to date: one entry per path written, with its kind (`created`, `block-added`, `modified-with-backup`, `dir-created`), its scope (`account`, `brain`, `kit-data`), a SHA-256 hash after the last write (files: bytes; folders: sorted relative paths and bytes), the backup path and the kit commit (null when the kit is not a git checkout). The first record of a path keeps its kind and backup; later runs only refresh the hash. Files inside the brain are recorded for the record only: the uninstall never touches the brain. The manifest code lives in `brain/system/scripts/sync-skills.mjs`, which stays standalone in the brain, and `install/scripts/lib/manifest.mjs` re-exports it.

With `--apply`, in this order:

- in an instruction file, every complete `brain-kit` block is removed with the same marker pairing as the sync. If nothing else is left in a file the kit created, the file is removed; if what is left matches the first backup (trailing whitespace aside), the backup is copied back byte for byte; otherwise the rest of the file is kept as is. This is decided on content, not on the hash, because a later sync refreshes the hash of a file the person may have edited;
- an account skill copy is removed only if its hash is unchanged; a changed one stays and is reported;
- folders the sync created are removed when they end up empty, deepest first;
- in `~/.brain-kit`, only what the kit writes there is removed (`config.json`, `manifest.json`, `backups/`); the telemetry plugin's files (`telemetry.json`, `telemetry-settings.json`, `telemetry-state/`, `telemetry/`) and anything else stay, and the folder is removed only when it ends up empty.

Nothing inside the brain folder is touched, not even `.claude/settings.json` written by `apply-settings` or its backups: the script prints where the brain and its settings are (`brains` and `brain_settings` in `--json`), and the person removes them if they want. Without a manifest (an installation made before it existed) the script says so, removes the complete blocks it finds in the instruction files of the three tools, and lists the skill copies it finds (marked `.brain-kit-copy`) without removing them.

## `install/scripts/state.mjs`

```
node install/scripts/state.mjs init | show | set <n> <status> [--note "..."] | choice <key> <value> | move [--brain <folder>] | report
```

Keeps the installation state: eleven steps, each `todo`, `in_progress`, `ok`, `blocked` or `not_for_role`. A step cannot start while an earlier one is unsettled; `blocked` and `not_for_role` need a reason. The state starts in `.install-state.json` in the kit folder, then `move` puts it in `system/install-state.json` in the brain (with a generated `install-state.md` view), because the kit is removed at the end. `report` writes `system/install-report.md`. The state never holds an absolute path.

## `brain/system/scripts/guard.mjs`

Optional Claude Code `PreToolUse` hook, wired by `apply-settings --guard`. It lives in the brain because the kit is removed after the installation, and stays standalone. It reads the hook input on stdin and finds the brain from its own location. The profile comes from `BRAIN_HOOKS` (set in the `env` of the brain settings): `off` does nothing; `minimal`, the default and the fallback for an unknown value, denies a `Write`, `Edit`, `MultiEdit` or `NotebookEdit` inside the brain whose added text holds a recognisable secret (`sk-` keys, GitHub, Slack and AWS keys, JWT, Bearer tokens, private keys, `password=` or `mot de passe :` followed by a value with a digit or a symbol), unless that exact match is already in the file; `standard` adds `ask` before a change to the brain's `AGENTS.md` or `.claude/settings.json`, before a recursive delete of a path inside the brain or above it, in a `Bash` or `PowerShell` tool call (`rm -r`, `rmdir /s` or `rd /s`, `Remove-Item -Recurse` or any prefix of `-Recurse`, also inside `cmd /c` and `powershell -Command`, case ignored), and before a forced `git push` run inside the brain (`cd` and `git -C` are followed). A `PowerShell` tool call is read as a Windows line: a backslash is a path separator, never an escape. The deny reason names the kind of secret, never its value. When it lets an action through it prints nothing and never answers `allow`, so the usual permissions still apply; on a malformed input or its own error it exits 0 silently.

## `brain/system/scripts/usage.mjs`

```
node system/scripts/usage.mjs [--days <n>] [--json]
```

On-demand usage summary read from the Claude Code session logs on the machine (`~/.claude/projects/`, or `CLAUDE_CONFIG_DIR`): sessions, prompts, tokens per model, tool calls and errors, skills launched, per day and per working folder. No hook, nothing sent, no prompt text in the output. The log format is not a documented contract, so every field is read defensively. When the telemetry plugin is enabled the script computes nothing and says so.
