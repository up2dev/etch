import { afterEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { Etch, renderMarkdown } from "../src/index.js"
import { parseTable, serializeTable, removeRow, setColumnWidths } from "../src/helpers/table.helper.js"
import { insertImage } from "../src/helpers/commands.helper.js"
import { createView } from "./helpers.js"

let wrapper
let view
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  view?.destroy()
  view = null
})

describe("revue : HTML de tableau importé", () => {
  it("couleur hors palette ignorée (pas d'injection d'attribut)", () => {
    const table = parseTable(`<table><tr><td data-color='x" onmouseover="alert(1)'>a</td></tr></table>`)
    expect(table.rows[0][0].color).toBeNull()
    expect(serializeTable(table)).not.toContain("onmouseover")
  })

  it("alignement limité à left, center, right", () => {
    const table = parseTable('<table><tr><td style="text-align: justify">a</td><td style="text-align: center">b</td></tr></table>')
    expect(table.align).toEqual([null, "center"])
  })

  it("fusions démesurées bornées", () => {
    const table = parseTable('<table><tr><td colspan="999999999" rowspan="50">a</td></tr><tr><td>b</td></tr></table>')
    expect(table.rows[0][0].colspan).toBeLessThanOrEqual(1000)
    expect(table.rows[0][0].rowspan).toBe(2)
    expect(() => removeRow(table, 0)).not.toThrow()
  })

  it("retours à la ligne d'une cellule HTML ramenés à un espace", () => {
    const table = setColumnWidths(parseTable("<table><tr><th>a\n   b</th></tr></table>"), null)
    expect(table.rows[0][0].text).toBe("a b")
    expect(serializeTable(table)).toBe("| a b |\n| --- |")
  })
})

describe("revue : rendu", () => {
  it("styles limités aux couleurs, alignement et largeurs", () => {
    const html = renderMarkdown(
      '<table><colgroup><col style="width: 30%"></colgroup><tr><td style="background-color: #fff; position: fixed; inset: 0">a</td></tr></table>\n\n<span style="position:fixed">x</span>',
    )
    expect(html).toContain('style="width: 30%"')
    expect(html).toContain("background-color: #fff")
    expect(html).not.toContain("position")
  })
})

describe("revue : éditeur", () => {
  it("run() ne modifie rien en lecture seule", () => {
    wrapper = mount(Etch, { props: { modelValue: "mot", readonly: true }, attachTo: document.body })
    expect(wrapper.vm.run("bold")).toBe(false)
    expect(wrapper.vm.view.state.doc.toString()).toBe("mot")
  })

  it("coller du texte accompagné d'une image garde le texte (ex. cellules Excel)", () => {
    const uploadImage = vi.fn()
    wrapper = mount(Etch, { props: { modelValue: "", uploadImage }, attachTo: document.body })
    const event = new Event("paste", { bubbles: true, cancelable: true })
    event.clipboardData = { files: [new File(["x"], "a.png", { type: "image/png" })], types: ["text/plain", "Files"], getData: () => "a\tb" }
    wrapper.vm.view.contentDOM.dispatchEvent(event)
    expect(uploadImage).not.toHaveBeenCalled()
  })

  it("démontage pendant un upload : pas d'erreur", async () => {
    let resolve
    const uploadImage = () => new Promise((r) => (resolve = r))
    wrapper = mount(Etch, { props: { modelValue: "", uploadImage }, attachTo: document.body })
    const pending = wrapper.vm.upload([new File(["x"], "a.png", { type: "image/png" })])
    wrapper.unmount()
    wrapper = null
    resolve("/a.png")
    await expect(pending).resolves.toBe(true)
  })

  it("image : texte alternatif et adresse échappés", () => {
    view = createView("", { cursor: 0 })
    insertImage(view, "/img/mon image (1).png", "photo [1]")
    expect(view.state.doc.toString()).toBe("![photo \\[1\\]](</img/mon image (1).png>)\n")
  })
})
