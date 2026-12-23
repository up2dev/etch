import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue"
import { Compartment, EditorState, Transaction } from "@codemirror/state"
import { EditorView, keymap, placeholder as placeholderExtension } from "@codemirror/view"
import { defaultKeymap, history, historyKeymap, redo as redoCommand, redoDepth, undo as undoCommand, undoDepth } from "@codemirror/commands"
import { syntaxHighlighting, syntaxTree } from "@codemirror/language"
import { markdown, markdownLanguage } from "@codemirror/lang-markdown"
import { languages } from "@codemirror/language-data"
import { classHighlighter } from "@lezer/highlight"
import { livePreview } from "../extensions/livePreview.js"
import { tables } from "../extensions/table.js"
import { tagCompletion, tagPreview } from "../extensions/tags.js"
import { Highlight } from "../extensions/highlight.js"
import { extractTags } from "../helpers/tag.helper.js"
import { activeFormats, commands, insertHardBreak, insertImage, toggleBold, toggleHighlight, toggleItalic } from "../helpers/commands.helper.js"
import { directOpen } from "../helpers/link.helper.js"
import { resolveMessages } from "../messages.js"

/**
 * Crée et pilote l'instance CodeMirror.
 * @param {import('vue').Ref<HTMLElement>} target
 * @param {Object} options
 * @param {import('vue').Ref<string>} options.model
 * @param {import('vue').Ref<boolean>} options.source - affichage du Markdown brut
 * @param {Object} options.props - props du composant (readonly, placeholder, uploadImage, locale, messages)
 */
export function useEtch(target, { model, source, props }) {
  const view = shallowRef(null)
  const canUndo = ref(false)
  const canRedo = ref(false)
  // Formats sous le curseur : { bold: true, heading: true... }
  const active = shallowRef({})

  const editable = new Compartment()
  const preview = new Compartment()
  const texts = () => resolveMessages(props.locale, props.messages)

  const editableExtensions = () => [
    EditorState.readOnly.of(props.readonly),
    EditorView.editable.of(!props.readonly),
    directOpen.of(props.clickOpensLinks),
  ]
  const previewExtensions = (raw) =>
    raw
      ? []
      : [
          livePreview(texts()),
          tables(texts()),
          tagPreview({ onClick: () => props.onTagClick, hint: texts().tagHint }),
        ]

  async function uploadFiles(files, pos) {
    const images = [...files].filter((file) => file.type.startsWith("image/"))
    if (!props.uploadImage || !images.length || view.value.state.readOnly) return false
    if (pos !== undefined) view.value.dispatch({ selection: { anchor: pos } })
    for (const file of images) {
      const url = await props.uploadImage(file)
      // L'éditeur a pu être démonté pendant l'envoi
      if (url && view.value) insertImage(view.value, url, file.name.replace(/\.[^.]+$/, ""))
    }
    return true
  }

  function createState(doc) {
    return EditorState.create({
      doc,
      extensions: [
        history(),
        keymap.of([
          { key: "Mod-b", run: toggleBold },
          { key: "Mod-i", run: toggleItalic },
          { key: "Mod-Shift-h", run: toggleHighlight },
          { key: "Shift-Enter", run: insertHardBreak },
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        markdown({ base: markdownLanguage, codeLanguages: languages, extensions: [Highlight] }),
        tagCompletion(() => props.tags ?? []),
        syntaxHighlighting(classHighlighter),
        EditorView.lineWrapping,
        placeholderExtension(props.placeholder ?? texts().placeholder),
        editable.of(editableExtensions()),
        preview.of(previewExtensions(source.value)),
        EditorView.domEventHandlers({
          paste: (event) => {
            // Du texte accompagné d'une image (copie depuis Excel, Word...) se colle comme texte
            const data = event.clipboardData
            if (!props.uploadImage || !data?.files.length || [...(data.types ?? [])].includes("text/plain")) return false
            event.preventDefault()
            uploadFiles(data.files)
            return true
          },
          drop: (event, v) => {
            if (!props.uploadImage || !event.dataTransfer?.files.length) return false
            event.preventDefault()
            uploadFiles(event.dataTransfer.files, v.posAtCoords({ x: event.clientX, y: event.clientY }) ?? undefined)
            return true
          },
        }),
        EditorView.updateListener.of((update) => {
          canUndo.value = undoDepth(update.state) > 0
          canRedo.value = redoDepth(update.state) > 0
          if (update.docChanged) model.value = update.state.doc.toString()
          if (update.docChanged || update.selectionSet || syntaxTree(update.startState) !== syntaxTree(update.state)) {
            active.value = activeFormats(update.state)
          }
        }),
      ],
    })
  }

  onMounted(() => {
    view.value = new EditorView({ parent: target.value, state: createState(model.value ?? "") })
    active.value = activeFormats(view.value.state)
  })

  onBeforeUnmount(() => {
    view.value?.destroy()
    view.value = null
  })

  // Valeur modifiée de l'extérieur (import, reset de formulaire...)
  watch(model, (value) => {
    const current = view.value?.state.doc.toString()
    if (view.value && (value ?? "") !== current) {
      view.value.dispatch({
        changes: { from: 0, to: current.length, insert: value ?? "" },
        annotations: Transaction.addToHistory.of(false),
      })
    }
  })

  watch(
    () => [props.readonly, props.clickOpensLinks],
    () => view.value?.dispatch({ effects: editable.reconfigure(editableExtensions()) }),
  )

  watch(source, (value) => view.value?.dispatch({ effects: preview.reconfigure(previewExtensions(value)) }))

  /** Exécute une commande de la barre d'outils (bold, heading, table...). */
  function run(name, ...args) {
    if (!view.value || view.value.state.readOnly || !commands[name]) return false
    return commands[name](view.value, ...args)
  }

  return {
    view,
    canUndo,
    canRedo,
    active,
    run,
    undo: () => view.value && undoCommand(view.value),
    redo: () => view.value && redoCommand(view.value),
    focus: () => view.value?.focus(),
    upload: (files) => uploadFiles(files),
    // Tags du document, calculés à la demande (ex. à l'enregistrement)
    getTags: () => (view.value ? extractTags(view.value.state) : []),
  }
}
