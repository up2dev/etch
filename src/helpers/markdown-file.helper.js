/** Télécharge le contenu en fichier .md. */
export function downloadMarkdown(content, filename = "document.md") {
  const url = URL.createObjectURL(new Blob([content], { type: "text/markdown" }))
  const link = document.createElement("a")
  link.href = url
  link.download = filename.endsWith(".md") ? filename : `${filename}.md`
  link.click()
  // Libérée après le démarrage du téléchargement
  setTimeout(() => URL.revokeObjectURL(url))
}

/** Lit un fichier .md et retourne son contenu. */
export function readMarkdownFile(file) {
  return file.text()
}
