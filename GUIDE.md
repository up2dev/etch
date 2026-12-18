# Guide d'utilisation d'Etch

Etch (`@up2dev/etch`) est un éditeur Markdown pour Vue 3 en mode live preview : la syntaxe est rendue, et réapparaît là où se trouve le curseur. Ce guide couvre son intégration, du cas minimal aux usages avancés, avec un exemple de code pour chacun.

## Installation

Etch s'installe comme une dépendance, puis ses styles s'importent une fois. Vue 3.5 ou plus est requis ; le package utilise le Vue de l'application.

Depuis un registre npm, une fois le package publié :

```bash
npm install @up2dev/etch
```

Lancer ensuite `npm install` à la racine du projet, puis importer les styles, une seule fois, là où l'éditeur est utilisé ou dans le point d'entrée de l'application :

```js
import "@up2dev/etch/style.scss"
```

Ce que le package exporte :

| Export | Rôle |
| --- | --- |
| `Etch` | Composant éditeur |
| `renderMarkdown` | Markdown vers HTML nettoyé, pour afficher une note hors éditeur |
| `downloadMarkdown`, `readMarkdownFile` | Export et import de fichiers `.md` |
| `messages` | Textes par défaut, français et anglais |
| `@up2dev/etch/style.scss` | Styles de base, surchargeables |

## Premier éditeur

Un `v-model` sur une chaîne suffit : le contenu de l'éditeur est cette chaîne Markdown, rien d'autre.

```vue
<script setup>
import { ref } from "vue"
import { Etch } from "@up2dev/etch"
import "@up2dev/etch/style.scss"

const content = ref("# Ma note\n\nPremier paragraphe.")
</script>

<template>
  <Etch v-model="content" />
</template>
```

Sans autre réglage, l'utilisateur dispose de :

- la barre d'outils complète (titres, gras, italique, barré, code, lien, citation, listes, cases à cocher, tableau, annuler, rétablir, vue source, import, export) ;
- le rendu en direct, avec la syntaxe qui réapparaît sous le curseur ;
- les tableaux éditables, avec couleurs, fusions et redimensionnement ;
- les liens ouverts par Ctrl + clic, les tags avec autocomplétion, la coloration du code.

Le bouton image n'apparaît que si l'upload est configuré (voir Images). `content` se met à jour à chaque frappe ; l'inverse fonctionne aussi : modifier `content` par le code remplace le texte de l'éditeur.

## Envelopper Etch dans un composant de champ

Pour l'utiliser comme les autres champs d'un formulaire, Etch s'enveloppe dans un composant qui ajoute un libellé et un message d'erreur, puis transmet tout le reste. Exemple complet, sans dépendance autre que Vue et Etch :

```vue
<script setup>
import { computed, defineAsyncComponent, ref, useAttrs, useId } from "vue"
import "@up2dev/etch/style.scss"

// Chargement différé : CodeMirror n'est téléchargé qu'à l'affichage du champ
const Etch = defineAsyncComponent(() => import("@up2dev/etch").then((m) => m.Etch))

defineOptions({ inheritAttrs: false })

const model = defineModel({ type: String, default: "" })

const props = defineProps({
  label: { type: String, default: "" },
  error: { type: String, default: "" },
  disabled: { type: Boolean, default: false },
})

const attrs = useAttrs()
const id = useId()
const editor = ref(null)

// class et style restent sur le conteneur, le reste (props, événements) va à Etch
const editorAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})

// Même API qu'une ref sur Etch
defineExpose({
  run: (name) => editor.value?.run(name),
  undo: () => editor.value?.undo(),
  redo: () => editor.value?.redo(),
  focus: () => editor.value?.focus(),
  upload: (files) => editor.value?.upload(files),
  getTags: () => editor.value?.getTags() ?? [],
  active: computed(() => editor.value?.active ?? {}),
  canUndo: computed(() => editor.value?.canUndo ?? false),
  canRedo: computed(() => editor.value?.canRedo ?? false),
})
</script>

<template>
  <div :class="attrs.class" :style="attrs.style">
    <span v-if="props.label" :id="`${id}-label`">{{ props.label }}</span>
    <Etch
      ref="editor"
      v-model="model"
      :readonly="props.disabled"
      :filename="props.label || 'document'"
      :aria-labelledby="props.label ? `${id}-label` : undefined"
      :aria-invalid="props.error ? 'true' : undefined"
      :aria-describedby="props.error ? `${id}-error` : undefined"
      v-bind="editorAttrs"
    />
    <p v-if="props.error" :id="`${id}-error`">{{ props.error }}</p>
  </div>
</template>
```

