# Etch user guide

Etch (`@up2dev/etch`) is a Markdown editor for Vue 3 with live preview: the syntax is rendered, and shown again where the cursor is. This guide covers its integration, from the minimal case to advanced uses, with a code example for each.

## Installation

Etch is installed as a dependency, then its styles are imported once. Vue 3.5 or later is required; the package uses the application's Vue.

```bash
npm install @up2dev/etch
```

Import the styles once, where the editor is used or in the application entry point:

```js
import "@up2dev/etch/style.scss"
```

The package ships as source (`.vue` components, `.scss` styles): the project must compile them, for example with Vite, `@vitejs/plugin-vue` and `sass`.

What the package exports:

| Export | Purpose |
| --- | --- |
| `Etch` | Editor component |
| `renderMarkdown` | Markdown to sanitized HTML, to display a note outside the editor |
| `downloadMarkdown`, `readMarkdownFile` | Export and import of `.md` files |
| `messages` | Default texts, French and English |
| `@up2dev/etch/style.scss` | Base styles, customizable |

## First editor

A `v-model` on a string is enough: the editor content is that Markdown string, nothing else.

```vue
<script setup>
import { ref } from "vue"
import { Etch } from "@up2dev/etch"
import "@up2dev/etch/style.scss"

const content = ref("# My note\n\nFirst paragraph.")
</script>

<template>
  <Etch v-model="content" locale="en" />
</template>
```

The default language is French; `locale="en"` switches the interface to English (see Language and texts).

With no other setting, the user gets:

- the full toolbar (headings, bold, italic, strikethrough, highlight, code, link, quote, lists, checkboxes, table, undo, redo, source view, import, export);
- live rendering, with the syntax shown again under the cursor;
- editable tables, with colors, merged cells and resizing;
- links opened with Ctrl + click, tags with autocompletion, footnotes, code highlighting.

The image button only appears when upload is configured (see Images). `content` is updated on every keystroke; the reverse also works: changing `content` from code replaces the editor text.

## Wrapping Etch in a form field component

To use it like the other fields of a form, Etch can be wrapped in a component that adds a label and an error message, then forwards everything else. Complete example, with no dependency other than Vue and Etch:

```vue
<script setup>
import { computed, defineAsyncComponent, ref, useAttrs, useId } from "vue"
import "@up2dev/etch/style.scss"

// Lazy loading: CodeMirror is only downloaded when the field is displayed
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

// class and style stay on the wrapper, the rest (props, events) goes to Etch
const editorAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})

// Same API as a ref on Etch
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

What this component does:

- `inheritAttrs: false` and `editorAttrs`: any Etch prop or event passed to the field (`tags`, `upload-image`, `locale`, `@tag-click`...) reaches Etch without being declared again. `v-bind` comes last, so an explicitly passed value overrides the component's own.
- `disabled` becomes `readonly`, and the label is used as the exported file name.
- `defineExpose` restores the Etch API: a ref on the field works like a ref on Etch, even while it is lazy loading.
- Validation stays outside the component: the field only receives the message to display in `error`.

Usage:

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
    label="Content"
    locale="en"
    :error="error"
    :upload-image="uploadImage"
    :tags="['client', 'meeting']"
    @tag-click="(tag) => console.log(tag)"
  />
</template>
```

The `/api/uploads` address and the response format are examples, to adapt to your API.

## Etch component reference

### Props

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `v-model` | `String` | `""` | Markdown content |
| `v-model:source` | `Boolean` | `false` | Shows the raw Markdown, without rendering; optional |
| `readonly` | `Boolean` | `false` | Read-only: no toolbar, links and tags open with a single click |
| `toolbar` | `Boolean` | `true` | Shows the toolbar |
| `filename` | `String` | `"document"` | Name of the exported file, `.md` added if needed |
| `placeholder` | `String` | locale text | Text shown when the editor is empty |
| `upload-image` | `(file) => Promise<string>` | `null` | Uploads an image and returns its URL; enables the image button |
| `locale` | `String` | `"fr"` | `fr` or `en` |
| `messages` | `Object` | `{}` | Text overrides, same structure as `messages.en` |
| `click-opens-links` | `Boolean` | `false` | Links, tags and footnotes open with a single click instead of Ctrl + click; editing a link then goes through the keyboard |
| `tags` | `String[]` | `[]` | Tags offered by autocompletion, in addition to those in the note |
| `@tag-click` | `(tag) => void` |  | Called on Ctrl + click on a tag, or a single click in read-only mode or with `click-opens-links` |

