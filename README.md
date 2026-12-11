# brain-kit

Un second cerveau à installer sur ton poste : un dossier de notes et de règles en Markdown, que ton assistant d'IA lit pour savoir qui tu es, sur quoi tu travailles et comment tu veux qu'il t'aide.

Le kit contient deux choses : le gabarit du cerveau, et un agent d'installation qui mène la discussion avec toi, étape par étape, jusqu'à un cerveau qui marche. Une fois installé, le cerveau est à toi et se suffit à lui-même : tu retires le kit.

## Comment ça se passe

L'installation est une conversation guidée en onze étapes, que tu peux arrêter et reprendre à tout moment. L'agent te montre ce qu'il va lire ou écrire avant de le faire, et c'est toi qui dis oui.

> **Toi** : Installe mon second cerveau.
>
> **Agent** : Étape 1 sur 11, l'accueil. On va passer par onze étapes, de l'inventaire de ton poste jusqu'aux tests. À l'étape 2, je lis seulement ce que décrit `install/inventory.md`, jamais tes documents ni tes messageries. Tu es à l'aise avec le terminal et git, ou tu préfères que je lance les commandes et que je t'explique ?
>
> **Toi** : Lance-les et explique-moi. On peut commencer.
>
> **Agent** : Étape 2 sur 11, l'inventaire du poste. Je lance `doctor`, qui lit ton poste sans rien écrire. […] Le poste est prêt : Node, git et Claude Code sont là. Étape 3 sur 11 : ton métier, c'est développeur, designer ou produit ?
>
> **Toi** : Produit. Mais je dois filer, on reprend demain ?
>
> **Agent** : Pas de souci, ton choix est noté. Demain, rouvre le dossier du kit et dis « reprends l'installation » : on repartira de l'étape 3, au nom du cerveau.

## Installer

Il te faut l'application Claude (ou Claude Code), git, et Node 20 ou plus. S'il manque git ou Node, l'agent te guide.

1. Télécharge le kit : bouton **Code**, puis **Download ZIP**, sur la page du dépôt. Décompresse-le où tu veux.
2. Ouvre le dossier décompressé dans l'application Claude (onglet Code) ou dans Claude Code.
3. Dis : **« installe mon second cerveau »**.

L'agent fait le reste avec toi : accueil, inventaire du poste, choix (ton métier, le nom du cerveau, son emplacement), construction, lecteur de notes, réglages de l'outil, connecteurs, entretien « qui je suis », suivi d'usage, tests, clôture.

Le kit marche sous Windows, macOS et Linux, pour trois métiers : développeur, designer, produit.

## Ce que tu obtiens

```
second-brain/                 le nom et l'emplacement sont à toi
├── AGENTS.md                 les règles de ton assistant, modifiables
├── Home.md                   la note d'accueil
├── me/                       qui tu es, tes objectifs, ta façon de travailler
├── projects/                 tes projets, et un cockpit par chantier en cours
├── people/                   les personnes avec qui tu travailles
├── journal/                  une note par jour, tes réunions
├── knowledge/                ta veille et ta boîte de réception
├── templates/                la forme de chaque type de note
└── system/                   tes skills, tes sources externes, trois scripts
```

Quatorze skills sont livrés : `capture`, `search`, `update-person`, `meeting-notes`, `end-of-day`, `cockpit`, `checkpoint`, `write-like-me`, `learn`, `new-skill`, `new-agent`, `sync`, `my-usage`, `weekly-review`. Aucun agent n'est livré : tu crées les tiens quand tu en as besoin.

Le dossier `example/` montre un cerveau rempli pour une personne inventée.

## Ce que le kit écrit sur ton poste

- Le dossier du cerveau, à l'endroit que tu choisis, avec un dépôt git local. Aucun dépôt distant.
- Un dossier `.brain-kit` dans ton dossier personnel : un fichier `config.json` qui donne le chemin du cerveau, un fichier `manifest.json` qui liste ce que le kit a écrit, et les sauvegardes.
- Pour chaque outil d'IA déjà présent (Claude Code, Copilot, Codex) : une copie des skills dans son dossier de skills, et un bloc délimité dans son fichier d'instructions, qui dit où est le cerveau. Un fichier qui existait est sauvegardé avant, et son contenu est gardé. Un skill du même nom qui n'est pas au kit n'est jamais écrasé.

Tu vois chaque écriture avant qu'elle ait lieu, et tu peux refuser celles qui touchent à ton compte.

Pour Claude Code, l'agent te propose aussi un garde-fou facultatif, rangé dans ton cerveau : il refuse qu'un secret (clé, jeton, mot de passe) y soit écrit.

## Ce que le kit ne lit jamais

Tes documents personnels, tes navigateurs, tes messageries. L'inventaire du poste est en lecture seule et se limite à ce que décrit `install/inventory.md`. Tu peux le lancer seul, hors de toute session, pour voir ce qu'il relève :

```
node install/scripts/doctor.mjs
```

## Ton usage, sur ton poste

Le skill `my-usage` relève, à la demande, tes sessions, tes tokens, tes outils et tes erreurs dans les journaux que Claude Code garde déjà sur ton poste. Rien n'est envoyé. Un plugin de télémétrie plus complet, [`telemetry-brain-kit`](https://github.com/TomDUVAL-MAHE/telemetry-brain-kit), est proposé pendant l'installation : il est facultatif, et lui aussi garde tout sur le poste. Les règles que tu valides avec lui, le skill `learn` les range dans ton cerveau.

## Après l'installation

- Ouvre une session dans le dossier de ton cerveau et parle à ton assistant : il lit tes notes avant de répondre.
- Change ses règles dans `AGENTS.md` quand tu veux.
- Le kit ne met pas ton cerveau à jour : il t'appartient, tu le fais évoluer toi-même.

## Annuler l'installation

Depuis le dossier du kit (gardé, ou téléchargé de nouveau) :

```
node install/scripts/uninstall.mjs
```

montre ce qui serait retiré, sans rien toucher. La même commande avec `--apply` le retire : les skills copiés dans ton compte (sauf ceux que tu as modifiés, qui restent en place), le bloc ajouté à tes fichiers d'instructions (tes propres lignes restent, et un fichier que le kit a créé disparaît s'il ne contient rien d'autre), puis ce que le kit a écrit dans `.brain-kit` (le dossier part s'il finit vide ; les fichiers du plugin de télémétrie restent). Rien n'est touché dans le dossier de ton cerveau, réglages compris : tu le gardes, ou tu le supprimes toi-même.

## Outils pris en charge

L'installation est essayée avec Claude Code. Pour GitHub Copilot et Codex, le kit pose les fichiers qu'ils lisent (règles et skills), sans les essayer.

## Pour qui développe le kit

La documentation technique est en anglais, dans [`docs/`](docs/development.md). Les tests se lancent avec `npm test`.

## Usage en entreprise

Le kit est libre pour un usage personnel et non commercial. Dans une entreprise, il demande une licence commerciale, accordée par l'auteur quand il accompagne l'entreprise dans une mission. [COMMERCIAL.md](COMMERCIAL.md) dit ce qui est permis, ce qui ne l'est pas et comment le contacter.

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE). L'usage personnel et non commercial est libre. **L'usage par une entreprise demande une licence commerciale, accordée par écrit par l'auteur : voir [COMMERCIAL.md](COMMERCIAL.md).**

Required Notice: Copyright 2026 Tom Duval-Mahé (https://github.com/TomDUVAL-MAHE/brain-kit)
