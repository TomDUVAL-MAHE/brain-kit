# Script reference

All scripts are ES modules for Node 20 or later, without dependencies. Each one accepts `--help` and `--json`. Human output is in French because the person installing reads it; JSON keys are in English.

## `install/scripts/doctor.mjs`

Read-only check of the machine. Runs on its own, outside any AI session.

```
node install/scripts/doctor.mjs [--json] [--no-repos] [--target <folder>]
```

Reports the system, the shell, the versions of Node, git, the AI tools and `gh`, whether Obsidian and the AI configuration folders exist, synced folders, write access to the home folder, the global git identity, memory, free disk space, and code repositories found in the usual code folders. `--target` checks a destination for the brain: a synced folder, the kit folder, a git repository or a non-empty folder is refused; a destination inside the Desktop or Documents of the home folder is accepted with a warning (`target.warnings`, check status `warn`), since OneDrive or iCloud often start syncing those later. Both messages propose `<home>/<name>`. Exit code 0 when nothing blocks, 1 otherwise, 2 on a usage error. It never opens personal documents, browsers or mail, and never reads the content of an AI configuration file. The script writes nothing itself, but it asks each tool for its version (`<tool> --version`), and a tool may create its own working folders in the home folder when it is launched.

## `install/scripts/build-brain.mjs`

```
node install/scripts/build-brain.mjs --name <name> --pack <role>[,<role>...]
    [--parent <folder>] [--git-name <name>] [--git-email <email>] [--replace-config] [--date YYYY-MM-DD] [--json]
```

Roles are the folders of `packs/`: `developer`, `designer`, `product`, and `clients` (the client relationship part). Several roles combine, comma separated: their files are added side by side (no two packs may ship the same file) and `system/pack.md` is generated with one section per role; `system/brain.json` then also holds `packs`. One role builds exactly as before.

Creates `<parent>/<name>` (the home folder by default) from `brain/`, the role packs and the Copilot instruction file, replaces the build tokens, writes `system/brain.json`, generates the skill copies, initialises git and makes the first commit, then writes `~/.brain-kit/config.json` and records the brain folder, every brain file outside `.git` and the config in the manifest (see `uninstall.mjs`). It refuses a non-empty destination, a synced folder, a destination inside the kit or inside a git repository, an invalid name, and a machine where another brain is already declared (unless `--replace-config`). When no global git identity exists it needs `--git-name` and `--git-email` and sets them in the brain repository only. A failed build removes what it wrote. `--as-example` builds without git and without the machine config; it exists only to rebuild `example/`.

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

Copies `tool-layers/claude-code/settings.json` to `.claude/settings.json` in the brain. Without `--guard` the file is copied byte for byte. With `--guard <profile>` it adds the hooks of `tool-layers/claude-code/guard.json` (a `PreToolUse` hook running `node "$CLAUDE_PROJECT_DIR/system/scripts/guard.mjs"`, so no absolute path) and `env.BRAIN_HOOKS` set to the profile; the agent passes it only when the person accepts the guard at step 6. `--show` prints the proposal and writes nothing. The proposal allows the skill copy inside the brain only (`--project-only`); syncing to the account keeps asking for confirmation. An existing, different file is kept unless `--force`. Before replacing it, `--force` saves it next to the new one: the settings from before the kit go to `settings.backup.json`, written once and never overwritten, or to a dated copy (below) when the person already has a file of that name, which the kit then never names nor touches; any later version (a file the kit wrote, changed by the person or not) goes to `settings.backup-<YYYYMMDD-HHMMSS>.json`, with `-2`, `-3` appended when the name is taken, unless the same bytes are already in one of these backups (a `settings.backup.json` the kit did not write is not one of them). The output names the backup written (`backup` in `--json`), or the one that already holds the file (`already_saved`), and the backup from before the kit (`origin_backup`): on the first replacement, the copy just written; later, `settings.backup.json` only when the manifest records that the kit wrote it. A written file is recorded in the manifest with its `guard` profile (null without the guard), refreshed on every write, and with its first backup: the copy of the settings from before the kit, or the first dated backup when the kit had created the file.

## `install/scripts/verify.mjs`

```
node install/scripts/verify.mjs [--brain <folder>] [--skip git,config,copies] [--require-profile] [--json]
```

