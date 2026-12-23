import { Decoration, EditorView, ViewPlugin, WidgetType } from "@codemirror/view"
import { syntaxTree } from "@codemirror/language"
import { isOpenClick, openLink, opensOnClick } from "../helpers/link.helper.js"
import { findFootnote, footnoteLabel, isFootnoteDefinition } from "../helpers/footnote.helper.js"
import { highlightColor } from "./highlight.js"

const hidden = Decoration.replace({})
// Syntaxe affichée sous le curseur : atténuée, sans le style du contenu
const syntax = Decoration.mark({ class: "etch-syntax" })

const INLINE_STYLES = {
  StrongEmphasis: "etch-strong",
  Emphasis: "etch-em",
  Strikethrough: "etch-strike",
  InlineCode: "etch-code",
}

const INLINE_MARKS = new Set(["EmphasisMark", "StrikethroughMark", "CodeMark"])

class CheckboxWidget extends WidgetType {
  constructor(checked) {
    super()
    this.checked = checked
  }

  eq(other) {
    return other.checked === this.checked
  }

  toDOM(view) {
    const input = document.createElement("input")
    input.type = "checkbox"
    input.className = "etch-task"
    input.checked = this.checked
    input.addEventListener("mousedown", (event) => {
      event.preventDefault()
      if (view.state.readOnly) return
      const pos = view.posAtDOM(input)
      view.dispatch({ changes: { from: pos + 1, to: pos + 2, insert: this.checked ? " " : "x" }, userEvent: "input" })
    })
    return input
  }

  ignoreEvent() {
    return true
  }
}

class BulletWidget extends WidgetType {
  eq() {
    return true
  }

  toDOM() {
    const span = document.createElement("span")
    span.className = "etch-bullet"
    span.textContent = "\u2022"
    return span
  }
}

class RuleWidget extends WidgetType {
  eq() {
    return true
  }

  toDOM() {
    const hr = document.createElement("hr")
    hr.className = "etch-hr"
    return hr
  }
}

class ImageWidget extends WidgetType {
  constructor(src, alt) {
    super()
    this.src = src
    this.alt = alt
  }

  eq(other) {
    return other.src === this.src && other.alt === this.alt
  }

  toDOM() {
    const img = document.createElement("img")
    img.className = "etch-image"
    img.src = this.src
    img.alt = this.alt
    return img
  }
}

/** Un curseur ou une sélection touche-t-il [from, to] ? */
function touches(state, from, to) {
  return state.selection.ranges.some((range) => range.from <= to && range.to >= from)
}

function lineTouched(state, pos) {
  const line = state.doc.lineAt(pos)
  return touches(state, line.from, line.to)
}

function isHtmlTable(state, node) {
  return node.name === "HTMLBlock" && /^\s*<table[\s>]/i.test(state.sliceDoc(node.from, node.from + 20))
}

/**
 * Décorations du live preview : la syntaxe Markdown est masquée,
 * sauf sur la ligne (blocs) ou l'élément (inline) où se trouve le curseur.
 */
