#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, UsageError, fail, printJson, printLines } from './lib/cli.mjs';
import { kitRoot, listTree, today } from './lib/brain.mjs';

export const socleTemplate = path.join(kitRoot, 'socle-template');

function init(options) {
  if (!options.to) throw new UsageError('il manque --to <dossier du socle>');
  if (!options.admin || !options.admin.trim()) throw new UsageError('il manque --admin "Prénom Nom" : la première personne autorisée sur tout le socle');
  const target = path.resolve(options.to);
  if (!fs.existsSync(path.dirname(target))) throw new Error(`le dossier parent n'existe pas : ${path.dirname(target)}`);
  if (fs.existsSync(target) && fs.readdirSync(target).length) throw new Error(`le dossier existe déjà et n'est pas vide : ${target}`);
  const replacements = { __ADMIN__: options.admin.trim(), __DATE__: options.date || today() };
  const files = listTree(socleTemplate);
  if (!options.dry_run) {
    for (const rel of files) {
      const to = path.join(target, ...rel.split('/'));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      let text = fs.readFileSync(path.join(socleTemplate, ...rel.split('/')), 'utf8');
      for (const [token, value] of Object.entries(replacements)) text = text.split(token).join(value);
      fs.writeFileSync(to, text);
    }
  }
  return { ok: true, dry_run: Boolean(options.dry_run), socle: target, admin: replacements.__ADMIN__, files };
}

function main() {
  let options = {};
  try {
    ({ options } = parseArgs(process.argv.slice(2), { booleans: ['json', 'help', 'dry-run'], strings: ['to', 'admin', 'date'] }));
    if (options.help) {
      return printLines([
        'Usage : node install/scripts/socle-init.mjs --to <dossier> --admin "Prénom Nom" [--dry-run] [--json]',
        "Pose un socle d'entreprise vide dans un dossier vide ou absent (souvent sur un partage réseau).",
      ]);
    }
    const result = init(options);
    if (options.json) return printJson(result);
    printLines([
      result.dry_run ? `Rien n'est écrit (--dry-run). Le socle serait posé dans : ${result.socle}` : `Socle posé dans : ${result.socle}`,
      `Personne autorisée sur tout le socle : ${result.admin}`,
      `${result.files.length} fichiers : ${result.files.join(', ')}`,
    ]);
  } catch (error) {
    if (error instanceof UsageError) return fail(error.message, { json: options.json, code: 2 });
    return fail(error.message, { json: options.json });
  }
}

main();