Checks a built brain: expected files, no build token left, no broken internal link, frontmatter on every note, skill format, skill copies identical to their source, a git repository with a commit and `system/telemetry/` ignored, and the machine config pointing at this brain. `--require-profile` also checks that every section of `me/who-i-am.md` is filled in and that the note gives the person's name (a line starting `Je m'appelle`, help lines aside). Exit code 0 when every check passes, 1 otherwise.

## `install/scripts/uninstall.mjs`

```
node install/scripts/uninstall.mjs [--apply] [--json]
```

Undoes the installation outside the brain. Without `--apply` it only prints what it would do. It acts only on the places the kit writes: the instruction files of the three tools, a skill copy directly inside a tool's account skill folder, the folders the sync may create (a tool folder, its skill folder and the folders between them and the home) and its own files in `~/.brain-kit`. Any other path found in the manifest is left in place and reported as refused (`refuse` in `--json`). It reads `~/.brain-kit/manifest.json`, which `build-brain`, `sync-skills` and `apply-settings` keep up to date: one entry per path written, with its kind (`created`, `block-added`, `modified-with-backup`, `dir-created`), its scope (`account`, `brain`, `kit-data`), a SHA-256 hash after the last write (files: bytes; folders: sorted relative paths and bytes), the backup path and the kit commit (null when the kit is not a git checkout). The first record of a path keeps its kind and backup; later runs only refresh the hash (and the `guard` profile), except that `apply-settings` gives its entry a backup the first time a `--force` makes one. Files inside the brain are recorded for the record only: the uninstall never touches the brain. The manifest code lives in `brain/system/scripts/sync-skills.mjs`, which stays standalone in the brain, and `install/scripts/lib/manifest.mjs` re-exports it.

With `--apply`, in this order:

- in an instruction file, every complete `brain-kit` block is removed with the same marker pairing as the sync. If nothing else is left in a file the kit created, the file is removed; if what is left matches the first backup (trailing whitespace aside), the backup is copied back byte for byte; otherwise the rest of the file is kept as is. A file that holds CRLF line endings is written back with CRLF throughout, the kit's block having been written with LF. This is decided on content, not on the hash, because a later sync refreshes the hash of a file the person may have edited;
- an account skill copy is removed only if its hash is unchanged; a changed one stays and is reported;
- folders the sync created are removed when they end up empty, deepest first;
- on Windows, the scheduled tasks of the backup and of the company base (`brain-kit-sauvegarde`, `brain-kit-socle`, or the name stored as `task_name`) are deleted with the same code as their `unschedule` command, only while `backup.json` or `socle.json` is still there; a task that cannot be deleted is reported and keeps its settings file. The backups already made and the `socle/` copy in the brain are never removed;
- in `~/.brain-kit`, only what the kit writes there is removed (`config.json`, `manifest.json`, `backups/`, `backup.json`, `socle.json`); the telemetry plugin's files (`telemetry.json`, `telemetry-settings.json`, `telemetry-state/`, `telemetry/`) and anything else stay, and the folder is removed only when it ends up empty.

Nothing inside the brain folder is touched, not even `.claude/settings.json` written by `apply-settings` or its backups: the script prints where the brain and its settings are (`brains` and `brain_settings` in `--json`), and the person removes them if they want. Without a manifest (an installation made before it existed) the script says so, removes the complete blocks it finds in the instruction files of the three tools, and lists the skill copies it finds (marked `.brain-kit-copy`) without removing them.

## `install/scripts/state.mjs`

```
node install/scripts/state.mjs init | show | set <n> <status> [--note "..."] | choice <key> <value> | move [--brain <folder>] | report
```

Keeps the installation state: thirteen steps, each `todo`, `in_progress`, `ok`, `blocked` or `not_for_role`. A step cannot start while an earlier one is unsettled; `blocked` and `not_for_role` need a reason. The state starts in `.install-state.json` in the kit folder, then `move` puts it in `system/install-state.json` in the brain (with a generated `install-state.md` view), because the kit is removed at the end. `report` writes `system/install-report.md`. The state never holds an absolute path.

## `brain/system/scripts/guard.mjs`

Optional Claude Code `PreToolUse` hook, wired by `apply-settings --guard`. It lives in the brain because the kit is removed after the installation, and stays standalone. It reads the hook input on stdin and finds the brain from its own location. The profile comes from `BRAIN_HOOKS` (set in the `env` of the brain settings):

- `off` does nothing.
- `minimal`, the default and the fallback for an unknown value, denies a `Write`, `Edit`, `MultiEdit` or `NotebookEdit` inside the brain whose added text holds a recognisable secret, unless that exact match is already in the file: an `sk-` key, a GitHub, Slack or AWS key, a JWT, a Bearer token, a private key header; `password`, `passwd`, `pwd`, `mdp` or `mot de passe` followed by `:` or `=` and a value of six characters or more holding a digit or a symbol; `api_key`, `access_key`, `secret_key`, `client_secret`, `access_token`, `auth_token`, `refresh_token`, `api_token`, `token` or `secret`, alone or after `_` or `-` in a longer name (`OPENAI_API_KEY`, `MY_TOKEN`), followed by `:` or `=` and a value of sixteen characters or more mixing letters and digits; a password in an address (`scheme://user:password@host`). A value is let through when it starts like a variable or a placeholder (`$`, `<`, `{`, `%`), looks like a path, repeats one character, or names an environment variable or a secret manager (`env`, `environ`, `getenv`, `op://`, a vault, a keychain, Bitwarden, 1Password, KeePass, LastPass, Dashlane, a « gestionnaire »); in an address, also when it is a placeholder word (`pass`, `password`, `pwd`, `mdp`, `secret`, `token`). The deny reason names the kind of secret, never its value.
- `standard` is `minimal` plus an `ask` before a change to the brain's `AGENTS.md` or `.claude/settings.json`, and, in a `Bash` or `PowerShell` tool call:
  - before a recursive delete whose target is the brain, a path inside it or a folder above it: `rm -r`, `-R` or `--recursive`; `Remove-Item`, `ri`, `del`, `erase`, `rd`, `rmdir` and, in a Windows line, `rm` with `-Recurse` or any prefix of it (`rm` there also with `-r`, `-rf` or `--recursive`); `rd /s`, `rmdir /s`, `del /s`, `erase /s`; `find ... -delete`; `xargs` running one of these. Command names from cmd and PowerShell ignore case, and the guard looks inside `bash -c`, `sh -c`, `zsh -c`, `dash -c`, `cmd /c` and `powershell -Command` or `pwsh -c`, after `sudo`, `env`, `command`, `exec`, `nohup`, `time`, the shell words `if`, `then`, `else`, `elif`, `do`, `while`, `until`, `!` and variable assignments. It reads a bash group `{ ...; }` and, in a Windows line, a script block, also glued to a word (`& { ... }`, `Where-Object { ... }`, `%{ ... }`, `try{ ... }`), as commands of their own; `${...}`, `@{...}` and `{}` are not blocks. A redirection (`2>&1`, `*>&1`, `>&2`, `2>&-`, `&>file`, `2>/dev/null`, `2>$null`) is neither a separator nor a target, and `|&` in bash is a pipe. A delete that reads its input (`Remove-Item` and its aliases in a Windows line, a command run by `xargs`) takes the paths named earlier in the pipeline as its targets, and the current folder when there are none; `rm` and `find -delete` in a bash line do not read their input, so these paths do not count for them;
  - before a delete that reads its input, even without `-r` or `-Recurse`, when a recursive listing earlier in the pipeline names the brain, a path inside it or a folder above it: `find`, `ls -R` or `--recursive`, and in a Windows line `Get-ChildItem`, `gci`, `ls` or `dir` with `-Recurse` (or a prefix of it) or `/s` (`find ~/second-brain -type f | xargs rm -f`, `gci -Recurse ~/second-brain | Remove-Item`);
  - before a `git push` run inside the brain with `--force`, `--force-with-lease`, `--force-if-includes`, `-f`, a `+ref`, `--mirror`, `--delete`, `-d` or a `:ref`.

  To place a target it follows `cd` and `pushd` (and `chdir`, `Set-Location`, `sl`, `Push-Location` in a Windows line) and `git -C`, expands `~`, `$HOME`, `$NAME`, `${NAME}`, `$env:NAME`, `${env:NAME}` and `%NAME%` (HOME falls back to USERPROFILE, then to the system home folder; a Windows line ignores the case of the name), cuts a glob back to its folder, and on Windows reads a Git Bash path `/c/...` as `C:\...`. A target it cannot resolve (an unknown variable, a command substitution) counts as the brain when the command runs inside the brain. A `PowerShell` tool call, and the line given to `cmd /c` or `powershell -Command`, is read as a Windows line: a backslash is a path separator, never an escape. In a Windows line, `$_` and `$PSItem` are left unresolved. It does not see what a script file, an alias or a function of the person deletes, nor `find -exec rm`. Inside `ForEach-Object { Remove-Item -Recurse $_ }` it does not follow the items of the pipeline into `$_`: that delete counts only when the command runs inside the brain.