Ce que fait ce composant :

- `inheritAttrs: false` et `editorAttrs` : toute prop ou tout événement d'Etch passé au champ (`tags`, `upload-image`, `locale`, `@tag-click`...) arrive à Etch sans être redéclaré. `v-bind` vient en dernier, donc une valeur passée explicitement remplace celles du composant.
- `disabled` devient `readonly`, et le libellé sert de nom au fichier exporté.
- `defineExpose` redonne l'API d'Etch : une ref sur le champ s'utilise comme une ref sur Etch, même pendant le chargement différé.
- La validation reste hors du composant : le champ reçoit seulement le message à afficher dans `error`.

Utilisation :

```vue
<script setup>
import { ref } from "vue"
import MarkdownField from "./MarkdownField.vue"

const content = ref("")
const error = ref("")

async function uploadImage(file) {
  const body = new FormData()
  body.append("file", file)
  const response = await fetch("/api/uploads", { method: "POST", body })
  return (await response.json()).url
}
</script>

<template>
  <MarkdownField
    v-model="content"
    label="Contenu"
    :error="error"
    :upload-image="uploadImage"
    :tags="['client', 'reunion']"
    @tag-click="(tag) => console.log(tag)"
  />
</template>
```

L'adresse `/api/uploads` et le format de réponse sont des exemples, à adapter à votre API.

## Référence du composant Etch

### Props

| Prop | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `v-model` | `String` | `""` | Contenu Markdown |
| `v-model:source` | `Boolean` | `false` | Affiche le Markdown brut, sans rendu ; facultatif |
| `readonly` | `Boolean` | `false` | Lecture seule : pas de barre d'outils, liens et tags ouverts d'un simple clic |
| `toolbar` | `Boolean` | `true` | Affiche la barre d'outils |
| `filename` | `String` | `"document"` | Nom du fichier exporté, `.md` ajouté si besoin |
| `placeholder` | `String` | texte de la langue | Texte affiché quand l'éditeur est vide |
| `upload-image` | `(file) => Promise<string>` | `null` | Envoie une image et renvoie son URL ; active le bouton image |
| `locale` | `String` | `"fr"` | `fr` ou `en` |
| `messages` | `Object` | `{}` | Surcharge de textes, même structure que `messages.fr` |
| `tags` | `String[]` | `[]` | Tags proposés à l'autocomplétion, en plus de ceux de la note |
| `@tag-click` | `(tag) => void` |  | Appelé sur Ctrl + clic sur un tag, ou simple clic en lecture seule |

`v-model` émet `update:modelValue` à chaque modification, `v-model:source` émet `update:source` quand l'utilisateur bascule la vue source.

### Méthodes et états exposés

Accessibles par une `ref` sur le composant :

| Membre | Type | Rôle |
| --- | --- | --- |
| `run(name)` | `(string) => boolean` | Exécute une commande ; `false` en lecture seule ou si le nom est inconnu |
| `undo()`, `redo()` | `() => boolean` | Annuler, rétablir |
| `canUndo`, `canRedo` | `boolean` | Historique disponible |
| `active` | `Object` | Formats sous le curseur, ex. `{ bold: true, heading: true }` |
| `upload(files)` | `(File[]) => Promise<boolean>` | Envoie des images via `upload-image` et les insère au curseur |
| `getTags()` | `() => string[]` | Tags de la note, sans doublon, triés |
| `focus()` | `() => void` | Donne le focus à l'éditeur |
| `view` | `EditorView` | Instance CodeMirror, pour un besoin non couvert |

