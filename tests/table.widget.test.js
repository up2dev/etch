import { afterEach, describe, expect, it, vi } from "vitest"
import { tables, findTables } from "../src/extensions/table.js"
import { resolveMessages } from "../src/messages.js"
import { createView } from "./helpers.js"

const doc = "intro\n\n| a | b |\n| --- | --- |\n| 1 | **2** |\n\nfin"
let view
afterEach(() => view?.destroy())

function mount(source = doc) {
  view = createView(source, { cursor: 0, extensions: [tables(resolveMessages("fr"))] })
  return view.dom.querySelector(".etch-table")
}

const cell = (r, c) => view.dom.querySelector(`.etch-table [data-row="${r}"][data-col="${c}"]`)

// jsdom ne gère pas le focus des éléments contenteditable : événements simulés
const focus = (el) => el.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
const blur = (el) => el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
const key = (el, k) => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }))

function contextMenu(el) {
  el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 0, clientY: 0 }))
  return document.querySelector(".etch-menu")
}

describe("rendu", () => {
  it("affiche les tableaux GFM et HTML", () => {
    mount(`${doc}\n\n<table><tr><th data-color="red-1">x</th></tr></table>\n`)
    expect(findTables(view.state)).toHaveLength(2)
    const rendered = view.dom.querySelectorAll(".etch-table table")
    expect(rendered).toHaveLength(2)
    expect(cell(1, 1).innerHTML).toBe("<strong>2</strong>")
    expect(rendered[1].querySelector("th").dataset.color).toBe("red-1")
  })

  it("neutralise le HTML dangereux dans les cellules", () => {
    mount('| <img src=x onerror="alert(1)"> |\n| --- |\n')
    expect(view.dom.querySelector(".etch-table th").innerHTML).toBe('<img src="x">')
  })
})

describe("édition des cellules", () => {
  it("affiche le Markdown brut au focus et enregistre à la sortie", () => {
    mount()
    const el = cell(1, 1)
    focus(el)
    expect(el.textContent).toBe("**2**")
    el.textContent = "*deux*"
    blur(el)
    expect(view.state.doc.toString()).toContain("| 1 | *deux* |")
  })

  it("Échap annule la saisie", () => {
    mount()
    const el = cell(1, 0)
    el.blur = () => blur(el)
    focus(el)
    el.textContent = "modifié"
    key(el, "Escape")
    expect(view.state.doc.toString()).toBe(doc)
    expect(el.innerHTML).toBe("1")
  })

  it("Tab enregistre et passe à la cellule suivante", () => {
    mount()
    const focused = vi.spyOn(HTMLElement.prototype, "focus")
    const el = cell(0, 0)
    focus(el)
    el.textContent = "A"
    key(el, "Tab")
    expect(view.state.doc.toString()).toContain("| A | b |")
    expect(focused.mock.contexts.at(-1)).toBe(cell(0, 1))
    focused.mockRestore()
  })
})

describe("menu contextuel", () => {
  it("colore une cellule (le tableau passe en HTML)", () => {
    mount()
    const menu = contextMenu(cell(1, 0))
    expect(menu.querySelectorAll(".etch-menu__swatch")).toHaveLength(21)
    menu.querySelector('[data-color="yellow-3"]').click()
    expect(view.state.doc.toString()).toContain('<td data-color="yellow-3" style="background-color: var(--etch-yellow-3, #eab308); color: var(--etch-cell-color, #1f2937)">1</td>')
    expect(document.querySelector(".etch-menu")).toBeNull()
  })

  it("retire la couleur (le tableau revient en GFM)", () => {
    mount("<table><tr><th>a</th></tr><tr><td data-color=\"blue-1\">1</td></tr></table>\n")
    contextMenu(cell(1, 0)).querySelector('[data-action="noColor"]').click()
    expect(view.state.doc.toString()).toBe("| a |\n| --- |\n| 1 |\n")
  })

  it("intègre la saisie en cours avant l'action", () => {
    mount()
    const el = cell(1, 0)
    focus(el)
    el.textContent = "un"
    contextMenu(el).querySelector('[data-action="insertRowBelow"]').click()
    expect(view.state.doc.toString()).toContain("| un | **2** |\n|  |  |")
  })

  it("désactive les actions impossibles", () => {
    mount()
    const menu = contextMenu(cell(0, 1))
    const disabled = [...menu.querySelectorAll("[data-action]:disabled")].map((b) => b.dataset.action)
    expect(disabled).toEqual(["noColor", "mergeRight", "mergeDown", "splitCell", "autoWidths"])
  })

  it("fusionne, sépare, supprime", () => {
    mount()
    contextMenu(cell(1, 0)).querySelector('[data-action="mergeRight"]').click()
    expect(view.state.doc.toString()).toContain('<td colspan="2">1 <strong>2</strong></td>')
    contextMenu(cell(1, 0)).querySelector('[data-action="splitCell"]').click()
    expect(view.state.doc.toString()).toContain("| 1 **2** |  |")
    contextMenu(cell(0, 0)).querySelector('[data-action="removeTable"]').click()
    expect(view.state.doc.toString()).toBe("intro\n\n\n\nfin")
  })

  it("se ferme avec Échap ou un clic extérieur", () => {
    mount()
    contextMenu(cell(0, 0))
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    expect(document.querySelector(".etch-menu")).toBeNull()
    contextMenu(cell(0, 0))
    document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
    expect(document.querySelector(".etch-menu")).toBeNull()
  })
})

