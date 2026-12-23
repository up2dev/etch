# Changelog

## 0.4.0

Highlights with the Obsidian syntax: `==text==` in yellow, `==🔴text==` with a color emoji (🔴 🟠 🟢 🔵 🟣). Markers and emoji are hidden outside the cursor, the toolbar has a highlight button with a color menu, Ctrl+Shift+H highlights or removes the highlight, and `renderMarkdown` produces `<mark>` (with `data-color` for colors other than yellow).

New SCSS variable `$highlight-colors` and CSS variables `--etch-highlight-<color>`. New texts `toolbar.highlight`, `toolbar.removeHighlight` and `colors.orange`.

## 0.3.3

Task lists rendered by `renderMarkdown` no longer keep the list indent in `.etch-content`, with more space between items; nested task lists keep a small offset.

## 0.3.2

Task lists rendered by `renderMarkdown` show their checkbox without a bullet in `.etch-content`.

## 0.3.1

A table inserted from the toolbar is displayed at once, instead of showing its Markdown.

## 0.3.0

Column alignment (left, center, right) in the table cell menu, saved in GFM (`:---:`) for simple tables.

Shift+Enter inserts a line break without a new paragraph (a backslash at the end of the line), and a plain new line in code blocks.

Shift+Enter starts a new line in a table cell, saved as `<br>`.

A table typed in Markdown stays as raw text while it is typed, instead of being rendered after the delimiter row and pushing the next characters to a new line.

## 0.2.1

Ctrl+A in a table cell selects the cell content instead of the document.

## 0.2.0

Footnotes: superscript references and Ctrl + click navigation in the editor, rendering of references and footnote list in `renderMarkdown`, which now accepts a `locale` option.

Option `click-opens-links`: links, tags and footnotes open with a single click.

Dark theme with the `etch-dark` class, dark cell palette set with `$dark-colors` or derived from `$colors`.

Done tasks struck through. An inserted image goes on its own line, with the cursor after it, so it is displayed at once.

Tables are no longer editable after switching the editor to read-only.

Colored cells saved as HTML use `--etch-cell-color` for their text color.

Online demo: https://up2dev.github.io/etch/

## 0.1.2

README and user guide translated into English.

## 0.1.1

Package description and keywords updated for npm search.

## 0.1.0

First release: live preview editor, toolbar, tables (colors, merged cells, widths), tags, `.md` import and export, sanitized HTML rendering.