export function buildDecorations(state, ranges = [{ from: 0, to: state.doc.length }], messages = {}) {
  // Infobulles « Ctrl + clic » inutiles quand un simple clic suffit
  const direct = opensOnClick(state)
  const linkHint = direct ? null : messages.linkHint
  const decorations = []
  const link = (href) =>
    Decoration.mark({ class: "etch-link", attributes: { "data-href": href, ...(linkHint && { title: linkHint }) } })
  const add = (from, to, deco) => decorations.push(deco.range(from, to))
  const lineClass = (pos, className) => add(pos, pos, Decoration.line({ class: className }))

  // Note de bas de page : appel [^1] en exposant, définition [^1]: en début de ligne
  const footnote = (node, label) => {
    const definition = isFootnoteDefinition(state, node.from, node.to)
    const active = definition ? lineTouched(state, node.from) : touches(state, node.from, node.to)
    const hint = direct ? null : definition ? messages.footnoteBackHint : messages.footnoteHint
    const attributes = { "data-footnote": label, ...(hint && { title: hint }) }
    const deco = active ? syntax : hidden
    add(node.from, node.from + 2, deco)
    add(node.from + 2, node.to - 1, Decoration.mark({ class: definition ? "etch-footnote-label" : "etch-footnote-ref", attributes }))
    add(node.to - 1, node.to, deco)
  }

  for (const { from, to } of ranges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        const { name } = node

        // Les tableaux sont gérés par l'extension dédiée
        if (name === "Table" || isHtmlTable(state, node)) return false

        const heading = name.match(/^(?:ATX|Setext)Heading(\d)$/)
        if (heading) {
          lineClass(state.doc.lineAt(node.from).from, `etch-h${heading[1]}`)
          return
        }

        if (name === "HeaderMark" && node.node.parent?.name.startsWith("ATX")) {
          if (lineTouched(state, node.from)) add(node.from, node.to, syntax)
          else add(node.from, Math.min(node.to + 1, state.doc.lineAt(node.from).to), hidden)
          return
        }

        // ==texte== ou ==🔴texte== : marqueurs et émoji de couleur masqués hors du curseur
        if (name === "Highlight") {
          const marks = node.node.getChildren("HighlightMark")
          if (marks.length < 2) return
          const open = marks[0]
          const close = marks.at(-1)
          const { color, length } = highlightColor(state.sliceDoc(open.to, open.to + 3))
          const start = open.to + length
          const mark = Decoration.mark({ class: "etch-highlight", attributes: { "data-highlight": color } })
          if (close.from > start) add(start, close.from, mark)
          const deco = touches(state, node.from, node.to) ? syntax : hidden
          add(open.from, start, deco)
          add(close.from, close.to, deco)
          return
        }

        if (INLINE_STYLES[name]) {
          const marks = []
          for (let child = node.node.firstChild; child; child = child.nextSibling) {
            if (INLINE_MARKS.has(child.name)) marks.push(child)
          }
          // Le style ne couvre que le contenu, pas les marqueurs
          const from = marks[0]?.to ?? node.from
          const to = marks.at(-1)?.from ?? node.to
          if (to > from) add(from, to, Decoration.mark({ class: INLINE_STYLES[name] }))
          const active = touches(state, node.from, node.to)
          for (const mark of marks) add(mark.from, mark.to, active ? syntax : hidden)
          // Emphases imbriquées (**gras *et italique***)
          return name === "InlineCode" ? false : undefined
        }

        if (name === "Link") {
          const label = footnoteLabel(state, node.from, node.to)
          if (label) {
            footnote(node, label)
            return false
          }
          const marks = node.node.getChildren("LinkMark")
          const url = node.node.getChild("URL")
          if (marks.length >= 2) {
            add(marks[0].to, marks[1].from, link(url ? state.sliceDoc(url.from, url.to) : ""))
            const deco = touches(state, node.from, node.to) ? syntax : hidden
            add(marks[0].from, marks[0].to, deco)
            add(marks[1].from, node.to, deco)
          }
          return false
        }

        // <https://...>
        if (name === "Autolink") {
          const url = node.node.getChild("URL")
          if (url) add(url.from, url.to, link(state.sliceDoc(url.from, url.to)))
          const deco = touches(state, node.from, node.to) ? syntax : hidden
          for (const mark of node.node.getChildren("LinkMark")) add(mark.from, mark.to, deco)
          return false
        }

        // URL nue dans le texte
        if (name === "URL") {
          add(node.from, node.to, link(state.sliceDoc(node.from, node.to)))
          return
        }

        if (name === "Image") {
          if (!touches(state, node.from, node.to)) {
            const url = node.node.getChild("URL")
            const marks = node.node.getChildren("LinkMark")
            if (url && marks.length >= 2) {
              const alt = state.sliceDoc(marks[0].to, marks[1].from)
              add(node.from, node.to, Decoration.replace({ widget: new ImageWidget(state.sliceDoc(url.from, url.to), alt) }))
            }
          }
          return false
        }

        if (name === "Blockquote") {
          for (let pos = node.from; pos <= node.to; ) {
            const line = state.doc.lineAt(pos)
            lineClass(line.from, "etch-quote")
            pos = line.to + 1
          }
          return
        }

        if (name === "QuoteMark") {
          if (lineTouched(state, node.from)) add(node.from, node.to, syntax)
          else add(node.from, Math.min(node.to + 1, state.doc.lineAt(node.from).to), hidden)
          return
        }

        if (name === "ListMark") {
          const item = node.node.parent
          const isTask = Boolean(item?.getChild("Task"))
          const isBullet = item?.parent?.name === "BulletList"
          if (!lineTouched(state, node.from) && (isTask || isBullet)) {
            // Puce remplacée par un point, ou masquée devant une case à cocher
            const end = isTask ? item.getChild("Task").from : node.to
            add(node.from, end, isTask ? hidden : Decoration.replace({ widget: new BulletWidget() }))
          }
          return
        }

        if (name === "TaskMarker") {
          if (!touches(state, node.from, node.to)) {
            const checked = /x/i.test(state.sliceDoc(node.from, node.to))
            add(node.from, node.to, Decoration.replace({ widget: new CheckboxWidget(checked) }))
          }
          // Tâche faite : texte barré et atténué
          const end = state.doc.lineAt(node.from).to
          if (/x/i.test(state.sliceDoc(node.from, node.to)) && end > node.to + 1) {
            add(node.to + 1, end, Decoration.mark({ class: "etch-task-done" }))
          }
          return
        }

        // Retour à la ligne forcé par une barre oblique inverse en fin de ligne
        if (name === "HardBreak" && state.sliceDoc(node.from, node.from + 1) === "\\") {
          add(node.from, node.from + 1, lineTouched(state, node.from) ? syntax : hidden)
          return
        }

        if (name === "HorizontalRule") {
          if (!lineTouched(state, node.from)) add(node.from, node.to, Decoration.replace({ widget: new RuleWidget() }))
          return
        }

        if (name === "FencedCode") {
          const first = state.doc.lineAt(node.from).number
          const last = state.doc.lineAt(node.to).number
          for (let n = first; n <= last; n++) {
            const fence = n === first || n === last
            lineClass(state.doc.line(n).from, fence ? "etch-codeblock etch-codeblock-fence" : "etch-codeblock")
          }
          return false
        }
      },
    })
  }

  return Decoration.set(decorations, true)
}

