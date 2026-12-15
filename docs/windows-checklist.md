# Windows checklist

The scripts are tested on `windows-latest` in CI, but CI is not a real workstation: no OneDrive, no company policy, no desktop app. This checklist is what to run on a real Windows machine, and what you should see. Run it in PowerShell, from the unzipped kit folder. The sample outputs below are written by hand to show the shape; yours will differ in versions and paths.

In parts 1 to 4 the kit's scripts write nothing outside a temporary folder. Part 3 asks each installed tool for its version, and a tool may create its own working folders when it is launched.

## 1. Prerequisites

```powershell
node --version
git --version
```

Expected: Node 20 or later, and any git version. If one is missing, follow `install/os/windows.md`.

## 2. Test suite

```powershell
npm test
```

Expected, at the end of the output:

```
# pass <number of tests>
# fail 0
```

Any `not ok` line is a finding: copy the whole block for that test.

## 3. Machine check

```powershell
node install/scripts/doctor.mjs
echo $LASTEXITCODE
```

Expected: exit code `0` and a report shaped like this.

```
Contrôle du poste (lecture seule)

Système : win32 10.0.22631 (x64)
Shell : C:\WINDOWS\system32\cmd.exe
Dossier personnel : C:\Users\<you>

[ok] Node 22.11.0
[ok] git version 2.47.0.windows.1
[ok] identité git : <name> <email>
[ok] le dossier personnel est inscriptible
[ok] mémoire du poste : 16 Go
[info] dossiers synchronisés à éviter : C:\Users\<you>\OneDrive
...
Résultat : le poste est prêt.
```

Check by eye:

- OneDrive appears under "dossiers synchronisés à éviter" if the machine uses it.
- The `claude` line says either the version or that the command is not in the PATH (normal with the desktop app only).
- No personal file name appears anywhere in the report.

Then check that a synced destination is refused:

```powershell
node install/scripts/doctor.mjs --target "$env:OneDrive\second-brain"
echo $LASTEXITCODE
```

Expected: a `[bloquant]` line that says the location is in a synced folder, and exit code `1`. Skip this if the machine has no OneDrive.

## 4. Full chain in a throwaway home folder

This redirects the home folder for the current PowerShell window only, so the real `.claude` folder and the real configuration are not touched.

```powershell
$sandbox = Join-Path $env:TEMP "brain-kit-check"
New-Item -ItemType Directory -Force "$sandbox\.claude" | Out-Null
$env:USERPROFILE = $sandbox

node install/scripts/doctor.mjs --target "$sandbox\Mon cerveau"
node install/scripts/build-brain.mjs --name "Mon cerveau" --pack developer --git-name "Test Person" --git-email "test.person@example.com"
node install/scripts/sync-skills.mjs
node install/scripts/apply-settings.mjs
node install/scripts/verify.mjs
echo $LASTEXITCODE
```

Expected:

- `build-brain` prints `Cerveau créé : <sandbox>\Mon cerveau`, the pack, a file count and a short commit id.
- `sync-skills` lists the sixteen skills, three target folders with `copiés : 16` or `inchangés : 16`, and `CLAUDE.md : créé`.
- `verify` ends with `Résultat : le cerveau est conforme.` and the exit code is `0`.

Look at what was written:

```powershell
Get-Content "$sandbox\.brain-kit\config.json"
Get-Content "$sandbox\.claude\CLAUDE.md"
git -C "$sandbox\Mon cerveau" log --oneline
Get-ChildItem "$sandbox\Mon cerveau" -Force
```

Expected: a `config.json` with `version` and `brain_path` only; a `CLAUDE.md` that holds one block between `<!-- brain-kit:start -->` and `<!-- brain-kit:end -->` with the brain path; one commit; the folders `me`, `projects`, `people`, `journal`, `knowledge`, `templates`, `system`, plus `.claude`, `.agents`, `.github` and `.git`.

Close this PowerShell window when done (the redirection ends with it), then delete the folder from a new window:

```powershell
Remove-Item -Recurse -Force (Join-Path $env:TEMP "brain-kit-check")
```

## 5. Installation led by the agent

This is the real thing and it writes to the real home folder: do it on a machine where that is wanted.

1. Open the kit folder in the Claude desktop app (Code tab) or in Claude Code.
2. Say: `installe mon second cerveau`.
3. Follow the thirteen steps.

What to watch for and note:

