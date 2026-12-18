import { ensureSyntaxTree, syntaxTree } from "@codemirror/language"

/**
 * Tags façon Obsidian : #reunion, #projet/etch.
 * Précédé d'un début de ligne ou d'un espace, au moins un caractère non numérique.
 */
const TAG = /(?<=^|[\s(])#([\p{L}\p{N}_\-/]*[\p{L}_\-/][\p{L}\p{N}_\-/]*)/gu

// Contextes où un # n'est pas un tag
const EXCLUDED = new Set([
  "InlineCode",
  "FencedCode",
  "CodeBlock",
  "URL",
  "Link",
  "Autolink",
  "Image",
  "HTMLBlock",
  "HTMLTag",
  "Table",
])

export function isTagContext(state, pos) {
  for (let node = syntaxTree(state).resolveInner(pos, 1); node; node = node.parent) {
    if (EXCLUDED.has(node.name)) return false
  }
  return true
}

/** Tags présents dans [from, to] : [{ from, to, name }]. */
export function findTags(state, from = 0, to = state.doc.length) {
  const tags = []
  for (let pos = from; pos <= to; ) {
    const line = state.doc.lineAt(pos)
    for (const match of line.text.matchAll(TAG)) {
      const start = line.from + match.index
      if (isTagContext(state, start)) tags.push({ from: start, to: start + match[0].length, name: match[1] })
    }
    pos = line.to + 1
  }
  return tags
}

/** Noms des tags du document, sans doublon (casse ignorée), triés. */
export function extractTags(state) {
  // Arbre complet : sans lui, un # dans du code non encore analysé passerait pour un tag
  ensureSyntaxTree(state, state.doc.length, 200)
  const names = new Map()
  for (const { name } of findTags(state)) {
    const key = name.toLowerCase()
    if (!names.has(key)) names.set(key, name)
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b))
}