When it lets an action through it prints nothing and never answers `allow`, so the usual permissions still apply; on a malformed input or its own error it exits 0 silently.

## `brain/system/scripts/backup.mjs`

Standalone, it stays in the brain.

```
node system/scripts/backup.mjs run [--to <folder>] [--keep 7] [--json]
node system/scripts/backup.mjs schedule [--to <folder>] [--time 17:00] [--dry-run] [--json]
node system/scripts/backup.mjs unschedule | status [--json]
node system/scripts/backup.mjs restore --from <file.bundle> --to <folder> [--json]
```

`run` commits pending changes first (`Sauvegarde du <date>`; when git has no `user.name` or `user.email`, the identity is passed with `-c` for that commit only, no git config is written), then writes `git bundle create --all` under a temporary name, checks it with `git bundle verify`, renames it to `cerveau-YYYY-MM-DD-HHMM.bundle` and keeps the `--keep` newest. Only files matching that pattern are ever deleted. It refuses a folder inside the brain. The result of the last run is stored in `~/.brain-kit/backup.json`, which also holds the folder, the time and the task name.

`schedule` defaults to `<OneDriveCommercial or OneDrive>/brain-kit-backups/<brain folder name>`. On Windows it registers a task with `schtasks /Create /XML`, as the current user, without elevation: daily trigger, `StartWhenAvailable`, allowed on battery, action `conhost.exe --headless "<node>" "<backup.mjs>" run` so that no window opens. On macOS and Linux it only stores the settings for now. `--dry-run` writes nothing and returns the task XML.

