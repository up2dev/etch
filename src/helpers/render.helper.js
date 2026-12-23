import { Marked } from "marked"
import markedFootnote from "marked-footnote"
import DOMPurify from "dompurify"
import { messages } from "../messages.js"
import { markedHighlight } from "../extensions/highlight.js"

// Instance dédiée : les règles ci-dessous ne touchent pas le DOMPurify de l'application
const purify = DOMPurify(window)

// Seules déclarations CSS conservées : couleurs de cellules, alignement, largeur de colonne
const ALLOWED_STYLES = /^(background-color|color|text-align|width)$/

purify.addHook("uponSanitizeAttribute", (node, data) => {
  if (data.attrName !== "style") return
  const kept = data.attrValue
    .split(";")
    .map((rule) => rule.trim())
    .filter((rule) => ALLOWED_STYLES.test(rule.split(":")[0].trim().toLowerCase()) && !/url\(|expression\(/i.test(rule))
  if (kept.length) data.attrValue = kept.join("; ")
  else data.keepAttr = false
})

/** HTML nettoyé : scripts, attributs d'événement et styles hors liste retirés. */
export function sanitize(html) {
  return purify.sanitize(html)
}

// Une instance par langue (textes des notes), distincte du marked de l'application
const parsers = new Map()

function parser(locale) {
  const texts = messages[locale] ?? messages.fr
  if (!parsers.has(texts)) {
    parsers.set(
      texts,
      new Marked({ gfm: true })
        .use(markedFootnote({ description: texts.footnotes, backRefLabel: texts.footnoteBackLabel }))
        .use(markedHighlight),
    )
  }
  return parsers.get(texts)
}

/**
 * Markdown -> HTML nettoyé, pour l'affichage hors éditeur (v-html).
 * Les attributs data-color des cellules sont conservés, les notes de bas de page rendues,
 * le surlignage ==texte== produit <mark>.
 * @param {string} source
 * @param {Object} [options]
 * @param {string} [options.locale] - fr ou en, pour les textes des notes
 */
export function renderMarkdown(source = "", { locale = "fr" } = {}) {
  return sanitize(parser(locale).parse(source))
}