`v-model` emits `update:modelValue` on every change, `v-model:source` emits `update:source` when the user toggles the source view.

### Exposed methods and state

Available through a `ref` on the component:

| Member | Type | Purpose |
| --- | --- | --- |
| `run(name)` | `(string) => boolean` | Runs a command; `false` in read-only mode or if the name is unknown |
| `undo()`, `redo()` | `() => boolean` | Undo, redo |
| `canUndo`, `canRedo` | `boolean` | History available |
| `active` | `Object` | Formats under the cursor, e.g. `{ bold: true, heading: true }` |
| `upload(files)` | `(File[]) => Promise<boolean>` | Uploads images through `upload-image` and inserts each one on its own line at the cursor |
| `getTags()` | `() => string[]` | Tags of the note, without duplicates, sorted |
| `focus()` | `() => void` | Focuses the editor |
| `view` | `EditorView` | CodeMirror instance, for needs the API does not cover |

Names accepted by `run()`: `heading`, `bold`, `italic`, `strike`, `code`, `link`, `quote`, `bulletList`, `orderedList`, `taskList`, `table`, `codeBlock`, `horizontalRule`.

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

Etch uploads nothing itself: it calls the `upload-image` function you provide, and inserts the URL it returns as `![file name](url)`.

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
    alert("The image could not be uploaded.")
    return null // nothing is inserted
  }
}
</script>

<template>
  <Etch v-model="content" :upload-image="uploadImage" />
