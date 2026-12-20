import { ensureSyntaxTree, syntaxTree } from "@codemirror/language"

// [^label] : appel de note ; [^label]: en début de ligne : définition
const LABEL = /^\[\^([^\]\s]+)\]$/

/** Libellé de la note si [from, to] est un appel ou une définition, sinon null. */
export function footnoteLabel(state, from, to) {
  return state.sliceDoc(from, to).match(LABEL)?.[1] ?? null
}

/** Définition : en début de ligne et suivie de « : ». */
export function isFootnoteDefinition(state, from, to) {
  return state.doc.lineAt(from).from === from && state.sliceDoc(to, to + 1) === ":"
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/**
 * Position de la définition de la note (début de son texte),
 * ou de son premier appel si `back` est vrai. null si introuvable.
 */
export function findFootnote(state, label, back = false) {
  // Arbre complet : un [^x] dans du code n'est pas une note
  ensureSyntaxTree(state, state.doc.length, 200)
  const tree = syntaxTree(state)
  for (const match of state.doc.toString().matchAll(new RegExp(`\\[\\^${escape(label)}\\]`, "g"))) {
    const from = match.index
    const to = from + match[0].length
    if (tree.resolveInner(from, 1).name !== "LinkMark") continue
    const definition = isFootnoteDefinition(state, from, to)
    if (back && !definition) return from
    if (!back && definition) {
      const text = state.sliceDoc(to + 1, state.doc.lineAt(from).to)
      return to + 1 + (text.length - text.trimStart().length)
    }
  }
  return null
}
