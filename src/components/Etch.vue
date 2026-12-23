<script setup>
import { computed, reactive, ref } from "vue"
import EtchToolbar from "./EtchToolbar.vue"
import { useEtch } from "./useEtch.js"
import { resolveMessages } from "../messages.js"
import { downloadMarkdown } from "../helpers/markdown-file.helper.js"

const model = defineModel({ type: String, default: "" })
// Markdown brut, sans rendu (v-model:source facultatif)
const source = defineModel("source", { type: Boolean, default: false })
const props = defineProps({
  readonly: {
    type: Boolean,
    default: false,
  },
  toolbar: {
    type: Boolean,
    default: true,
  },
  // Nom du fichier exporté
  filename: {
    type: String,
    default: "document",
  },
  placeholder: {
    type: String,
    default: undefined,
  },
  // (file: File) => Promise<string> : URL de l'image envoyée
  uploadImage: {
    type: Function,
    default: null,
  },
  locale: {
    type: String,
    default: "fr",
  },
  messages: {
    type: Object,
    default: () => ({}),
  },
  // Tags proposés à l'autocomplétion, en plus de ceux du document
  tags: {
    type: Array,
    default: () => [],
  },
  // Ouvre liens, tags et notes d'un simple clic, au lieu de Ctrl + clic
  clickOpensLinks: {
    type: Boolean,
    default: false,
  },
  // @tag-click="(tag) => ..." : Ctrl + clic sur un tag (clic en lecture seule)
  onTagClick: {
    type: Function,
    default: null,
  },
})

const root = ref(null)
const texts = computed(() => resolveMessages(props.locale, props.messages))
const etch = useEtch(root, { model, source, props })
const api = reactive(etch)

defineExpose(etch)
</script>

<template>
  <div class="etch" :class="{ 'etch--source': source, 'etch--readonly': readonly }">
    <EtchToolbar
      v-if="toolbar && !readonly"
      v-model:source="source"
      :etch="api"
      :texts="texts.toolbar"
      :colors="texts.colors"
      :image="Boolean(uploadImage)"
      @import="model = $event"
      @export="downloadMarkdown(model, filename)"
      @images="etch.upload"
    />
    <div ref="root" class="etch__editor" />
  </div>
</template>
