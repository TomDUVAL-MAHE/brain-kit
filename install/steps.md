# Les treize étapes de l'installation

Chaque étape a un but, ce que tu fais, les scripts à lancer, un critère vérifiable et ce qu'il faut faire si elle bloque. Tu notes le résultat avec `node install/scripts/state.mjs set <n> <état>` : `ok`, `blocked --note "raison"` ou `not_for_role --note "raison"`. Passe l'étape à `in_progress` quand tu la commences.

Toutes les commandes se lancent depuis le dossier du kit. Avant la toute première : vérifie que `node --version` répond avec une version 20 ou plus. Sinon, ouvre la fiche du système dans `install/os/`, partie « Node », avant d'aller plus loin : sans Node, aucun script ne tourne et l'état ne peut pas être écrit.

## Si la séance doit s'arrêter

Les étapes 1 à 4 et l'étape 10 font le cerveau : fais-les en priorité, dans l'ordre. Les étapes 5 à 9 et 11 peuvent être marquées `blocked` avec la raison « à reprendre » et reprises à la session suivante. Les étapes 8 et 9 sont facultatives tant que le socle de l'entreprise n'existe pas (voir l'étape 8). L'étape 12 peut se faire en deux fois. L'étape 13 ne se fait que quand tout le reste est réglé.

## Étape 1 : Accueil

**But.** La personne sait ce qui va se passer et donne son accord.

**Ce que tu fais.**
1. Lance `node install/scripts/state.mjs init`.
2. Présente-toi en deux phrases. Annonce les treize étapes par leur nom.
3. Dis ce que tu vas lire sur le poste à l'étape 2, et ce que tu ne liras jamais (résume `install/inventory.md`).
4. Demande ton métier en mots simples : « Tu fais quoi comme métier : développement, design, produit ? » Garde la réponse pour l'étape 3, où tu la feras seulement confirmer.
5. Pour un métier de designer ou produit, note `node install/scripts/state.mjs choice comfort guided` sans poser la question du terminal : tu lances toi-même chaque commande dans l'application, tu n'en montres que le résultat, et tu ne demandes pas d'ouvrir PowerShell ou un terminal, sauf si l'installeur d'un logiciel est refusé (voir la fiche du système). Pour un développeur, demande : « Tu es à l'aise avec le terminal et git, ou tu préfères que je lance les commandes et que je t'explique ? » Note la réponse : `choice comfort guided` ou `choice comfort autonomous`.
6. Demande l'accord pour commencer.

**Mode guidé** : tu lances chaque commande toi-même et tu dis en une phrase ce qu'elle fait, sans jargon. S'il faut installer un logiciel (Node, git), passe par l'installeur de la page officielle, à télécharger et à lancer d'un double-clic, plutôt que par une commande à taper. Après l'installation, la personne ferme et rouvre l'application, rouvre le dossier du kit et dit « reprends l'installation » : la session déjà ouverte ne voit pas encore le logiciel installé. **Mode autonome** : tu donnes la commande, la personne peut la lancer elle-même et te coller le résultat.

**Critère.** L'état existe, le métier est connu, le choix `comfort` est noté, la personne a dit oui. Puis `state.mjs set 1 ok`.

## Étape 2 : Inventaire du poste

**But.** Savoir sur quoi on installe, sans rien écrire.

**Ce que tu fais.**
1. Lance `node install/scripts/doctor.mjs` et montre sa sortie telle quelle. C'est une lecture seule.
2. Explique chaque ligne `[attention]` ou `[bloquant]` en une phrase.
3. S'il manque git, ou si Node est trop ancien : suis la fiche du système dans `install/os/`, puis relance `doctor`.
4. Demande s'il y a des dépôts de code ailleurs que dans les dossiers repérés. Tu n'iras pas les chercher toi-même.

**Critère.** `doctor` sort avec le code 0 (« le poste est prêt ») et la personne a vu l'inventaire. Puis `state.mjs set 2 ok`.

**Si ça bloque.** Si git ou Node ne peuvent pas être installés sur ce poste (droits, règle de l'entreprise), marque `blocked` avec la raison exacte. Sans git, l'étape 4 ne pourra pas se faire : dis-le clairement et arrête la séance ici.

## Étape 3 : Choix

**But.** Trois décisions : le ou les métiers, le nom du cerveau, son emplacement.

**Ce que tu fais.**
1. Métier : `developer`, `designer` ou `product`. Reprends celui donné à l'étape 1 et fais-le confirmer. Explique que le métier ajoute quelques notes et gabarits au socle, rien de plus. Si la personne fait plusieurs métiers, elle peut en garder plusieurs. Demande aussi si elle suit des clients : si oui, ajoute le volet `clients` (une fiche par client, ses demandes, vos échanges, et le skill `client-log`). Un seul métier reste le cas simple : ne propose une combinaison que si la personne la décrit.
2. Nom du cerveau : c'est le nom du dossier. Propose `second-brain`. Pas de caractère spécial.
3. Emplacement : propose le dossier personnel (la ligne « Dossier personnel » de `doctor`), par exemple `C:\Users\<prenom>\<nom du cerveau>` sous Windows, même si le kit a été décompressé sur le Bureau. La personne peut choisir un autre dossier, hors de tout dossier synchronisé (OneDrive, iCloud, Dropbox) et hors d'un dépôt de code. Ne propose jamais le Bureau ni les Documents : OneDrive (Windows) ou iCloud (macOS) les sauvegardent souvent, ou le feront quand l'entreprise l'activera, et le cerveau partirait alors dans le cloud.
4. Vérifie l'emplacement : `node install/scripts/doctor.mjs --target "<dossier parent>/<nom>"`. S'il est refusé, lis la raison et propose le dossier qu'elle donne. S'il est accepté avec une ligne `[attention]` (Bureau, Documents), dis-la clairement : « ton dossier partirait dans OneDrive », et propose le dossier qu'elle donne. Garde l'emplacement choisi seulement si la personne le redemande après cet avertissement, et note-le. Pour avoir le cerveau sous la main, elle peut épingler son dossier dans l'accès rapide de l'Explorateur (Windows) ou la barre latérale du Finder (macOS).
5. Note les choix : `state.mjs choice pack <métier>` (plusieurs : `developer,designer,clients`, séparés par des virgules, sans espace) et `state.mjs choice brain_name <nom>`. Le chemin ne se note pas dans l'état.
6. Dis que l'assistant du cerveau s'appelle « le concierge » par défaut, et que la personne pourra changer son nom et son ton plus tard dans `AGENTS.md`.

**Critère.** `doctor --target` sort avec le code 0, toute ligne `[attention]` sur l'emplacement a été dite à la personne, et les deux choix sont dans l'état. Puis `state.mjs set 3 ok`.

## Étape 4 : Construction

**But.** Le cerveau existe, dans git, avec ses skills, et le poste sait où il est.

**Ce que tu fais.**
1. Annonce ce qui va être écrit : le dossier du cerveau, un fichier `config.json` dans le dossier `.brain-kit` du dossier personnel, puis les copies de skills et un bloc dans le fichier d'instructions du compte de chaque outil d'IA présent.
2. Construis : `node install/scripts/build-brain.mjs --name "<nom>" --pack <métier>` (ou `--pack <métier>,<métier>` pour plusieurs), avec `--parent "<dossier>"` si l'emplacement n'est pas le dossier personnel. Si le script répond que l'identité git est absente, demande à la personne son nom et son adresse de travail et relance avec `--git-name "<nom>" --git-email "<adresse>"` : l'identité est réglée dans le cerveau seulement.
3. Montre ce que la copie au niveau du compte va toucher : `node install/scripts/sync-skills.mjs --dry-run`. Si un fichier d'instructions existe déjà, dis qu'il sera sauvegardé dans `.brain-kit/backups` et que seul un bloc délimité lui sera ajouté.
4. Avec l'accord de la personne : `node install/scripts/sync-skills.mjs`. Si elle refuse de toucher à son compte : `node install/scripts/sync-skills.mjs --project-only`, et note-le.
5. Déménage l'état dans le cerveau : `node install/scripts/state.mjs move`.
6. Vérifie : `node install/scripts/verify.mjs`.
7. Ouvre `AGENTS.md` du cerveau et cite une de ses règles à la personne, mot pour mot, pour lui montrer d'où viendront les réponses.
8. Propose la sauvegarde, facultative. Explique-la en trois phrases : le cerveau reste sur le poste, hors du drive ; chaque jour à 17h, une copie complète (un seul fichier, tout l'historique) part dans un dossier du drive, et les 7 dernières sont gardées ; si le poste était éteint à 17h, elle se fait dès qu'il se rallume. Les notes en attente sont validées d'abord par un commit local, sans compte GitHub.
   - Montre ce qui serait fait : `node "<cerveau>/system/scripts/backup.mjs" schedule --dry-run`. Le dossier proposé est dans OneDrive s'il existe ; sinon, demande à la personne où elle veut ses sauvegardes, hors du cerveau.
   - Avec son accord : `node "<cerveau>/system/scripts/backup.mjs" schedule`, avec `--to "<dossier>"` si elle en a choisi un autre. Puis une première sauvegarde tout de suite : `node "<cerveau>/system/scripts/backup.mjs" run`, et montre le fichier écrit.
   - Sous Windows, une tâche planifiée `brain-kit-sauvegarde` est créée dans le compte de la personne, sans droits d'administrateur et sans fenêtre. Sous macOS et Linux, il n'y a pas encore de tâche automatique : dis-le, la sauvegarde se lance à la main ou par le skill `backup`.
   - Dis comment l'arrêter (`backup.mjs unschedule`, ou demander au concierge) et comment restaurer (voir le README, partie « Sauvegarde »).
   - Note `state.mjs choice backup accepted` ou `choice backup refused`. Un refus ne bloque rien.

**Critère.** `verify` sort avec le code 0, tu as cité une règle lue dans le fichier, et le choix `backup` est noté ; s'il est accepté, une première sauvegarde est écrite. Puis `state.mjs set 4 ok`.

**Si ça bloque.** Si `sync-skills` signale un skill « non écrasé », explique qu'un skill du même nom existait déjà dans le compte et qu'il a été laissé tel quel. Ce n'est pas un blocage.

## Étape 5 : Lecteur de notes

**But.** La personne peut lire et parcourir son cerveau hors de l'assistant.

**Ce que tu fais.**
1. Propose Obsidian : un lecteur de Markdown qui affiche les liens entre les notes. Ce n'est pas obligatoire : n'importe quel lecteur ou éditeur de Markdown convient.
2. Si elle veut Obsidian et qu'il n'est pas installé : suis la partie « Obsidian » de la fiche du système. Puis elle ouvre le dossier du cerveau comme coffre (dans Obsidian : « Open folder as vault », ou son équivalent en français).
3. Sinon, elle ouvre `Home.md` dans le lecteur de son choix.
4. Note le choix : `state.mjs choice reader obsidian` ou `choice reader other`.

**Critère.** La personne confirme qu'elle voit `Home.md` et qu'elle peut ouvrir une note liée. Puis `state.mjs set 5 ok`.

**Si ça bloque.** Si rien ne peut être installé, la lecture dans l'éditeur déjà présent suffit : l'étape est `ok` avec le choix `other`.

## Étape 6 : Réglages de l'outil

**But.** L'outil d'IA est réglé au minimum utile, avec l'accord de la personne.

**Ce que tu fais.**
1. Lis `install/tools/claude-code.md` (ou la fiche de l'outil utilisé).
2. Montre les réglages proposés pour le cerveau : `node install/scripts/apply-settings.mjs --show`. Explique-les : lecture libre des notes, git local, la copie des skills à l'intérieur du cerveau, le relevé d'usage, et le modèle Opus 5.5 en effort moyen. Ce qui écrit dans le compte continue de demander une confirmation. Rien n'autorise un mode sans confirmation.
3. Présente le garde-fou du cerveau, facultatif, en une phrase : avant chaque écriture dans le cerveau, un petit script refuse d'y enregistrer un secret (clé, jeton, mot de passe). Propose le profil `minimal`. Le profil `standard` demande en plus une confirmation avant de modifier `AGENTS.md` ou les réglages, de supprimer un dossier du cerveau, de forcer un envoi git ou d'effacer une branche distante ; `node install/scripts/apply-settings.mjs --show --guard minimal` montre les réglages avec le garde-fou.
4. Avec son accord : `node install/scripts/apply-settings.mjs --guard minimal` si elle prend aussi le garde-fou (`--guard standard` si elle préfère ce profil), sinon `node install/scripts/apply-settings.mjs`. Note le garde-fou : `state.mjs choice brain_guard accepted` ou `refused`. En cas de refus des réglages, note-le : `state.mjs choice tool_settings refused`, et le garde-fou, qui se branche dans ces réglages, est noté `refused` lui aussi.
5. Présente le plugin `i-have-adhd` (dépôt `ayghri/i-have-adhd`, licence MIT) : il rend les réponses plus courtes et plus faciles à suivre. C'est un exemple de ce qu'on trouve ailleurs : des skills et des plugins publiés par d'autres, à relire avant de les installer, ou les siens, créés avec le skill `new-skill`. S'il l'intéresse, suis la partie « Plugins » de la fiche de l'outil. Note `state.mjs choice adhd_plugin accepted` ou `refused`.

**Critère.** Le fichier `.claude/settings.json` existe dans le cerveau, ou le refus est noté ; le choix du garde-fou et celui du plugin sont notés. Puis `state.mjs set 6 ok`.

## Étape 7 : Connecteurs, outils et doc d'équipe

**But.** L'assistant peut lire les outils de travail de la personne, et sait où est la documentation de l'équipe.

**Ce que tu fais.**
1. Cherche un fichier `company.md` à la racine du kit, puis dans le dossier qui contient le kit. S'il existe, lis-le : il décrit les connecteurs, la documentation interne et les outils de l'entreprise. Suis-le en priorité.
2. Propose les connecteurs des métiers choisis, seulement ceux que la personne utilise. Avec plusieurs métiers, propose l'ensemble, sans doublon :
   - développeur : GitHub, et Jira si l'équipe s'en sert ;
   - produit : Jira ;
   - designer : Figma. Un développeur front peut aussi vouloir Figma ;
   - volet clients : aucun connecteur imposé. Si `company.md` décrit l'outil de suivi client de l'entreprise, propose-le. Ne branche jamais de messagerie : le kit ne lit pas les messageries.
3. Pour chaque connecteur choisi, suis la partie « Connecteurs » de la fiche de l'outil : le connecteur de l'application quand il existe, un fichier `.mcp.json` sinon. Jamais de jeton écrit en clair dans un fichier.
4. Pour chaque connecteur branché, fais un appel en lecture simple (lister, lire un élément) et montre le résultat. Rappelle la règle : lecture libre, écriture seulement après confirmation.
5. Remplis `system/sources.md` du cerveau avec la personne : la documentation de l'équipe, les outils branchés, les dépôts de code. Aucun secret.
6. Vérifie les autres outils utiles : `gh` pour un développeur (voir la fiche du système).

**Critère.** Un appel en lecture a répondu pour chaque connecteur choisi, et `system/sources.md` a au moins une ligne remplie, ou dit qu'il n'y a aucune source pour l'instant. Puis `state.mjs set 7 ok`.

**Si ça bloque.** Un connecteur refusé par l'entreprise, ou un compte qui manque : `blocked` avec la raison. Si la personne n'utilise aucun de ces outils : `not_for_role` avec la raison.

## Étape 8 : Socle d'entreprise : lecture

**But.** Le cerveau lit la base commune de l'entreprise (son fonctionnement, ses applis, ses designs, ses clients), dans une copie locale tenue à jour, sans la mêler aux notes de la personne.

**Ce que tu fais.**
1. Cherche le chemin du socle dans `company.md` (une ligne `Socle : <chemin>`). Sinon, demande à la personne si son entreprise a un socle commun, et où il est. L'étape est facultative tant que le socle n'existe pas : s'il n'y en a pas encore, dis-le sans t'y attarder, et dis la phrase qui la reprendra plus tard, depuis une session ouverte sur le cerveau, même une fois le kit retiré : « branche mon cerveau au socle » (le skill `socle` du cerveau fait alors les points 2 à 7 de cette étape et les points 3 à 5 de l'étape 9). Note `state.mjs set 8 not_for_role --note "pas encore de socle : à reprendre en disant « branche mon cerveau au socle »"`, puis passe à l'étape 9, qui sera aussi `not_for_role`. Rien d'autre n'en dépend : ni l'entretien, ni les tests, ni la clôture.
2. Ce chemin ne s'écrit ni dans le kit, ni dans une note du cerveau : seulement dans le réglage du poste. Note-le : `node "<cerveau>/system/scripts/socle.mjs" config --share "<chemin>"`. Il écrit `.brain-kit/socle.json` dans le dossier personnel.
3. Si le dossier du socle est vide, c'est que l'entreprise ne l'a pas encore créé. Seule la personne qui en est responsable le crée, après un oui explicite, puisque c'est une écriture sur le partage : montre `node install/scripts/socle-init.mjs --to "<chemin>" --admin "<son nom>" --dry-run`, puis relance sans `--dry-run`.
4. Explique la copie en deux phrases : elle va dans le dossier `socle/` du cerveau, en lecture seule, ignorée par git et par la sauvegarde ; seuls les fichiers texte sont copiés, les autres (maquettes, images) restent sur le partage et sont listés dans `socle/_hors-copie.md`. Puis récupère-la : `node "<cerveau>/system/scripts/socle.mjs" pull`.
5. Ouvre `socle/README.md`, puis un document du socle, et cite son `resume` et sa date `modifie_le` à la personne.
6. Mise à jour automatique : montre `socle.mjs schedule --dry-run`, puis, avec son accord, `socle.mjs schedule`. Sous Windows, une tâche `brain-kit-socle` met la copie à jour à l'ouverture de session et chaque jour à 12h, sans fenêtre et sans droits d'administrateur ; hors du réseau de l'entreprise, elle échoue sans bruit et la dernière copie reste lisible. Sous macOS et Linux, la mise à jour se lance à la main ou par le skill `socle`.
7. Note `state.mjs choice socle_refresh scheduled`, `manual` ou `refused`.

**Critère.** `node "<cerveau>/system/scripts/socle.mjs" status` montre une copie locale d'au moins un fichier, et le choix `socle_refresh` est noté. Puis `state.mjs set 8 ok`.

**Si ça bloque.** Partage injoignable (télétravail, droits manquants) : `blocked` avec le message de `pull`, à reprendre sur le réseau de l'entreprise. Ne contourne pas un refus d'accès.

## Étape 9 : Socle d'entreprise : remontée

**But.** La personne sait faire remonter un changement au socle, et son assistant sait qui elle est pour faire respecter les droits.

**Ce que tu fais.**
1. Si l'étape 8 est `not_for_role` ou `blocked`, mets l'étape 9 dans le même état, avec la même raison.
2. Explique le circuit en quatre phrases :
   - quand la personne change une appli, un design ou un client, son assistant le repère en fin de journée (skill `end-of-day`) ou à la demande (skill `socle`), et propose « à remonter au socle ? » ;
   - rien ne part sans son oui, et la proposition est filtrée : aucune donnée de patient, aucun secret, rien de personnel ;
   - une personne autorisée sur le document l'applique, ou la valide pour qu'une autre l'applique ; l'ancienne version est gardée et le journal du socle dit qui a changé quoi ;
   - les droits sont tenus par l'assistant de chacun : il refuse d'appliquer une proposition si la personne n'est pas autorisée et qu'aucune personne autorisée ne l'a validée.
3. Demande son nom, écrit comme dans le socle (les listes `autorises`), et note-le : `socle.mjs config --author "Prénom Nom"`.
4. Fais une proposition d'essai, sans l'envoyer : choisis avec la personne un petit changement réel sur un document du socle, écris-le dans un fichier temporaire hors du cerveau, puis `socle.mjs propose --doc <chemin> --subject "<sujet>" --body <fichier> --dry-run`. Montre le fichier qui partirait. Envoie-le pour de vrai seulement si elle le veut.
5. Dis-lui si elle est autorisée quelque part (son nom dans `socle/AUTORISES.md` ou dans `autorises` d'un document). Si oui, montre `socle.mjs list`, et `socle.mjs check` pour voir les en-têtes à compléter.

**Critère.** `socle.mjs status` affiche le nom de la personne, et une proposition d'essai a été montrée. Puis `state.mjs set 9 ok`.

## Étape 10 : Qui je suis

**But.** Le cerveau sait qui est la personne.

**Ce que tu fais.**
1. Rappelle les données interdites : aucune donnée de patient, aucun secret, rien de privé sur les collègues ni sur les clients.
2. Mène l'entretien de `install/interview.md`, une question à la fois.
3. Écris `me/who-i-am.md` dans le cerveau, en commençant par « Je m'appelle Prénom Nom. », puis `me/goals.md` et `me/how-i-work.md` si la personne a répondu à leurs questions. Retire les lignes d'aide en italique des sections remplies. Crée en même temps une fiche dans `people/` pour chaque personne citée, sans attendre qu'on te le demande, et relie-la depuis « Mon équipe ».
4. Montre le résultat et demande à la personne de le relire. Corrige ce qu'elle veut.

**Critère.** `node install/scripts/verify.mjs --require-profile` sort avec le code 0 (les cinq sections de `who-i-am.md` sont remplies, le prénom et le nom y sont, et chaque personne liée a sa fiche) et la personne a validé le texte. Puis `state.mjs set 10 ok`.

## Étape 11 : Suivi d'usage

**But.** La personne sait voir son propre usage de l'assistant, et décide si elle veut le plugin de télémétrie.

**Ce que tu fais.**
1. Explique le relevé local : le skill `my-usage` lit, à la demande, les journaux de session que l'outil garde déjà sur le poste. Aucun envoi, aucun programme en arrière-plan.
2. Montre un premier relevé : `node "<cerveau>/system/scripts/usage.mjs"`. S'il n'y a encore presque rien, c'est normal.
3. Présente le plugin de télémétrie, facultatif : le dépôt `TomDUVAL-MAHE/telemetry-brain-kit`. Il relève l'usage automatiquement, session par session, et garde tout sur le poste. Lis son README avec la personne pour dire exactement ce qu'il relève, où ça reste et comment l'arrêter.
4. Si elle l'accepte : installe-le en suivant la partie « Plugins » de la fiche de l'outil et la ligne d'installation de son README. Note `state.mjs choice telemetry_plugin accepted`. Si elle refuse : `choice telemetry_plugin refused`, sans insister. Le relevé local reste disponible dans les deux cas.
5. Demande si elle accepte de montrer son relevé à la personne qui l'accompagne pendant l'installation. Note `state.mjs choice usage_sharing accepted` ou `refused`.
6. Propose la revue de la semaine : le skill `weekly-review`, lancé à la main, ou par une tâche planifiée de l'application (voir la fiche de l'outil). Note `state.mjs choice weekly_review scheduled`, `manual` ou `refused`.

**Critère.** Un relevé s'est affiché, et les choix `telemetry_plugin` et `usage_sharing` sont notés. Si le plugin est accepté, le fichier `telemetry.json` existe dans le dossier `.brain-kit` du dossier personnel. Puis `state.mjs set 11 ok`.

## Étape 12 : Tests

**But.** La personne a vu son cerveau marcher, de ses propres mains.

**Ce que tu fais.** Fais passer les tests de `install/tests.md`, un par un. Aucun ne dépend du socle : des étapes 8 et 9 reportées ne font sauter aucun test. Pour chacun : la personne fait le geste, tu vérifies le fichier produit, elle confirme, et tu dis en une phrase ce que le test vient de prouver. Les tests se font dans une session ouverte sur le cerveau, pas dans le kit : garde cette session du kit pour noter les résultats.

**Critère.** Chaque test est passé, ou noté comme non fait avec sa raison dans la note de l'étape : `state.mjs set 12 ok --note "tests 1 à 8 passés"`.

## Étape 13 : Clôture

**But.** L'installation est finie, le compte rendu est dans le cerveau, la personne sait quoi faire demain.

**Ce que tu fais.**
1. Explique le quotidien, en cinq points : parler au concierge dans une session ouverte sur le cerveau ; ouvrir un cockpit pour un chantier (skill `cockpit`) ; finir la journée avec `end-of-day` ; créer un skill ou un agent (`new-skill`, `new-agent`) ; changer les règles dans `AGENTS.md`. Si les étapes 8 et 9 attendent le socle, redis la phrase qui les reprendra : « branche mon cerveau au socle ».
2. Demande à la personne d'ouvrir une nouvelle session dans le dossier du cerveau, hors du kit, et de demander « qui suis-je ? ». La réponse doit venir de `me/who-i-am.md`.
3. Quand c'est bon : `node install/scripts/state.mjs set 13 ok`.
4. Écris le compte rendu : `node install/scripts/state.mjs report`. Il crée `system/install-report.md` dans le cerveau.
5. Valide le tout dans git, depuis le dossier du cerveau, en dernier : `git add -A` puis `git commit -m "Fin de l'installation"`.
6. Alors seulement, propose de retirer le dossier du kit : le cerveau se suffit à lui-même. C'est la personne qui supprime le dossier, quand elle veut. Dis-lui aussi comment annuler l'installation si besoin : depuis le dossier du kit, gardé ou téléchargé de nouveau, `node install/scripts/uninstall.mjs` montre ce qui serait retiré hors du cerveau, et la même commande avec `--apply` le retire ; le dossier du cerveau reste en place.

**Critère.** « Qui suis-je ? » a répondu dans une session ouverte hors du kit, `system/install-report.md` existe, et `node install/scripts/verify.mjs` affiche un dépôt git sans changement en attente.
