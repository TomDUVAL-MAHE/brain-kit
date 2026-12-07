# Tool layers

The brain itself is plain Markdown in git. This folder holds the thin, tool-specific layer the kit adds on top, and documents what each script writes for each AI tool. Claude Code is the tool the kit is tried with; Copilot and Codex receive their files but are not exercised end to end.

| Tool | In the brain | In the home folder (only if the tool is present) |
|---|---|---|
| Claude Code | `AGENTS.md`, one-line `CLAUDE.md`, `.claude/skills/`, `.claude/settings.json` (step 6, on agreement) | `.claude/skills/`, marked block in `.claude/CLAUDE.md` |
| GitHub Copilot | `AGENTS.md`, `.github/copilot-instructions.md`, `.agents/skills/` | `.agents/skills/`, marked block in `.copilot/copilot-instructions.md` |
| Codex | `AGENTS.md`, `.agents/skills/` | `.agents/skills/`, marked block in `.codex/AGENTS.md` |

A tool counts as present when its configuration folder (`.claude`, `.copilot`, `.codex`) already exists in the home folder. The account-level writes are done by `brain/system/scripts/sync-skills.mjs`; the text of the marked block comes from `brain/system/account-instructions.md`, so the person can edit it and run the `sync` skill again.

Files in this folder:

- `claude-code/settings.json`: the settings proposed at step 6, copied to `.claude/settings.json` in the brain by `install/scripts/apply-settings.mjs`.
- `copilot/copilot-instructions.md`: copied to `.github/copilot-instructions.md` in the brain by `install/scripts/build-brain.mjs`, for Visual Studio, which reads no other instruction file.
- `codex/README.md`: Codex needs no file of its own; this note says why.
