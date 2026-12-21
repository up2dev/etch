import { describe, expect, it } from "vitest"
import {
  canMergeDown,
  canMergeRight,
  createTable,
  insertColumnRight,
  insertRowBelow,
  mergeDown,
  mergeRight,
  needsHtml,
  parseTable,
  removeColumn,
  removeRow,
  serializeTable,
  setCellColor,
  setCellText,
  setColumnWidths,
  setHeader,
  splitCell,
} from "../src/helpers/table.helper.js"

const gfm = "| a | b |\n| :--- | ---: |\n| 1 | 2 |"
const texts = (table) => table.rows.map((row) => row.map((cell) => (cell ? cell.text : null)))

describe("parse / serialize GFM", () => {
  it("lit un tableau GFM et son alignement", () => {
    const table = parseTable(gfm)
    expect(texts(table)).toEqual([["a", "b"], ["1", "2"]])
    expect(table.align).toEqual(["left", "right"])
  })

  it("restitue le GFM à l'identique", () => {
    expect(serializeTable(parseTable(gfm))).toBe(gfm)
  })

  it("gère les pipes échappés et les lignes incomplètes", () => {
    const table = parseTable("| a \\| b | c |\n| --- | --- |\n| 1 |")
    expect(texts(table)).toEqual([["a | b", "c"], ["1", ""]])
    expect(serializeTable(table)).toContain("a \\| b")
  })

  it("conserve le Markdown inline des cellules", () => {
    const table = parseTable("| **gras** | `code` |\n| --- | --- |")
    expect(texts(table)[0]).toEqual(["**gras**", "`code`"])
  })
})

describe("couleurs et HTML", () => {
  it("passe en HTML dès qu'une cellule est colorée", () => {
    const table = setCellColor(parseTable(gfm), 1, 0, "blue-2")
    expect(needsHtml(table)).toBe(true)
    const html = serializeTable(table)
    expect(html).toContain(
      '<td data-color="blue-2" style="background-color: var(--etch-blue-2, #93c5fd); color: var(--etch-cell-color, #1f2937); text-align: left">1</td>',
    )
    expect(html.startsWith("<table>")).toBe(true)
  })

  it("revient au GFM quand la couleur est retirée", () => {
    const table = setCellColor(setCellColor(parseTable(gfm), 1, 0, "blue-2"), 1, 0, null)
    expect(serializeTable(table)).toBe(gfm)
  })

  it("aller-retour HTML sans perte (couleur, fusion, alignement, inline)", () => {
    let table = setCellText(createTable(3, 3), 0, 0, "**Titre** et [lien](https://x.fr)")
    table = setCellColor(mergeRight(table, 1, 0), 1, 0, "green-3")
    table = mergeDown(table, 1, 2)
    const html = serializeTable(table)
    const back = parseTable(html)
    expect(back).toEqual(table)
    expect(serializeTable(back)).toBe(html)
  })
})

describe("lignes et colonnes", () => {
  it("insère une ligne et une colonne", () => {
    let table = insertRowBelow(parseTable(gfm), 0)
    table = insertColumnRight(table, 0)
    expect(texts(table)).toEqual([["a", "", "b"], ["", "", ""], ["1", "", "2"]])
    expect(table.align).toEqual(["left", null, "right"])
  })

  it("supprime une ligne et une colonne, jamais la dernière", () => {
    const table = removeColumn(removeRow(parseTable(gfm), 1), 1)
    expect(texts(table)).toEqual([["a"]])
    expect(removeRow(table, 0)).toBe(table)
    expect(removeColumn(table, 0)).toBe(table)
  })

  it("agrandit une fusion traversée par l'insertion", () => {
    let table = mergeDown(createTable(2, 3), 1, 0)
    table = insertRowBelow(table, 1)
    expect(table.rows[1][0].rowspan).toBe(3)
    expect(table.rows[2][0]).toBeNull()

    table = mergeRight(createTable(3, 2), 0, 0)
    table = insertColumnRight(table, 0)
    expect(table.rows[0][0].colspan).toBe(3)
  })

  it("supprimer la ligne d'origine d'une fusion la décale", () => {
    let table = setCellText(createTable(2, 4), 1, 0, "x")
    table = mergeDown(mergeDown(table, 1, 0), 1, 0)
    table = removeRow(table, 1)
    expect(table.rows[1][0]).toMatchObject({ text: "x", rowspan: 2 })
  })

  it("supprimer la colonne d'origine d'une fusion la décale", () => {
    let table = setCellText(createTable(3, 2), 0, 0, "x")
    table = mergeRight(table, 0, 0)
    table = removeColumn(table, 0)
    expect(table.rows[0][0]).toMatchObject({ text: "x", colspan: 1 })
    expect(table.align).toHaveLength(2)
  })
})

