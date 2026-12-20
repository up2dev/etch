import { afterEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { nextTick } from "vue"
import { Etch } from "../src/index.js"

let wrapper
afterEach(() => wrapper?.unmount())

function create(props = {}) {
  wrapper = mount(Etch, {
    props: { modelValue: "# Titre\n\ntexte", ...props },
    attachTo: document.body,
  })
  return wrapper
}

const view = () => wrapper.vm.view
const emitted = () => wrapper.emitted("update:modelValue")?.at(-1)?.[0]

describe("Etch", () => {
  it("charge la valeur initiale", () => {
    create()
    expect(view().state.doc.toString()).toBe("# Titre\n\ntexte")
    expect(wrapper.find(".etch .cm-editor").exists()).toBe(true)
  })

  it("met à jour v-model à la saisie", () => {
    create()
    view().dispatch({ changes: { from: view().state.doc.length, insert: " ajouté" } })
    expect(emitted()).toBe("# Titre\n\ntexte ajouté")
  })

  it("suit une valeur modifiée de l'extérieur, hors historique", async () => {
    create()
    await wrapper.setProps({ modelValue: "importé" })
    expect(view().state.doc.toString()).toBe("importé")
    expect(wrapper.vm.canUndo).toBe(false)
  })

  it("exécute les commandes et gère annuler / rétablir", async () => {
    create({ modelValue: "mot" })
    view().dispatch({ selection: { anchor: 0, head: 3 } })
    wrapper.vm.run("bold")
    expect(emitted()).toBe("**mot**")
    expect(wrapper.vm.canUndo).toBe(true)
    wrapper.vm.undo()
    expect(emitted()).toBe("mot")
    expect(wrapper.vm.canRedo).toBe(true)
    wrapper.vm.redo()
    expect(emitted()).toBe("**mot**")
    expect(wrapper.vm.run("inconnue")).toBe(false)
  })

  it("expose les formats actifs sous le curseur", () => {
    create({ modelValue: "# Titre **gras**" })
    view().dispatch({ selection: { anchor: 12 } })
    expect(wrapper.vm.active).toEqual({ heading: true, bold: true })
    view().dispatch({ selection: { anchor: 3 } })
    expect(wrapper.vm.active).toEqual({ heading: true })
  })

  it("lecture seule", async () => {
    create({ readonly: true })
    expect(view().state.readOnly).toBe(true)
    await wrapper.setProps({ readonly: false })
    expect(view().state.readOnly).toBe(false)
  })

  it("mode source : plus aucun rendu", async () => {
    create({ modelValue: "# Titre\n\n| a |\n| --- |\n\nfin" })
    await nextTick()
    expect(wrapper.find(".etch-table").exists()).toBe(true)
    await wrapper.setProps({ source: true })
    await nextTick()
    expect(wrapper.find(".etch-table").exists()).toBe(false)
    expect(wrapper.find(".etch-h1").exists()).toBe(false)
    expect(wrapper.classes()).toContain("etch--source")
  })

  it("upload d'image au collage", async () => {
    const uploadImage = vi.fn().mockResolvedValue("https://cdn.fr/photo.png")
    create({ modelValue: "", uploadImage })
    const file = new File(["x"], "photo.png", { type: "image/png" })
    const event = new Event("paste", { bubbles: true, cancelable: true })
    event.clipboardData = { files: [file] }
    view().contentDOM.dispatchEvent(event)
    await vi.waitFor(() => expect(emitted()).toBe("![photo](https://cdn.fr/photo.png)\n"))
    expect(uploadImage).toHaveBeenCalledWith(file)
  })

  it("upload d'image par méthode exposée (bouton de barre d'outils)", async () => {
    const uploadImage = vi.fn().mockResolvedValue("/img.png")
    create({ modelValue: "", uploadImage })
    await wrapper.vm.upload([new File(["x"], "a.png", { type: "image/png" }), new File(["x"], "a.txt", { type: "text/plain" })])
    expect(emitted()).toBe("![a](/img.png)\n")
    expect(uploadImage).toHaveBeenCalledTimes(1)
  })

  it("textes : locale et surcharge", () => {
    create({ modelValue: "", locale: "en", messages: { placeholder: "Votre texte" } })
    expect(wrapper.find(".cm-placeholder").text()).toBe("Votre texte")
  })

  it("détruit l'éditeur au démontage", () => {
    create()
    const instance = view()
    const destroy = vi.spyOn(instance, "destroy")
    wrapper.unmount()
    wrapper = null
    expect(destroy).toHaveBeenCalled()
  })
})

describe("barre d'outils", () => {
  const button = (name) => wrapper.find(`.etch-toolbar [data-command="${name}"]`)

  it("applique les commandes et signale le format actif", async () => {
    create({ modelValue: "mot" })
    view().dispatch({ selection: { anchor: 1 } })
    await button("bold").trigger("click")
    expect(emitted()).toBe("**mot**")
    await nextTick()
    expect(button("bold").attributes("aria-pressed")).toBe("true")
    expect(button("italic").attributes("aria-pressed")).toBe("false")
  })

  it("annuler / rétablir", async () => {
    create({ modelValue: "mot" })
    expect(button("undo").attributes("disabled")).toBeDefined()
    await button("heading").trigger("click")
    await nextTick()
    await button("undo").trigger("click")
    expect(emitted()).toBe("mot")
    await nextTick()
    expect(button("redo").attributes("disabled")).toBeUndefined()
  })

  it("mode source : bascule et désactive les commandes", async () => {
    create({ modelValue: "| a |\n| --- |\n" })
    await button("source").trigger("click")
    expect(wrapper.find(".etch-table").exists()).toBe(false)
    expect(button("bold").attributes("disabled")).toBeDefined()
    expect(wrapper.emitted("update:source")[0]).toEqual([true])
  })

  it("importe et exporte", async () => {
    create({ modelValue: "# Export", filename: "notes" })
    const input = wrapper.find('input[accept^=".md"]')
    Object.defineProperty(input.element, "files", { value: [new File(["# Importé"], "a.md")] })
    await input.trigger("change")
    await vi.waitFor(() => expect(view().state.doc.toString()).toBe("# Importé"))

    URL.createObjectURL = vi.fn(() => "blob:x")
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    await button("export").trigger("click")
    expect(click.mock.contexts[0].download).toBe("notes.md")
    click.mockRestore()
  })

  it("bouton image seulement si l'upload est configuré", async () => {
    create()
    expect(button("image").exists()).toBe(false)
    await wrapper.setProps({ uploadImage: vi.fn().mockResolvedValue("/x.png") })
    expect(button("image").exists()).toBe(true)
  })

  it("masquée en lecture seule ou sur demande", async () => {
    create({ readonly: true })
    expect(wrapper.find(".etch-toolbar").exists()).toBe(false)
    await wrapper.setProps({ readonly: false, toolbar: false })
    expect(wrapper.find(".etch-toolbar").exists()).toBe(false)
  })

  it("textes surchargeables", () => {
    create({ locale: "en", messages: { toolbar: { bold: "Fett" } } })
    expect(button("bold").attributes("title")).toBe("Fett")
    expect(button("italic").attributes("title")).toBe("Italic (Ctrl+I)")
  })
})
