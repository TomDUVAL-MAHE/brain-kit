# Codex layer

Codex reads `AGENTS.md` natively and discovers skills in `.agents/skills/`, so the brain needs no Codex-specific file. The account-level block goes to `.codex/AGENTS.md` in the home folder when that folder exists.

Not written by the kit: MCP servers (Codex declares them in its own TOML configuration) and subagents (one TOML file per agent). See `install/tools/codex.md` for what the install agent tells the person.
