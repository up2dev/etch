import { EditorState, StateField } from "@codemirror/state"
import { Decoration, EditorView, WidgetType } from "@codemirror/view"
import { syntaxTree } from "@codemirror/language"
import { marked } from "marked"
import {
  COLOR_HUES,
  COLOR_LEVELS,
  anchorAt,
  canMergeDown,
  canMergeRight,
  canSplit,
  insertColumnRight,
  insertRowBelow,
  mergeDown,
  mergeRight,
  parseTable,
  removeColumn,
  removeRow,
  serializeTable,
  setCellColor,
  setColumnWidths,
  setHeader,
  setCellText,
  setColumnAlign,
  splitCell,
} from "../helpers/table.helper.js"
import { icon } from "../icons.js"
import { isOpenClick, openLink } from "../helpers/link.helper.js"
import { sanitize } from "../helpers/render.helper.js"

function iconButton(className, svg, title) {
  const button = document.createElement("button")
  button.type = "button"
  button.className = className
  button.title = title
  button.setAttribute("aria-label", title)
  button.innerHTML = svg
  // Ne prend pas le focus : la saisie en cours dans la cellule est conservée
  button.addEventListener("mousedown", (e) => e.preventDefault())
  return button
}

function isTableNode(state, node) {
  return (
    node.name === "Table" ||
    (node.name === "HTMLBlock" && /^\s*<table[\s>]/i.test(state.sliceDoc(node.from, node.from + 20)))
  )
}

/** Plages des tableaux du document. */
export function findTables(state) {
  const tables = []
  syntaxTree(state).iterate({
    enter: (node) => {
      if (isTableNode(state, node)) {
        tables.push({ from: node.from, to: node.to, html: node.name !== "Table" })
        return false
      }
    },
  })
  return tables
}

/**
 * Saisie d'un tableau Markdown au clavier : vrai tant que l'utilisateur tape
 * dans un tableau GFM ou sur la ligne qui le suit, faux dès que le curseur s'en éloigne.
 */
const typing = StateField.define({
  create: () => false,
  update(value, tr) {
    if (!value && !tr.docChanged) return false
    const head = tr.state.selection.main.head
    const near = findTables(tr.state).filter((t) => !t.html && head >= t.from && head <= t.to + 1)
    if (!near.length) return false
    // Frappe au clavier seulement : un tableau inséré ou collé s'affiche directement
    if (tr.isUserEvent("input.type") || tr.isUserEvent("delete")) {
      let touched = false
      tr.changes.iterChangedRanges((_fromA, _toA, fromB, toB) => {
        if (near.some((t) => fromB <= t.to + 1 && toB >= t.from)) touched = true
      })
      if (touched) return true
    }
    return value
  },
})

/** Tableau en cours de saisie : affiché en texte brut et non protégé. */
function isTyped(state, t) {
  const head = state.selection.main.head
  return !t.html && state.field(typing, false) === true && head >= t.from && head <= t.to + 1
}

/** Début du tableau en cours de saisie, -1 sinon. */
function typedTable(state) {
  return findTables(state).find((t) => isTyped(state, t))?.from ?? -1
}

function renderInline(text) {
  return sanitize(marked.parseInline(text))
}

class TableWidget extends WidgetType {
  constructor(source, messages, readOnly) {
    super()
    this.source = source
    this.messages = messages
    this.readOnly = readOnly
  }

  // Analysé à la première utilisation : un widget identique (eq) n'est jamais analysé
  get table() {
    this.parsed ??= parseTable(this.source)
    return this.parsed
  }

  // Passage en lecture seule : le tableau est redessiné sans édition
  eq(other) {
    return other.source === this.source && other.readOnly === this.readOnly
  }

  ignoreEvent() {
    return true
  }

