# Claude Code layer

`settings.json` is the project settings file proposed for the brain at step 6: the model and effort level, and a short allow list (reading notes, local git commands, the two brain scripts). It never enables a mode that removes confirmations. `install/scripts/apply-settings.mjs --show` prints it; without `--show` the script copies it to `.claude/settings.json` in the brain.

The kit root has its own `.claude/settings.json` for the install session: same model and effort, and an allow list limited to the read-only kit scripts. Scripts that write (`build-brain`, `sync-skills`, `apply-settings`) still ask for confirmation.
