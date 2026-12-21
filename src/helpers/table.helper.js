import { marked } from "marked"

/**
 * Modèle de tableau :
 * {
 *   align: ["left" | "center" | "right" | null, ...],
 *   widths: [number | null, ...],     // largeurs de colonnes en %
 *   header: boolean,                  // la première ligne est une ligne d'en-tête
 *   rows: [[cell | null, ...], ...]
 * }
 * cell = { text, color, colspan, rowspan }
 * null = position couverte par une cellule fusionnée.
 */

export const COLOR_HUES = ["gray", "blue", "cyan", "green", "yellow", "red", "purple"]
export const COLOR_LEVELS = [1, 2, 3]

export function createCell(text = "") {
  return { text, color: null, colspan: 1, rowspan: 1 }
}

export function createTable(cols = 3, rows = 3) {
  return {
    align: Array(cols).fill(null),
    widths: Array(cols).fill(null),
    header: true,
    rows: Array.from({ length: rows }, () => Array.from({ length: cols }, () => createCell())),
  }
}

function clone(table) {
  return {
    align: [...table.align],
    widths: [...table.widths],
    header: table.header,
    rows: table.rows.map((row) => row.map((cell) => (cell ? { ...cell } : null))),
  }
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

export function parseTable(source) {
  return source.trim().startsWith("<") ? parseHtmlTable(source) : parseGfmTable(source)
}

function splitGfmRow(line) {
  const cells = []
  let current = ""
  const content = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "")
  for (let i = 0; i < content.length; i++) {
    if (content[i] === "\\" && content[i + 1] === "|") {
      current += "|"
      i++
    } else if (content[i] === "|") {
      cells.push(current.trim())
      current = ""
    } else {
      current += content[i]
    }
  }
  cells.push(current.trim())
  return cells
}

function parseAlign(delimiter) {
  const left = delimiter.startsWith(":")
  const right = delimiter.endsWith(":")
  if (left && right) return "center"
  if (right) return "right"
  if (left) return "left"
  return null
}

export function parseGfmTable(source) {
  const lines = source.trim().split("\n")
  const header = splitGfmRow(lines[0])
  const align = splitGfmRow(lines[1] ?? "").map(parseAlign)
  const cols = header.length
  const rows = [header, ...lines.slice(2).map(splitGfmRow)].map((cells) =>
    Array.from({ length: cols }, (_, i) => createCell(cells[i] ?? "")),
  )
  return { align: Array.from({ length: cols }, (_, i) => align[i] ?? null), widths: Array(cols).fill(null), header: true, rows }
}

function inlineHtmlToMarkdown(node) {
  if (node.nodeType === 3) return node.textContent
  const children = Array.from(node.childNodes).map(inlineHtmlToMarkdown).join("")
  switch (node.nodeName.toLowerCase()) {
    case "strong":
    case "b":
      return `**${children}**`
    case "em":
    case "i":
      return `*${children}*`
    case "del":
    case "s":
      return `~~${children}~~`
    case "code":
      return `\`${children}\``
    case "a":
      return `[${children}](${node.getAttribute("href") ?? ""})`
    case "br":
      return "<br>"
    default:
      return children
  }
}

const COLOR_PATTERN = new RegExp(`^(${COLOR_HUES.join("|")})-[1-3]$`)
const ALIGNMENTS = ["left", "center", "right"]
// Même limite que les navigateurs pour colspan
const MAX_COLSPAN = 1000

function span(value, max) {
  return Math.min(Math.max(1, Math.floor(Number(value)) || 1), Math.max(1, max))
}

