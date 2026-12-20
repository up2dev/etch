import { Decoration, EditorView, ViewPlugin } from "@codemirror/view"
import { syntaxTree } from "@codemirror/language"
import { autocompletion } from "@codemirror/autocomplete"
import { findTags, isTagContext } from "../helpers/tag.helper.js"
import { isOpenClick, opensOnClick } from "../helpers/link.helper.js"

export function buildTagDecorations(state, ranges = [{ from: 0, to: state.doc.length }], hint = null) {
  const decorations = []
  for (const { from, to } of ranges) {
    for (const tag of findTags(state, from, to)) {
      const title = hint && !opensOnClick(state) ? hint : null
      const attributes = { "data-tag": tag.name, ...(title && { title }) }
      decorations.push(Decoration.mark({ class: "etch-tag", attributes }).range(tag.from, tag.to))
    }
  }
  return Decoration.set(decorations, true)
}

/**
 * Rendu des tags (#reunion) et clic : Ctrl/Cmd + clic, ou clic en lecture seule.
 * @param {Object} options
 * @param {() => Function|null} options.onClick - gestionnaire de l'application, facultatif
 * @param {string} options.hint - infobulle affichée si un gestionnaire est fourni
 */
export function tagPreview({ onClick, hint }) {
  const title = () => (onClick() ? hint : null)
  const plugin = ViewPlugin.fromClass(
    class {
      constructor(view) {
        this.decorations = buildTagDecorations(view.state, view.visibleRanges, title())
      }

      update(update) {
        if (
          update.docChanged ||
          update.viewportChanged ||
          syntaxTree(update.startState) !== syntaxTree(update.state) ||
          opensOnClick(update.startState) !== opensOnClick(update.state)
        ) {
          this.decorations = buildTagDecorations(update.state, update.view.visibleRanges, title())
        }
      }
    },
    { decorations: (value) => value.decorations },
  )

  const click = EditorView.domEventHandlers({
    mousedown: (event, view) => {
      const el = event.target.closest?.(".etch-tag[data-tag]")
      const handler = onClick()
      if (!el || !handler || !isOpenClick(event, view.state)) return false
      event.preventDefault()
      handler(el.dataset.tag)
      return true
    },
  })

  return [plugin, click]
}

/**
 * Source d'autocomplétion après # : tags fournis par l'application et tags du document.
 * @param {() => string[]} getTags
 */
export function tagSource(getTags) {
  return (context) => {
    const word = context.matchBefore(/(?<=^|[\s(])#[\p{L}\p{N}_\-/]*/u)
    if (!word || (word.text.length < 2 && !context.explicit) || !isTagContext(context.state, word.from)) return null

    const names = new Map()
    const inDocument = findTags(context.state).filter((tag) => tag.from !== word.from)
    for (const name of [...getTags(), ...inDocument.map((tag) => tag.name)]) {
      const key = name.toLowerCase()
      if (!names.has(key)) names.set(key, name)
    }
    return {
      from: word.from,
      options: [...names.values()].map((name) => ({ label: `#${name}`, type: "tag" })),
      validFor: /^#[\p{L}\p{N}_\-/]*$/u,
    }
  }
}

export function tagCompletion(getTags) {
  return autocompletion({ icons: false, override: [tagSource(getTags)] })
}