describe("lecture seule", () => {
  it("cellules non éditables, pas de menu", async () => {
    const { EditorState } = await import("@codemirror/state")
    view = createView(doc, { extensions: [EditorState.readOnly.of(true), tables(resolveMessages("fr"))] })
    expect(cell(0, 0).getAttribute("contenteditable")).toBeNull()
    expect(contextMenu(cell(0, 0))).toBeNull()
  })
})

describe("redimensionnement des colonnes", () => {
  // Tableau de 400px, colonnes de 200px
  function layout() {
    const rect = (width) => ({ width, height: 20, top: 0, left: 0, right: width, bottom: 20, x: 0, y: 0 })
    view.dom.querySelector(".etch-table table").getBoundingClientRect = () => rect(400)
    view.dom.querySelectorAll(".etch-table th, .etch-table td").forEach((el) => (el.getBoundingClientRect = () => rect(200)))
  }

  const pointer = (el, type, clientX) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX }))

  it("une poignée par bordure intérieure, conservée pendant l'édition", () => {
    mount()
    expect(view.dom.querySelectorAll(".etch-table__resize")).toHaveLength(1)
    const th = cell(0, 0)
    focus(th)
    blur(th)
    expect(th.querySelector(".etch-table__resize")).not.toBeNull()
  })

  it("glisser enregistre les largeurs en %", () => {
    mount()
    layout()
    const handle = view.dom.querySelector(".etch-table__resize")
    pointer(handle, "pointerdown", 200)
    pointer(handle, "pointermove", 240)
    expect(view.dom.querySelector(".etch-table col").style.width).toBe("60%")
    pointer(handle, "pointerup", 240)
    expect(view.state.doc.toString()).toContain('<colgroup><col style="width: 60%"><col style="width: 40%"></colgroup>')
  })

  it("respecte une largeur minimale", () => {
    mount()
    layout()
    const handle = view.dom.querySelector(".etch-table__resize")
    pointer(handle, "pointerdown", 200)
    pointer(handle, "pointermove", 1000)
    pointer(handle, "pointerup", 1000)
    expect(view.state.doc.toString()).toContain('<col style="width: 95%"><col style="width: 5%">')
  })

  it("largeurs automatiques depuis le menu", () => {
    mount('<table><colgroup><col style="width: 70%"><col style="width: 30%"></colgroup><tr><th>a</th><th>b</th></tr></table>\n')
    contextMenu(cell(0, 0)).querySelector('[data-action="autoWidths"]').click()
    expect(view.state.doc.toString()).toBe("| a | b |\n| --- | --- |\n")
  })
})

describe("placement du menu", () => {
  it("reste dans la fenêtre et se ferme au défilement", () => {
    mount()
    const original = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = function () {
      return this.classList.contains("etch-menu") ? { width: 200, height: 300 } : original.call(this)
    }
    cell(1, 0).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: window.innerWidth - 10, clientY: window.innerHeight - 10 }))
    HTMLElement.prototype.getBoundingClientRect = original
    const menu = document.querySelector(".etch-menu")
    expect(menu.parentElement).toBe(document.body)
    expect(menu.style.left).toBe(`${window.innerWidth - 210}px`)
    expect(menu.style.top).toBe(`${window.innerHeight - 310}px`)
    window.dispatchEvent(new Event("scroll"))
    expect(document.querySelector(".etch-menu")).toBeNull()
  })
})

