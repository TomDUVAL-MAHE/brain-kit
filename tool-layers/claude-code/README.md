# Claude Code layer

`settings.json` is the project settings file proposed for the brain at step 6: the model and effort level, and a short allow list (reading notes, local git commands, the skill copy inside the brain with `--project-only`, and the usage summary). Syncing skills to the account is not on the list, so it still asks. It never enables a mode that removes confirmations. `install/scripts/apply-settings.mjs --show` prints it; without `--show` the script copies it to `.claude/settings.json` in the brain. `guard.json` holds the optional guard hook, merged in only with `--guard` (see `docs/scripts.md`).

The kit root has its own `.claude/settings.json` for the install session: same model and effort, and an allow list limited to `doctor`, `verify`, `state` (which only writes the installation state) and the `--dry-run` and `--show` modes. Scripts that create the brain or touch the account (`build-brain`, `sync-skills`, `apply-settings`) still ask for confirmation.
