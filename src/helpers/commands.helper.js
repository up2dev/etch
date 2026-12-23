import { EditorSelection } from "@codemirror/state"
import { syntaxTree } from "@codemirror/language"
import { createTable, serializeTable } from "./table.helper.js"
import { HIGHLIGHT_EMOJIS, highlightColor } from "../extensions/highlight.js"

/**
 * Commandes CodeMirror : (view) => boolean
 */

/** Mot sous le curseur, pour styler sans sélection. */
function wordAt(state, pos) {
  const word = state.wordAt(pos)
  return word && word.from < pos && pos < word.to ? word : null
}

/** Élément de type `nodeName` contenant la plage, s'il existe. */
function enclosing(state, range, nodeName) {
  for (let node = syntaxTree(state).resolveInner(range.from, 1); node; node = node.parent) {
    if (node.name === nodeName && node.from <= range.from && node.to >= range.to) return node
  }
  return null
}

function wrapInline(marker, nodeName) {
  return (view) => {
    const { state } = view
    const len = marker.length
    const changes = state.changeByRange((initial) => {
      // Déjà stylé : on retire les marqueurs de l'élément
      const node = enclosing(state, initial, nodeName)
      if (node) {
        const open = node.firstChild
        const close = node.lastChild
        const overlap = (pos, mark) => Math.min(Math.max(pos - mark.from, 0), mark.to - mark.from)
        const shift = (pos) => pos - overlap(pos, open) - overlap(pos, close)
        return {
          changes: [
            { from: open.from, to: open.to },
            { from: close.from, to: close.to },
          ],
          range: EditorSelection.range(shift(initial.anchor), shift(initial.head)),
        }
      }

      // Marqueurs vides autour du curseur (**|**) : on les retire
      const around = [initial.from - len, initial.to + len]
      if (state.sliceDoc(around[0], initial.from) === marker && state.sliceDoc(initial.to, around[1]) === marker) {
        return {
          changes: [
            { from: around[0], to: initial.from },
            { from: initial.to, to: around[1] },
          ],
          range: EditorSelection.range(initial.anchor - len, initial.head - len),
        }
      }

      // Sans sélection, le mot sous le curseur est stylé
      const range = initial.empty ? (wordAt(state, initial.head) ?? initial) : initial
      return {
        changes: [
          { from: range.from, insert: marker },
          { from: range.to, insert: marker },
        ],
        range: EditorSelection.range(initial.anchor + len, initial.head + len),
      }
    })
    view.dispatch(state.update(changes, { scrollIntoView: true, userEvent: "input" }))
    view.focus()
    return true
  }
}

export const toggleBold = wrapInline("**", "StrongEmphasis")
export const toggleItalic = wrapInline("*", "Emphasis")
export const toggleStrike = wrapInline("~~", "Strikethrough")
export const toggleInlineCode = wrapInline("`", "InlineCode")

/** Surligne dans la couleur donnée, ou change la couleur du surlignage sous le curseur. */
export function highlight(view, color = "yellow") {
  const { state } = view
  const range = state.selection.main
  const node = enclosing(state, range, "Highlight")
  if (node) {
    const open = node.firstChild
    const current = highlightColor(state.sliceDoc(open.to, open.to + 3))
    view.dispatch({
      changes: { from: open.to, to: open.to + current.length, insert: HIGHLIGHT_EMOJIS[color] ?? "" },
      userEvent: "input",
    })
    view.focus()
    return true
  }

  // Sans sélection, le mot sous le curseur est surligné
  const target = range.empty ? (wordAt(state, range.head) ?? range) : range
  const marker = `==${HIGHLIGHT_EMOJIS[color] ?? ""}`
  view.dispatch(
    state.update({
      changes: [
        { from: target.from, insert: marker },
        { from: target.to, insert: "==" },
      ],
      selection: EditorSelection.range(range.anchor + marker.length, range.head + marker.length),
      scrollIntoView: true,
      userEvent: "input",
    }),
  )
  view.focus()
  return true
}