  toDOM(view) {
    const wrapper = document.createElement("div")
    wrapper.className = "etch-table"
    wrapper.contentEditable = "false"

    const tableEl = document.createElement("table")
    const readOnly = this.readOnly
    const colgroup = document.createElement("colgroup")
    this.table.widths.forEach((width) => {
      const col = document.createElement("col")
      if (width) col.style.width = `${width}%`
      colgroup.append(col)
    })
    tableEl.append(colgroup)
    if (this.table.widths.some(Boolean)) tableEl.style.tableLayout = "fixed"

    this.table.rows.forEach((row, r) => {
      const tr = tableEl.insertRow()
      row.forEach((cell, c) => {
        if (!cell) return
        const el = document.createElement(r === 0 && this.table.header ? "th" : "td")
        el.dataset.row = r
        el.dataset.col = c
        if (cell.colspan > 1) el.colSpan = cell.colspan
        if (cell.rowspan > 1) el.rowSpan = cell.rowspan
        if (cell.color) el.dataset.color = cell.color
        if (this.table.align[c]) el.style.textAlign = this.table.align[c]
        el.innerHTML = renderInline(cell.text)
        if (!readOnly) el.contentEditable = "true"
        tr.append(el)
        // Poignée de redimensionnement en bordure droite des en-têtes (sauf la dernière colonne)
        const boundary = c + cell.colspan - 1
        if (!readOnly && r === 0 && boundary < this.table.align.length - 1) {
          const handle = document.createElement("span")
          handle.className = "etch-table__resize"
          handle.contentEditable = "false"
          handle.dataset.col = boundary
          el.etchHandle = handle
          el.append(handle)
        }
      })
    })

    wrapper.append(tableEl)

    // Liens des cellules : ouverts au mousedown (avant que la cellule passe en édition),
    // jamais de navigation dans l'onglet courant
    wrapper.addEventListener("mousedown", (event) => {
      const a = event.target.closest?.("a[href]")
      if (!a || !isOpenClick(event, view.state)) return
      event.preventDefault()
      openLink(a.getAttribute("href"))
    })
    wrapper.addEventListener("click", (event) => {
      if (event.target.closest?.("a[href]")) event.preventDefault()
    })

    if (!readOnly) {
      this.addControls(view, wrapper)
      this.bindEvents(view, wrapper)
    }
    return wrapper
  }

  destroy(dom) {
    dom.etchCloseMenu?.()
  }

  /** Boutons visibles au survol : supprimer le tableau, menu de la cellule. */
  addControls(view, wrapper) {
    const t = this.messages
    const remove = iconButton("etch-table__remove", icon("remove", 14), t.removeTable)
    remove.addEventListener("click", () => this.removeTable(view, wrapper))

    const cellMenu = iconButton("etch-table__cell-menu", icon("menu", 14), t.cellMenu)
    cellMenu.hidden = true
    cellMenu.addEventListener("click", () => {
      const rect = cellMenu.getBoundingClientRect()
      this.openMenu(view, wrapper, cellMenu.etchCell, { clientX: rect.left, clientY: rect.bottom })
    })

    // Le bouton de menu suit la cellule survolée ou en cours d'édition
    const showFor = (el) => {
      if (!el || !wrapper.contains(el)) return
      const box = wrapper.getBoundingClientRect()
      const cell = el.getBoundingClientRect()
      cellMenu.etchCell = el
      cellMenu.hidden = false
      cellMenu.style.top = `${cell.top - box.top + cell.height / 2}px`
      cellMenu.style.left = `${cell.right - box.left + wrapper.scrollLeft}px`
    }
    wrapper.addEventListener("mouseover", (e) => showFor(e.target.closest?.("th, td")))
    wrapper.addEventListener("focusin", (e) => showFor(e.target.closest?.("th, td")))

    wrapper.append(remove, cellMenu)
  }

  removeTable(view, wrapper) {
    wrapper.etchCloseMenu?.()
    const from = view.posAtDOM(wrapper)
    const range = findTables(view.state).find((table) => table.from === from)
    if (range) view.dispatch({ changes: { from: range.from, to: range.to }, userEvent: "delete" })
  }

  /** Remplace la source du tableau dans le document. */
  apply(view, wrapper, table) {
    const from = view.posAtDOM(wrapper)
    const range = findTables(view.state).find((t) => t.from === from)
    if (!range) return
    view.dispatch({ changes: { from: range.from, to: range.to, insert: serializeTable(table) }, userEvent: "input" })
  }

  /** Remet le focus sur une cellule après mise à jour du document. */
  focusCell(view, from, r, c) {
    const wrapper = [...view.dom.querySelectorAll(".etch-table")].find((el) => view.posAtDOM(el) === from)
    const range = findTables(view.state).find((t) => t.from === from)
    if (!wrapper || !range) return
    const anchor = anchorAt(parseTable(view.state.sliceDoc(range.from, range.to)), r, c)
    if (anchor) wrapper.querySelector(`[data-row="${anchor.r}"][data-col="${anchor.c}"]`)?.focus()
  }

