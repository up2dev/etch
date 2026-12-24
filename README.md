<img src="https://raw.githubusercontent.com/up2dev/etch/main/demo/logo.svg" alt="Etch logo" width="64">

# Etch

Markdown editor for Vue 3 with live preview: the syntax is hidden and rendered, then shown again where the cursor is. Built on CodeMirror 6.

[Try the online demo](https://up2dev.github.io/etch/)

This README summarizes the API. The [user guide](GUIDE.md) covers each use case with code examples: wrapping in a form field component, images, tags, display outside the editor, controlling the editor from code, customization and help for end users.

## Features

- Full Markdown (CommonMark + GFM): headings, bold, italic, strikethrough, code, links, images, quotes, lists, checkboxes (done tasks struck through), horizontal rules, hard line breaks.
- Links open in a new tab with Ctrl + click (Cmd + click on Mac), or a single click in read-only mode or with `click-opens-links`; only http, https, mailto, tel and relative paths are opened.
- Obsidian-style tags (`#meeting`, `#project/etch`): rendered as labels, autocompletion after `#`, Ctrl + click forwarded to the application.
- Obsidian-style highlights: `==text==` in yellow, `==🔴text==` with a color emoji (🔴 🟠 🟢 🔵 🟣), chosen from the toolbar or with Ctrl+Shift+H.
- Footnotes (`[^1]` and `[^1]: text`): references shown as superscript, Ctrl + click jumps between a reference and its footnote.
- Code blocks with syntax highlighting, languages loaded on demand.
- Tables edited cell by cell (Shift+Enter for a line break in a cell), or typed in Markdown, resizable columns (right border of the first row), cell menu (button on the active cell, or right click): background color, column alignment, insert and remove rows and columns, merge and split cells, automatic widths, optional header row. A button on hover removes the table (Ctrl+Z restores it).
- Source mode (raw Markdown), read-only mode, undo / redo.
- Import and export of `.md` files, image upload by paste, drag and drop or exposed method.
- Sanitized HTML rendering for display outside the editor.

## Installation

```bash
npm install @up2dev/etch
```

The package ships as source (`.vue` components, `.scss` styles): the project must compile them, for example with Vite, `@vitejs/plugin-vue` and `sass`. Vue 3.5 or later is required.

## Usage

```vue
<script setup>
import { ref } from "vue"
import { Etch } from "@up2dev/etch"
import "@up2dev/etch/style.scss"

const content = ref("# Title")
</script>

<template>
  <Etch v-model="content" locale="en" />
</template>
```

The toolbar is built in: headings, bold, italic, strikethrough, highlight (with a color menu), code, link, quote, lists, checkboxes, table, image (when `upload-image` is set), undo / redo, source view, `.md` import and export. The button of the format under the cursor is highlighted (`aria-pressed`).

### Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model` | `String` | `""` | Markdown content |
| `v-model:source` | `Boolean` | `false` | Shows the raw Markdown, without rendering (optional) |
| `readonly` | `Boolean` | `false` | Read-only, without toolbar |
| `toolbar` | `Boolean` | `true` | Shows the toolbar |
| `filename` | `String` | `"document"` | Name of the exported file |
| `placeholder` | `String` | depends on locale | Text shown when the editor is empty |
| `upload-image` | `Function` | `null` | `(file) => Promise<string>`: uploads the image and returns its URL |
| `locale` | `String` | `"fr"` | `fr` or `en` |
| `click-opens-links` | `Boolean` | `false` | Links, tags and footnotes open with a single click instead of Ctrl + click |
| `tags` | `Array` | `[]` | Tags offered by autocompletion, in addition to those in the document |
| `@tag-click` | `(tag) => void` | | Ctrl + click on a tag (single click in read-only mode or with `click-opens-links`); without a handler, nothing happens |
| `messages` | `Object` | `{}` | Text overrides, e.g. `{ toolbar: { bold: "Strong" } }` (see `src/messages.js`) |

### Exposed methods (ref)

To control the editor from outside, for example with `toolbar` set to `false`:

| Method | Description |
| --- | --- |
| `run(name)` | Command: `heading`, `bold`, `italic`, `strike`, `code`, `link`, `quote`, `bulletList`, `orderedList`, `taskList`, `table`, `codeBlock`, `horizontalRule` |
| `undo()`, `redo()` | History; state in `canUndo`, `canRedo` |
| `active` | Formats under the cursor, e.g. `{ bold: true, heading: true }` |
| `upload(files)` | Uploads images through `upload-image` and inserts each one on its own line at the cursor |
| `getTags()` | Tags of the document, without duplicates, e.g. to save them with the note |
| `focus()` | Focuses the editor |
| `view` | CodeMirror instance (`EditorView`) |

Shortcuts: `Ctrl+B`, `Ctrl+I`, `Ctrl+Shift+H` (highlight), `Ctrl+Z`, `Ctrl+Y`, `Enter`, which continues lists and quotes, and `Shift+Enter` for a line break without a new paragraph.

### Helpers

```js
import { renderMarkdown, downloadMarkdown, readMarkdownFile } from "@up2dev/etch"

renderMarkdown(markdown)            // sanitized HTML (DOMPurify), for use with v-html
renderMarkdown(markdown, { locale: "en" }) // footnote texts in English (default: fr)
downloadMarkdown(markdown, "notes") // downloads notes.md
await readMarkdownFile(file)        // content of a .md file
```

For display, place the HTML in an `.etch-content` container to apply the cell colors.

## Colored tables

Markdown supports neither colors, merged cells nor column widths, and requires a header row. A simple table stays in GFM format; as soon as a cell is colored or merged, a column is resized or the header is removed, the table is saved as HTML, readable by any Markdown engine:

```html
<colgroup><col style="width: 30%"><col style="width: 70%"></colgroup>
<td data-color="blue-2" colspan="2">...</td>
```

The cell menu is attached to `body`: its colors are set with `--etch-menu-bg` and `--etch-menu-color`.

Palette: `gray`, `blue`, `cyan`, `green`, `yellow`, `red`, `purple`, in three intensities (`-1` to `-3`). Turning a table back into a simple one restores the GFM format.

## Styles

Styles are not injected automatically. Three levels of customization:

```scss
// 1. SCSS variables
@use "@up2dev/etch/style.scss" with (
  $font-mono: "Fira Code", monospace,
  $colors: ("brand": (#e0f2fe, #7dd3fc, #0284c7))
);
```

```css
/* 2. CSS variables */
.etch {
  --etch-blue-2: #a5b4fc;
  --etch-border: #ccc;
  --etch-cell-padding: 2px 6px;
  --etch-active-color: #2563eb; /* active toolbar button */
  --etch-highlight-yellow: #fef08a; /* highlights: yellow, red, orange, green, blue, purple */
}

/* 3. Classes (low specificity) */
.etch .etch-h1 { font-size: 2.5rem; }
```

### Dark theme

Add the `etch-dark` class to the editor, or to an ancestor such as `html` when the whole application switches theme. Cell colors switch to a dark palette with light text, and the table menu follows. The dark palette is set with `$dark-colors`; when only `$colors` is replaced, it is derived from it.

```js
document.documentElement.classList.toggle("etch-dark", isDark)
```

Available classes: `etch-toolbar`, `etch-toolbar__button`, `etch-syntax` (Markdown markers shown under the cursor), `etch-tag`, `etch-footnote-ref`, `etch-footnote-label`, `etch-h1` to `etch-h6`, `etch-strong`, `etch-em`, `etch-strike`, `etch-highlight`, `etch-code`, `etch-link`, `etch-quote`, `etch-codeblock`, `etch-task`, `etch-task-done`, `etch-bullet`, `etch-hr`, `etch-image`, `etch-table`, `etch-table__cell-menu`, `etch-table__remove`, `etch-table__resize`, `etch-menu`. Code highlighting: `tok-*` classes from `@lezer/highlight`.

## Development

```bash
npm install
npm test          # tests
npm run demo      # demo page, local server
```

## License

MIT, see [LICENSE](LICENSE). Icons: [Lucide](https://lucide.dev), ISC license.