export function parseHtmlTable(source) {
  const doc = new DOMParser().parseFromString(source, "text/html")
  const trs = Array.from(doc.querySelectorAll("tr"))
  const rows = trs.map(() => [])
  const align = []

  trs.forEach((tr, r) => {
    let c = 0
    for (const td of tr.querySelectorAll("th, td")) {
      while (rows[r][c] !== undefined) c++
      // Valeurs du HTML importé : uniquement ce que le modèle sait représenter
      const cell = {
        text: inlineHtmlToMarkdown(td).replace(/\s*\n\s*/g, " ").trim(),
        color: COLOR_PATTERN.test(td.getAttribute("data-color")) ? td.getAttribute("data-color") : null,
        colspan: span(td.getAttribute("colspan"), MAX_COLSPAN),
        rowspan: span(td.getAttribute("rowspan"), trs.length - r),
      }
      if (align[c] === undefined) align[c] = ALIGNMENTS.includes(td.style.textAlign) ? td.style.textAlign : null
      for (let dr = 0; dr < cell.rowspan && r + dr < rows.length; dr++) {
        for (let dc = 0; dc < cell.colspan; dc++) rows[r + dr][c + dc] = dr || dc ? null : cell
      }
      c += cell.colspan
    }
  })

  const cols = Math.max(...rows.map((row) => row.length))
  const widths = Array.from(doc.querySelectorAll("col"), (col) => {
    const width = parseFloat(col.style.width)
    return width > 0 && width <= 100 ? width : null
  })
  return {
    align: Array.from({ length: cols }, (_, i) => align[i] ?? null),
    widths: Array.from({ length: cols }, (_, i) => widths[i] ?? null),
    header: Boolean(trs[0]?.querySelector("th")),
    rows: rows.map((row) => Array.from({ length: cols }, (_, i) => (row[i] === undefined ? createCell() : row[i]))),
  }
}

// ---------------------------------------------------------------------------
// Serialisation : GFM si possible, sinon HTML (couleurs ou fusions)
// ---------------------------------------------------------------------------

export function needsHtml(table) {
  return !table.header || table.widths.some(Boolean) || table.rows.some((row) => row.some((cell) => cell === null || cell.color))
}

export function serializeTable(table) {
  return needsHtml(table) ? serializeHtml(table) : serializeGfm(table)
}

const ALIGN_DELIMITERS = { left: ":---", center: ":---:", right: "---:" }

function serializeGfm(table) {
  const line = (cells) => `| ${cells.join(" | ")} |`
  const rows = table.rows.map((row) => line(row.map((cell) => cell.text.replace(/\|/g, "\\|"))))
  const delimiter = line(table.align.map((a) => ALIGN_DELIMITERS[a] ?? "---"))
  return [rows[0], delimiter, ...rows.slice(1)].join("\n")
}

// Couleurs de repli : le fichier exporté reste coloré hors d'Etch
const COLOR_VALUES = {
  gray: ["#f3f4f6", "#d1d5db", "#9ca3af"],
  blue: ["#dbeafe", "#93c5fd", "#3b82f6"],
  cyan: ["#cffafe", "#67e8f9", "#06b6d4"],
  green: ["#dcfce7", "#86efac", "#22c55e"],
  yellow: ["#fef9c3", "#fde047", "#eab308"],
  red: ["#fee2e2", "#fca5a5", "#ef4444"],
  purple: ["#ede9fe", "#c4b5fd", "#8b5cf6"],
}

function cellStyle(cell, align) {
  const rules = []
  if (cell.color) {
    const [hue, level] = cell.color.split("-")
    const fallback = COLOR_VALUES[hue]?.[level - 1]
    if (fallback) rules.push(`background-color: var(--etch-${cell.color}, ${fallback}); color: var(--etch-cell-color, #1f2937)`)
  }
  if (align) rules.push(`text-align: ${align}`)
  return rules.length ? ` style="${rules.join("; ")}"` : ""
}