  bindEvents(view, wrapper) {
    const cellOf = (target) => target.closest?.("th, td")

    wrapper.addEventListener("focusin", (event) => {
      const el = cellOf(event.target)
      if (!el || el.dataset.editing) return
      const [r, c] = position(el)
      el.dataset.editing = "true"
      setContent(el, this.table.rows[r][c].text, false)
    })

    const commit = (el) => {
      const [r, c] = position(el)
      delete el.dataset.editing
      const text = el.textContent.replace(/\n/g, " ").trim()
      if (text === this.table.rows[r][c].text) {
        setContent(el, text, true)
        return false
      }
      this.apply(view, wrapper, setCellText(this.table, r, c, text))
      return true
    }

    wrapper.addEventListener("focusout", (event) => {
      const el = cellOf(event.target)
      if (el?.dataset.editing) commit(el)
    })

    wrapper.addEventListener("keydown", (event) => {
      const el = cellOf(event.target)
      if (!el) return
      if (event.key === "Escape") {
        setContent(el, this.table.rows[Number(el.dataset.row)][Number(el.dataset.col)].text, false)
        el.blur()
      } else if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault()
        el.blur()
      } else if (event.key === "Enter") {
        // Maj+Entrée : retour à la ligne dans la cellule, écrit <br> (seule forme admise en GFM)
        event.preventDefault()
        const range = window.getSelection().getRangeAt(0)
        range.deleteContents()
        const br = document.createTextNode("<br>")
        range.insertNode(br)
        range.setStartAfter(br)
        range.collapse(true)
        window.getSelection().removeAllRanges()
        window.getSelection().addRange(range)
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        // Ctrl+A sélectionne la cellule, pas tout le document
        event.preventDefault()
        event.stopPropagation()
        window.getSelection().selectAllChildren(el)
      } else if (event.key === "Tab") {
        event.preventDefault()
        const cells = [...wrapper.querySelectorAll("th, td")]
        const target = cells[cells.indexOf(el) + (event.shiftKey ? -1 : 1)]
        if (!target) return el.blur()
        const from = view.posAtDOM(wrapper)
        const [r, c] = position(target)
        if (commit(el)) this.focusCell(view, from, r, c)
        else target.focus()
      }
    })

    wrapper.addEventListener("pointerdown", (event) => {
      if (event.target.classList?.contains("etch-table__resize")) this.startResize(view, wrapper, event)
    })

