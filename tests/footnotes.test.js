import { describe, expect, it } from "vitest"
import { buildDecorations, livePreview } from "../src/extensions/livePreview.js"
import { findFootnote } from "../src/helpers/footnote.helper.js"
import { renderMarkdown } from "../src/index.js"
import { messages } from "../src/messages.js"
import { EditorState } from "@codemirror/state"
import { createState, createView } from "./helpers.js"

const doc = "Texte[^1] et [^note].\n\n[^1]: La note.\n[^note]: Une autre.\n\n`[^1]`"

function decorations(source, cursor) {
  const state = createState(source, { cursor })
  const out = []
  buildDecorations(state, undefined, messages.fr).between(0, state.doc.length, (from, to, deco) => {
    out.push([state.sliceDoc(from, to), deco.spec.class ?? (from === to ? "line" : "hidden"), deco.spec.attributes ?? {}])
  })
  return out
}

describe("notes de bas de page : éditeur", () => {
  it("affiche l'appel en exposant et masque les crochets hors curseur", () => {
    const decos = decorations(doc, doc.length)
    expect(decos).toContainEqual(["1", "etch-footnote-ref", { "data-footnote": "1", title: messages.fr.footnoteHint }])
    expect(decos).toContainEqual(["note", "etch-footnote-ref", { "data-footnote": "note", title: messages.fr.footnoteHint }])
    expect(decos.filter(([text, cls]) => cls === "hidden" && /\[\^|\]/.test(text)).length).toBe(8)
    expect(decos.some(([, cls]) => cls === "etch-link")).toBe(false)
  })

  it("réaffiche la syntaxe de l'appel sous le curseur", () => {
    const decos = decorations(doc, doc.indexOf("[^1]") + 2)
    expect(decos).toContainEqual(["[^", "etch-syntax", {}])
    expect(decos).toContainEqual(["1", "etch-footnote-ref", { "data-footnote": "1", title: messages.fr.footnoteHint }])
  })

  it("distingue la définition, en début de ligne", () => {
    const decos = decorations(doc, 0)
    expect(decos).toContainEqual(["1", "etch-footnote-label", { "data-footnote": "1", title: messages.fr.footnoteBackHint }])
    expect(decos).toContainEqual(["note", "etch-footnote-label", { "data-footnote": "note", title: messages.fr.footnoteBackHint }])
  })

  it("ignore les notes dans le code", () => {
    const decos = decorations("`[^1]`", 0)
    expect(decos.some(([, cls]) => /footnote/.test(cls))).toBe(false)
  })

  it("trouve la définition et le premier appel", () => {
    const state = createState(doc)
    expect(state.sliceDoc(findFootnote(state, "1"), findFootnote(state, "1") + 8)).toBe("La note.")
    expect(findFootnote(state, "1", true)).toBe(doc.indexOf("[^1]"))
    expect(findFootnote(state, "note", true)).toBe(doc.indexOf("[^note]"))
    expect(findFootnote(state, "absente")).toBeNull()
  })

  it("Ctrl + clic sur l'appel mène à la définition, et retour", () => {
    const view = createView(doc, { cursor: doc.length, extensions: livePreview(messages.fr) })
    const click = (selector) => {
      const el = view.contentDOM.querySelector(selector)
      el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, ctrlKey: true }))
    }
    click('.etch-footnote-ref[data-footnote="1"]')
    expect(view.state.selection.main.head).toBe(doc.indexOf("La note."))
    click('.etch-footnote-label[data-footnote="note"]')
    expect(view.state.selection.main.head).toBe(doc.indexOf("[^note]"))
    view.destroy()
  })

  it("un simple clic ne navigue pas, sauf en lecture seule", () => {
    const view = createView(doc, { cursor: doc.length, extensions: livePreview(messages.fr) })
    const press = () =>
      view.contentDOM
        .querySelector('.etch-footnote-ref[data-footnote="1"]')
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }))
    press()
    // Clic ordinaire : CodeMirror place le curseur, sans aller à la définition
    expect(view.state.selection.main.head).not.toBe(doc.indexOf("La note."))
    view.destroy()

    const readonly = createView(doc, { cursor: doc.length, extensions: [livePreview(messages.fr), EditorState.readOnly.of(true)] })
    readonly.contentDOM
      .querySelector('.etch-footnote-ref[data-footnote="1"]')
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }))
    expect(readonly.state.selection.main.head).toBe(doc.indexOf("La note."))
    readonly.destroy()
  })
})

describe("notes de bas de page : rendu", () => {
  it("rend les appels et la liste des notes", () => {
    const html = renderMarkdown("Texte[^1].\n\n[^1]: La note.")
    expect(html).toContain('<sup><a id="footnote-ref-1" href="#footnote-1"')
    expect(html).toContain('<li id="footnote-1">')
    expect(html).toContain(">Notes</h2>")
    expect(html).toContain('aria-label="Revenir à l\'appel de note 1"')
  })

  it("suit la langue demandée", () => {
    expect(renderMarkdown("a[^1]\n\n[^1]: b", { locale: "en" })).toContain(">Footnotes</h2>")
  })

  it("ne modifie pas le marked de l'application", async () => {
    const { marked } = await import("marked")
    renderMarkdown("a[^1]\n\n[^1]: b")
    expect(marked.parse("a[^1]")).toBe("<p>a[^1]</p>\n")
  })
})
