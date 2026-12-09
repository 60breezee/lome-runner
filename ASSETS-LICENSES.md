# Licences des assets — Lomé Runner

Tous les assets graphiques ajoutés pour le rendu 3D réaliste sont soit **CC0** (domaine public),
soit générés par le code du dépôt. Aucune attribution n'est légalement requise pour le CC0, mais
nous créditons les auteurs par respect.

## Textures photographiques (`public/textures/`)

Source : [Poly Haven](https://polyhaven.com), licence **CC0 1.0** (vérifiée sur
<https://polyhaven.com/license> : « All assets […] are licensed as CC0 »).
Les fichiers WebP sont produits par `npm run textures` (`scripts/build-textures.mjs`), qui
télécharge les originaux 1k JPG ci-dessous, les redimensionne et les compresse.

| Fichier dans le dépôt | Taille | Asset Poly Haven | Auteur(s) | Original téléchargé |
| --- | --- | --- | --- | --- |
| `asphalte.webp` (512²) | 77 Ko | [Asphalt 02](https://polyhaven.com/a/asphalt_02) | Rob Tuytel | <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_02/asphalt_02_diff_1k.jpg> |
| `asphalte-normal.webp` (512²) | 70 Ko | [Asphalt 02](https://polyhaven.com/a/asphalt_02) | Rob Tuytel | <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_02/asphalt_02_nor_gl_1k.jpg> |
| `laterite.webp` (512²) | 36 Ko | [Red Laterite Soil Stones](https://polyhaven.com/a/red_laterite_soil_stones) | Amal Kumar | <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_laterite_soil_stones/red_laterite_soil_stones_diff_1k.jpg> |
| `laterite-normal.webp` (512²) | 118 Ko | [Red Laterite Soil Stones](https://polyhaven.com/a/red_laterite_soil_stones) | Amal Kumar | <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_laterite_soil_stones/red_laterite_soil_stones_nor_gl_1k.jpg> |
| `paves.webp` (512²) | 17 Ko | [Interlocking Concrete Pavers](https://polyhaven.com/a/interlocking_concrete_pavers) | Amal Kumar | <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/interlocking_concrete_pavers/interlocking_concrete_pavers_diff_1k.jpg> |
| `paves-normal.webp` (256²) | 14 Ko | [Interlocking Concrete Pavers](https://polyhaven.com/a/interlocking_concrete_pavers) | Amal Kumar | <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/interlocking_concrete_pavers/interlocking_concrete_pavers_nor_gl_1k.jpg> |
| `details.webp` (512², canaux empaquetés) | 97 Ko | R : [White Plaster Rough 02](https://polyhaven.com/a/white_plaster_rough_02) (Rob Tuytel) · G : [Worn Corrugated Iron](https://polyhaven.com/a/worn_corrugated_iron) (Jenelle van Heerden, Dimitrios Savva) · B : Red Laterite Soil Stones (Amal Kumar) | — | <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/white_plaster_rough_02/white_plaster_rough_02_diff_1k.jpg> · <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/worn_corrugated_iron/worn_corrugated_iron_diff_1k.jpg> · (latérite ci-dessus) |

Total : environ 430 Ko, précachés par le service worker (PWA).

## Assets générés par le code (aucune licence tierce)

- **Ciel** (dégradé, brume d'harmattan, halo solaire) et **carte d'environnement** : shader dans
  `src/game3d/sky.js`, rendu dans une PMREM au démarrage.
- **Nuages, palmes de cocotier, feuillage de neem, enseignes peintes, ombres de contact,
  marquage routier usé, poussière de latérite** : dessinés sur canvas dans `src/game3d/textures.js`.
- **Modèles** (véhicules, zémidjan, étal, chantier, portique, maisons, boutiques, murs de clôture,
  poteaux électriques, arbres, coureur) : géométries procédurales three.js dans
  `src/game3d/modelKit.js` et `src/game3d/runnerModel.js`.
- Les textes des enseignes (« Alimentation générale — La Grâce de Dieu », « Maquis — Chez Tanti Ama »,
  etc.) sont fictifs ; aucune marque déposée n'est représentée.

## Bibliothèques

- [three.js](https://threejs.org) (MIT), y compris les modules `three/addons` (post-processing,
  `RoundedBoxGeometry`, `BufferGeometryUtils`) — déjà présent dans le projet.