/**
 * Live preview, ouverture des liens et navigation entre appel et définition des notes
 * (Ctrl/Cmd + clic, ou clic en lecture seule).
 */
export function livePreview(messages = {}) {
  const plugin = ViewPlugin.fromClass(
    class {
      constructor(view) {
        this.decorations = buildDecorations(view.state, view.visibleRanges, messages)
      }

      update(update) {
        if (
          update.docChanged ||
          update.selectionSet ||
          update.viewportChanged ||
          syntaxTree(update.startState) !== syntaxTree(update.state) ||
          opensOnClick(update.startState) !== opensOnClick(update.state)
        ) {
          this.decorations = buildDecorations(update.state, update.view.visibleRanges, messages)
        }
      }
    },
    { decorations: (value) => value.decorations },
  )

  const links = EditorView.domEventHandlers({
    mousedown: (event, view) => {
      const note = event.target.closest?.("[data-footnote]")
      if (note && isOpenClick(event, view.state)) {
        event.preventDefault()
        const back = note.classList.contains("etch-footnote-label")
        const pos = findFootnote(view.state, note.dataset.footnote, back)
        if (pos !== null) view.dispatch({ selection: { anchor: pos }, scrollIntoView: true })
        view.focus()
        return true
      }

      const el = event.target.closest?.(".etch-link[data-href]")
      if (!el || !isOpenClick(event, view.state)) return false
      event.preventDefault()
      openLink(el.dataset.href)
      return true
    },
  })

  return [plugin, links]
}