Noms acceptés par `run()` : `heading`, `bold`, `italic`, `strike`, `code`, `link`, `quote`, `bulletList`, `orderedList`, `taskList`, `table`, `codeBlock`, `horizontalRule`.

```vue
<script setup>
import { ref } from "vue"

const editor = ref(null)

function insertTable() {
  editor.value.run("table")
}
</script>

<template>
  <Etch ref="editor" v-model="content" />
</template>
```

## Images

Etch n'envoie rien lui-même : il appelle la fonction `upload-image` que vous fournissez, et insère l'URL qu'elle renvoie sous la forme `![nom du fichier](url)`.

```vue
<script setup>
import { ref } from "vue"
import { Etch } from "@up2dev/etch"

const content = ref("")

async function uploadImage(file) {
  const body = new FormData()
  body.append("file", file)
  try {
    const response = await fetch("/api/uploads", { method: "POST", body })
    if (!response.ok) throw new Error(response.statusText)
    const { url } = await response.json()
    return url
  } catch (error) {
    alert("L'image n'a pas pu être envoyée.")
    return null // rien n'est inséré
  }
}
</script>

<template>
  <Etch v-model="content" :upload-image="uploadImage" />
</template>
```

L'adresse `/api/uploads` et le format de réponse sont des exemples : ils dépendent de votre API.

Une fois `upload-image` fourni, trois façons d'ajouter une image :

