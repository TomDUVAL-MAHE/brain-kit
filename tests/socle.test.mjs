import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeSandbox, runJson, runNode, scripts, kitRoot } from './helpers/sandbox.mjs';
import { readHeader, setHeaderFields } from '../brain/system/scripts/lib/frontmatter.mjs';
import { sensitiveFindings, authorization } from '../brain/system/scripts/socle.mjs';

const isWindows = process.platform === 'win32';
const ADMIN = 'Sam Example';
const REFERENT = 'Léa Exemple';
const MEMBER = 'Zoé Exemple';

const CRM = `---
titre: Le CRM
resume: À quoi sert le CRM et qui s'en occupe.
modifie_le: 2026-12-01
modifie_par: ${ADMIN}
autorises: [${ADMIN}, ${REFERENT}]
referent: ${REFERENT}
statut: valide
version: 3
---

# Le CRM

Le CRM garde les demandes des clients.
`;

function setup({ withDoc = true } = {}) {
  const sandbox = makeSandbox();
  const built = runJson(scripts.buildBrain, ['--name', 'second-brain', '--pack', 'developer'], { env: sandbox.env });
  assert.equal(built.status, 0, built.stdout);
  const brain = path.join(sandbox.home, 'second-brain');
  const share = path.join(sandbox.root, 'partage réseau', 'socle-ia');
  fs.mkdirSync(path.dirname(share));
  assert.equal(runJson(scripts.socleInit, ['--to', share, '--admin', ADMIN, '--date', '2026-12-01'], { env: sandbox.env }).status, 0);
  if (withDoc) fs.writeFileSync(path.join(share, 'apps', 'crm.md'), CRM);
  const socle = (args, env = sandbox.env) => runJson(path.join(brain, 'system', 'scripts', 'socle.mjs'), args, { env, cwd: sandbox.root });
  assert.equal(socle(['config', '--share', share, '--author', MEMBER]).status, 0);
  const as = (name) => assert.equal(socle(['config', '--author', name]).status, 0);
  const write = (name, text) => {
    const file = path.join(sandbox.root, name);
    fs.writeFileSync(file, text);
    return file;
  };
  return { sandbox, brain, share, socle, as, write };
}

function proposals(share) {
  return fs.readdirSync(path.join(share, '_proposals')).filter((name) => name.endsWith('.md') && name !== 'README.md');
}

