import { afterEach, describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { nextTick } from "vue"
import { Etch } from "../src/index.js"
import { buildDecorations } from "../src/extensions/livePreview.js"
import { activeFormats, commands, toggleHighlight } from "../src/helpers/commands.helper.js"
import { renderMarkdown } from "../src/helpers/render.helper.js"
import { createState, createView } from "./helpers.js"

function decorations(doc, cursor) {
  const state = createState(doc, { cursor })
  const out = []
  buildDecorations(state).between(0, state.doc.length, (from, to, deco) => {
    out.push([state.sliceDoc(from, to), deco.spec.class ?? "hidden", deco.spec.attributes?.["data-highlight"]])
  })
  return out
}

describe("live preview", () => {
  it("surligne en jaune et masque les == hors du curseur", () => {
    const doc = "un ==mot== ici\n\nfin"
    expect(decorations(doc, doc.length)).toEqual([
      ["==", "hidden", undefined],
      ["mot", "etch-highlight", "yellow"],
      ["==", "hidden", undefined],
    ])
  })

  it("lit la couleur de l'émoji et le masque avec les ==", () => {
    const doc = "un ==🔴mot== ici\n\nfin"
    expect(decorations(doc, doc.length)).toEqual([
      ["==🔴", "hidden", undefined],
      ["mot", "etch-highlight", "red"],
      ["==", "hidden", undefined],
    ])
  })

  it("affiche la syntaxe atténuée sous le curseur", () => {
    const doc = "un ==🟢mot== ici"
    const decos = decorations(doc, 8)
    expect(decos).toContainEqual(["==🟢", "etch-syntax", undefined])
    expect(decos).toContainEqual(["mot", "etch-highlight", "green"])
  })

  it("garde les styles imbriqués et ignore les == isolés", () => {
    expect(decorations("==**gras**==\n\nx", 15)).toContainEqual(["gras", "etch-strong", undefined])
    expect(decorations("a == b\n\nx", 9)).toEqual([])
  })
})

describe("rendu", () => {
  it("produit <mark>, avec data-color hors jaune", () => {
    expect(renderMarkdown("un ==mot== ici")).toBe("<p>un <mark>mot</mark> ici</p>\n")
    expect(renderMarkdown("==🔵**bleu**==")).toBe('<p><mark data-color="blue"><strong>bleu</strong></mark></p>\n')
    expect(renderMarkdown("a == b == c")).toBe("<p>a == b == c</p>\n")
  })
})

describe("commandes", () => {
  let view
  afterEach(() => view?.destroy())

  it("surligne le mot sous le curseur, change la couleur, puis retire au raccourci", () => {
    view = createView("un mot ici", { cursor: 4 })
    commands.highlight(view)
    expect(view.state.doc.toString()).toBe("un ==mot== ici")
    expect(activeFormats(view.state).highlight).toBe(true)
    commands.highlight(view, "orange")
    expect(view.state.doc.toString()).toBe("un ==🟠mot== ici")
    commands.highlight(view, "yellow")
    expect(view.state.doc.toString()).toBe("un ==mot== ici")
    toggleHighlight(view)
    expect(view.state.doc.toString()).toBe("un mot ici")
  })

  it("surligne la sélection en couleur et retire avec removeHighlight", () => {
    view = createView("deux mots", { anchor: 0, cursor: 9 })
    commands.highlight(view, "purple")
    expect(view.state.doc.toString()).toBe("==🟣deux mots==")
    expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe("deux mots")
    commands.removeHighlight(view)
    expect(view.state.doc.toString()).toBe("deux mots")
  })
})

describe("barre d'outils", () => {
  let wrapper
  afterEach(() => wrapper?.unmount())

  it("ouvre le menu des couleurs et applique la couleur choisie", async () => {
    wrapper = mount(Etch, { props: { modelValue: "mot" }, attachTo: document.body })
    wrapper.vm.view.dispatch({ selection: { anchor: 1 } })
    await wrapper.find('[data-command="highlight"]').trigger("click")
    const swatches = wrapper.findAll(".etch-toolbar__menu .etch-menu__swatch")
    expect(swatches.map((s) => s.attributes("data-highlight"))).toEqual([
      "yellow",
      "red",
      "orange",
      "green",
      "blue",
      "purple",
    ])
    await swatches[1].trigger("click")
    expect(wrapper.emitted("update:modelValue").at(-1)[0]).toBe("==🔴mot==")
    expect(wrapper.find(".etch-toolbar__menu").exists()).toBe(false)

    await wrapper.find('[data-command="highlight"]').trigger("click")
    await nextTick()
    await wrapper.find(".etch-toolbar__menu .etch-menu__item").trigger("click")
    expect(wrapper.emitted("update:modelValue").at(-1)[0]).toBe("mot")
  })

  it("ferme le menu au clic en dehors", async () => {
    wrapper = mount(Etch, { props: { modelValue: "mot" }, attachTo: document.body })
    await wrapper.find('[data-command="highlight"]').trigger("click")
    document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
    await nextTick()
    expect(wrapper.find(".etch-toolbar__menu").exists()).toBe(false)
  })
})
