import { marked } from "marked"
import DOMPurify from "dompurify"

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

/**
 * Markdown -> HTML nettoyé, pour l'affichage hors éditeur (v-html).
 * Les attributs data-color des cellules sont conservés.
 */
export function renderMarkdown(source = "") {
  return sanitize(marked.parse(source, { gfm: true }))
}
