// @vitest-environment node
import { describe, expect, it } from "vitest"
import { compile, compileString } from "sass"
import { fileURLToPath } from "node:url"

const path = fileURLToPath(new URL("../src/styles/etch.scss", import.meta.url))

describe("styles", () => {
  it("compile sans avertissement et génère les 21 couleurs", () => {
    const warnings = []
    const { css } = compile(path, { logger: { warn: (message) => warnings.push(message) } })
    expect(warnings).toEqual([])
    expect(css.match(/\.etch \[data-color=/g)).toHaveLength(21)
    expect(css).toContain("--etch-cyan-2: #67e8f9")
    expect(css).toContain("caret-color: var(--etch-caret, currentColor)")
  })

  it("accepte une palette surchargée", () => {
    const { css } = compileString(`@use "etch" with ($colors: ("brand": (#111111, #222222, #333333)));`, {
      loadPaths: [fileURLToPath(new URL("../src/styles", import.meta.url))],
    })
    expect(css).toContain("--etch-brand-3: #333333")
    expect(css).not.toContain("--etch-blue-")
  })

  it("déclare les couleurs de surlignage, surchargeables", () => {
    const loadPaths = [fileURLToPath(new URL("../src/styles", import.meta.url))]
    expect(compileString(`@use "etch";`, { loadPaths }).css).toContain("--etch-highlight-orange:")
    const { css } = compileString(`@use "etch" with ($highlight-colors: ("yellow": #ff0));`, { loadPaths })
    expect(css).toContain("--etch-highlight-yellow: #ff0")
    expect(css).not.toContain("--etch-highlight-red")
  })

  it("retire la puce des tâches dans l'affichage hors éditeur", () => {
    const { css } = compile(path)
    expect(css).toMatch(/\.etch-content li:has\(> input\[type=["]?checkbox["]?\]\)\s*\{\s*list-style: none/)
    expect(css).toMatch(/\.etch-content ul:has\(> li > input\[type=["]?checkbox["]?\]\)\s*\{\s*padding-left: 0/)
  })

  it("fournit un thème sombre, déduit d'une palette surchargée", () => {
    const { css } = compile(path)
    expect(css).toContain(".etch-dark .etch")
    expect(css).toContain("--etch-blue-1: #1e3a8a")
    const custom = compileString(`@use "etch" with ($colors: ("brand": (#ffffff, #888888, #000000)));`, {
      loadPaths: [fileURLToPath(new URL("../src/styles", import.meta.url))],
    }).css
    expect(custom.match(/--etch-brand-1: [^;]+/g)).toHaveLength(2)
  })
})