| Step | What should happen | Note if |
|---|---|---|
| 1 | The agent announces thirteen steps and asks about terminal and git comfort | it starts writing before asking |
| 2 | It shows the `doctor` report before anything else | a command fails with a path or quoting error |
| 3 | It proposes `C:\Users\<you>\second-brain` and refuses a OneDrive folder | it accepts a synced folder |
| 4 | `build-brain`, `sync-skills`, `state move`, `verify` run without error | any of them fails; copy the message |
| 5 | Obsidian is offered, not imposed | |
| 6 | Settings are shown before being written | |
| 7 | Connectors: note which ones the company allows | a connector is blocked by policy |
| 8 | The company base path is asked (or read from `company.md`), `socle\` is filled read-only, the `brain-kit-socle` task is shown before being created | the share cannot be reached; copy the `pull` message |
| 9 | The person's name is noted; a trial proposal is shown with `--dry-run` and nothing is written on the share without a yes | |
| 10 | One question at a time, then `me\who-i-am.md` is written | |
| 11 | A first usage report is shown; the plugin is offered and can be refused | |
| 12 | The tests of `install/tests.md` | which tests fail |
| 13 | `system\install-report.md` exists; "qui suis-je ?" answers in a new session opened on the brain | |

## 6. Daily backup, by hand on a real machine

CI creates and deletes the task, but cannot check that it runs at the right time, without a window, on a machine without administrator rights. Do this on a real Windows machine, logged in as a normal user, with OneDrive set up.

1. Build a brain (part 4 or part 5), then from the brain folder:

   ```powershell
   node system/scripts/backup.mjs schedule --dry-run
   node system/scripts/backup.mjs schedule
   schtasks /Query /TN brain-kit-sauvegarde /V /FO LIST
   ```

   Expected: the dry run proposes `<OneDrive>\brain-kit-backups\<brain name>` and writes nothing; `schedule` prints `Tâche planifiée créée`, with no UAC prompt; the query shows the task, next run today or tomorrow at 17:00, run as the current user.
2. Run the task now and watch the screen:

   ```powershell
   schtasks /Run /TN brain-kit-sauvegarde
   node system/scripts/backup.mjs status
   ```

   Expected: **no console window appears, not even for a moment**. A few seconds later `status` shows a successful last backup and one `cerveau-<date>-<time>.bundle` file. If a window flashes, note the Windows version (`winver`): `conhost.exe --headless` is the part to check.
3. No git identity: run `git config --global --get user.name`. If it prints nothing, edit a note, run `schtasks /Run /TN brain-kit-sauvegarde` again and check that `status` is still successful and `git log -1` shows `Sauvegarde du <date>`.
4. Catch up: in the Task Scheduler, open the task and check that "Run task as soon as possible after a scheduled start is missed" is ticked and "Start the task only if the computer is on AC power" is not. To try it for real, shut the machine down before 17:00 and start it after: a new bundle appears within a few minutes of logging in.
5. Restore into a new folder and check the history:

   ```powershell
   node system/scripts/backup.mjs restore --from "<the newest .bundle>" --to "$env:USERPROFILE\cerveau-restaure"
   git -C "$env:USERPROFILE\cerveau-restaure" log --oneline
   ```

6. Clean up: `node system/scripts/backup.mjs unschedule`, then check `schtasks /Query /TN brain-kit-sauvegarde` fails, and delete `cerveau-restaure`. If `restore` pointed `.brain-kit\config.json` at the restored folder, put it back with `node install/scripts/build-brain.mjs` or by editing `brain_path`.

## 7. Company base on a real share, by hand

CI checks the base with a local folder, and its Windows runners are administrators. A real SMB share, and a task created by a standard user, can only be checked on a machine of the company network, logged in as a normal user. Use a test folder on the share, never the team's real base.

1. `Test-Path "<share path>\socle-test"` must be `False`, and `Test-Path "<share path>"` `True`.
2. From the kit folder, with a brain built: `node install/scripts/socle-init.mjs --to "<share path>\socle-test" --admin "<your name>"`.
3. From the brain folder:

   ```powershell
   node system/scripts/socle.mjs config --share "<share path>\socle-test" --author "<your name>"
   node system/scripts/socle.mjs pull
   node system/scripts/socle.mjs schedule
   schtasks /Run /TN brain-kit-socle
   node system/scripts/socle.mjs status
   ```

   Expected: `schedule` says the task runs daily **and at logon**, with no UAC prompt (if it says the logon trigger was refused, note it: the daily run with catch-up still works); `socle\` appears in the brain with read-only files; no window appears when the task runs; `status` shows a successful refresh. Log off and on again: two minutes later, `status` shows a new refresh.
4. Disconnect from the network (or VPN), run `node system/scripts/socle.mjs pull`. Expected: an error that says the base cannot be reached within about ten seconds, and `socle\` still readable.
5. Clean up: `node system/scripts/socle.mjs unschedule`, then delete `socle-test` on the share.

## What to send back

- The failing test blocks from part 2, if any.
- The exit codes of parts 3 and 4.
- For part 6: whether a window appeared, the Windows version, and the `status` output.
- For part 7: how long `pull` took with and without the network, and the `status` output.
- The exact message of any script that failed, with the command that was run.

The `doctor` report holds machine paths and the git identity: share it privately, never in a public issue.
