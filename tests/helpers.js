import { EditorState, EditorSelection } from "@codemirror/state"
import { EditorView } from "@codemirror/view"
import { ensureSyntaxTree } from "@codemirror/language"
import { markdown, markdownLanguage } from "@codemirror/lang-markdown"
import { Highlight } from "../src/extensions/highlight.js"

/** État Markdown avec arbre syntaxique complet. Curseur en fin de document par défaut. */
export function createState(doc, { cursor = doc.length, anchor = cursor, extensions = [] } = {}) {
  const state = EditorState.create({
    doc,
    selection: EditorSelection.single(anchor, cursor),
    extensions: [markdown({ base: markdownLanguage, extensions: [Highlight] }), ...extensions],
  })
  ensureSyntaxTree(state, state.doc.length, 5000)
  return state
}

export function createView(doc, options) {
  const parent = document.createElement("div")
  document.body.append(parent)
  return new EditorView({ parent, state: createState(doc, options) })
}
