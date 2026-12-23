/**
 * Surlignage ==texte== (syntaxe d'Obsidian).
 * Un émoji de couleur juste après les == ouvrants donne la couleur : ==🔴texte==.
 */

// Couleur => émoji ; jaune par défaut, sans émoji
export const HIGHLIGHT_EMOJIS = {
  red: "🔴",
  orange: "🟠",
  green: "🟢",
  blue: "🔵",
  purple: "🟣",
}

export const HIGHLIGHT_COLORS = ["yellow", ...Object.keys(HIGHLIGHT_EMOJIS)]

/** Couleur en tête du texte surligné, et longueur de son émoji. */
export function highlightColor(text) {
  for (const [color, emoji] of Object.entries(HIGHLIGHT_EMOJIS)) {
    if (text.startsWith(emoji)) return { color, length: emoji.length }
  }
  return { color: "yellow", length: 0 }
}

const delimiter = { resolve: "Highlight", mark: "HighlightMark" }
const punctuation = /[\p{P}\p{S}]/u

/** Extension du parseur Markdown (même règles que ~~barré~~). */
export const Highlight = {
  defineNodes: ["Highlight", "HighlightMark"],
  parseInline: [
    {
      name: "Highlight",
      parse(cx, next, pos) {
        if (next !== 61 || cx.char(pos + 1) !== 61 || cx.char(pos + 2) === 61) return -1
        const before = cx.slice(pos - 1, pos)
        const after = cx.slice(pos + 2, pos + 3)
        const sBefore = /\s|^$/.test(before)
        const sAfter = /\s|^$/.test(after)
        const pBefore = punctuation.test(before)
        const pAfter = punctuation.test(after)
        return cx.addDelimiter(
          delimiter,
          pos,
          pos + 2,
          !sAfter && (!pAfter || sBefore || pBefore),
          !sBefore && (!pBefore || sAfter || pAfter),
        )
      },
      after: "Emphasis",
    },
  ],
}

/** Extension marked : <mark>, avec data-color hors jaune. */
export const markedHighlight = {
  extensions: [
    {
      name: "highlight",
      level: "inline",
      start: (src) => src.indexOf("=="),
      tokenizer(src) {
        const match = /^==(?![\s=])([\s\S]*?[^\s=])==(?!=)/.exec(src)
        if (!match) return undefined
        const { color, length } = highlightColor(match[1])
        return { type: "highlight", raw: match[0], color, tokens: this.lexer.inlineTokens(match[1].slice(length)) }
      },
      renderer(token) {
        const color = token.color === "yellow" ? "" : ` data-color="${token.color}"`
        return `<mark${color}>${this.parser.parseInline(token.tokens)}</mark>`
      },
    },
  ],
}