</template>
```

The `/api/uploads` address and the response format are examples: they depend on your API.

Once `upload-image` is set, there are three ways to add an image:

| Action | Behavior |
| --- | --- |
| Toolbar image button | Select one or more files, inserted at the cursor |
| Paste an image (screenshot) | Uploaded and inserted at the cursor |
| Drag and drop files | Uploaded and inserted where they are dropped |

Common rules:

- Only files whose type starts with `image/` are uploaded; the others are ignored.
- Several images are uploaded one by one, in order.
- Each image goes on its own line, and the cursor moves to the next line, so the image is displayed at once: under the cursor, an image shows its Markdown syntax, like any other element.
- If the clipboard also contains text (copied from Excel or Word), the text is pasted, not the image.
- Returning `null` or an empty string inserts nothing. An error thrown and not caught reaches the application: handle it in `uploadImage`, as above.
- The API must check the type and size of the received file itself.

To insert an image that is already online, without upload, just write its syntax: `![Description](https://example.com/image.png)`. An image provided by the build (`src/assets`) is imported to get its correct address in production:

```js
import logoUrl from "@/assets/img/logo.png"

const content = ref(`![Logo](${logoUrl})`)
```

## Tags

A tag is written `#word` in the text (`#meeting`, `#project/etch`). It is part of the Markdown: it is saved with the note, with nothing to do. The three integrations below are optional.

### Suggesting tags while typing

With no setting, typing `#me` suggests the tags already in the note. To also suggest those from the rest of the application, pass them to `tags`:

```vue
<script setup>
import { onMounted, ref } from "vue"

const allTags = ref([])

onMounted(async () => {
  allTags.value = await api.getTags() // endpoint to create in your API
})
</script>

<template>
  <Etch v-model="content" :tags="allTags" />
</template>
```

The list appears from the second character (`#m`), or immediately with Ctrl + Space. It is filtered while typing, without duplicates and case-insensitively.

### Reacting to a tag click

```vue
<Etch v-model="content" @tag-click="filterByTag" />
```

```js
function filterByTag(tag) {
  router.push({ name: "notes_list", query: { tag } })
}
```

The handler is called on Ctrl + click (Cmd + click on Mac), or a single click in read-only mode or with `click-opens-links`. Without a handler, clicking a tag does nothing and no tooltip is shown.

### Saving the tags of a note

To filter notes by tag in your API, send the list of tags with the form, using `getTags()`:

```vue
<script setup>
import { ref } from "vue"

const editor = ref(null)

const content = ref("")

async function handleSubmit() {
  const tags = editor.value.getTags() // ["client", "meeting"]
  await saveNote({ content: content.value, tags }) // project-specific request
}
</script>

<template>
  <Etch ref="editor" v-model="content" />
</template>
```

Not tags: `# Title` (space after `#`), `#123` (digits only), `a#b` (attached to a word), and any `#` in code, a link or a URL.

## Highlights

Etch reads and writes the highlight syntax of Obsidian. Text between `==` is highlighted in yellow; a color emoji right after the opening `==` changes the color:

```md
==yellow highlight== ==🔴red== ==🟠orange== ==🟢green== ==🔵blue== ==🟣purple==
```

In the editor, the `==` and the emoji are hidden when the cursor is elsewhere, like the other Markdown markers. The highlight button opens a color menu: on a word or a selection it applies the color, inside a highlight it changes the color, and "Remove highlight" removes it. Ctrl+Shift+H highlights in yellow, or removes the highlight under the cursor.

`renderMarkdown` produces a `<mark>` element, with `data-color` for colors other than yellow:

```html
<mark>yellow highlight</mark> <mark data-color="red">red</mark>
```

This syntax is not standard Markdown: a tool that does not support it shows the `==` and the emoji as they are.

## Footnotes

A footnote has two parts: a reference in the text, `[^1]`, and its definition at the start of a line, `[^1]: The note.`. The label can be a number or a word (`[^source]`).

```md
Etch is built on CodeMirror 6[^cm].

[^cm]: The same editor engine as Obsidian.
```

In the editor:

- the reference is shown as a superscript label, and its brackets reappear under the cursor;
- the definition shows its label in bold, without the brackets when the cursor is elsewhere;
- Ctrl + click (Cmd + click on Mac, or a single click in read-only mode or with `click-opens-links`) on a reference moves the cursor to its definition, and on a definition back to the first reference.

`renderMarkdown` renders the references as numbered superscript links, and the definitions as a list at the end of the HTML, each with a link back to its reference. Footnotes are not part of CommonMark or GFM: other Markdown readers may show them as plain text.

## Display, import, export

### Displaying a note outside the editor

Two options depending on the need.

Simple display, without interaction (list, detail page, preview): `renderMarkdown` converts to sanitized HTML. The `etch-content` container applies the table colors and borders.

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

The footnote texts (heading of the list, for screen readers, and back links) follow the language: `renderMarkdown(content, { locale: "en" })`, French by default.

`renderMarkdown` removes scripts, event attributes, `javascript:` links and styles other than color, alignment and width: its output can safely go into `v-html`. Never put Markdown converted by other means into `v-html` without sanitizing it.

Display with the same rendering as the editor (clickable checkboxes, links and tags): the editor in read-only mode.

```vue
<Etch :model-value="note.content" readonly @tag-click="filterByTag" />
```

### Importing and exporting a .md file

The toolbar Import and Export buttons are enough in most cases. Export uses `filename`. Import replaces the editor content, without an undo step.

To do it from your own buttons:

```js
import { downloadMarkdown, readMarkdownFile } from "@up2dev/etch"

// Exports the note to meeting-notes.md
downloadMarkdown(content.value, "meeting-notes")

// Imports the file chosen in an <input type="file">
async function onFile(event) {
  content.value = await readMarkdownFile(event.target.files[0])
}
```

The exported file is standard Markdown. Colored, merged, resized or headerless tables are written as HTML, with their actual colors: they display in any reader that accepts HTML (VS Code, browser). Platforms that strip styles, such as GitHub, show the table without colors.

## Controlling the editor from code

### Custom toolbar

For a reduced toolbar or one built into your layout, hide the Etch toolbar and call its methods. `active` lets you highlight the button of the format under the cursor.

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
    <button type="button" :disabled="!editor?.canUndo" @click="editor.undo()">Undo</button>
  </div>
  <Etch ref="editor" v-model="content" :toolbar="false" />
</template>
```

`@mousedown.prevent` keeps the focus in the editor when a button is clicked: without it, the selection would be lost before the command applies.

### Source mode

Source mode shows the raw Markdown. The toolbar toggles it on its own; to control or read it, bind `v-model:source`:

```vue
<script setup>
const raw = ref(false)
</script>

<template>
  <label><input v-model="raw" type="checkbox" /> Raw Markdown</label>
  <Etch v-model="content" v-model:source="raw" />
</template>
```

### Dynamic read-only mode

```vue
<Etch v-model="content" :readonly="!canEdit" />
```

Switching to read-only applies without recreating the editor; the text and scroll position are kept.

### Uncovered needs: the CodeMirror instance

`view` gives access to the CodeMirror instance (`EditorView`). Example: inserting text at the cursor.

```js
function insertSignature() {
  const view = editor.value.view
  const pos = view.state.selection.main.head
  view.dispatch({ changes: { from: pos, insert: "\n\n-- Signature" } })
  view.focus()
}
```

Any change then goes through a transaction: it updates the `v-model` and is undone with Ctrl+Z, like typing. Keep this for cases the Etch API does not cover.

## Texts, languages and styles

### Language and texts

Etch ships its texts in French and English (`locale="fr"` or `"en"`). `messages` replaces all or part of them, including in the `toolbar` and `colors` sub-objects:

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

Available keys, defined in `src/messages.js`:

| Group | Keys |
| --- | --- |
| General | `placeholder`, `linkHint`, `tagHint`, `cellMenu` |
| Footnotes | `footnoteHint`, `footnoteBackHint`, `footnotes`, `footnoteBackLabel` (last two used by `renderMarkdown`) |
| Toolbar (`toolbar`) | `heading`, `bold`, `italic`, `strike`, `highlight`, `removeHighlight`, `code`, `link`, `quote`, `bulletList`, `orderedList`, `taskList`, `table`, `image`, `undo`, `redo`, `source`, `import`, `export` |
| Table menu | `noColor`, `insertColumnRight`, `insertRowBelow`, `mergeRight`, `mergeDown`, `splitCell`, `removeRow`, `removeColumn`, `removeTable`, `autoWidths`, `addHeader`, `removeHeader`, `alignLeft`, `alignCenter`, `alignRight` |
| Colors (`colors`) | `gray`, `blue`, `cyan`, `green`, `yellow`, `orange` (highlights only), `red`, `purple` |

The toolbar follows a language change immediately. The table menu, tooltips and placeholder take the language when the editor is mounted (or when switching to source mode).

### Styles

The `style.scss` styles are deliberately minimal and can be customized at three levels.

SCSS variables, at compile time:

```scss
@use "@up2dev/etch/style.scss" with (
  $font-mono: ("Fira Code", monospace),
  $radius: 6px,
  $colors: ("brand": (#e0f2fe, #7dd3fc, #0284c7))
);
```

Replacing `$colors` replaces the whole table menu palette: each hue defines three intensities, from lightest to strongest.

Highlight colors are set with `$highlight-colors`, a map of the six colors (`yellow`, `red`, `orange`, `green`, `blue`, `purple`). The default values are translucent, so they read well on light and dark backgrounds.

CSS variables, at load time or per theme:

```css
.etch,
.etch-content {
  --etch-border: var(--color-border);
  --etch-active-color: var(--color-primary);
  --etch-blue-2: #a5b4fc;
}
```

| Variable | Purpose |
| --- | --- |
| `--etch-border` | Borders of tables, menu, quotes |
| `--etch-radius` | Corner radius of buttons and menu |
| `--etch-font-mono` | Code font |
| `--etch-code-bg` | Code background |
| `--etch-caret` | Text cursor color |
| `--etch-active-bg`, `--etch-active-color` | Active toolbar button |
| `--etch-toolbar-border` | Line under the toolbar |
| `--etch-menu-bg`, `--etch-menu-color` | Table menu and autocompletion list |
| `--etch-tag-bg`, `--etch-tag-color` | Tag labels |
| `--etch-cell-padding` | Cell padding |
| `--etch-table-gutter` | Left and right table indent |
| `--etch-<hue>-<1 to 3>` | Cell colors, e.g. `--etch-green-1` |
| `--etch-cell-color` | Text color of colored cells |
| `--etch-highlight-<color>` | Highlight colors, e.g. `--etch-highlight-yellow` |

Dark theme: add the `etch-dark` class to the editor, or to an ancestor such as `html` when the whole application switches theme. Cell colors switch to a dark palette with light text, and the table menu, attached to `body`, follows the editor. The rest of the editor already uses the text color of the page.

```js
// Follows the application theme
document.documentElement.classList.toggle("etch-dark", isDark)
```

The dark palette is set with the `$dark-colors` SCSS variable, same structure as `$colors`. When only `$colors` is replaced, the dark palette is derived from it by darkening each color.

Classes, for the rest. They have low specificity and can be overridden without `!important`:

```css
.etch .etch-h1 { font-size: 2.25rem; }
.etch .etch-quote { border-left-color: var(--color-primary); }
.etch-toolbar { background: var(--color-surface); }
```

Available classes: `etch-toolbar`, `etch-toolbar__button`, `etch-syntax`, `etch-h1` to `etch-h6`, `etch-strong`, `etch-em`, `etch-strike`, `etch-highlight`, `etch-code`, `etch-codeblock`, `etch-link`, `etch-tag`, `etch-footnote-ref`, `etch-footnote-label`, `etch-quote`, `etch-task`, `etch-task-done`, `etch-bullet`, `etch-hr`, `etch-image`, `etch-table`, `etch-menu`. Code highlighting uses the `tok-*` classes (`tok-keyword`, `tok-string`...).

To write all the styles yourself, do not import `style.scss`: the editor stays functional without any stylesheet.

## For end users

This part can be reused as is in online help. Users do not need to know Markdown: the toolbar covers everything. The syntax below is for those who prefer typing.

### Syntax

| To get | Type | Or |
| --- | --- | --- |
| Heading (levels 1 to 6) | `# Heading`, `## Subheading` | Heading button, click again to change the level |
| Bold | `**text**` | Ctrl+B |
| Italic | `*text*` | Ctrl+I |
| Strikethrough | `~~text~~` | Strikethrough button |
| Highlight | `==text==`, or `==🔴text==` for a color (🔴 🟠 🟢 🔵 🟣) | Highlight button and its color menu, Ctrl+Shift+H |
| Inline code | `` `code` `` | Code button on a word |
| Highlighted code block | ```` ```php ```` on a line, the code, then ```` ``` ```` | Code button on several lines |
| Link | `[text](https://...)` | Link button |
| Image | `![description](address)` | Image button, paste, drag and drop |
| Bulleted list | `- item` | Bulleted list button |
| Numbered list | `1. item` | Numbered list button |
| Checkbox | `- [ ] to do`, `- [x] done` | Task list button |
| Quote | `> text` | Quote button |
| Horizontal rule | `---` alone on its line |  |
| Line break without a new paragraph | A backslash `\` or two spaces at the end of the line | Shift+Enter |
| Tag | `#word` | Autocompletion after `#` |
| Footnote | `[^1]` in the text, `[^1]: text` at the start of a line |  |

The syntax disappears when the cursor leaves the line or element, and shows again when you come back to edit it. The Show Markdown button displays the whole raw text.

### Shortcuts and gestures

| Action | Gesture |
| --- | --- |
| Undo, redo | Ctrl+Z, Ctrl+Y (Cmd on Mac) |
| Continue a list or quote | Enter at the end of the line; Enter on an empty line to exit |
| Line break in the same paragraph | Shift+Enter |
| Open a link | Ctrl + click (Cmd + click on Mac), or a single click if the application enables it |
| Go to a footnote, or back to its reference | Ctrl + click on the footnote label |
| Check a box | Click the box |
| Show all tag suggestions | Ctrl + Space after `#` |

### Tables

- **Create**: Table button, which inserts a 3 × 3 table.
- **Type**: click in a cell. Tab moves to the next one, Shift+Tab to the previous one, Enter confirms, Escape cancels, Shift+Enter starts a new line in the cell (saved as `<br>`). Bold, italic and links are written in Markdown inside the cell.
- **Cell menu**: "..." button on the right of the cell, or right click. It offers the background color (21 colors), the column alignment (left, center, right; clicking the active one again restores the default), inserting a row or column, merging with the cell on the right or below, splitting, removing a row or column, the header row and automatic widths.
- **Column width**: drag the right border of a cell in the first row.
- **Remove the table**: trash icon at the top right on hover, or the last option of the menu. Ctrl+Z restores it.

Typing just before or just after a table puts the text on its own line: the table cannot be damaged by mistake.

A table can also be typed in Markdown (`| a | b |`, then `| --- | --- |`): it stays as raw text while you type its rows, and is displayed as a table once the cursor leaves it.