describe("fusion", () => {
  it("fusionne à droite et concatène le texte", () => {
    const table = mergeRight(parseTable(gfm), 1, 0)
    expect(table.rows[1]).toEqual([{ text: "1 2", color: null, colspan: 2, rowspan: 1 }, null])
  })

  it("interdit les fusions impossibles", () => {
    const table = parseTable(gfm)
    expect(canMergeRight(table, 0, 1)).toBe(false)
    // l'en-tête ne fusionne pas avec le corps
    expect(canMergeDown(table, 0, 0)).toBe(false)
    expect(mergeDown(table, 0, 0)).toBe(table)
  })

  it("sépare une cellule fusionnée", () => {
    const merged = mergeRight(parseTable(gfm), 1, 0)
    const table = splitCell(merged, 1, 1)
    expect(texts(table)).toEqual([["a", "b"], ["1 2", ""]])
    expect(serializeTable(table)).toBe("| a | b |\n| :--- | ---: |\n| 1 2 |  |")
  })
})

describe("export HTML", () => {
  it("garde les apostrophes lisibles, échappe le HTML", () => {
    const html = serializeTable(setCellColor(setCellText(createTable(1, 1), 0, 0, "m'as < & co"), 0, 0, "red-1"))
    expect(html).toContain("m'as &lt; &amp; co")
    expect(parseTable(html).rows[0][0].text).toBe("m'as < & co")
  })
})

describe("largeurs de colonnes", () => {
  it("passe en HTML avec un colgroup, aller-retour sans perte", () => {
    const table = setColumnWidths(parseTable(gfm), [30, 70])
    const html = serializeTable(table)
    expect(html).toContain('<colgroup><col style="width: 30%"><col style="width: 70%"></colgroup>')
    expect(parseTable(html)).toEqual(table)
  })

  it("revient au GFM quand les largeurs sont retirées", () => {
    const table = setColumnWidths(setColumnWidths(parseTable(gfm), [30, 70]), null)
    expect(serializeTable(table)).toBe(gfm)
  })

  it("insertion : la nouvelle colonne prend la moitié de sa voisine", () => {
    const table = insertColumnRight(setColumnWidths(parseTable(gfm), [40, 60]), 0)
    expect(table.widths).toEqual([20, 20, 60])
  })

  it("suppression : la largeur revient à la voisine", () => {
    const table = removeColumn(setColumnWidths(createTable(3, 1), [20, 30, 50]), 1)
    expect(table.widths).toEqual([20, 80])
    expect(removeColumn(setColumnWidths(createTable(3, 1), [20, 30, 50]), 2).widths).toEqual([20, 80])
  })
})

describe("ligne d'en-tête", () => {
  it("sans en-tête : HTML sans th ni thead, aller-retour sans perte", () => {
    const table = setHeader(parseTable(gfm), false)
    const html = serializeTable(table)
    expect(html).not.toMatch(/<th|<thead/)
    expect(html).toContain("<tbody>\n<tr><td")
    expect(parseTable(html)).toEqual(table)
  })

  it("remettre l'en-tête ramène au GFM", () => {
    expect(serializeTable(setHeader(setHeader(parseTable(gfm), false), true))).toBe(gfm)
  })

  it("sans en-tête, la 1re ligne peut fusionner vers le bas", () => {
    const table = setHeader(parseTable(gfm), false)
    expect(canMergeDown(table, 0, 0)).toBe(true)
    const merged = mergeDown(table, 0, 0)
    expect(merged.rows[0][0].rowspan).toBe(2)
    // Remettre l'en-tête défait cette fusion
    const back = setHeader(merged, true)
    expect(back.rows[0][0].rowspan).toBe(1)
    expect(back.rows[1][0]).toMatchObject({ text: "" })
  })
})

describe("alignement des colonnes", () => {
  it("aligne une colonne, reste en GFM, et revient au défaut au second appel", async () => {
    const { setColumnAlign, parseTable, serializeTable } = await import("../src/helpers/table.helper.js")
    const table = parseTable("| a | b |\n| --- | --- |\n| 1 | 2 |")
    const centered = setColumnAlign(table, 1, "center")
    expect(serializeTable(centered)).toBe("| a | b |\n| --- | :---: |\n| 1 | 2 |")
    expect(setColumnAlign(centered, 1, "center").align).toEqual([null, null])
  })
})
