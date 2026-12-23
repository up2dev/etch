<script setup>
import { onBeforeUnmount, ref, watch } from "vue"
import { icon } from "../icons.js"
import { HIGHLIGHT_COLORS } from "../extensions/highlight.js"

const emit = defineEmits(["import", "export", "images"])
const source = defineModel("source", { type: Boolean, default: false })
const props = defineProps({
  // API de l'éditeur (useEtch), refs déballées
  etch: {
    type: Object,
    required: true,
  },
  texts: {
    type: Object,
    required: true,
  },
  // Noms des couleurs (surlignage)
  colors: {
    type: Object,
    default: () => ({}),
  },
  // Bouton image affiché si l'upload est configuré
  image: {
    type: Boolean,
    default: false,
  },
})

const commands = [
  "heading",
  "bold",
  "italic",
  "strike",
  "code",
  "link",
  "quote",
  "bulletList",
  "orderedList",
  "taskList",
  "table",
]
const importInput = ref(null)
const imageInput = ref(null)

// Menu des couleurs de surlignage, fermé au clic en dehors
const palette = ref(false)
const paletteGroup = ref(null)

function highlight(name, color) {
  props.etch.run(name, color)
  palette.value = false
}

function closePalette(event) {
  if (!paletteGroup.value?.contains(event.target)) palette.value = false
}
watch(palette, (open) => document[open ? "addEventListener" : "removeEventListener"]("mousedown", closePalette))
onBeforeUnmount(() => document.removeEventListener("mousedown", closePalette))

async function onImport(event) {
  const [file] = event.target.files
  if (file) emit("import", await file.text())
  event.target.value = ""
}

function onImages(event) {
  emit("images", [...event.target.files])
  event.target.value = ""
}
</script>

<template>
  <div class="etch-toolbar" role="toolbar">
    <button
      v-for="name in commands"
      :key="name"
      type="button"
      class="etch-toolbar__button"
      :data-command="name"
      :title="texts[name]"
      :aria-label="texts[name]"
      :aria-pressed="Boolean(props.etch.active[name])"
      :disabled="source"
      v-html="icon(name)"
      @mousedown.prevent
      @click="props.etch.run(name)"
    />
    <span ref="paletteGroup" class="etch-toolbar__group">
      <button
        type="button"
        class="etch-toolbar__button"
        data-command="highlight"
        :title="texts.highlight"
        :aria-label="texts.highlight"
        :aria-expanded="palette"
        :aria-pressed="Boolean(props.etch.active.highlight)"
        :disabled="source"
        v-html="icon('highlight')"
        @mousedown.prevent
        @click="palette = !palette"
      />
      <span v-if="palette" class="etch-menu etch-toolbar__menu" @mousedown.prevent>
        <span class="etch-menu__palette">
          <button
            v-for="color in HIGHLIGHT_COLORS"
            :key="color"
            type="button"
            class="etch-menu__swatch"
            :data-highlight="color"
            :title="colors[color]"
            :aria-label="colors[color]"
            @click="highlight('highlight', color)"
          />
        </span>
        <button
          v-if="props.etch.active.highlight"
          type="button"
          class="etch-menu__item"
          @click="highlight('removeHighlight')"
        >
          {{ texts.removeHighlight }}
        </button>
      </span>
    </span>
    <button
      v-if="image"
      type="button"
      class="etch-toolbar__button"
      data-command="image"
      :title="texts.image"
      :aria-label="texts.image"
      :disabled="source"
      v-html="icon('image')"
      @mousedown.prevent
      @click="imageInput.click()"
    />

    <span class="etch-toolbar__separator" />
    <button
      type="button"
      class="etch-toolbar__button"
      data-command="undo"
      :title="texts.undo"
      :aria-label="texts.undo"
      :disabled="!props.etch.canUndo"
      v-html="icon('undo')"
      @mousedown.prevent
      @click="props.etch.undo()"
    />
    <button
      type="button"
      class="etch-toolbar__button"
      data-command="redo"
      :title="texts.redo"
      :aria-label="texts.redo"
      :disabled="!props.etch.canRedo"
      v-html="icon('redo')"
      @mousedown.prevent
      @click="props.etch.redo()"
    />

    <span class="etch-toolbar__separator" />
    <button
      type="button"
      class="etch-toolbar__button"
      data-command="source"
      :title="texts.source"
      :aria-label="texts.source"
      :aria-pressed="source"
      v-html="icon('source')"
      @click="source = !source"
    />
    <button
      type="button"
      class="etch-toolbar__button"
      data-command="import"
      :title="texts.import"
      :aria-label="texts.import"
      v-html="icon('import')"
      @click="importInput.click()"
    />
    <button
      type="button"
      class="etch-toolbar__button"
      data-command="export"
      :title="texts.export"
      :aria-label="texts.export"
      v-html="icon('export')"
      @click="emit('export')"
    />

    <input ref="importInput" type="file" accept=".md,.markdown,text/markdown" hidden @change="onImport" />
    <input ref="imageInput" type="file" accept="image/*" multiple hidden @change="onImages" />
  </div>
</template>
