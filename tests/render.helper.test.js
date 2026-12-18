import { describe, expect, it, vi } from "vitest"
import { renderMarkdown, downloadMarkdown, readMarkdownFile } from "../src/index.js"

describe("renderMarkdown", () => {
  it("rend le Markdown GFM", () => {
    const html = renderMarkdown("# T\n\n**g** ~~b~~\n\n- [x] fait\n\n| a |\n| --- |\n| 1 |")
    expect(html).toContain("<h1>T</h1>")
    expect(html).toContain("<strong>g</strong> <del>b</del>")
    expect(html).toContain('<input checked="" disabled="" type="checkbox">')
    expect(html).toContain("<td>1</td>")
  })

  it("conserve les couleurs, retire le code dangereux", () => {
    const html = renderMarkdown(
      '<table><tr><td data-color="blue-2" onclick="x()">1</td></tr></table>\n\n<script>alert(1)</script>\n\n[l](javascript:alert(1))',
    )
    expect(html).toContain('<td data-color="blue-2">1</td>')
    expect(html).not.toMatch(/script|onclick|javascript:/)
  })
})

describe("fichiers .md", () => {
  it("lit un fichier", async () => {
    expect(await readMarkdownFile(new File(["# a"], "a.md"))).toBe("# a")
  })

  it("télécharge avec l'extension .md", async () => {
    URL.createObjectURL = vi.fn(() => "blob:x")
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    downloadMarkdown("# a", "notes")
    expect(click.mock.contexts[0].download).toBe("notes.md")
    await vi.waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:x"))
    click.mockRestore()
  })
})