/** Retire le surlignage sous le curseur. */
export function removeHighlight(view) {
  const { state } = view
  const node = enclosing(state, state.selection.main, "Highlight")
  if (!node) return false
  const open = node.firstChild
  const close = node.lastChild
  const { length } = highlightColor(state.sliceDoc(open.to, open.to + 3))
  view.dispatch({
    changes: [
      { from: open.from, to: open.to + length },
      { from: close.from, to: close.to },
    ],
    userEvent: "input",
  })
  view.focus()
  return true
}

/** Ctrl+Maj+H */
export function toggleHighlight(view) {
  return removeHighlight(view) || highlight(view)
}

/**
 * Code : bloc si la sélection couvre plusieurs lignes ou une ligne vide,
 * code inline sinon. Dans un bloc existant, retire les délimiteurs.
 */
export function toggleCode(view) {
  const { state } = view
  const range = state.selection.main
  const block = enclosing(state, range, "FencedCode")
  if (block) {
    const open = state.doc.lineAt(block.from)
    const close = state.doc.lineAt(block.to)
    const closed = close.number > open.number && /^\s*(`{3,}|~{3,})\s*$/.test(close.text)
    view.dispatch({
      changes: [
        { from: open.from, to: Math.min(open.to + 1, state.doc.length) },
        ...(closed ? [{ from: close.from - 1, to: close.to }] : []),
      ],
      userEvent: "input",
    })
    view.focus()
    return true
  }

  const first = state.doc.lineAt(range.from)
  const last = state.doc.lineAt(range.to)
  if (first.number === last.number && first.text.trim()) return toggleInlineCode(view)

  // Le curseur se place après les ``` pour saisir le langage
  view.dispatch({
    changes: [
      { from: first.from, insert: "```\n" },
      { from: last.to, insert: "\n```" },
    ],
    selection: { anchor: first.from + 3 },
    userEvent: "input",
  })
  view.focus()
  return true
}

function selectedLines(state) {
  const lines = new Map()
  for (const range of state.selection.ranges) {
    for (let pos = range.from; pos <= range.to; ) {
      const line = state.doc.lineAt(pos)
      lines.set(line.number, line)
      pos = line.to + 1
    }
  }
  return [...lines.values()]
}

const LINE_PREFIX = /^(#{1,6} |> |[-*+] \[[ xX]\] |[-*+] |\d+[.)] )/

/** Ajoute ou retire un préfixe de ligne (liste, citation...). */
function toggleLinePrefix(prefix, pattern) {
  return (view) => {
    const lines = selectedLines(view.state)
    const allSet = lines.every((line) => pattern.test(line.text))
    const changes = lines.map((line, i) => {
      const current = line.text.match(LINE_PREFIX)?.[0] ?? ""
      const insert = allSet ? "" : typeof prefix === "function" ? prefix(i) : prefix
      return { from: line.from, to: line.from + current.length, insert }
    })
    view.dispatch({ changes, userEvent: "input" })
    view.focus()
    return true
  }
}

export const toggleQuote = toggleLinePrefix("> ", /^> /)
export const toggleBulletList = toggleLinePrefix("- ", /^[-*+] (?!\[[ xX]\] )/)
export const toggleOrderedList = toggleLinePrefix((i) => `${i + 1}. `, /^\d+[.)] /)
export const toggleTaskList = toggleLinePrefix("- [ ] ", /^[-*+] \[[ xX]\] /)

/** Titre : aucun -> H1 -> H2 -> H3 -> aucun. */
export function cycleHeading(view) {
  const lines = selectedLines(view.state)
  const level = lines[0].text.match(/^(#{1,6}) /)?.[1].length ?? 0
  const nextLevel = level >= 3 ? 0 : level + 1
  const changes = lines.map((line) => {
    const current = line.text.match(LINE_PREFIX)?.[0] ?? ""
    return { from: line.from, to: line.from + current.length, insert: nextLevel ? `${"#".repeat(nextLevel)} ` : "" }
  })
  view.dispatch({ changes, userEvent: "input" })
  view.focus()
  return true
}

export function insertLink(view) {
  const { state } = view
  const range = state.selection.main
  const text = state.sliceDoc(range.from, range.to) || "lien"
  const insert = `[${text}](url)`
  const urlFrom = range.from + text.length + 3
  view.dispatch({
    changes: { from: range.from, to: range.to, insert },
    selection: EditorSelection.range(urlFrom, urlFrom + 3),
    userEvent: "input",
  })
  view.focus()
  return true
}

/** Insère un bloc sur ses propres lignes, séparé par des lignes vides. */
function insertBlock(view, block, cursorOffset = block.length) {
  const { state } = view
  const line = state.doc.lineAt(state.selection.main.to)
  const filled = Boolean(line.text.trim())
  const previousFilled = line.number > 1 && Boolean(state.doc.line(line.number - 1).text.trim())
  const before = filled ? "\n\n" : previousFilled ? "\n" : ""
  const at = filled ? line.to : line.from
  view.dispatch({
    changes: { from: at, to: line.to, insert: `${before}${block}\n\n` },
    selection: { anchor: at + before.length + cursorOffset },
    userEvent: "input",
  })
  view.focus()
  return true
}

export function insertTable(view) {
  return insertBlock(view, serializeTable(createTable(3, 3)))
}

export function insertCodeBlock(view) {
  return insertBlock(view, "```\n\n```", 4)
}

export function insertHorizontalRule(view) {
  return insertBlock(view, "---")
}

export function insertImage(view, url, alt = "") {
  const pos = view.state.selection.main.head
  // Crochets du texte échappés, adresse entre <> si elle contient espaces ou parenthèses
  const text = alt.replace(/[[\]\\]/g, "\\$&")
  const href = /[\s()<>]/.test(url) ? `<${url.replace(/[<>]/g, encodeURIComponent)}>` : url
  // Sur sa propre ligne, curseur à la ligne suivante : l'image s'affiche aussitôt
  const line = view.state.doc.lineAt(pos)
  const before = pos > line.from ? "\n" : ""
  const insert = `${before}![${text}](${href})\n`
  view.dispatch({ changes: { from: pos, insert }, selection: { anchor: pos + insert.length }, userEvent: "input" })
  return true
}

const FORMATS = {
  StrongEmphasis: "bold",
  Emphasis: "italic",
  Strikethrough: "strike",
  Highlight: "highlight",
  InlineCode: "code",
  FencedCode: "code",
  Link: "link",
  Blockquote: "quote",
  OrderedList: "orderedList",
}

/** Formats actifs sous le curseur (pour la barre d'outils). */
export function activeFormats(state) {
  const active = {}
  for (let node = syntaxTree(state).resolveInner(state.selection.main.head, -1); node; node = node.parent) {
    if (FORMATS[node.name]) active[FORMATS[node.name]] = true
    else if (/^(ATX|Setext)Heading/.test(node.name)) active.heading = true
    else if (node.name === "BulletList") active.bulletList = true
    else if (node.name === "ListItem" && node.getChild("Task")) active.taskList = true
  }
  // Une liste de tâches n'est pas présentée comme une liste à puces
  if (active.taskList) delete active.bulletList
  return active
}

/**
 * Maj+Entrée : retour à la ligne simple, écrit avec une barre oblique inverse
 * en fin de ligne. Dans le code, simple saut de ligne.
 */
export function insertHardBreak(view) {
  const { state } = view
  if (state.readOnly) return false
  let inCode = false
  for (let node = syntaxTree(state).resolveInner(state.selection.main.head, -1); node; node = node.parent) {
    if (["FencedCode", "CodeBlock", "InlineCode"].includes(node.name)) inCode = true
  }
  view.dispatch(state.update(state.replaceSelection(inCode ? "\n" : "\\\n"), { scrollIntoView: true, userEvent: "input" }))
  return true
}

export const commands = {
  bold: toggleBold,
  italic: toggleItalic,
  strike: toggleStrike,
  highlight,
  removeHighlight,
  code: toggleCode,
  heading: cycleHeading,
  quote: toggleQuote,
  bulletList: toggleBulletList,
  orderedList: toggleOrderedList,
  taskList: toggleTaskList,
  link: insertLink,
  table: insertTable,
  codeBlock: insertCodeBlock,
  horizontalRule: insertHorizontalRule,
}