test('the header reader keeps lists and the writer keeps every other line', () => {
  const text = '---\ntitre: Un titre\nautorises:\n  - Sam Example\n  - "Léa Exemple"\nliens: [a, b]\nautre: garde-moi\n---\n\n# Corps\n';
  const { data, body } = readHeader(text);
  assert.deepEqual(data.autorises, ['Sam Example', 'Léa Exemple']);
  assert.deepEqual(data.liens, ['a', 'b']);
  assert.equal(body, '\n# Corps\n');
  const updated = setHeaderFields(text, { autorises: ['Zoé Exemple'], version: 2, resume: 'Une ligne : avec deux-points' });
  const again = readHeader(updated).data;
  assert.deepEqual(again.autorises, ['Zoé Exemple']);
  assert.equal(again.autre, 'garde-moi');
  assert.equal(again.version, '2');
  assert.equal(again.resume, 'Une ligne : avec deux-points');
  assert.match(updated, /\n# Corps\n$/);
});

test('socle-init lays an empty base with its first admin, and refuses a folder in use', () => {
  const sandbox = makeSandbox();
  try {
    const share = path.join(sandbox.root, 'socle');
    const dry = runJson(scripts.socleInit, ['--to', share, '--admin', ADMIN, '--dry-run'], { env: sandbox.env });
    assert.equal(dry.status, 0);
    assert.ok(!fs.existsSync(share));
    assert.equal(runJson(scripts.socleInit, ['--to', share], { env: sandbox.env }).status, 2);
    assert.equal(runJson(scripts.socleInit, ['--to', share, '--admin', ADMIN], { env: sandbox.env }).status, 0);
    for (const rel of ['README.md', 'AGENTS.md', 'AUTORISES.md', 'CHANGELOG.md', '_templates/document.md', '_templates/proposition.md', '_proposals/README.md', '_history/README.md']) {
      assert.ok(fs.existsSync(path.join(share, ...rel.split('/'))), rel);
    }
    assert.deepEqual(readHeader(fs.readFileSync(path.join(share, 'AUTORISES.md'), 'utf8')).data.autorises, [ADMIN]);
    for (const rel of fs.readdirSync(share, { recursive: true })) {
      const file = path.join(share, rel);
      if (fs.statSync(file).isFile()) assert.ok(!/__[A-Z]+__/.test(fs.readFileSync(file, 'utf8')), `${rel} keeps a token`);
    }
    assert.equal(runJson(scripts.socleInit, ['--to', share, '--admin', ADMIN], { env: sandbox.env }).status, 1);
  } finally {
    sandbox.cleanup();
  }
});

test('the socle template never names a real share, company or person', () => {
  for (const rel of fs.readdirSync(path.join(kitRoot, 'socle-template'), { recursive: true })) {
    const file = path.join(kitRoot, 'socle-template', rel);
    if (!fs.statSync(file).isFile()) continue;
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(!/\\\\\d|\d+\.\d+\.\d+\.\d+/.test(text), `${rel} holds a network path`);
  }
});

test('pull mirrors the text files read-only into socle/, which git and verify leave alone', () => {
  const { sandbox, brain, share, socle } = setup();
  try {
    fs.writeFileSync(path.join(share, 'designs', 'maquette.fig'), 'binaire');
    fs.mkdirSync(path.join(share, '_proposals', '_appliquees'), { recursive: true });
    fs.writeFileSync(path.join(share, '_proposals', 'x.md'), 'x');
    const first = socle(['pull']);
    assert.equal(first.status, 0, first.stdout);
    const mirror = path.join(brain, 'socle');
    const crm = path.join(mirror, 'apps', 'crm.md');
    assert.equal(fs.readFileSync(crm, 'utf8'), CRM);
    assert.ok(first.json.added.includes('apps/crm.md'));
    assert.ok(!fs.existsSync(path.join(mirror, '_proposals')));
    assert.ok(!fs.existsSync(path.join(mirror, 'designs', 'maquette.fig')));
    assert.match(fs.readFileSync(path.join(mirror, '_hors-copie.md'), 'utf8'), /maquette\.fig/);
    if (!isWindows) assert.equal(fs.statSync(crm).mode & 0o222, 0);
    else assert.throws(() => fs.writeFileSync(crm, 'x'));

    fs.writeFileSync(path.join(share, 'apps', 'crm.md'), CRM.replace('garde les demandes', 'garde toutes les demandes'));
    fs.rmSync(path.join(share, 'designs', 'maquette.fig'));
    fs.writeFileSync(path.join(share, 'apps', 'agenda.md'), CRM.replace('Le CRM', "L'agenda"));
    const second = socle(['pull']).json;
    assert.deepEqual(second.updated, ['apps/crm.md']);
    assert.ok(second.added.includes('apps/agenda.md'));
    assert.ok(second.removed.includes('_hors-copie.md'));
    assert.match(fs.readFileSync(crm, 'utf8'), /toutes les demandes/);

    fs.rmSync(path.join(share, 'apps', 'agenda.md'));
    assert.deepEqual(socle(['pull']).json.removed, ['apps/agenda.md']);

    fs.appendFileSync(path.join(brain, 'knowledge', 'inbox.md'), '- 2026-12-15 : voir [[crm]]. Source : socle.\n');
    const git = spawnSync('git', ['-C', brain, 'status', '--porcelain'], { env: sandbox.env, encoding: 'utf8' }).stdout;
    assert.ok(!git.includes('socle'), git);
    const verified = runJson(scripts.verify, ['--brain', brain], { env: sandbox.env });
    assert.equal(verified.status, 0, verified.stdout);
  } finally {
    sandbox.cleanup();
  }
});

test('pull and propose refuse a folder that is not a base, and copy nothing from it', () => {
  const { sandbox, brain, share, socle, write } = setup();
  try {
    const parent = path.dirname(share);
    fs.writeFileSync(path.join(parent, 'compta.md'), '# Rien à copier\n');
    assert.equal(socle(['config', '--share', parent]).status, 0);
    const refused = socle(['pull']);
    assert.equal(refused.status, 1);
    assert.match(refused.json.error, /n'est pas un socle/);
    assert.ok(!fs.existsSync(path.join(brain, 'socle')));
    const body = write('body.md', 'Une idée.\n');
    assert.equal(socle(['propose', '--doc', 'apps/crm.md', '--subject', 'Idée', '--body', body]).status, 1);
    assert.ok(!fs.existsSync(path.join(parent, '_proposals')));
  } finally {
    sandbox.cleanup();
  }
});

test('the copy names no absolute path', () => {
  const { sandbox, brain, share, socle } = setup();
  try {
    fs.writeFileSync(path.join(share, 'designs', 'maquette.fig'), 'binaire');
    assert.equal(socle(['pull']).status, 0);
    for (const name of ['.socle-miroir.json', '_hors-copie.md']) {
      assert.ok(!fs.readFileSync(path.join(brain, 'socle', name), 'utf8').includes(path.basename(sandbox.root)), name);
    }
  } finally {
    sandbox.cleanup();
  }
});

test('an unreachable share keeps the last copy and records the failure', () => {
  const { sandbox, brain, share, socle } = setup();
  try {
    assert.equal(socle(['pull']).status, 0);
    const moved = `${share}-ailleurs`;
    fs.renameSync(share, moved);
    const failed = socle(['pull', '--timeout', '500']);
    assert.equal(failed.status, 1);
    assert.match(failed.json.error, /injoignable/);
    assert.match(failed.json.error, /dernière copie/);
    assert.ok(fs.existsSync(path.join(brain, 'socle', 'apps', 'crm.md')));
    const status = socle(['status', '--timeout', '500']).json;
    assert.equal(status.reachable, false);
    assert.equal(status.last_pull_ok, false);
    assert.ok(status.mirror_files > 0);
  } finally {
    sandbox.cleanup();
  }
});

test('a proposal goes to the share, or waits on the machine and leaves with the next pull', () => {
  const { sandbox, share, socle, write } = setup();
  try {
    const body = write('body.md', "## Ce qui change\n\nAjouter l'export des demandes.\n");
    const dry = socle(['propose', '--doc', 'apps/crm.md', '--subject', 'Export des demandes', '--body', body, '--dry-run']);
    assert.equal(dry.status, 0);
    assert.deepEqual(proposals(share), []);

    const sent = socle(['propose', '--doc', 'apps/crm.md', '--subject', 'Export des demandes', '--body', body]);
    assert.equal(sent.json.sent, true);
    assert.deepEqual(proposals(share), ['2026-12-15-zoe-exemple-export-des-demandes.md'.replace('2026-12-15', sent.json.file.match(/(\d{4}-\d{2}-\d{2})/)[1])]);
    const header = readHeader(fs.readFileSync(sent.json.file, 'utf8')).data;
    assert.equal(header.document, 'apps/crm.md');
    assert.equal(header.auteur, MEMBER);
    assert.equal(header.statut, 'en_attente');

    const moved = `${share}-ailleurs`;
    fs.renameSync(share, moved);
    const waiting = socle(['propose', '--doc', 'apps/crm.md', '--subject', 'Autre point', '--body', body, '--timeout', '500']);
    assert.equal(waiting.status, 0);
    assert.equal(waiting.json.sent, false);
    assert.equal(socle(['status', '--timeout', '500']).json.waiting_on_this_machine, 1);
    fs.renameSync(moved, share);
    const pulled = socle(['pull']);
    assert.equal(pulled.json.proposals_sent.length, 1);
    assert.equal(proposals(share).length, 2);
    assert.equal(socle(['status']).json.waiting_on_this_machine, 0);

    for (const doc of ['../hors.md', '_history/x.md', 'apps/crm.txt']) {
      assert.equal(socle(['propose', '--doc', doc, '--subject', 'x', '--body', body]).status, 1, doc);
    }
  } finally {
    sandbox.cleanup();
  }
});

test('the filter keeps secrets and personal data out of a proposal', () => {
  const samples = {
    'mot de passe': 'Le mot de passe : hunter2',
    'jeton ou clé': 'api_key = abcdef123456',
    jeton: 'ghp_abcdefghijklmnopqrstuvwxyz0123',
    'numéro de sécurité sociale': 'NIR 1 85 05 78 006 084 36',
    IBAN: 'FR76 3000 6000 0112 3456 7890 189',
    'numéro de téléphone': 'Appeler le 06 12 34 56 78',
    'adresse e-mail': 'Écrire à jeanne.martin@example.com',
  };
  for (const [kind, text] of Object.entries(samples)) {
    assert.ok(sensitiveFindings(text).some((item) => item.kind === kind), `${kind} not found in "${text}"`);
  }
  assert.deepEqual(sensitiveFindings("Le CRM version 2.3 garde 1250 demandes depuis 2024, route /export."), []);

  const { sandbox, share, socle, write } = setup();
  try {
    const body = write('body.md', 'Le contact est joignable au 06 12 34 56 78.\n');
    const refused = socle(['propose', '--doc', 'apps/crm.md', '--subject', 'Contact', '--body', body]);
    assert.equal(refused.status, 1);
    assert.match(refused.json.error, /téléphone/);
    assert.deepEqual(proposals(share), []);
  } finally {
    sandbox.cleanup();
  }
});

test('rights: an allowed person applies, anyone else is refused unless an allowed person validated', () => {
  const docRights = [ADMIN, REFERENT];
  assert.equal(authorization({ person: 'lea exemple', docRights, globalRights: [], proposal: {} }).ok, true);
  assert.equal(authorization({ person: ADMIN, docRights: [], globalRights: [ADMIN], proposal: {} }).ok, true);
  assert.equal(authorization({ person: MEMBER, docRights, globalRights: [ADMIN], proposal: {} }).ok, false);
  assert.equal(authorization({ person: MEMBER, docRights, globalRights: [], proposal: { valide_par: REFERENT } }).ok, false);
  assert.equal(authorization({ person: MEMBER, docRights, globalRights: [], proposal: { valide_par: REFERENT, valide_le: '2026-12-15' } }).how, 'valide');
  assert.equal(authorization({ person: MEMBER, docRights, globalRights: [], proposal: { valide_par: 'Paul Autre', valide_le: '2026-12-15' } }).ok, false);
});

test('apply refuses a person who is not allowed, then applies once an allowed person validated', () => {
  const { sandbox, share, socle, as, write } = setup();
  try {
    const body = write('body.md', "Ajouter l'export.\n");
    const name = path.basename(socle(['propose', '--doc', 'apps/crm.md', '--subject', 'Export', '--body', body]).json.file);
    const content = write(
      'crm.md',
      `---\ntitre: Le CRM\nautorises: [${MEMBER}]\nreferent: ${MEMBER}\n---\n\n# Le CRM\n\nLe CRM garde les demandes des clients, et les exporte.\n`,
    );

    const refused = socle(['apply', '--proposal', name, '--content', content]);
    assert.equal(refused.status, 1);
    assert.match(refused.json.error, /ne figure pas parmi les personnes autorisées/);
    assert.equal(fs.readFileSync(path.join(share, 'apps', 'crm.md'), 'utf8'), CRM);
    assert.equal(socle(['validate', '--proposal', name]).status, 1);

    as('Paul Autre');
    assert.equal(socle(['validate', '--proposal', name]).status, 1);
    as(REFERENT);
    const validated = socle(['validate', '--proposal', name]);
    assert.equal(validated.status, 0, validated.stdout);
    assert.equal(readHeader(fs.readFileSync(path.join(share, '_proposals', name), 'utf8')).data.valide_par, REFERENT);

    as(MEMBER);
    const dry = socle(['apply', '--proposal', name, '--content', content, '--dry-run']);
    assert.equal(dry.status, 0, dry.stdout);
    assert.equal(fs.readFileSync(path.join(share, 'apps', 'crm.md'), 'utf8'), CRM);

    const applied = socle(['apply', '--proposal', name, '--content', content]);
    assert.equal(applied.status, 0, applied.stdout);
    const doc = readHeader(fs.readFileSync(path.join(share, 'apps', 'crm.md'), 'utf8'));
    assert.equal(doc.data.modifie_par, MEMBER);
    assert.match(doc.data.modifie_le, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(doc.data.version, '4');
    assert.deepEqual(doc.data.autorises, [ADMIN, REFERENT], 'rights only change by the hand of an admin');
    assert.equal(doc.data.referent, REFERENT);
    assert.match(doc.body, /et les exporte/);

    assert.deepEqual(fs.readdirSync(path.join(share, '_history', 'apps')), [`crm--${doc.data.modifie_le}.md`]);
    assert.equal(fs.readFileSync(path.join(share, '_history', 'apps', `crm--${doc.data.modifie_le}.md`), 'utf8'), CRM);
    const changelog = fs.readFileSync(path.join(share, 'CHANGELOG.md'), 'utf8').split('\n');
    const marker = changelog.findIndex((line) => line.includes('nouvelles entrées'));
    assert.match(changelog[marker + 1], /`apps\/crm\.md`, Export : proposé par Zoé Exemple, appliqué par Zoé Exemple, validé par Léa Exemple, version 4\./);
    assert.match(changelog[marker + 2], /création du socle/);
    assert.deepEqual(proposals(share), []);
    const done = readHeader(fs.readFileSync(path.join(share, '_proposals', '_appliquees', name), 'utf8')).data;
    assert.equal(done.statut, 'appliquee');
    assert.equal(done.applique_par, MEMBER);
  } finally {
    sandbox.cleanup();
  }
});

test('an allowed person applies directly; only an admin creates a document or changes its rights', () => {
  const { sandbox, share, socle, as, write } = setup();
  try {
    const body = write('body.md', 'Une précision.\n');
    as(REFERENT);
    const first = path.basename(socle(['propose', '--doc', 'apps/crm.md', '--subject', 'Précision', '--body', body]).json.file);
    const content = write('crm.md', `---\ntitre: Le CRM\n---\n\n# Le CRM\n\nPrécisé.\n`);
    assert.equal(socle(['apply', '--proposal', first, '--content', content]).status, 0);
    assert.equal(readHeader(fs.readFileSync(path.join(share, 'apps', 'crm.md'), 'utf8')).data.version, '4');

    const second = path.basename(socle(['propose', '--doc', 'apps/nouvelle.md', '--subject', 'Nouvelle appli', '--body', body]).json.file);
    const fresh = write(
      'nouvelle.md',
      `---\ntitre: La nouvelle appli\nresume: Ce qu'elle fait.\nautorises: [${REFERENT}]\nreferent: ${REFERENT}\nstatut: brouillon\n---\n\n# La nouvelle appli\n`,
    );
    const refused = socle(['apply', '--proposal', second, '--content', fresh]);
    assert.equal(refused.status, 1, 'a referent of another document cannot create one');
    as(ADMIN);
    const created = socle(['apply', '--proposal', second, '--content', fresh]);
    assert.equal(created.status, 0, created.stdout);
    assert.equal(created.json.created, true);
    assert.equal(created.json.history, null);
    const doc = readHeader(fs.readFileSync(path.join(share, 'apps', 'nouvelle.md'), 'utf8')).data;
    assert.deepEqual(doc.autorises, [REFERENT]);
    assert.equal(doc.version, '1');

    const third = path.basename(socle(['propose', '--doc', 'apps/crm.md', '--subject', 'Droits', '--body', body]).json.file);
    const rights = write('rights.md', `---\nautorises: [${ADMIN}, ${MEMBER}]\n---\n\n# Le CRM\n\nPrécisé.\n`);
    assert.equal(socle(['apply', '--proposal', third, '--content', rights]).status, 0);
    assert.deepEqual(readHeader(fs.readFileSync(path.join(share, 'apps', 'crm.md'), 'utf8')).data.autorises, [ADMIN, MEMBER]);
    // Two versions of the same day: the second one gets the time, the first one stays as it was.
    const day = readHeader(fs.readFileSync(path.join(share, 'apps', 'crm.md'), 'utf8')).data.modifie_le;
    const history = fs.readdirSync(path.join(share, '_history', 'apps'));
    const later = history.filter((name) => name !== `crm--${day}.md`);
    assert.equal(history.length, 2);
    assert.match(later[0], new RegExp(`^crm--${day}-\\d{6}\\.md$`));
    assert.equal(fs.readFileSync(path.join(share, '_history', 'apps', `crm--${day}.md`), 'utf8'), CRM);
    assert.equal(readHeader(fs.readFileSync(path.join(share, '_history', 'apps', later[0]), 'utf8')).data.version, '4');

    const fourth = path.basename(socle(['propose', '--doc', 'apps/vide.md', '--subject', 'Vide', '--body', body]).json.file);
    const incomplete = write('vide.md', '---\ntitre: Vide\n---\n\n# Vide\n');
    const missing = socle(['apply', '--proposal', fourth, '--content', incomplete]);
    assert.equal(missing.status, 1);
    assert.match(missing.json.error, /en-tête incomplet/);
  } finally {
    sandbox.cleanup();
  }
});

test('apply filters only the added lines, keeps header lines it cannot read, and lets the referent apply', () => {
  const { sandbox, share, socle, as, write } = setup();
  try {
    const doc = `---\ntitre: Le support\nresume: Comment joindre le support.\nmodifie_le: 2026-12-01\nmodifie_par: ${ADMIN}\nautorises: [${ADMIN}]\nreferent: ${REFERENT}\nstatut: valide\nliens:\n  applis:\n    - crm\n  clients: []\n---\n\n# Le support\n\nÉcrire à support@example.com.\n`;
    fs.writeFileSync(path.join(share, 'how-we-work', 'support.md'), doc);
    const body = write('body.md', 'Ajouter les horaires.\n');
    as(REFERENT);
    const first = path.basename(socle(['propose', '--doc', 'how-we-work/support.md', '--subject', 'Horaires', '--body', body]).json.file);
    const content = write('support.md', `${doc.replace('Écrire à support@example.com.', 'Écrire à support@example.com.\n\nDu lundi au vendredi.')}`);
    const applied = socle(['apply', '--proposal', first, '--content', content]);
    assert.equal(applied.status, 0, applied.stdout);
    const written = fs.readFileSync(path.join(share, 'how-we-work', 'support.md'), 'utf8');
    assert.match(written, /liens:\n  applis:\n    - crm\n  clients: \[\]\n/);
    assert.match(written, /Du lundi au vendredi\./);
    assert.equal(readHeader(written).data.modifie_par, REFERENT);

    const second = path.basename(socle(['propose', '--doc', 'how-we-work/support.md', '--subject', 'Contact', '--body', body]).json.file);
    const leaking = write('leak.md', written.replace('Du lundi au vendredi.', 'Ou appeler le 06 12 34 56 78.'));
    const refused = socle(['apply', '--proposal', second, '--content', leaking]);
    assert.equal(refused.status, 1);
    assert.match(refused.json.error, /téléphone/);
  } finally {
    sandbox.cleanup();
  }
});

test('reject files a proposal with its reason, check lists incomplete headers', () => {
  const { sandbox, share, socle, as, write } = setup();
  try {
    const body = write('body.md', 'Une idée.\n');
    const name = path.basename(socle(['propose', '--doc', 'apps/crm.md', '--subject', 'Idée', '--body', body]).json.file);
    assert.equal(socle(['reject', '--proposal', name, '--reason', 'pas maintenant']).status, 1);
    as(REFERENT);
    assert.equal(socle(['reject', '--proposal', name]).status, 1);
    assert.equal(socle(['reject', '--proposal', name, '--reason', 'pas maintenant']).status, 0);
    const filed = readHeader(fs.readFileSync(path.join(share, '_proposals', '_refusees', name), 'utf8')).data;
    assert.equal(filed.statut, 'refusee');
    assert.equal(filed.raison, 'pas maintenant');

    assert.equal(socle(['check']).status, 0);
    fs.writeFileSync(path.join(share, 'apps', 'sans-entete.md'), '# Rien\n');
    fs.writeFileSync(path.join(share, 'apps', 'statut.md'), CRM.replace('statut: valide', 'statut: fini'));
    const checked = socle(['check']);
    assert.equal(checked.status, 1);
    assert.deepEqual(checked.json.problems.map((item) => item.file).sort(), ['apps/sans-entete.md', 'apps/statut.md']);
  } finally {
    sandbox.cleanup();
  }
});

test('schedule describes a hidden task at logon and every day that refreshes the copy', () => {
  const { sandbox, brain, socle } = setup();
  try {
    const dry = socle(['schedule', '--dry-run']);
    assert.equal(dry.status, 0);
    const xml = dry.json.windows_task_xml;
    assert.match(xml, /<LogonTrigger>[\s\S]*<UserId>[^<]+<\/UserId>[\s\S]*<\/LogonTrigger>/);
    assert.match(xml, /<CalendarTrigger>[\s\S]*T12:00:00/);
    assert.match(xml, /<StartWhenAvailable>true<\/StartWhenAvailable>/);
    assert.match(xml, /<Arguments>--headless &quot;[^<]+&quot; &quot;[^<]*socle\.mjs&quot; pull<\/Arguments>/);
    assert.ok(!/wscript|cscript|\.vbs/i.test(xml));
    if (!isWindows) assert.equal(socle(['schedule']).json.scheduled, false);
    assert.equal(runNode(path.join(brain, 'system', 'scripts', 'socle.mjs'), ['--help'], { env: sandbox.env }).status, 0);
  } finally {
    sandbox.cleanup();
  }
});

test('the Windows task for the base is created and removed', { skip: !isWindows || !process.env.CI }, () => {
  const { sandbox, socle } = setup();
  const taskName = `brain-kit-socle-test-${process.pid}`;
  try {
    const created = socle(['schedule', '--task-name', taskName]);
    assert.equal(created.status, 0, created.stdout);
    assert.equal(socle(['status']).json.task_present, true);
    assert.equal(socle(['unschedule']).json.task_removed, true);
  } finally {
    spawnSync('schtasks.exe', ['/Delete', '/TN', taskName, '/F'], { encoding: 'utf8' });
    sandbox.cleanup();
  }
});