describe("ligne d'en-tête", () => {
  it("se retire et se remet depuis le menu", () => {
    mount()
    expect(view.dom.querySelectorAll(".etch-table th")).toHaveLength(2)
    contextMenu(cell(1, 0)).querySelector('[data-action="removeHeader"]').click()
    expect(view.dom.querySelectorAll(".etch-table th")).toHaveLength(0)
    expect(view.state.doc.toString()).toContain("<tr><td>a</td><td>b</td></tr>")
    expect(view.dom.querySelector(".etch-table__resize")).not.toBeNull()
    contextMenu(cell(1, 0)).querySelector('[data-action="addHeader"]').click()
    expect(view.state.doc.toString()).toBe(doc)
  })
})

describe("contrôles visibles", () => {
  it("le bouton de suppression retire le tableau", () => {
    mount()
    view.dom.querySelector(".etch-table__remove").click()
    expect(view.state.doc.toString()).toBe("intro\n\n\n\nfin")
  })

  it("le bouton de menu suit la cellule et ouvre son menu", () => {
    mount()
    const button = view.dom.querySelector(".etch-table__cell-menu")
    expect(button.hidden).toBe(true)
    focus(cell(1, 1))
    expect(button.hidden).toBe(false)
    button.click()
    document.querySelector('.etch-menu [data-color="red-1"]').click()
    expect(view.state.doc.toString()).toMatch(/<td data-color="red-1"[^>]*><strong>2<\/strong><\/td>/)
  })

  it("absents en lecture seule", async () => {
    const { EditorState } = await import("@codemirror/state")
    view = createView(doc, { extensions: [EditorState.readOnly.of(true), tables(resolveMessages("fr"))] })
    expect(view.dom.querySelector(".etch-table__remove, .etch-table__cell-menu")).toBeNull()
  })
})

describe("protection de la source", () => {
  const html = "intro\n\n<table><tr><th>a</th></tr></table>\n\nfin"
  const tableEnd = html.indexOf("</table>") + 8

  it("une saisie collée au tableau passe sur sa propre ligne", () => {
    mount(html)
    view.dispatch({ changes: { from: tableEnd, insert: "Z" }, userEvent: "input.type" })
    expect(view.state.doc.toString()).toBe("intro\n\n<table><tr><th>a</th></tr></table>\n\nZ\n\nfin")
    expect(view.state.selection.main.head).toBe(tableEnd + 3)
  })

  it("Retour arrière après le tableau ne le fusionne pas avec la ligne suivante", () => {
    mount(html)
    view.dispatch({ changes: { from: tableEnd, to: tableEnd + 1 }, userEvent: "delete.backward" })
    expect(view.state.doc.toString()).toBe(html)
    // La ligne vide qui le sépare du texte suivant est conservée
    view.dispatch({ changes: { from: tableEnd + 1, to: tableEnd + 2 }, userEvent: "delete.backward" })
    expect(view.state.doc.toString()).toBe(html)
  })

  it("saisie sur la ligne vide qui suit : la ligne vide est conservée", () => {
    mount(html)
    view.dispatch({ changes: { from: tableEnd + 1, insert: "Z" }, userEvent: "input.type" })
    expect(view.state.doc.toString()).toBe("intro\n\n<table><tr><th>a</th></tr></table>\n\nZ\nfin")
    expect(view.state.selection.main.head).toBe(tableEnd + 3)
  })

  it("le reste du document reste éditable", () => {
    mount(html)
    view.dispatch({ changes: { from: 0, insert: "un " }, userEvent: "input.type" })
    view.dispatch({ changes: { from: view.state.doc.length, insert: " !" }, userEvent: "input.type" })
    expect(view.state.doc.toString()).toBe(`un ${html} !`)
  })

  it("une modification partielle de la source est ignorée, une suppression complète passe", () => {
    mount(html)
    view.dispatch({ changes: { from: tableEnd - 3, to: tableEnd }, userEvent: "delete" })
    expect(view.state.doc.toString()).toBe(html)
    view.dispatch({ changes: { from: 7, to: tableEnd + 2 }, userEvent: "delete" })
    expect(view.state.doc.toString()).toBe("intro\n\nfin")
  })
})

