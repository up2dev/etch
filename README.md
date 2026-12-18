# Etch

Éditeur Markdown pour Vue 3, en mode live preview : la syntaxe est masquée et rendue, puis réaffichée là où se trouve le curseur. Basé sur CodeMirror 6.

Ce README résume l'API. Le [guide d'utilisation](GUIDE.md) détaille chaque cas avec des exemples de code : intégration dans un composant de champ, images, tags, affichage hors éditeur, pilotage par le code, personnalisation et aide pour l'utilisateur final.

## Fonctionnalités

- Markdown complet (CommonMark + GFM) : titres, gras, italique, barré, code, liens, images, citations, listes, cases à cocher, séparateurs, retours à la ligne forcés.
- Liens ouverts dans un nouvel onglet par Ctrl + clic (Cmd + clic sur Mac), ou simple clic en lecture seule ; seuls http, https, mailto, tel et les chemins relatifs sont ouverts.
- Tags façon Obsidian (`#reunion`, `#projet/etch`) : rendus en étiquettes, autocomplétion après `#`, Ctrl + clic transmis à l'application.
- Blocs de code avec coloration syntaxique, langages chargés à la demande.
- Tableaux éditables cellule par cellule, colonnes redimensionnables (bordure droite des en-têtes), menu de cellule (bouton affiché sur la cellule active, ou clic droit) : couleur de fond, insertion et suppression de lignes et colonnes, fusion et séparation de cellules, largeurs automatiques, ligne d'en-tête activable. Un bouton au survol supprime le tableau (annulable avec Ctrl+Z).
- Mode source (Markdown brut), lecture seule, annuler / rétablir.
- Import et export de fichiers `.md`, upload d'images par collage, glisser-déposer ou méthode exposée.
- Rendu HTML nettoyé pour l'affichage hors éditeur.

## Installation

```bash
npm install @up2dev/etch
```

Le package est distribué en sources (composants `.vue`, styles `.scss`) : le projet doit les compiler, par exemple avec Vite, `@vitejs/plugin-vue` et `sass`. Vue 3.5 ou plus est requis.

## Utilisation

```vue
<script setup>
import { ref } from "vue"
import { Etch } from "@up2dev/etch"
import "@up2dev/etch/style.scss"

const content = ref("# Titre")
</script>

<template>
  <Etch v-model="content" />
</template>
```

La barre d'outils est intégrée : titres, gras, italique, barré, code, lien, citation, listes, cases à cocher, tableau, image (si `upload-image` est fourni), annuler / rétablir, vue source, import et export `.md`. Le bouton du format présent sous le curseur est mis en évidence (`aria-pressed`).

### Props

| Prop | Type | Défaut | Description |
| --- | --- | --- | --- |
| `v-model` | `String` | `""` | Contenu Markdown |
| `v-model:source` | `Boolean` | `false` | Affiche le Markdown brut, sans rendu (facultatif) |
| `readonly` | `Boolean` | `false` | Lecture seule, sans barre d'outils |
| `toolbar` | `Boolean` | `true` | Affiche la barre d'outils |
| `filename` | `String` | `"document"` | Nom du fichier exporté |
| `placeholder` | `String` | selon la locale | Texte affiché quand l'éditeur est vide |
| `upload-image` | `Function` | `null` | `(file) => Promise<string>` : envoie l'image et retourne son URL |
| `locale` | `String` | `"fr"` | `fr` ou `en` |
| `tags` | `Array` | `[]` | Tags proposés à l'autocomplétion, en plus de ceux du document |
| `@tag-click` | `(tag) => void` | | Ctrl + clic sur un tag (simple clic en lecture seule) ; sans gestionnaire, rien ne se passe |
| `messages` | `Object` | `{}` | Surcharge des textes, ex. `{ toolbar: { bold: "Gras" } }` (voir `src/messages.js`) |

### Méthodes exposées (ref)

