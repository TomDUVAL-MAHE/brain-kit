# Developing the kit

The root `AGENTS.md` turns a session opened in this folder into the install agent, but only when the person asks for an installation. If you are here to change the kit, you are not that agent: do not run an installation, do not take the concierge voice described in `brain/AGENTS.md`, and never run the scripts against your real home folder.

## Layout

| Path | What it is |
|---|---|
| `AGENTS.md`, `CLAUDE.md`, `install/*.md`, `.claude/skills/install/` | the install agent: its rules, the thirteen steps, the sheets per system and per tool |
| `install/scripts/` | the Node scripts the agent calls (`doctor`, `build-brain`, `sync-skills`, `apply-settings`, `verify`, `uninstall`, `state`) |
| `brain/` | the template copied into every brain, including the scripts that stay in the brain (`brain/system/scripts/`) |
| `packs/<role>/files/` | the notes, templates and skills added for a role; roles combine, so two packs never ship the same file, except `system/pack.md`, generated when there are several |
| `tool-layers/` | the thin layer per AI tool |
| `socle-template/` | the empty company base that `socle-init` lays on a share; it never names a real company, share or person |
| `example/` | a brain built by `build-brain` and filled in for an invented person |
| `tests/` | `node:test` suites, run on Windows, macOS and Linux in CI |
| `docs/` | this documentation |

## Rules

- Node 20 or later, no npm dependency, no bash or PowerShell script. Use `path.join` and `os.homedir()`; never write a path separator or an absolute path by hand; copy files, never symlink.
- Text read by the end user (the brain, the skills, the install agent, script output, the README) is in French, without em dashes. Code, comments, tests, file names and `docs/` are in English.
- The repository is public. No real person, company or customer name, no real session data, no machine path. Fixtures are fabricated.
- Scripts that live in `brain/system/scripts/` must stay standalone: the kit folder is removed after the installation.
- A built brain never stores an absolute path. Only `~/.brain-kit/config.json`, `~/.brain-kit/manifest.json` and the account instruction files hold the brain path.

## Tests

```
npm test
```

runs `node --test --test-concurrency=1`. Every test that touches the home folder goes through `tests/helpers/sandbox.mjs`, which redirects `HOME`, `USERPROFILE` and the global git configuration to a temporary folder. Do not write a test that reads or writes the real home folder.

To try the chain by hand without touching your own configuration, redirect the home folder for the command:

```
HOME="$(mktemp -d)" node install/scripts/doctor.mjs
```

## Changing the proposed model

The model and effort proposed at step 6 come from `tool-layers/claude-code/settings.json`, the single source: `apply-settings` copies it as is. The kit's own `.claude/settings.json` must stay a static file, so it repeats them, and so do `AGENTS.md` (rule 7), `install/steps.md` (step 6) and `install/tools/claude-code.md`. Change the source, then run `npm test`: `tests/install-agent.test.mjs` names every mention that no longer matches.

## Rebuilding the example

`example/` is the output of

```
node install/scripts/build-brain.mjs --name example --parent . --pack product --as-example --date 2026-11-02
```

followed by hand-written content. After changing a skill, a brain script or a template, copy the change into `example/` (the tests compare them) and run `node example/system/scripts/sync-skills.mjs --project-only`.

## Contract with the telemetry plugin

The kit writes `~/.brain-kit/config.json` as `{ "version": 1, "brain_path": "<absolute path>" }`. The optional telemetry plugin (a separate repository) reads it and writes `~/.brain-kit/telemetry.json`. When that file exists with `"enabled": true`, the `my-usage` and `weekly-review` skills of the brain hand over to the plugin and `usage.mjs` computes nothing. Do not add fields to `config.json`.

The company base script keeps its settings in `~/.brain-kit/socle.json`, and its read-only copy in `socle/` of the brain, which `.gitignore` excludes and `verify` skips (its files still count as link targets). The backup script of the brain keeps its own settings in `~/.brain-kit/backup.json` (folder, time, task name, result of the last run), for the same reason: a built brain never stores an absolute path.

The `learn` skill of the brain reads the plugin's `instincts.json` (schema 1), found through `cards_path` in `~/.brain-kit/telemetry.json`, and files the rules of accepted instincts into the brain after the person says yes. It only reads that file: the contract is `docs/instincts-schema.md` in the plugin repository, not repeated here. The ids already filed go to `system/learned.json` in the brain. The plugin's `weekly-review` accepts an instinct; `learn` files it.
