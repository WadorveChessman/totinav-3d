# TÒTINAV 6.6.6 — Wout Lanmè Latòti a

**Créateur :** ING. Worvensky-Wadson PIERRE  
**Slogan :** *« Chak vwayaj gen yon istwa, chak kapitèn gen yon misyon. »*

## Lancement local

```bash
npm install
npm test
npm run dev
```

Ouvrir `http://localhost:3000` dans un navigateur compatible WebGL2.

## Construction & Publication GitHub Pages

```bash
npm run build
```

Les fichiers statiques prêts pour la mise en ligne (incluant `manifest.webmanifest` et le Service Worker hors ligne `sw.js`) sont générés dans le dossier `dist/`. Déployez le contenu de `dist/` sur GitHub Pages (branche `gh-pages` ou GitHub Actions).

## Installation Android (PWA) & Fonctionnement Hors Ligne

1. Ouvrez l'application dans **Chrome sur Android**.
2. Touchez **« Installer sur Android / PC »** directement depuis l'écran d'accueil du jeu (ou le menu `⋮` → *Ajouter à l'écran d'accueil*).
3. Après le premier chargement complet, les scripts 3D, le manifeste et les ressources visuelles sont mis en cache par Workbox pour fonctionner hors ligne.

## Sauvegarde & Restauration

- Sauvegarde automatique dans `localStorage` (`totinav_666_save`).
- Migration non-destructive des anciennes sauvegardes (`totinav_save`, `totinav_v5_save`, `totinav_career`) avec copie de secours conservée sous `totinav_legacy_backup`.
- Exportation et restauration complètes en fichier `.json` depuis le **Passeport Maritime** ou l'écran d'accueil.

## Procédure de Test Manuel sur Téléphone Android

1. Lancer le jeu en mode portrait puis paysage ; vérifier que la mer 3D occupe tout l'écran sans défilement horizontal.
2. Toucher **Prendre la Mer** et vérifier le joystick virtuel gauche (barre) et les boutons droits (**Avancer / Frein / Voile**).
3. Vérifier l'affichage des capitaines (Wildin, Willy, Dieudius) et SuperStars (Wadson, Walensky, Wilgens, Wilensky) sur l'eau et sur la carte radar.
4. S'approcher d'un port (ex. Port-de-Paix ou Basse-Terre), toucher **Accoster**, acheter un produit au marché, puis vérifier le Chantier & Garage (13 bateaux).
5. Passer en qualité **Bas (Mobile)** depuis le menu Pause si nécessaire et vérifier la fluidité.