`restore` clones the bundle into an empty or missing folder, removes the `origin` remote the clone points to, and writes `~/.brain-kit/config.json` when it is missing or points to a brain that no longer exists.

## `install/scripts/socle-init.mjs`

```
node install/scripts/socle-init.mjs --to <folder> --admin "<name>" [--date YYYY-MM-DD] [--dry-run] [--json]
```

Copies `socle-template/` into an empty or missing folder, with `<name>` as the first person allowed on the whole base (`AUTORISES.md`). The template folders other than `_templates/`, `_proposals/`, `_history/` and the root files are a starting point that each company adapts.

## `brain/system/scripts/socle.mjs`

Standalone, it stays in the brain. Settings live in `~/.brain-kit/socle.json` (`share`, `author`, result of the last refresh, task name); proposals made while the share is unreachable wait in `~/.brain-kit/socle-propositions/`.

```
node system/scripts/socle.mjs config --share <folder> --author "<name>"
node system/scripts/socle.mjs pull | push | list | status
node system/scripts/socle.mjs propose --doc <path.md> --subject "<subject>" --body <file> [--dry-run]
node system/scripts/socle.mjs validate --proposal <file> [--dry-run]
node system/scripts/socle.mjs apply --proposal <file> --content <file> [--dry-run]
node system/scripts/socle.mjs reject --proposal <file> --reason "<why>"
node system/scripts/socle.mjs check [--mirror]
node system/scripts/socle.mjs schedule [--time 12:00] [--dry-run] | unschedule
```

- `pull` mirrors the text files of the share (`.md`, `.txt`, `.csv`, `.json`, `.yml`, `.yaml`; not `_proposals/` nor `_history/`) into `socle/` of the brain, read-only, and removes what disappeared. Other files are listed, relative to the base, in `socle/_hors-copie.md`; no absolute path is written in the brain. It first sends the proposals waiting on the machine. The share gets `--timeout` milliseconds (8000 by default) to answer; past that, the last copy stays and the failure is recorded.
- `propose` refuses a path outside the base, under a `_` folder or not ending in `.md`, and any text where the filter finds a password, a key or token, a French social security number, an IBAN, a phone number or an email address. It writes `_proposals/YYYY-MM-DD-<author>-<subject>.md`.
- Rights, checked by `validate`, `apply` and `reject`: the author must be in `autorises` or be the `referent` of the target document, or be in `AUTORISES.md`; `apply` also accepts a proposal whose `valide_par` (with `valide_le`) is such a person. Only people of `AUTORISES.md` create a document or change `autorises` and `referent`; for anyone else these two fields are kept from the current version.
- `apply` copies the current version to `_history/<folder>/<name>--YYYY-MM-DD.md` (`-HHMMSS` added when that file already exists the same day; an existing version is never overwritten), writes the new content with `modifie_le`, `modifie_par` and `version` updated and the required fields checked, adds a line under the marker of `CHANGELOG.md`, and moves the proposal to `_proposals/_applied/`.
- `schedule` registers the Windows task `brain-kit-socle` (at the current user's logon after two minutes, and daily), same principles as the backup task. The logon trigger names the current user, since a trigger for any user needs elevation; if the machine still refuses it, the task is registered with the daily trigger only.
- `pull`, `propose` and the commands that write on the share refuse a folder without `AUTORISES.md` at its root: pointed at a whole company share, the mirror would copy far more than the base.

`brain/system/scripts/lib/` holds what the two scheduled scripts share: the Windows task XML and `schtasks` calls, and a small YAML header reader and writer.

## `brain/system/scripts/usage.mjs`

```
node system/scripts/usage.mjs [--days <n>] [--json]
```

On-demand usage summary read from the Claude Code session logs on the machine (`~/.claude/projects/`, or `CLAUDE_CONFIG_DIR`): sessions, prompts, tokens per model, tool calls and errors, skills launched, per day and per working folder. No hook, nothing sent, no prompt text in the output. The log format is not a documented contract, so every field is read defensively. When the telemetry plugin is enabled the script computes nothing and says so.
