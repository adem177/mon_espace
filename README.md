# Mon espace — KHALENDAR 📅

**Tableau de bord personnel de suivi d'habitudes.**  
PWA locale, bilingue **FR / AR / EN**, sans dépendance ni build : ouvrez, cochez, progressez.

---

## ✨ Aperçu

| | |
|---|---|
| 🎯 **Suivi journalier** | Grille habitudes × jours, clic pour cocher, vue **Mois** ou **Semaine** |
| ✅➖❌ **Statuts mixtes** | Chaque case a 3 états : ❌ non fait → ✅ fait → ➖ partiel (compté à 0,5) |
| 🏷️ **Catégories** | 5 catégories (Santé, Esprit, Travail, Social, Loisirs) + **filtre** au-dessus de la grille |
| 🎯 **Objectifs** | Objectif **hebdomadaire** par habitude (0–7) avec progression 🎯 dans les stats |
| 📊 **Objectif du mois** | Réel vs **cible** (réglable), **régularité** (jours réussis), écart en points |
| 👤 **Profils** | Plusieurs profils **indépendants** : habitudes, mois, notes et objectifs distincts |
| 📈 **Graphiques** | Courbe de progression + tendance 7 j, barres, donut mensuel, radar par habitude, performance par jour de semaine, comparaison des mois |
| 📅 **Navigation libre** | Tous les mois de **n'importe quelle année** (`‹ 2026 ›` + 12 onglets) |
| 🗓️ **Vue annuelle** | Heatmap 12 mois × 31 jours, clic sur un jour pour l'ouvrir |
| 🔥 **Séries & projection** | Série en cours / meilleure série, projection de fin de mois par régression linéaire |
| 🎮 **Gamification** | XP (10/coche), 7 niveaux (Débutant → Légende), 8 badges |
| 📝 **Notes du jour** | Puces rapides (Objectif, Gratitude…), autosave, navigation au clavier |
| 🔎 **Recherche** | Plein texte sur **toutes** les notes, insensible à la casse et aux accents |
| 🔔 **Rappel quotidien** | Notification à l'heure choisie si des habitudes restent à cocher |
| 🎨 **Personnalisation** | Thème clair/sombre, **6 palettes**, 3 langues (RTL géré) |
| 💾 **Exports** | PNG, JSON (avec sauvegarde complète), CSV, impression / PDF |
| 📲 **PWA** | Installable, fonctionne hors ligne (service worker) |
| ☁️ **Compte** | Connexion e-mail + **synchronisation cloud optionnelle** (Firebase) — sans compte, tout reste local |
| 🧩 **Icônes** | Toute l'interface utilise **Bootstrap Icons** (police CDN jsDelivr, mise en cache hors ligne) — plus d'emoji dans le code |
| 📱 **Version téléphone** | Sous 640 px : **barre d'onglets à 4 onglets** en bas, colonne des habitudes collante, cases de 26 px, ouverture sur le jour courant |

### 📷 Aperçu

**Mode clair**

![Tableau de bord en mode clair](demo.png)

**Mode sombre**

![Tableau de bord en mode sombre](demo-sombre.png)

**Version téléphone (390 px)** — 4 onglets, colonne des noms collante

![Version téléphone](mobile.png)
![Version téléphone en mode sombre](mobile-sombre.png)

---

## 🚀 Démarrage

