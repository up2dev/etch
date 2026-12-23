export const sample = {
  en: `# Meeting notes

Click anywhere in this text: the **Markdown syntax** comes back where the cursor is, and hides again when you leave. Text can be *italic*, **bold**, ~~struck through~~, ==highlighted== or ==🟢in color==, or contain \`code\`.

## Decisions

- [x] Ship the editor as a Vue 3 package
- [ ] Write the user guide
- [ ] Gather feedback #feedback

> Etch keeps your content as plain Markdown: what you see is rendered, what you save is text.

## Planning

<table>
<colgroup><col style="width: 30%"><col style="width: 40%"><col style="width: 30%"></colgroup>
<thead>
<tr><th>Task</th><th>Owner</th><th>Status</th></tr>
</thead>
<tbody>
<tr><td>Editor</td><td>Front-end team</td><td data-color="green-1" style="background-color: var(--etch-green-1, #dcfce7)">Done</td></tr>
<tr><td>Guide</td><td>Docs team</td><td data-color="yellow-1" style="background-color: var(--etch-yellow-1, #fef9c3)">In progress</td></tr>
<tr><td>Feedback</td><td colspan="2" data-color="blue-1" style="background-color: var(--etch-blue-1, #dbeafe)">Everyone, before the next release</td></tr>
</tbody>
</table>

Right-click a cell (or use the "···" button) to color, insert, merge or split. Drag a column border in the first row to resize.

## Code

\`\`\`js
import { Etch } from "@up2dev/etch"
import "@up2dev/etch/style.scss"
\`\`\`

Tags like #project/etch are suggested as you type after \`#\`. Footnotes work too[^1]. Ctrl + click opens [links](https://github.com/up2dev/etch).

[^1]: Ctrl + click on the footnote mark jumps here, and back.
`,
  fr: `# Compte rendu de réunion

Cliquez n'importe où dans ce texte : la **syntaxe Markdown** réapparaît là où se trouve le curseur, et se masque quand vous en sortez. Le texte peut être en *italique*, en **gras**, ~~barré~~, ==surligné== ou ==🟢en couleur==, ou contenir du \`code\`.

## Décisions

- [x] Publier l'éditeur en package Vue 3
- [ ] Rédiger le guide d'utilisation
- [ ] Recueillir les retours #retours

> Etch conserve le contenu en Markdown : ce que vous voyez est rendu, ce que vous enregistrez est du texte.

## Planning

<table>
<colgroup><col style="width: 30%"><col style="width: 40%"><col style="width: 30%"></colgroup>
<thead>
<tr><th>Tâche</th><th>Responsable</th><th>État</th></tr>
</thead>
<tbody>
<tr><td>Éditeur</td><td>Équipe front</td><td data-color="green-1" style="background-color: var(--etch-green-1, #dcfce7)">Terminé</td></tr>
<tr><td>Guide</td><td>Équipe doc</td><td data-color="yellow-1" style="background-color: var(--etch-yellow-1, #fef9c3)">En cours</td></tr>
<tr><td>Retours</td><td colspan="2" data-color="blue-1" style="background-color: var(--etch-blue-1, #dbeafe)">Tout le monde, avant la prochaine version</td></tr>
</tbody>
</table>

Clic droit sur une cellule (ou bouton « ··· ») pour colorer, insérer, fusionner ou scinder. Faites glisser une bordure de la première ligne pour redimensionner.

## Code

\`\`\`js
import { Etch } from "@up2dev/etch"
import "@up2dev/etch/style.scss"
\`\`\`

Les tags comme #projet/etch sont proposés à la saisie après \`#\`. Les notes de bas de page aussi[^1]. Ctrl + clic ouvre les [liens](https://github.com/up2dev/etch).

[^1]: Ctrl + clic sur l'appel de note mène ici, et retour.
`,
}
