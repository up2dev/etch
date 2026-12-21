import { afterEach, describe, expect, it } from "vitest"
import { activeFormats, commands, insertImage } from "../src/helpers/commands.helper.js"
import { createState } from "./helpers.js"
import { createView } from "./helpers.js"

let view
afterEach(() => view?.destroy())

function run(name, doc, cursor, anchor = cursor) {
  view = createView(doc, { cursor, anchor })
  commands[name](view)
  return view.state
}

describe("inline", () => {
  it("entoure la sélection puis retire le marqueur", () => {
    let state = run("bold", "un mot", 6, 3)
    expect(state.doc.toString()).toBe("un **mot**")
    expect(state.sliceDoc(state.selection.main.from, state.selection.main.to)).toBe("mot")
    commands.bold(view)
    expect(view.state.doc.toString()).toBe("un mot")
  })

  it("sans sélection, place le curseur entre les marqueurs, puis les retire", () => {
    const state = run("italic", "", 0)
    expect(state.doc.toString()).toBe("**")
    expect(state.selection.main.head).toBe(1)
    commands.italic(view)
    expect(view.state.doc.toString()).toBe("")
  })

  it("sans sélection dans un mot, style le mot entier", () => {
    const state = run("bold", "un mot ici", 5)
    expect(state.doc.toString()).toBe("un **mot** ici")
    expect(state.selection.main.head).toBe(7)
  })

  it("curseur dans un passage stylé : retire tout le style", () => {
    const state = run("bold", "un **deux mots** ici", 12)
    expect(state.doc.toString()).toBe("un deux mots ici")
    expect(state.selection.main.head).toBe(10)
  })

  it.each([
    ["strike", "~~x~~"],
    ["code", "`x`"],
  ])("%s", (name, expected) => {
    expect(run(name, "x", 1, 0).doc.toString()).toBe(expected)
  })
})

describe("code", () => {
  it("plusieurs lignes sélectionnées : bloc de code, curseur sur le langage", () => {
    const state = run("code", "<?php\n  var_dump()", 18, 0)
    expect(state.doc.toString()).toBe("```\n<?php\n  var_dump()\n```")
    expect(state.selection.main.head).toBe(3)
  })

  it("ligne vide : bloc de code", () => {
    expect(run("code", "a\n\nb", 2).doc.toString()).toBe("a\n```\n\n```\nb")
  })

  it("dans un bloc : retire les délimiteurs", () => {
    const state = run("code", "avant\n```php\necho 1;\n```\naprès", 15)
    expect(state.doc.toString()).toBe("avant\necho 1;\naprès")
  })

  it("dans un mot : code inline", () => {
    expect(run("code", "un mot", 4).doc.toString()).toBe("un `mot`")
  })
})

describe("lignes", () => {
  it("titre : cycle H1 > H2 > H3 > aucun", () => {
    view = createView("Titre", { cursor: 2 })
    const results = [1, 2, 3, 4].map(() => (commands.heading(view), view.state.doc.toString()))
    expect(results).toEqual(["# Titre", "## Titre", "### Titre", "Titre"])
  })

  it("liste numérotée sur plusieurs lignes", () => {
    expect(run("orderedList", "a\nb\nc", 5, 0).doc.toString()).toBe("1. a\n2. b\n3. c")
  })

  it("bascule liste à puces, et remplace un autre préfixe", () => {
    expect(run("bulletList", "> a", 1).doc.toString()).toBe("- a")
    commands.bulletList(view)
    expect(view.state.doc.toString()).toBe("a")
  })

  it("cases à cocher et citation", () => {
    expect(run("taskList", "a", 0).doc.toString()).toBe("- [ ] a")
    expect(run("quote", "a", 0).doc.toString()).toBe("> a")
  })
})

describe("insertions", () => {
  it("lien : texte sélectionné, URL à remplir sélectionnée", () => {
    const state = run("link", "voir site", 9, 5)
    expect(state.doc.toString()).toBe("voir [site](url)")
    expect(state.sliceDoc(state.selection.main.from, state.selection.main.to)).toBe("url")
  })

  it("tableau inséré après le paragraphe courant", () => {
    const state = run("table", "intro", 5)
    expect(state.doc.toString()).toBe("intro\n\n|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n\n")
  })

  it("bloc de code : curseur à l'intérieur", () => {
    const state = run("codeBlock", "", 0)
    expect(state.doc.toString()).toBe("```\n\n```\n\n")
    expect(state.selection.main.head).toBe(4)
  })

  it("séparateur", () => {
    expect(run("horizontalRule", "a\n", 2).doc.toString()).toBe("a\n\n---\n\n")
  })

  it("image", () => {
    view = createView("", { cursor: 0 })
    insertImage(view, "https://x.fr/a.png", "a")
    expect(view.state.doc.toString()).toBe("![a](https://x.fr/a.png)\n")
  })
})

describe("formats actifs", () => {
  const active = (doc, cursor) => Object.keys(activeFormats(createState(doc, { cursor }))).sort()

  it("détecte les styles inline sous le curseur", () => {
    const doc = "a **b *c* ~~d~~** `e` [f](u)"
    expect(active(doc, 7)).toEqual(["bold", "italic"])
    expect(active(doc, 13)).toEqual(["bold", "strike"])
    expect(active(doc, 20)).toEqual(["code"])
    expect(active(doc, 24)).toEqual(["link"])
    expect(active(doc, 1)).toEqual([])
  })

  it("détecte les blocs sous le curseur", () => {
    expect(active("# t", 3)).toEqual(["heading"])
    expect(active("> t", 3)).toEqual(["quote"])
    expect(active("- t", 3)).toEqual(["bulletList"])
    expect(active("1. t", 4)).toEqual(["orderedList"])
    expect(active("- [ ] t", 7)).toEqual(["taskList"])
    expect(active("```\nx\n```", 5)).toEqual(["code"])
  })
})

describe("insertion d'image", () => {
  it("passe à la ligne si le curseur suit du texte, puis place le curseur après l'image", () => {
    const view = createView("Texte", { cursor: 5 })
    insertImage(view, "/a.png", "a")
    expect(view.state.doc.toString()).toBe("Texte\n![a](/a.png)\n")
    expect(view.state.selection.main.head).toBe(view.state.doc.length)
    view.destroy()
  })
})

describe("retour à la ligne simple (Maj+Entrée)", () => {
  it("écrit une barre oblique inverse et passe à la ligne", async () => {
    const { insertHardBreak } = await import("../src/helpers/commands.helper.js")
    const view = createView("Une ligne", { cursor: 9 })
    insertHardBreak(view)
    expect(view.state.doc.toString()).toBe("Une ligne\\\n")
    expect(view.state.selection.main.head).toBe(11)
    view.destroy()
  })

  it("insère un simple saut de ligne dans un bloc de code", async () => {
    const { insertHardBreak } = await import("../src/helpers/commands.helper.js")
    const doc = "```js\nconst a = 1\n```"
    const view = createView(doc, { cursor: doc.indexOf("1") + 1 })
    insertHardBreak(view)
    expect(view.state.doc.toString()).toBe("```js\nconst a = 1\n\n```")
    view.destroy()
  })
})
