import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { EditorState } from "@codemirror/state"
import { buildDecorations, livePreview } from "../src/extensions/livePreview.js"
import { tables } from "../src/extensions/table.js"
import { resolveMessages } from "../src/messages.js"
import { safeHref } from "../src/helpers/link.helper.js"
import { createState, createView } from "./helpers.js"

let view
let open
beforeEach(() => (open = vi.spyOn(window, "open").mockImplementation(() => null)))
afterEach(() => {
  view?.destroy()
  open.mockRestore()
})

function links(doc) {
  const state = createState(doc)
  const out = []
  buildDecorations(state).between(0, doc.length, (from, to, deco) => {
    if (deco.spec.class === "etch-link") out.push([state.sliceDoc(from, to), deco.spec.attributes["data-href"]])
  })
  return out
}

const press = (el, options = {}) =>
  el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, ...options }))

describe("détection des liens", () => {
  it("lien Markdown, lien entre chevrons et URL nue", () => {
    expect(links("[site](https://a.fr) <https://b.fr> https://c.fr\n\nfin")).toEqual([
      ["site", "https://a.fr"],
      ["https://b.fr", "https://b.fr"],
      ["https://c.fr", "https://c.fr"],
    ])
  })

  it("chevrons masqués hors curseur", () => {
    const state = createState("<https://b.fr>\n\nfin")
    const hidden = []
    buildDecorations(state).between(0, state.doc.length, (from, to, deco) => {
      if (!deco.spec.class) hidden.push(state.sliceDoc(from, to))
    })
    expect(hidden).toEqual(["<", ">"])
  })
})

describe("ouverture", () => {
  const mount = (doc, extensions = []) => {
    view = createView(doc, { cursor: doc.length, extensions: [...extensions, livePreview(resolveMessages("fr"))] })
    return view.dom.querySelector(".etch-link")
  }

  it("Ctrl ou Cmd + clic ouvre dans un nouvel onglet", () => {
    const el = mount("[site](https://a.fr)\n\nfin")
    expect(el.title).toBe("Ctrl + clic pour ouvrir le lien")
    press(el, { ctrlKey: true })
    press(el, { metaKey: true })
    expect(open).toHaveBeenCalledTimes(2)
    expect(open).toHaveBeenCalledWith("https://a.fr/", "_blank", "noopener,noreferrer")
  })

  it("un simple clic édite, sans ouvrir", () => {
    press(mount("[site](https://a.fr)\n\nfin"))
    expect(open).not.toHaveBeenCalled()
  })

  it("en lecture seule, un simple clic ouvre", () => {
    press(mount("[site](https://a.fr)\n\nfin", [EditorState.readOnly.of(true)]))
    expect(open).toHaveBeenCalledOnce()
  })

  it("refuse les protocoles dangereux", () => {
    press(mount("[x](javascript:alert(1))\n\nfin"), { ctrlKey: true })
    expect(open).not.toHaveBeenCalled()
    expect(safeHref("javascript:alert(1)")).toBeNull()
    expect(safeHref("mailto:a@b.fr")).toBe("mailto:a@b.fr")
    expect(safeHref("/page")).toBe(`${window.location.origin}/page`)
  })

  it("liens des cellules de tableau", () => {
    view = createView("| [site](https://a.fr) |\n| --- |\n\nfin", { cursor: 0, extensions: [tables(resolveMessages("fr"))] })
    const a = view.dom.querySelector(".etch-table a")
    press(a)
    expect(open).not.toHaveBeenCalled()
    press(a, { ctrlKey: true })
    expect(open).toHaveBeenCalledWith("https://a.fr/", "_blank", "noopener,noreferrer")
    const click = new MouseEvent("click", { bubbles: true, cancelable: true })
    a.dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)
  })
})

describe("option clickOpensLinks", () => {
  it("ouvre les liens d'un simple clic et retire l'infobulle Ctrl + clic", async () => {
    const { directOpen } = await import("../src/helpers/link.helper.js")
    const messages = resolveMessages("fr")
    view = createView("[site](https://a.fr)\n\nfin", { cursor: 25, extensions: [livePreview(messages), directOpen.of(true)] })
    const link = view.contentDOM.querySelector(".etch-link")
    expect(link.title).toBe("")
    press(link)
    expect(open).toHaveBeenCalledWith("https://a.fr/", "_blank", "noopener,noreferrer")
  })
})