**Prérequis :** [Node.js](https://nodejs.org) ≥ 16 (aucune dépendance à installer).

### Option 1 — Windows
Double-clic sur **`lancer.bat`** → le serveur démarre et `http://localhost:8080` s'ouvre.

### Option 2 — Terminal
```bash
npm start          # ou : node server.js
```
Puis ouvrez **http://localhost:8080**.

> Le serveur est un simple serveur statique (~40 lignes, `server.js`) : il sert les fichiers du dossier et bloque les accès hors du projet (`403`).

### Option 3 — En ligne (Vercel)

Le projet est **déjà déployé** : 👉 **https://tableau-de-bord-habitudes.vercel.app**

Pour redéployer après une modification :
```bash
npx vercel --prod        # déploiement en production
```
Première mise en place sur un autre compte :
```bash
npx vercel login
npx vercel --yes         # réglages lus dans vercel.json (pas de build, fichiers à la racine)
npx vercel --prod
```
> **Données :** le `localStorage` est propre à chaque domaine — sur Vercel, l'app démarre **à vide** (aucune donnée de démonstration). Si vous avez déjà des données en local, faites `⬇ JSON` ici puis `⬆ Import` en ligne pour retrouver vos grilles, profils et notes.

---

## 🕹️ Utilisation

### Barre d'outils (en haut à droite)
| Bouton | Action |
|---|---|
| `FR` `AR` `EN` | Changer de langue (interface **et** noms d'habitudes) |
| 🎨 | Palette de couleurs (6 thèmes) |
| 🌙 / ☀️ | Mode sombre / clair (au **premier lancement**, on suit la préférence système) |
| ↺ | **Effacer toutes les données** : grilles, notes, XP (confirmation demandée) |
| 🖼 PNG | Exporter le tableau de bord en image |
| 📄 JSON | Exporter le mois en JSON **+ sauvegarde complète** |
| 📥 Import | **Restaurer** une sauvegarde JSON **ou le CSV du mois** |
| 📊 CSV | Exporter le mois en CSV (Excel / LibreOffice) |
| 📤 Partager | Partager l'image PNG via le **Web Share API** (masqué si non supporté) |
| 🖨 | Imprimer / enregistrer en PDF |

> Les boutons affichent des **icônes Bootstrap Icons** (`bi-palette-fill`, `bi-moon-stars-fill`, `bi-arrow-counterclockwise`, `bi-file-earmark-image`, `bi-filetype-json`, `bi-box-arrow-in-down`, `bi-filetype-csv`, `bi-share`, `bi-printer`) ; le libellé PNG / JSON / Import / CSV s'affiche en grand écran et est masqué sur téléphone.

> **Modales intégrées** : les saisies (renommer, objectif, nouveau profil) et les confirmations (reset, suppression, import) s'affichent dans une boîte de l'application — cohérente avec le thème clair/sombre, **Entrée** valide, **Échap** ou le clic sur le fond annule — au lieu des fenêtres natives du navigateur.

### Navigation mois / année
```
[ ‹ 2026 › ]  Janvier  Février  Mars … Décembre        moyenne 12/8
```
- **‹ ›** : changer d'année (garde le mois courant)
- **Clic sur un mois** : afficher ce mois
- Les mois non encore ouverts se créent **vides** (pas de fausses données)

### Raccourcis clavier
| Touche | Action |
|---|---|
| `←` / `→` | Jour précédent / suivant (dans la carte *Notes*) |
| `N` | Placer le curseur dans la zone de note |
| `Entrée` | Dans les champs d'ajout d'habitude : ajouter |

### Cartes de droite
- **Profils** : basculez entre plusieurs vies parallèles (＋ créer, ✏️ renommer, 🗑 supprimer — un seul profil possible)
- **Niveau & badges** : barre d'XP et badges verrouillés/débloqués
- **Objectif du mois** : barre réel/cible, régularité, écart — changez la cible directement dans la carte
- **Rappel quotidien** : heure + *Activer* (voir plus bas)
- **Recherche dans les notes** : tapez un mot, cliquez sur un résultat pour ouvrir le bon jour

### Grille & habitudes
- **Clic sur une case** : ❌ → ✅ → ➖ → ❌ (le partiel vaut 0,5 dans toutes les stats)
- **Pastilles 🏷️** : filtrez la grille par catégorie (« Toutes » affiche tout)
- **Dans « Mes habitudes »** : 🏷 change la catégorie, 🎯 définit l'objectif hebdomadaire, ✏️ renomme, 🗑 supprime, ⠿ réordonne

---

## 📱 Version téléphone (≤ 640 px)

Sur mobile (ou fenêtre étroite), la page devient une **application à 4 onglets** — le desktop reste identique.

| Onglet | Ce qu'il contient |
|---|---|
| 📅 **Suivi** | **Aujourd'hui** (cocher au doigt), grille du mois, heatmap, objectif du mois, vue annuelle |
| 📈 **Stats** | Tous les graphiques, séries, niveau & badges, stats par habitude |
| 📝 **Notes** | Notes du jour, recherche, éléments du jour |
| ⚙️ **Réglages** | Profils, mes habitudes, rappel quotidien |

- **Barre d'onglets fixe en bas** (avec la zone de sécurité des iPhones) — l'onglet actif s'ouvre aussi via l'URL : `…/#stats`, `…/#notes`, `…/#reglages`
- **Pastille sur l'onglet 📅** : nombre d'habitudes pas encore ✅ du jour affiché (masquée à 0)
- **Carte « Aujourd'hui »** en tête de l'onglet : chaque habitude est un **grand bouton à 3 états** (❌ → ✅ → ➖) avec sa pastille 🏷️, son objectif 🎯 et sa barre d'avancement — on coche au doigt sans faire défiler la grille
- **Gestes** : balayage horizontal sur la barre des mois → mois précédent/suivant ; balayage sur le fond → onglet précédent/suivant (grille défilante, champs et boutons préservés) ; **vibration légère** à chaque coche
- **En-tête compact** : les libellés des boutons d'export sont masqués, les icônes restent (PNG / JSON / Import / CSV / Partager)
- **Grille** : colonne des habitudes **collante** à gauche (en arabe : à droite), **en-tête des jours collant**, cases de **26 px** faciles au doigt, ouverture automatique sur **le jour courant**
- **Paysage** : sous 500 px de haut, la marque et la période sont masquées et la barre d'outils défile horizontalement
- Champs à **16 px** minimum (pas de zoom automatique iOS), graphiques plus compacts, toast au-dessus des onglets
- L'impression réaffiche **toutes** les cartes

---

## 💾 Données & sauvegarde

Tout est stocké **dans votre navigateur** (`localStorage`, clé `khalendar.v2`), jamais sur un serveur.

| Action | Comment |
|---|---|
| **Sauvegarder** | `📄 JSON` → fichier contenant le rapport du mois **et** la copie complète (`backup`) : habitudes, grilles, notes, thème, langue, **tous les profils** |
| **Restaurer** | `📥 Import` → sélectionnez ce fichier → confirmation → tout est reconstruit |
| **Importer un CSV** | Le même bouton accepte le **CSV du mois** exporté par l'app : la grille et les notes du mois affiché sont reconstruites (colonnes reconnues **par nom** d'habitude) |
| **Changer d'appareil** | Exportez sur l'ancien, importez sur le nouveau |
| **Perte de données ?** | Si vous n'aviez pas exporté, rien n'est récupérable : **exportez régulièrement** — un rappel paraît **une fois par semaine** si cela fait plus de 7 jours sans export |

L'import est **validé** (habitudes, grilles, clés de mois) : un fichier corrompu est refusé sans toucher à vos données.  
Un import **remplace** l'état actuel, n'ajoute pas les mois de démonstration et **nettoie** les anciens mois de démo d'une vieille sauvegarde.

---

## 🔔 Rappel quotidien

1. Ouvrez la carte **Rappel quotidien**
2. Choisissez une heure (par défaut `21:00`)
3. Cliquez **Activer** → autorisez les notifications

- **Une seule** notification par jour
- **Silencieuse** si toutes les habitudes du jour sont déjà cochées
- L'onglet doit rester ouvert (limitation des notifications web sans service worker push)
- Clic sur **Désactiver** pour couper

---

## 📲 PWA (installation & hors ligne)

- Ouvrez `http://localhost:8080` → le service worker (`sw.js`) met l'app en cache
- **Installer** : menu du navigateur → *Installer l'application* / *Ajouter à l'écran d'accueil*
- **Hors ligne** : l'app s'ouvre même sans réseau ; les pages passent par le réseau d'abord (mise à jour immédiate), les images/polices par le cache
- **Mise à jour visible** : quand une nouvelle version est prise en contrôle, un bandeau *« Nouvelle version disponible → Recharger »* apparaît (une seule fois)
- Après modification des fichiers, un simple **F5** suffit (cache `mon-espace-v15`)
- **Icônes** : la police *Bootstrap Icons* vient du CDN **jsDelivr** et est ajoutée au cache du service worker (elle reste donc disponible hors ligne)

---

## ☁️ Compte & synchronisation (Firebase)

L'app fonctionne **sans compte** : sans connexion, tout reste en local (localStorage) et hors ligne. Un compte **optionnel** synchronise ensuite **tout** — habitudes, grilles, notes, profils, objectifs, XP et réglages — pour retrouver ses données d'un appareil à l'autre.

### Activation (≈ 5 minutes)
1. [console.firebase.google.com](https://console.firebase.google.com) → **Ajouter un projet**
2. **Authentication → Sign-in method** → activer **Email/Password**
3. **Firestore Database → Créer une base** (mode production)
4. **Paramètres du projet → Vos applications → Web (`</>`)** → copier la configuration
5. Coller les valeurs dans **`firebase-config.js`** (seul fichier à modifier)
6. **Firestore → Règles** → coller :

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{doc=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

7. Redéployer : `npx --yes vercel --yes --prod`

### Fonctionnement
- **Bouton « Compte »** (en-tête, en haut à droite : icône personnage + pastille d'état) : ouvre la page dédiée — création de compte (**nom** + e-mail + mot de passe) ou connexion, badge `Local` → `Connecté`, déconnexion (Échap, le fond ou la croix referme la page)
- Le **nom** saisi à la création est enregistré sur le compte (`displayName`) et affiché dans la page Compte ; les comptes créés avant affichent l'e-mail
- Chaque champ **mot de passe** dispose d'un **bouton œil** (afficher / masquer) et la création exige une **confirmation du mot de passe** (message en cas de différence)
- Chaque compte ne voit **que ses données** (règles Firestore liées à l'identifiant)
- Écriture **regroupée à 1,5 s** après chaque modification + écriture immédiate à la fermeture de l'onglet
- **À la connexion** : compte vide → envoi des données locales ; les deux côtés remplis → choix via modale (« Récupérer les données du compte ? »)
- **Hors ligne** : Firestore garde un cache local, la synchronisation reprend au retour du réseau
- Le payload est stocké **en JSON textuel** (Firestore refuse les tableaux imbriqués — or la grille en est un)
- Après une déconnexion, le formulaire revient automatiquement au mode **connexion**
- Tant que `firebase-config.js` est vide, tout est neutralisé : l'app est strictement identique à avant (tests compris)

---

## 🗂 Structure du projet

```
tableau-de-bord-habitudes/
├── index.html        # Structure HTML uniquement (~15 Ko)
├── firebase-config.js # Configuration Firebase (à remplir, sinon compte local)
├── style.css         # Tout le design, thèmes, palettes, impression (~39 Ko)
├── app.js            # Modèle, graphiques SVG, i18n, événements (~80 Ko)
├── server.js         # Serveur statique Node.js (port 8080, zéro dépendance)
├── sw.js             # Service worker (cache hors ligne)
├── manifest.json     # Manifest PWA (nom, icônes, thème)
├── icon-192.png
├── icon-512.png
├── demo.png          # Capture d'écran — mode clair
├── demo-sombre.png   # Capture d'écran — mode sombre
├── mobile.png        # Capture — version téléphone (390 px)
├── mobile-sombre.png # Capture — version téléphone, mode sombre
├── lancer.bat        # Lancement Windows en un clic
├── package.json      # npm start / npm test / npm run shot
├── vercel.json       # Déploiement Vercel (statique, en-têtes)
├── .vercelignore     # Fichiers exclus du déploiement
├── tools/
│   └── shot.mjs      # Captures 390×844 (ou 1400×950) via CDP, zéro dépendance
└── test/
    └── test-app.js   # 170 tests : DOM simulé + intégrité des fichiers
```

---

## 🧪 Tests

```bash
npm test
```

Pour **revérifier le rendu** après un changement (captures réelles, sans dépendance — Chrome requis) :

```bash
npm run shot -- <dossier> <url> <fichier.png> [...]   # défaut : 390×844 @2x
SHOT_W=1400 SHOT_H=950 SHOT_DSF=1 SHOT_MOBILE=0 npm run shot -- captures/index.png http://localhost:8080/
```

Le script imprime, pour chaque capture, la géométrie réelle (`vw`, media queries, barre d'onglets) : c'est le contrôle anti-régression visuel.

Le harnais exécute `app.js` dans un **DOM simulé** (aucun navigateur requis) et vérifie :

| Section | Exemples |
|---|---|
| Rendu & graphiques | Tous les SVG/cartes produits sont non vides |
| Navigation | Déc. 2026 → Janv. 2027, **février bissextile (29 j)**, mois vides |
| Habitudes | Ajout/suppression propagé à **tous** les mois, fallback de noms |
| Langues | Parité stricte des clés FR/AR/EN, bascule RTL, unités |
| Vue annuelle | 12 mois / 365 cellules, clic → ouvre le bon jour |
| Rappel | 1 notification/jour, silencieux si tout est coché, permission refusée |
| Recherche | Casse + accents, compteur, clic → navigation |
| Catégories & filtres | Pastilles, 🏷 qui cycle, catégorie vide → message, filtre persistant |
| Objectif du mois | Réel/régularité affichés, cible bornée 0–100, signe de l'écart |
| Objectifs hebdo | Prompt borné 0–7, pastille 🎯, survit à l'export/import |
| Statuts mixtes | Cascade ❌→✅→➖→❌, partiel = 0,5, anciennes grilles booléennes acceptées |
| Profils | Création, isolation des données, renommage, suppression, export/import |
| Import/Export | Aller-retour identique, fichiers invalides refusés, nettoyage des mois de démo |
| Démonstration | Premier lancement **vide**, migration d'une ancienne sauvegarde, `↺` efface tout |
| Version téléphone | Barre d'onglets, 21 cartes groupées en 4 onglets, colonne collante, `viewport-fit`, anti-zoom iOS |
| Vue « Aujourd'hui » | Une ligne par habitude, cycle ❌→✅→➖ synchronisé avec la grille, compteur, barres bornées 0–100 |
| Gestes tactiles | Seuil de swipe (60 px, 2× le vertical), zones préservées, mois/onglets qui défilent en boucle |
| Gains rapides | Icônes d'export distinctes, badge de l'onglet, thème système (`prefers-color-scheme`), en-tête paysage |
| Partage & PWA | Bouton masqué sans Web Share, bandeau de mise à jour affiché **une** fois, rappel de sauvegarde hebdo |
| Import CSV | Découpage entre guillemets, aller-retour grille, fichiers invalides refusés |
| Persistance | Sauvegarde puis **rechargement dans un nouveau « navigateur »** |
| Intégrité | Ids HTML présents, aucun script inline, cache SW, manifest, **zéro dépendance** |

Code de sortie `0` = tout est vert.

---

## ⚙️ Personnaliser

- **Habitudes** : carte *Mes habitudes* → 🏷 catégorie, 🎯 objectif hebdomadaire, ✏️ renommer (FR / AR / EN), 🗑 supprimer (minimum 2), **glisser-déposer** pour réordonner, ou ajouter en bas
- **Catégories** : 5 catégories prédéfinies dans `CATS` (`app.js`) — changez les noms dans `T.fr/ar/en.cats`
- **Seuil de réussite** : un jour « réussi » = **6 habitudes ou plus** (`THRESHOLD` dans `app.js`)
- **Objectif mensuel** : cible par défaut **75 %** (`goalPct` dans `normalize`), modifiable dans la carte
- **Profils** : idéal pour séparer, par exemple, *Moi* / *Enfant* / *Projet* — chaque profil a ses grilles et notes
- **Premier lancement** : la grille démarre **vide** — aucune donnée de démonstration ; les anciens mois de démo (Oct.–Déc. 2026) sont effacés automatiquement au chargement
- **Couleurs** : les palettes sont en haut de `style.css` (blocs `[data-palette="…"]`)

---

## ❓ Limitations

| | |
|---|---|
| Données locales | Voir le navigateur = voir les données ; pensez à **exporter** |
| Notifications | Nécessitent l'onglet ouvert (pas de push serveur) |
| Comptes / synchro | Aucun : c'est un outil personnel, volontairement hors ligne |
| Dates | L'app tourne autour des mois que vous ouvrez ; « aujourd'hui » est la date réelle du système |

---

## 📄 Licence

MIT — fait pour un usage personnel, à reprendre librement.