describe("lecture seule", () => {
  it("retire l'édition des tableaux quand l'éditeur passe en lecture seule, et la rend ensuite", async () => {
    const { Compartment, EditorState } = await import("@codemirror/state")
    const mode = new Compartment()
    view = createView(doc, { cursor: 0, extensions: [tables(resolveMessages("fr")), mode.of(EditorState.readOnly.of(false))] })
    const editable = () => [...view.dom.querySelectorAll(".etch-table td, .etch-table th")].filter((el) => el.contentEditable === "true").length
    const controls = () => view.dom.querySelectorAll(".etch-table__remove, .etch-table__resize").length
    expect(editable()).toBeGreaterThan(0)
    expect(controls()).toBeGreaterThan(0)

    view.dispatch({ effects: mode.reconfigure(EditorState.readOnly.of(true)) })
    expect(editable()).toBe(0)
    expect(controls()).toBe(0)

    view.dispatch({ effects: mode.reconfigure(EditorState.readOnly.of(false)) })
    expect(editable()).toBeGreaterThan(0)
  })
})

describe("Ctrl+A dans une cellule", () => {
  it("sélectionne le contenu de la cellule au lieu du document", () => {
    mount()
    const cell = view.dom.querySelector(".etch-table td")
    const event = new KeyboardEvent("keydown", { key: "a", ctrlKey: true, bubbles: true, cancelable: true })
    cell.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(window.getSelection().anchorNode === cell || cell.contains(window.getSelection().anchorNode)).toBe(true)
  })
})

describe("saisie d'un tableau au clavier", () => {
  const type = (text) => {
    for (const ch of text) {
      const pos = view.state.selection.main.head
      view.dispatch(view.state.update({ changes: { from: pos, insert: ch }, selection: { anchor: pos + 1 }, userEvent: "input.type" }))
    }
  }

  it("reste en texte brut pendant la frappe, puis s'affiche en tableau", () => {
    view = createView("", { cursor: 0, extensions: tables(resolveMessages("fr")) })
    type("| a | b |\n| --- | --- |\n| 1 | 2 |")
    expect(view.state.doc.toString()).toBe("| a | b |\n| --- | --- |\n| 1 | 2 |")
    expect(view.dom.querySelector(".etch-table")).toBeNull()

    type("\n\nSuite")
    expect(view.state.doc.toString()).toBe("| a | b |\n| --- | --- |\n| 1 | 2 |\n\nSuite")
    expect(view.dom.querySelector(".etch-table")).not.toBeNull()
  })
})

describe("retour à la ligne dans une cellule", () => {
  it("Maj+Entrée insère <br>, enregistré et rendu comme un saut de ligne", () => {
    mount()
    const el = cell(1, 0)
    focus(el)
    const range = document.createRange()
    range.setStart(el.firstChild, 1)
    window.getSelection().removeAllRanges()
    window.getSelection().addRange(range)
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true }))
    el.append("suite")
    blur(el)
    expect(view.state.doc.toString()).toContain("| 1<br>suite | **2** |")
    expect(cell(1, 0).innerHTML).toBe("1<br>suite")
  })
})

describe("alignement depuis le menu", () => {
  it("centre la colonne de la cellule et marque le bouton actif", () => {
    mount()
    let menu = contextMenu(cell(1, 1))
    menu.querySelector('[data-align="center"]').click()
    expect(view.state.doc.toString()).toContain("| --- | :---: |")
    menu = contextMenu(cell(1, 1))
    expect(menu.querySelector('[data-align="center"]').getAttribute("aria-pressed")).toBe("true")
    menu.remove()
  })
})

describe("insertion depuis la barre d'outils", () => {
  it("affiche directement le tableau inséré", async () => {
    const { commands } = await import("../src/helpers/commands.helper.js")
    view = createView("Texte\n", { cursor: 6, extensions: tables(resolveMessages("fr")) })
    commands.table(view)
    expect(view.dom.querySelector(".etch-table")).not.toBeNull()
  })
})