/** Markdown inline -> HTML ; l'apostrophe reste lisible dans le fichier. */
function inlineHtml(text) {
  return marked.parseInline(text).replace(/&#39;/g, "'")
}

function serializeHtml(table) {
  const out = ["<table>"]
  if (table.widths.some(Boolean)) {
    out.push(`<colgroup>${table.widths.map((w) => (w ? `<col style="width: ${w}%">` : "<col>")).join("")}</colgroup>`)
  }
  const bodyStart = table.header ? 1 : 0
  table.rows.forEach((row, r) => {
    if (r === 0 && table.header) out.push("<thead>")
    if (r === bodyStart) out.push("<tbody>")
    const tag = r === 0 && table.header ? "th" : "td"
    const cells = row
      .map((cell, c) => {
        if (!cell) return ""
        const attrs = [
          cell.colspan > 1 ? ` colspan="${cell.colspan}"` : "",
          cell.rowspan > 1 ? ` rowspan="${cell.rowspan}"` : "",
          cell.color ? ` data-color="${cell.color}"` : "",
          cellStyle(cell, table.align[c]),
        ].join("")
        return `<${tag}${attrs}>${inlineHtml(cell.text)}</${tag}>`
      })
      .join("")
    out.push(`<tr>${cells}</tr>`)
    if (r === 0 && table.header) out.push("</thead>")
  })
  if (table.rows.length > bodyStart) out.push("</tbody>")
  out.push("</table>")
  return out.join("\n")
}

// ---------------------------------------------------------------------------
// Opérations (retournent un nouveau tableau)
// ---------------------------------------------------------------------------

/** Cellule d'origine couvrant la position (r, c). */
export function anchorAt(table, r, c) {
  for (let ar = r; ar >= 0; ar--) {
    for (let ac = c; ac >= 0; ac--) {
      const cell = table.rows[ar][ac]
      if (cell && ar + cell.rowspan > r && ac + cell.colspan > c) return { r: ar, c: ac, cell }
    }
  }
  return null
}

function anchors(table) {
  const list = []
  table.rows.forEach((row, r) => row.forEach((cell, c) => cell && list.push({ r, c, cell })))
  return list
}

export function setCellColor(table, r, c, color) {
  const next = clone(table)
  const anchor = anchorAt(next, r, c)
  anchor.cell.color = color || null
  return next
}

export function setCellText(table, r, c, text) {
  const next = clone(table)
  anchorAt(next, r, c).cell.text = text
  return next
}

export function insertRowBelow(table, r) {
  const next = clone(table)
  const cols = next.align.length
  const row = Array.from({ length: cols }, () => createCell())
  for (const a of anchors(next)) {
    // Une fusion verticale qui traverse la nouvelle ligne s'agrandit
    if (a.r <= r && a.r + a.cell.rowspan - 1 > r) {
      a.cell.rowspan++
      for (let dc = 0; dc < a.cell.colspan; dc++) row[a.c + dc] = null
    }
  }
  next.rows.splice(r + 1, 0, row)
  return next
}

export function insertColumnRight(table, c) {
  const next = clone(table)
  const added = next.rows.map(() => createCell())
  for (const a of anchors(next)) {
    if (a.c <= c && a.c + a.cell.colspan - 1 > c) {
      a.cell.colspan++
      for (let dr = 0; dr < a.cell.rowspan; dr++) added[a.r + dr] = null
    }
  }
  next.rows.forEach((row, r) => row.splice(c + 1, 0, added[r]))
  next.align.splice(c + 1, 0, null)
  // La nouvelle colonne prend la moitié de sa voisine
  const half = next.widths[c] ? round(next.widths[c] / 2) : null
  if (half) next.widths[c] = half
  next.widths.splice(c + 1, 0, half)
  return next
}

export function removeRow(table, r) {
  if (table.rows.length <= 1) return table
  const next = clone(table)
  for (const a of anchors(next)) {
    const end = a.r + a.cell.rowspan - 1
    if (a.r === r && a.cell.rowspan > 1) {
      // La cellule fusionnée descend d'une ligne
      a.cell.rowspan--
      next.rows[r + 1][a.c] = a.cell
    } else if (a.r < r && end >= r) {
      a.cell.rowspan--
    }
  }
  next.rows.splice(r, 1)
  return next
}

export function removeColumn(table, c) {
  if (table.align.length <= 1) return table
  const next = clone(table)
  for (const a of anchors(next)) {
    const end = a.c + a.cell.colspan - 1
    if (a.c === c && a.cell.colspan > 1) {
      a.cell.colspan--
      next.rows[a.r][c + 1] = a.cell
    } else if (a.c < c && end >= c) {
      a.cell.colspan--
    }
  }
  next.rows.forEach((row) => row.splice(c, 1))
  next.align.splice(c, 1)
  // La largeur libérée revient à la colonne voisine
  const [removed] = next.widths.splice(c, 1)
  const neighbour = Math.min(c, next.widths.length - 1)
  if (removed && next.widths[neighbour]) next.widths[neighbour] = round(next.widths[neighbour] + removed)
  return next
}

function joinText(a, b) {
  return [a, b].filter(Boolean).join(" ")
}

export function canMergeRight(table, r, c) {
  const a = anchorAt(table, r, c)
  const nc = a.c + a.cell.colspan
  const b = nc < table.align.length ? table.rows[a.r][nc] : null
  return Boolean(b && b.rowspan === a.cell.rowspan)
}

export function canMergeDown(table, r, c) {
  const a = anchorAt(table, r, c)
  const nr = a.r + a.cell.rowspan
  // L'en-tête ne fusionne pas avec le corps
  const b = nr < table.rows.length && (a.r > 0 || !table.header) ? table.rows[nr][a.c] : null
  return Boolean(b && b.colspan === a.cell.colspan)
}

export function mergeRight(table, r, c) {
  if (!canMergeRight(table, r, c)) return table
  const next = clone(table)
  const a = anchorAt(next, r, c)
  const nc = a.c + a.cell.colspan
  const b = next.rows[a.r][nc]
  a.cell.text = joinText(a.cell.text, b.text)
  for (let dr = 0; dr < b.rowspan; dr++) next.rows[a.r + dr][nc] = null
  a.cell.colspan += b.colspan
  return next
}

export function mergeDown(table, r, c) {
  if (!canMergeDown(table, r, c)) return table
  const next = clone(table)
  const a = anchorAt(next, r, c)
  const nr = a.r + a.cell.rowspan
  const b = next.rows[nr][a.c]
  a.cell.text = joinText(a.cell.text, b.text)
  for (let dc = 0; dc < b.colspan; dc++) next.rows[nr][a.c + dc] = null
  a.cell.rowspan += b.rowspan
  return next
}

export function canSplit(table, r, c) {
  const { cell } = anchorAt(table, r, c)
  return cell.colspan > 1 || cell.rowspan > 1
}

export function splitCell(table, r, c) {
  const next = clone(table)
  const a = anchorAt(next, r, c)
  for (let dr = 0; dr < a.cell.rowspan; dr++) {
    for (let dc = 0; dc < a.cell.colspan; dc++) {
      if (dr || dc) next.rows[a.r + dr][a.c + dc] = createCell()
    }
  }
  a.cell.colspan = 1
  a.cell.rowspan = 1
  return next
}

function round(value) {
  return Math.round(value * 10) / 10
}

/** Fixe les largeurs de colonnes (en %), ou les retire avec `null`. */
export function setColumnWidths(table, widths) {
  const next = clone(table)
  next.widths = widths ? widths.map((w) => (w ? round(w) : null)) : next.widths.map(() => null)
  return next
}

/** Aligne une colonne ; le même alignement une seconde fois revient au défaut. */
export function setColumnAlign(table, c, align) {
  const next = clone(table)
  next.align[c] = table.align[c] === align ? null : align
  return next
}

/** Active ou retire la ligne d'en-tête. */
export function setHeader(table, header) {
  const next = clone(table)
  next.header = header
  // Une fusion verticale entre la 1re ligne et le corps est incompatible avec un en-tête
  if (header) {
    next.rows[0].forEach((cell, c) => {
      if (cell && cell.rowspan > 1) {
        for (let dr = 1; dr < cell.rowspan; dr++) next.rows[dr][c] = createCell()
        cell.rowspan = 1
      }
    })
  }
  return next
}