    wrapper.addEventListener("contextmenu", (event) => {
      const el = cellOf(event.target)
      if (!el) return
      event.preventDefault()
      this.openMenu(view, wrapper, el, event)
    })
  }

  /** Largeurs actuelles des colonnes, en % de la largeur du tableau. */
  measureWidths(wrapper) {
    const tableEl = wrapper.querySelector("table")
    const total = tableEl.getBoundingClientRect().width || 1
    const cols = this.table.align.length
    const widths = Array(cols).fill(null)
    for (const el of tableEl.querySelectorAll("th, td")) {
      const c = Number(el.dataset.col)
      if (el.colSpan === 1 && widths[c] === null) widths[c] = (el.getBoundingClientRect().width / total) * 100
    }
    const known = widths.filter((w) => w !== null)
    const rest = (100 - known.reduce((a, b) => a + b, 0)) / Math.max(cols - known.length, 1)
    return widths.map((w) => w ?? rest)
  }

  startResize(view, wrapper, event) {
    event.preventDefault()
    const handle = event.target
    const c = Number(handle.dataset.col)
    const tableEl = wrapper.querySelector("table")
    const cols = tableEl.querySelectorAll("col")
    const total = tableEl.getBoundingClientRect().width || 1
    const start = this.measureWidths(wrapper)
    const pair = start[c] + start[c + 1]
    const min = 5
    let widths = start

    // Pendant le glissement : seules les deux colonnes voisines changent, le total reste 100 %
    const onMove = (e) => {
      const delta = ((e.clientX - event.clientX) / total) * 100
      const left = Math.min(Math.max(start[c] + delta, min), pair - min)
      widths = start.map((w, i) => (i === c ? left : i === c + 1 ? pair - left : w))
      tableEl.style.tableLayout = "fixed"
      widths.forEach((w, i) => (cols[i].style.width = `${w}%`))
    }
    const onUp = () => {
      document.removeEventListener("pointermove", onMove)
      document.removeEventListener("pointerup", onUp)
      if (widths !== start) this.apply(view, wrapper, setColumnWidths(this.table, widths))
    }
    document.addEventListener("pointermove", onMove)
    document.addEventListener("pointerup", onUp)
  }

  openMenu(view, wrapper, el, event) {
    wrapper.etchCloseMenu?.()
    const [r, c] = position(el)
    const t = this.messages
    const menu = document.createElement("div")
    // Classe etch : variables et couleurs disponibles hors de l'éditeur
    menu.className = "etch etch-menu"
    // Menu rattaché à body : il suit le thème sombre de l'éditeur
    if (wrapper.closest(".etch-dark")) menu.classList.add("etch-dark")
    menu.setAttribute("role", "menu")

    // Le menu ne prend pas le focus : la saisie en cours est intégrée à l'opération
    menu.addEventListener("mousedown", (e) => e.preventDefault())
    const run = (operation) => {
      close()
      let table = this.table
      if (el.dataset.editing) {
        delete el.dataset.editing
        table = setCellText(table, r, c, el.textContent.replace(/\n/g, " ").trim())
      }
      this.apply(view, wrapper, operation(table))
    }

    const palette = document.createElement("div")
    palette.className = "etch-menu__palette"
    for (const level of COLOR_LEVELS) {
      for (const hue of COLOR_HUES) {
        const swatch = document.createElement("button")
        swatch.type = "button"
        swatch.className = "etch-menu__swatch"
        swatch.dataset.color = `${hue}-${level}`
        swatch.title = `${t.colors[hue]} ${level}`
        swatch.addEventListener("click", () => run((table) => setCellColor(table, r, c, `${hue}-${level}`)))
        palette.append(swatch)
      }
    }
    menu.append(palette)

    // Alignement de la colonne : la seule granularité possible en Markdown
    const aligns = document.createElement("div")
    aligns.className = "etch-menu__align"
    for (const [align, key] of [["left", "alignLeft"], ["center", "alignCenter"], ["right", "alignRight"]]) {
      const button = iconButton("etch-menu__align-button", icon(key), t[key])
      button.dataset.align = align
      button.setAttribute("aria-pressed", String(this.table.align[c] === align))
      button.addEventListener("click", () => run((table) => setColumnAlign(table, c, align)))
      aligns.append(button)
    }
    menu.append(aligns)

    const actions = [
      ["noColor", (table) => setCellColor(table, r, c, null), Boolean(anchorAt(this.table, r, c).cell.color)],
      ["insertColumnRight", (table) => insertColumnRight(table, c), true],
      ["insertRowBelow", (table) => insertRowBelow(table, r), true],
      ["mergeRight", (table) => mergeRight(table, r, c), canMergeRight(this.table, r, c)],
      ["mergeDown", (table) => mergeDown(table, r, c), canMergeDown(this.table, r, c)],
      ["splitCell", (table) => splitCell(table, r, c), canSplit(this.table, r, c)],
      ["removeRow", (table) => removeRow(table, r), this.table.rows.length > 1],
      ["removeColumn", (table) => removeColumn(table, c), this.table.align.length > 1],
      ["autoWidths", (table) => setColumnWidths(table, null), this.table.widths.some(Boolean)],
      [this.table.header ? "removeHeader" : "addHeader", (table) => setHeader(table, !table.header), true],
    ]
    for (const [key, operation, enabled] of actions) {
      const item = document.createElement("button")
      item.type = "button"
      item.className = "etch-menu__item"
      item.dataset.action = key
      item.setAttribute("role", "menuitem")
      item.textContent = t[key]
      item.disabled = !enabled
      item.addEventListener("click", () => run(operation))
      menu.append(item)
    }

    const removeTable = document.createElement("button")
    removeTable.type = "button"
    removeTable.className = "etch-menu__item"
    removeTable.dataset.action = "removeTable"
    removeTable.setAttribute("role", "menuitem")
    removeTable.textContent = t.removeTable
    removeTable.addEventListener("click", () => this.removeTable(view, wrapper))
    menu.append(removeTable)

    // Attaché au body : ni rogné ni décalé par les conteneurs (overflow, transform)
    document.body.append(menu)
    placeMenu(menu, event.clientX, event.clientY)

    const onPointerDown = (e) => !menu.contains(e.target) && close()
    const onKeyDown = (e) => e.key === "Escape" && close()
    function close() {
      menu.remove()
      document.removeEventListener("mousedown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("scroll", close, true)
      window.removeEventListener("resize", close)
      wrapper.etchCloseMenu = null
    }
    document.addEventListener("mousedown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    window.addEventListener("scroll", close, true)
    window.addEventListener("resize", close)
    wrapper.etchCloseMenu = close
  }
}

/** Contenu d'une cellule : Markdown brut (édition) ou rendu, poignée conservée. */
function setContent(el, text, rendered) {
  if (rendered) el.innerHTML = renderInline(text)
  else el.textContent = text
  if (el.etchHandle) el.append(el.etchHandle)
}

/** Place le menu au point cliqué, en le gardant dans la fenêtre. */
function placeMenu(menu, x, y) {
  const margin = 8
  const { width, height } = menu.getBoundingClientRect()
  const left = x + width + margin > window.innerWidth ? x - width : x
  const top = y + height + margin > window.innerHeight ? y - height : y
  menu.style.left = `${Math.max(margin, left)}px`
  menu.style.top = `${Math.max(margin, top)}px`
}

function position(el) {
  return [Number(el.dataset.row), Number(el.dataset.col)]
}

function buildTables(state, messages) {
  const decorations = findTables(state)
    .filter((t) => !isTyped(state, t))
    .map(({ from, to }) =>
      Decoration.replace({ widget: new TableWidget(state.sliceDoc(from, to), messages, state.readOnly), block: true }).range(
        from,
        to,
      ),
    )
  return Decoration.set(decorations)
}

/**
 * Protège la source des tableaux : une saisie ou un effacement en bordure
 * ne doit pas se coller au tableau (ex. Retour arrière juste après), et une
 * ligne vide doit toujours le séparer du texte suivant.
 * Les remplacements complets (édition par le widget, suppression) passent.
 */
const protectTables = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || tr.isUserEvent("undo") || tr.isUserEvent("redo")) return tr
  const ranges = findTables(tr.startState).filter((t) => !isTyped(tr.startState, t))
  if (!ranges.length) return tr

  let blocked = false
  let adjusted = false
  const specs = []
  tr.changes.iterChanges((from, to, _fromB, _toB, inserted) => {
    let text = inserted.toString()
    for (const t of ranges) {
      if (from <= t.from && to >= t.to) continue
      const inside = from < t.to && to > t.from
      const joins = (from === t.to && to > t.to) || (to === t.from && from < t.from)
      if (inside || joins) blocked = true
      // Saisie collée au tableau : on la place sur sa propre ligne
      else if (from === t.to && to === t.to && text && !text.startsWith("\n")) {
        text = `\n\n${text}`
        adjusted = true
      } else if (
        from === to &&
        from === t.to + 1 &&
        text &&
        !text.startsWith("\n") &&
        !tr.startState.doc.lineAt(from).text.trim()
      ) {
        // Saisie sur la ligne vide qui suit : la ligne vide est conservée
        text = `\n${text}`
        adjusted = true
      } else if (from === t.from && to === t.from && text && !text.endsWith("\n")) {
        text = `${text}\n`
        adjusted = true
      }
    }
    specs.push({ from, to, insert: text })
  })
  if (blocked) return []

  const changes = adjusted ? tr.startState.changes(specs) : tr.changes
  const doc = changes.apply(tr.startState.doc)
  // Ligne vide (ou fin du document) après le tableau
  const separated = (text, pos) => {
    const line = text.lineAt(pos)
    return line.number === text.lines || !text.line(line.number + 1).text.trim()
  }
  const kept = ranges.every(
    (t) =>
      changes.touchesRange(t.from, t.to) === "cover" ||
      !separated(tr.startState.doc, t.to) ||
      separated(doc, changes.mapPos(t.to, -1)),
  )
  if (!kept) return []
  if (!adjusted) return tr

  const last = specs.at(-1)
  const length = last.insert.length - (last.insert.endsWith("\n") ? 1 : 0)
  return { changes: specs, selection: { anchor: changes.mapPos(last.from, -1) + length }, userEvent: "input" }
})

/** Tableaux rendus et éditables (cellules, couleurs, fusions). */
export function tables(messages) {
  return [typing, protectTables, tableField(messages)]
}

function tableField(messages) {
  return StateField.define({
    create: (state) => buildTables(state, messages),
    update(value, tr) {
      if (
        tr.docChanged ||
        syntaxTree(tr.startState) !== syntaxTree(tr.state) ||
        tr.reconfigured ||
        (tr.selection && typedTable(tr.startState) !== typedTable(tr.state))
      ) {
        return buildTables(tr.state, messages)
      }
      return value
    },
    provide: (field) => EditorView.decorations.from(field),
  })
}
