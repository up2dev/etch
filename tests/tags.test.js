import { afterEach, describe, expect, it, vi } from "vitest"
import { EditorState } from "@codemirror/state"
import { CompletionContext } from "@codemirror/autocomplete"
import { mount } from "@vue/test-utils"
import { extractTags, findTags } from "../src/helpers/tag.helper.js"
import { tagPreview, tagSource } from "../src/extensions/tags.js"
import { Etch } from "../src/index.js"
import { createState, createView } from "./helpers.js"

let view
afterEach(() => view?.destroy())

const names = (doc) => findTags(createState(doc)).map((tag) => tag.name)

describe("détection", () => {
  it("tags simples, imbriqués, accentués", () => {
    expect(names("Note #reunion et #projet/etch, #été\n#début de ligne")).toEqual(["reunion", "projet/etch", "été", "début"])
  })

  it("ignore titres, nombres, ancres et code", () => {
    const doc = "# Titre\n\n#123 a#b [l](https://x.fr#ancre) https://y.fr/#z `#code`\n\n```\n#bloc\n```\n\n<div>#html</div>"
    expect(names(doc)).toEqual([])
  })

  it("liste dédoublonnée et triée", () => {
    expect(extractTags(createState("#b #A #a #c"))).toEqual(["A", "b", "c"])
  })
})

describe("clic", () => {
  const press = (el, options = {}) =>
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, ...options }))

  function setup(onClick, extensions = []) {
    view = createView("Note #reunion\n\nfin", { extensions: [...extensions, tagPreview({ onClick: () => onClick, hint: "Ctrl + clic" })] })
    return view.dom.querySelector(".etch-tag")
  }

  it("rend le tag et transmet Ctrl + clic", () => {
    const onClick = vi.fn()
    const el = setup(onClick)
    expect(el.textContent).toBe("#reunion")
    expect(el.title).toBe("Ctrl + clic")
    press(el)
    expect(onClick).not.toHaveBeenCalled()
    press(el, { ctrlKey: true })
    expect(onClick).toHaveBeenCalledWith("reunion")
  })

  it("simple clic en lecture seule", () => {
    const onClick = vi.fn()
    press(setup(onClick, [EditorState.readOnly.of(true)]))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it("sans gestionnaire : ni infobulle ni action", () => {
    const el = setup(null)
    expect(el.title).toBe("")
    expect(() => press(el, { ctrlKey: true })).not.toThrow()
  })
})

describe("autocomplétion", () => {
  function complete(doc, appTags = [], explicit = false) {
    const state = createState(doc)
    return tagSource(() => appTags)(new CompletionContext(state, doc.length, explicit))
  }
  const labels = (result) => result.options.map((option) => option.label)

  it("propose les tags de l'application et du document, sans doublon", () => {
    const result = complete("#Reunion #client\n\nNouvelle #r", ["reunion", "projet/etch"])
    expect(result.from).toBe(27)
    expect(labels(result)).toEqual(["#reunion", "#projet/etch", "#client"])
  })

  it("rien après un simple #, sauf appel explicite (Ctrl + Espace)", () => {
    expect(complete("texte #")).toBeNull()
    expect(labels(complete("texte #", ["a"], true))).toEqual(["#a"])
  })

  it("rien dans le code ni pour un titre", () => {
    expect(complete("`#co")).toBeNull()
    expect(complete("a#b")).toBeNull()
  })
})

describe("composant", () => {
  it("transmet tags, @tag-click et getTags()", async () => {
    const onTagClick = vi.fn()
    const wrapper = mount(Etch, {
      props: { modelValue: "Note #reunion #client", tags: ["projet"], onTagClick },
      attachTo: document.body,
    })
    const tag = wrapper.find(".etch-tag")
    tag.element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, ctrlKey: true }))
    expect(onTagClick).toHaveBeenCalledWith("reunion")
    expect(wrapper.vm.getTags()).toEqual(["client", "reunion"])
    wrapper.unmount()
  })
})