Pour piloter l'éditeur depuis l'extérieur, par exemple avec `toolbar` à `false` :

| Méthode | Description |
| --- | --- |
| `run(name)` | Commande : `heading`, `bold`, `italic`, `strike`, `code`, `link`, `quote`, `bulletList`, `orderedList`, `taskList`, `table`, `codeBlock`, `horizontalRule` |
| `undo()`, `redo()` | Historique ; état dans `canUndo`, `canRedo` |
| `active` | Formats sous le curseur, ex. `{ bold: true, heading: true }` |
| `upload(files)` | Envoie des images via `upload-image` et les insère au curseur |
| `getTags()` | Tags du document, sans doublon, ex. pour les enregistrer avec la note |
| `focus()` | Donne le focus à l'éditeur |
| `view` | Instance CodeMirror (`EditorView`) |

Raccourcis : `Ctrl+B`, `Ctrl+I`, `Ctrl+Z`, `Ctrl+Y`, et `Entrée` qui prolonge listes et citations.

### Helpers

```js
import { renderMarkdown, downloadMarkdown, readMarkdownFile } from "@up2dev/etch"

renderMarkdown(markdown)            // HTML nettoyé (DOMPurify), à utiliser avec v-html
downloadMarkdown(markdown, "notes") // télécharge notes.md
await readMarkdownFile(file)        // contenu d'un fichier .md
```

Pour l'affichage, placer le HTML dans un conteneur `.etch-content` afin d'appliquer les couleurs de cellules.

## Tableaux colorés

Le Markdown ne gère ni les couleurs, ni les fusions, ni les largeurs de colonnes, et impose une ligne d'en-tête. Un tableau simple reste au format GFM ; dès qu'une cellule est colorée ou fusionnée, qu'une colonne est redimensionnée ou que l'en-tête est retiré, le tableau est enregistré en HTML, lisible par tout moteur Markdown :

```html
<colgroup><col style="width: 30%"><col style="width: 70%"></colgroup>
<td data-color="blue-2" colspan="2">...</td>
```

Le menu contextuel est attaché au `body` : ses couleurs se règlent avec `--etch-menu-bg` et `--etch-menu-color`.

Palette : `gray`, `blue`, `cyan`, `green`, `yellow`, `red`, `purple`, en trois intensités (`-1` à `-3`). Revenir à un tableau simple ramène le tableau au format GFM.

## Styles

Les styles ne sont pas injectés automatiquement. Trois niveaux de surcharge :

```scss
// 1. Variables SCSS
@use "@up2dev/etch/style.scss" with (
  $font-mono: "Fira Code", monospace,
  $colors: ("brand": (#e0f2fe, #7dd3fc, #0284c7))
);
```

```css
/* 2. Variables CSS */
.etch {
  --etch-blue-2: #a5b4fc;
  --etch-border: #ccc;
  --etch-cell-padding: 2px 6px;
  --etch-active-color: #2563eb; /* bouton actif de la barre d'outils */
}

/* 3. Classes (spécificité faible) */
.etch .etch-h1 { font-size: 2.5rem; }
```

Classes disponibles : `etch-toolbar`, `etch-toolbar__button`, `etch-syntax` (marqueurs Markdown affichés sous le curseur), `etch-tag`, `etch-h1` à `etch-h6`, `etch-strong`, `etch-em`, `etch-strike`, `etch-code`, `etch-link`, `etch-quote`, `etch-codeblock`, `etch-task`, `etch-bullet`, `etch-hr`, `etch-image`, `etch-table`, `etch-table__cell-menu`, `etch-table__remove`, `etch-table__resize`, `etch-menu`. Coloration du code : classes `tok-*` de `@lezer/highlight`.

## Tests

```bash
npm install
npm test
```

## Licence

MIT, voir [LICENSE](LICENSE). Icônes : [Lucide](https://lucide.dev), licence ISC.
