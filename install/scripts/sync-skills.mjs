#!/usr/bin/env node
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { homeDir, isFile } from './lib/platform.mjs';
import { readConfig } from './lib/brain.mjs';

// The real script lives in the brain so that the sync skill keeps working once the kit is removed.
const args = process.argv.slice(2);
let brain = null;
const forwarded = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--brain') brain = args[(i += 1)];
  else if (args[i].startsWith('--brain=')) brain = args[i].slice(8);
  else forwarded.push(args[i]);
}
const helpOnly = forwarded.includes('--help');
brain = brain ? path.resolve(brain) : readConfig(homeDir())?.brain_path;
const script = brain ? path.join(brain, 'system', 'scripts', 'sync-skills.mjs') : null;

if (helpOnly) {
  process.stdout.write(
    [
      'Usage : node install/scripts/sync-skills.mjs [--brain <dossier>] [--project-only] [--tools claude-code,copilot,codex] [--dry-run] [--json]',
      'Lance le script sync-skills du cerveau : copie des skills et bloc d\'instructions du compte.',
      '',
    ].join('\n'),
  );
} else if (!script || !isFile(script)) {
  process.stderr.write('Erreur : cerveau introuvable. Passe --brain <dossier>, ou construis le cerveau avant.\n');
  process.exitCode = 1;
} else {
  const result = spawnSync(process.execPath, [script, ...forwarded], { stdio: 'inherit' });
  process.exitCode = result.status === null ? 1 : result.status;
}
