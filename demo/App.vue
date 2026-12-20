<script setup>
import { ref, watch, watchEffect } from "vue"
import { Etch } from "../src/index.js"
import { sample } from "./content.js"

const locale = ref("en")
const content = ref(sample.en)
const readonly = ref(false)
const dark = ref(window.matchMedia("(prefers-color-scheme: dark)").matches)
const clickOpensLinks = ref(false)
const showOutput = ref(false)
const lastTag = ref("")

// Thème sombre : classe etch-dark sur html, suivie aussi par le menu des tableaux
watchEffect(() => document.documentElement.classList.toggle("etch-dark", dark.value))

// Changer de langue recharge l'exemple dans cette langue
watch(locale, (value) => (content.value = sample[value]))

// Démo sans serveur : l'image reste locale au navigateur
const uploadImage = async (file) => URL.createObjectURL(file)
</script>

<template>
  <header class="demo-header">
    <h1>Etch</h1>
    <p>Obsidian-like live preview Markdown editor for Vue 3, built on CodeMirror 6.</p>
    <nav>
      <a href="https://github.com/up2dev/etch">GitHub</a>
      <a href="https://www.npmjs.com/package/@up2dev/etch">npm</a>
      <a href="https://github.com/up2dev/etch/blob/main/GUIDE.md">User guide</a>
    </nav>
  </header>

  <main class="demo-main">
    <div class="demo-options">
      <label>
        Language
        <select v-model="locale">
          <option value="en">English</option>
          <option value="fr">Français</option>
        </select>
      </label>
      <label><input v-model="dark" type="checkbox" /> Dark theme</label>
      <label><input v-model="readonly" type="checkbox" /> Read-only</label>
      <label><input v-model="clickOpensLinks" type="checkbox" /> Click opens links</label>
      <label><input v-model="showOutput" type="checkbox" /> Show saved Markdown</label>
      <span v-if="lastTag" class="demo-tag">Tag clicked: #{{ lastTag }}</span>
    </div>

    <Etch
      v-model="content"
      :locale="locale"
      :readonly="readonly"
      :click-opens-links="clickOpensLinks"
      :upload-image="uploadImage"
      :tags="['feedback', 'project/etch', 'meeting']"
      filename="etch-demo"
      @tag-click="(tag) => (lastTag = tag)"
    />

    <pre v-if="showOutput" class="demo-output">{{ content }}</pre>
  </main>

  <footer class="demo-footer">
    <code>npm install @up2dev/etch</code>
    <span>MIT license</span>
  </footer>
</template>
