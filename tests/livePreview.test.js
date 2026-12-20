import { describe, expect, it } from "vitest"
import { buildDecorations } from "../src/extensions/livePreview.js"
import { createState } from "./helpers.js"

/** Liste lisible des décorations : [type, texte couvert, classe ou widget]. */
function decorations(doc, cursor) {
  const state = createState(doc, { cursor })
  const out = []
  buildDecorations(state).between(0, state.doc.length, (from, to, deco) => {
    const spec = deco.spec
    const kind = spec.widget ? spec.widget.constructor.name : spec.class ? "class" : from === to ? "line" : "hidden"
    out.push([kind, state.sliceDoc(from, to), spec.class ?? spec.attributes?.class ?? ""])
  })
  return out
}

const hiddenText = (doc, cursor) =>
  decorations(doc, cursor)
    .filter(([kind]) => kind === "hidden")
    .map(([, text]) => text)

describe("titres", () => {
  const doc = "# Titre\n\ntexte"

  it("masque le # quand le curseur est ailleurs", () => {
    expect(hiddenText(doc, doc.length)).toEqual(["# "])
    expect(decorations(doc, doc.length)).toContainEqual(["class", "", "etch-h1"])
  })

  it("réaffiche le # quand le curseur est sur la ligne", () => {
    expect(hiddenText(doc, 4)).toEqual([])
    expect(decorations(doc, 4)).toContainEqual(["class", "", "etch-h1"])
    expect(decorations(doc, 4)).toContainEqual(["class", "#", "etch-syntax"])
  })

  it("applique le niveau du titre", () => {
    expect(decorations("### Trois\n\nx", 12)).toContainEqual(["class", "", "etch-h3"])
  })
})

describe("emphase", () => {
  const doc = "un **gras** et *italique* et ~~barré~~ et `code`\n\nfin"
  const end = doc.length

  it("stylise et masque les marqueurs hors curseur", () => {
    const decos = decorations(doc, end)
    expect(decos).toContainEqual(["class", "gras", "etch-strong"])
    expect(decos).toContainEqual(["class", "italique", "etch-em"])
    expect(decos).toContainEqual(["class", "barré", "etch-strike"])
    expect(decos).toContainEqual(["class", "code", "etch-code"])
    expect(hiddenText(doc, end)).toEqual(["**", "**", "*", "*", "~~", "~~", "`", "`"])
  })

  it("réaffiche les marqueurs de l'élément sous le curseur uniquement", () => {
    const inBold = doc.indexOf("gras")
    expect(hiddenText(doc, inBold)).toEqual(["*", "*", "~~", "~~", "`", "`"])
    // Marqueurs visibles atténués, hors du style du contenu
    const syntax = decorations(doc, inBold).filter(([, , cls]) => cls === "etch-syntax")
    expect(syntax.map(([, text]) => text)).toEqual(["**", "**"])
  })

  it("gère les emphases imbriquées", () => {
    const doc = "**gras *et italique***\n\nfin"
    const decos = decorations(doc, doc.length)
    expect(decos).toContainEqual(["class", "gras *et italique*", "etch-strong"])
    expect(decos).toContainEqual(["class", "et italique", "etch-em"])
  })
})

describe("liens et images", () => {
  it("affiche seulement le texte du lien hors curseur", () => {
    const doc = "voir [le site](https://example.com)\n\nfin"
    expect(hiddenText(doc, doc.length)).toEqual(["[", "](https://example.com)"])
    expect(decorations(doc, doc.length)).toContainEqual(["class", "le site", "etch-link"])
    expect(hiddenText(doc, 8)).toEqual([])
  })

  it("remplace une image par son rendu hors curseur", () => {
    const doc = "![logo](logo.png)\n\nfin"
    expect(decorations(doc, doc.length)).toContainEqual(["ImageWidget", "![logo](logo.png)", ""])
    expect(decorations(doc, 3).some(([kind]) => kind === "ImageWidget")).toBe(false)
  })
})

describe("blocs", () => {
  it("listes à puces : puce rendue hors curseur", () => {
    const doc = "- un\n- deux\n\nfin"
    const bullets = decorations(doc, doc.length).filter(([kind]) => kind === "BulletWidget")
    expect(bullets).toHaveLength(2)
    expect(decorations(doc, 2).filter(([kind]) => kind === "BulletWidget")).toHaveLength(1)
  })

  it("listes numérotées : numéro conservé", () => {
    const doc = "1. un\n2. deux\n\nfin"
    expect(decorations(doc, doc.length)).toEqual([])
  })

  it("cases à cocher : case rendue, tiret masqué", () => {
    const doc = "- [ ] à faire\n- [x] fait\n\nfin"
    const decos = decorations(doc, doc.length)
    expect(decos.filter(([kind]) => kind === "CheckboxWidget").map(([, text]) => text)).toEqual(["[ ]", "[x]"])
    expect(hiddenText(doc, doc.length)).toEqual(["- ", "- "])
    expect(decorations(doc, 3).filter(([kind]) => kind === "CheckboxWidget")).toHaveLength(1)
  })

  it("citations : classe sur chaque ligne, > masqué hors curseur", () => {
    const doc = "> ligne 1\n> ligne 2\n\nfin"
    const decos = decorations(doc, doc.length)
    expect(decos.filter(([, , cls]) => cls === "etch-quote")).toHaveLength(2)
    expect(hiddenText(doc, doc.length)).toEqual(["> ", "> "])
    expect(hiddenText(doc, 3)).toEqual(["> "])
  })

  it("séparateur rendu hors curseur", () => {
    const doc = "a\n\n---\n\nfin"
    expect(decorations(doc, doc.length)).toContainEqual(["RuleWidget", "---", ""])
    expect(decorations(doc, 4)).toEqual([])
  })

  it("blocs de code : classes de ligne, contenu non interprété", () => {
    const doc = "```js\nconst a = **b**\n```\n\nfin"
    const decos = decorations(doc, doc.length)
    expect(decos.map(([, , cls]) => cls)).toEqual([
      "etch-codeblock etch-codeblock-fence",
      "etch-codeblock",
      "etch-codeblock etch-codeblock-fence",
    ])
  })

  it("retour à la ligne forcé par barre oblique inverse : masquée hors curseur", () => {
    const doc = "ligne 1\\\nligne 2\n\nfin"
    expect(hiddenText(doc, doc.length)).toEqual(["\\"])
    expect(hiddenText(doc, 3)).toEqual([])
  })

  it("retour à la ligne forcé (deux espaces) conservé tel quel", () => {
    const doc = "ligne 1  \nligne 2\n\nfin"
    expect(decorations(doc, doc.length)).toEqual([])
  })

  it("ignore les tableaux (gérés par leur extension)", () => {
    const doc = "| **a** | b |\n| --- | --- |\n| 1 | 2 |\n\n<table><tr><td>*x*</td></tr></table>\n\nfin"
    expect(decorations(doc, doc.length)).toEqual([])
  })
})

describe("tâche faite", () => {
  it("barre le texte d'une tâche cochée, pas celui d'une tâche à faire", () => {
    const doc = "- [x] Fait\n- [ ] À faire\n\nfin"
    const state = createState(doc, { cursor: doc.length })
    const done = []
    buildDecorations(state).between(0, doc.length, (from, to, deco) => {
      if (deco.spec.class === "etch-task-done") done.push(state.sliceDoc(from, to))
    })
    expect(done).toEqual(["Fait"])
  })
})
