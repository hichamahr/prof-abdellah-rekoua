# Plateforme du Prof Abdellah Rekoua

Site de suivi de classe (Physique-Chimie, 2ème Bac) : cours, devoirs, tests QCM, séances et présence, notes, rapports PDF, messages aux parents, offres.

## Structure
```
index.html        page unique (l'application)
css/style.css     styles
js/app.js         logique de l'application
assets/photo.jpg  photo du professeur
vercel.json       réglage de l'hébergement
```

## Ouvrir et modifier avec VS Code
1. Ouvrir ce dossier dans VS Code.
2. Installer l'extension « Live Server », puis clic droit sur `index.html` > « Open with Live Server ».

## Mettre en ligne (GitHub puis Vercel)
1. Créer un dépôt sur github.com/new, puis y déposer tout le contenu de ce dossier (pas le zip lui-même).
2. Sur vercel.com : Add New > Project > importer le dépôt > « Framework Preset : Other » > Deploy.
3. Chaque modification déposée sur GitHub est ensuite mise en ligne automatiquement.

## État actuel
Version de démonstration : les données sont enregistrées dans le navigateur (IndexedDB), pas partagées entre appareils.

## Base de données (Supabase)
Projet : prof-rekoua (région Paris), référence aqywkjkvlkzyzjwllqax.
Tables, règles de sécurité (RLS) et dossiers de fichiers déjà créés. Le site n'y est pas encore branché.

Étapes restantes :
1. Créer le compte professeur dans Supabase (Authentication > Users).
2. Fonction sécurisée de création des comptes élèves et parents.
3. Brancher `js/app.js` sur Supabase.
4. Test puis mise en ligne.

Règle d'or : ne jamais mettre de clé secrète (`service_role`) dans le code du site.