| Action | Comportement |
| --- | --- |
| Bouton image de la barre d'outils | Sélection d'un ou plusieurs fichiers, insérés au curseur |
| Coller une image (capture d'écran) | Envoyée et insérée au curseur |
| Glisser-déposer des fichiers | Envoyés et insérés à l'endroit du dépôt |

Règles communes :

- Seuls les fichiers dont le type commence par `image/` sont envoyés ; les autres sont ignorés.
- Plusieurs images sont envoyées une par une, dans l'ordre.
- Si le presse-papiers contient aussi du texte (copie depuis Excel ou Word), c'est le texte qui est collé, pas l'image.
- Renvoyer `null` ou une chaîne vide n'insère rien. Une erreur levée et non capturée remonte à l'application : mieux vaut la gérer dans `uploadImage`, comme ci-dessus.
- L'API doit contrôler elle-même le type et la taille du fichier reçu.

Pour insérer une image déjà en ligne, sans upload, il suffit d'écrire sa syntaxe : `![Description](https://exemple.fr/image.png)`. Une image fournie par le build (`src/assets`) s'importe pour obtenir sa bonne adresse en production :

```js
import logoUrl from "@/assets/img/logo.png"

const content = ref(`![Logo](${logoUrl})`)
```

## Tags

Un tag s'écrit `#mot` dans le texte (`#reunion`, `#projet/etch`). Il fait partie du Markdown : il est enregistré avec la note, sans rien à faire. Les trois branchements ci-dessous sont facultatifs.

### Proposer des tags à la saisie

Sans réglage, taper `#re` propose les tags déjà présents dans la note. Pour proposer aussi ceux du reste de l'application, passez-les à `tags` :

```vue
<script setup>
import { onMounted, ref } from "vue"

const allTags = ref([])

onMounted(async () => {
  allTags.value = await api.getTags() // route à créer côté API
})
</script>

<template>
  <Etch v-model="content" :tags="allTags" />
</template>
```

La liste s'affiche dès le deuxième caractère (`#r`), ou tout de suite avec Ctrl + Espace. Elle est filtrée pendant la frappe, sans doublon et sans tenir compte de la casse.

### Réagir au clic sur un tag

```vue
<Etch v-model="content" @tag-click="filterByTag" />
```

```js
function filterByTag(tag) {
  router.push({ name: "notes_list", query: { tag } })
}
```

Le gestionnaire est appelé sur Ctrl + clic (Cmd + clic sur Mac), ou d'un simple clic en lecture seule. Sans gestionnaire, un clic sur un tag ne fait rien et aucune infobulle ne s'affiche.

### Enregistrer les tags d'une note

Pour filtrer les notes par tag côté API, envoyez la liste des tags avec le formulaire, grâce à `getTags()` :

```vue
<script setup>
import { ref } from "vue"

const editor = ref(null)

const content = ref("")

async function handleSubmit() {
  const tags = editor.value.getTags() // ["client", "reunion"]
  await saveNote({ content: content.value, tags }) // envoi propre au projet
}
</script>

<template>
  <Etch ref="editor" v-model="content" />
</template>
```

Ne sont pas des tags : `# Titre` (espace après `#`), `#123` (que des chiffres), `a#b` (collé à un mot), et tout `#` dans du code, un lien ou une URL.

## Afficher, importer, exporter

### Afficher une note hors éditeur

Deux possibilités selon le besoin.

Affichage simple, sans interaction (liste, page de détail, aperçu) : `renderMarkdown` convertit en HTML nettoyé. Le conteneur `etch-content` applique les couleurs et bordures des tableaux.

```vue
<script setup>
import { computed } from "vue"
import { renderMarkdown } from "@up2dev/etch"
import "@up2dev/etch/style.scss"

const props = defineProps({ note: Object })
const html = computed(() => renderMarkdown(props.note.content))
</script>

<template>
  <div class="etch-content" v-html="html" />
</template>
```

`renderMarkdown` retire scripts, attributs d'événement, liens `javascript:` et styles hors couleur, alignement et largeur : son résultat peut aller dans `v-html` sans risque. Ne jamais mettre dans `v-html` du Markdown converti par un autre moyen sans le nettoyer.

Affichage avec le même rendu que l'éditeur (cases, liens et tags cliquables) : l'éditeur en lecture seule.

```vue
<Etch :model-value="note.content" readonly @tag-click="filterByTag" />
```

### Importer et exporter un fichier .md

Les boutons Importer et Exporter de la barre d'outils suffisent dans la plupart des cas. L'export utilise `filename`. L'import remplace le contenu de l'éditeur, sans étape d'annulation.

Pour le faire depuis vos propres boutons :

```js
import { downloadMarkdown, readMarkdownFile } from "@up2dev/etch"

// Exporte la note dans compte-rendu.md
downloadMarkdown(content.value, "compte-rendu")

// Importe le fichier choisi dans un <input type="file">
async function onFile(event) {
  content.value = await readMarkdownFile(event.target.files[0])
}
```

Le fichier exporté est du Markdown standard. Les tableaux colorés, fusionnés, redimensionnés ou sans en-tête y sont écrits en HTML, avec leurs couleurs réelles : ils s'affichent dans tout lecteur qui accepte le HTML (VS Code, navigateur). Les plateformes qui retirent les styles, comme GitHub, montrent le tableau sans couleurs.

## Piloter l'éditeur par le code

### Barre d'outils personnalisée

Pour une barre réduite ou intégrée à votre mise en page, masquez celle d'Etch et appelez ses méthodes. `active` permet d'allumer le bouton du format sous le curseur.

```vue
<script setup>
import { ref } from "vue"
import { Etch } from "@up2dev/etch"

const content = ref("")
const editor = ref(null)
const tools = ["bold", "italic", "bulletList", "link"]
</script>

<template>
  <div class="my-toolbar">
    <button
      v-for="tool in tools"
      :key="tool"
      type="button"
      :aria-pressed="Boolean(editor?.active[tool])"
      @mousedown.prevent
      @click="editor.run(tool)"
    >
      {{ tool }}
    </button>
    <button type="button" :disabled="!editor?.canUndo" @click="editor.undo()">Annuler</button>
  </div>
  <Etch ref="editor" v-model="content" :toolbar="false" />
</template>
```

`@mousedown.prevent` garde le focus dans l'éditeur au clic sur un bouton : sans lui, la sélection serait perdue avant que la commande s'applique.

### Mode source

Le mode source affiche le Markdown brut. La barre d'outils le bascule seule ; pour le piloter ou le connaître, liez `v-model:source` :

```vue
<script setup>
const raw = ref(false)
</script>

<template>
  <label><input v-model="raw" type="checkbox" /> Markdown brut</label>
  <Etch v-model="content" v-model:source="raw" />
</template>
```

### Lecture seule dynamique

```vue
<Etch v-model="content" :readonly="!canEdit" />
```

Le passage en lecture seule s'applique sans recréer l'éditeur ; le texte et la position de défilement sont conservés.

### Besoin non couvert : l'instance CodeMirror

`view` donne accès à l'instance CodeMirror (`EditorView`). Exemple : insérer un texte au curseur.

```js
function insertSignature() {
  const view = editor.value.view
  const pos = view.state.selection.main.head
  view.dispatch({ changes: { from: pos, insert: "\n\n-- Signature" } })
  view.focus()
}
```

Toute modification passe alors par une transaction : elle met à jour le `v-model` et s'annule par Ctrl+Z, comme une saisie. À réserver aux cas que l'API d'Etch ne couvre pas.

## Textes, langues et styles

### Langue et textes

Etch embarque ses textes en français et en anglais (`locale="fr"` ou `"en"`). `messages` remplace tout ou partie d'entre eux, y compris dans les sous-objets `toolbar` et `colors` :

```vue
<Etch
  v-model="content"
  locale="en"
  :messages="{
    placeholder: 'Write your meeting notes...',
    toolbar: { bold: 'Strong' },
    colors: { red: 'Alert' },
  }"
/>
```

Clés disponibles, définies dans `src/messages.js` :

| Groupe | Clés |
| --- | --- |
| Général | `placeholder`, `linkHint`, `tagHint`, `cellMenu` |
| Barre d'outils (`toolbar`) | `heading`, `bold`, `italic`, `strike`, `code`, `link`, `quote`, `bulletList`, `orderedList`, `taskList`, `table`, `image`, `undo`, `redo`, `source`, `import`, `export` |
| Menu de tableau | `noColor`, `insertColumnRight`, `insertRowBelow`, `mergeRight`, `mergeDown`, `splitCell`, `removeRow`, `removeColumn`, `removeTable`, `autoWidths`, `addHeader`, `removeHeader` |
| Couleurs (`colors`) | `gray`, `blue`, `cyan`, `green`, `yellow`, `red`, `purple` |

La barre d'outils suit un changement de langue immédiatement. Le menu des tableaux, les infobulles et le placeholder prennent la langue au montage de l'éditeur (ou au passage en mode source).

### Styles

Les styles de `style.scss` sont volontairement minimaux et se surchargent à trois niveaux.

Variables SCSS, à la compilation :

```scss
@use "@up2dev/etch/style.scss" with (
  $font-mono: ("Fira Code", monospace),
  $radius: 6px,
  $colors: ("brand": (#e0f2fe, #7dd3fc, #0284c7))
);
```

Remplacer `$colors` remplace toute la palette du menu de tableau : chaque teinte définit trois intensités, de la plus claire à la plus forte.

Variables CSS, au chargement ou par thème :

```css
.etch,
.etch-content {
  --etch-border: var(--color-border);
  --etch-active-color: var(--color-primary);
  --etch-blue-2: #a5b4fc;
}
```

| Variable | Rôle |
| --- | --- |
| `--etch-border` | Bordures des tableaux, du menu, des citations |
| `--etch-radius` | Arrondi des boutons et du menu |
| `--etch-font-mono` | Police du code |
| `--etch-code-bg` | Fond du code |
| `--etch-caret` | Couleur du curseur de saisie |
| `--etch-active-bg`, `--etch-active-color` | Bouton actif de la barre d'outils |
| `--etch-toolbar-border` | Ligne sous la barre d'outils |
| `--etch-menu-bg`, `--etch-menu-color` | Menu de tableau et liste d'autocomplétion |
| `--etch-tag-bg`, `--etch-tag-color` | Étiquettes de tags |
| `--etch-cell-padding` | Marge intérieure des cellules |
| `--etch-table-gutter` | Retrait gauche et droit des tableaux |
| `--etch-<teinte>-<1 à 3>` | Couleurs de cellules, ex. `--etch-green-1` |

Classes, pour le reste. Elles ont une spécificité faible et se surchargent sans `!important` :

```css
.etch .etch-h1 { font-size: 2.25rem; }
.etch .etch-quote { border-left-color: var(--color-primary); }
.etch-toolbar { background: var(--color-surface); }
```

Classes disponibles : `etch-toolbar`, `etch-toolbar__button`, `etch-syntax`, `etch-h1` à `etch-h6`, `etch-strong`, `etch-em`, `etch-strike`, `etch-code`, `etch-codeblock`, `etch-link`, `etch-tag`, `etch-quote`, `etch-task`, `etch-bullet`, `etch-hr`, `etch-image`, `etch-table`, `etch-menu`. La coloration du code utilise les classes `tok-*` (`tok-keyword`, `tok-string`...).

Pour écrire tous les styles vous-même, n'importez pas `style.scss` : l'éditeur reste fonctionnel sans aucune feuille de style.

## Pour l'utilisateur final

Cette partie peut être reprise telle quelle dans une aide en ligne. L'utilisateur n'a pas besoin de connaître le Markdown : la barre d'outils couvre tout. La syntaxe ci-dessous sert à ceux qui préfèrent taper.

### Syntaxe

| Pour obtenir | Taper | Ou |
| --- | --- | --- |
| Titre (niveaux 1 à 6) | `# Titre`, `## Sous-titre` | Bouton Titre, plusieurs clics pour changer de niveau |
| Gras | `**texte**` | Ctrl+B |
| Italique | `*texte*` | Ctrl+I |
| Barré | `~~texte~~` | Bouton Barré |
| Code dans le texte | `` `code` `` | Bouton Code sur un mot |
| Bloc de code coloré | ```` ```php ```` sur une ligne, le code, puis ```` ``` ```` | Bouton Code sur plusieurs lignes |
| Lien | `[texte](https://...)` | Bouton Lien |
| Image | `![description](adresse)` | Bouton Image, coller, glisser |
| Liste à puces | `- élément` | Bouton Liste à puces |
| Liste numérotée | `1. élément` | Bouton Liste numérotée |
| Case à cocher | `- [ ] à faire`, `- [x] fait` | Bouton Liste de tâches |
| Citation | `> texte` | Bouton Citation |
| Séparateur | `---` seul sur sa ligne |  |
| Retour à la ligne sans nouveau paragraphe | Une barre oblique inverse `\` ou deux espaces en fin de ligne |  |
| Tag | `#mot` | Autocomplétion après `#` |

La syntaxe disparaît quand le curseur quitte la ligne ou l'élément, et réapparaît quand on y revient pour la modifier. Le bouton Afficher le Markdown montre tout le texte brut.

### Raccourcis et gestes

| Action | Geste |
| --- | --- |
| Annuler, rétablir | Ctrl+Z, Ctrl+Y (Cmd sur Mac) |
| Continuer une liste ou une citation | Entrée en fin de ligne ; Entrée sur une ligne vide pour en sortir |
| Ouvrir un lien | Ctrl + clic (Cmd + clic sur Mac) |
| Cocher une case | Clic sur la case |
| Afficher toutes les suggestions de tags | Ctrl + Espace après `#` |

### Tableaux

- **Créer** : bouton Tableau, qui insère un tableau de 3 × 3.
- **Saisir** : cliquer dans une cellule. Tab passe à la suivante, Maj+Tab à la précédente, Entrée valide, Échap annule. Le gras, l'italique et les liens s'écrivent en Markdown dans la cellule.
- **Menu de la cellule** : bouton « ... » à droite de la cellule, ou clic droit. Il propose la couleur de fond (21 couleurs), l'insertion d'une ligne ou d'une colonne, la fusion avec la cellule de droite ou du dessous, la séparation, la suppression d'une ligne ou d'une colonne, la ligne d'en-tête et les largeurs automatiques.
- **Largeur des colonnes** : glisser la bordure droite d'une cellule de la première ligne.
- **Supprimer le tableau** : icône corbeille en haut à droite au survol, ou dernier choix du menu. Ctrl+Z le rétablit.

Taper juste avant ou juste après un tableau place le texte sur sa propre ligne : le tableau ne peut pas être abîmé par erreur.
