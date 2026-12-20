import { Facet } from "@codemirror/state"

const SAFE_PROTOCOLS = ["http:", "https:", "mailto:", "tel:"]

/** Adresse autorisée à l'ouverture (protocoles sûrs ou chemin relatif), sinon null. */
export function safeHref(href) {
  if (!href) return null
  try {
    const url = new URL(href, window.location.href)
    return SAFE_PROTOCOLS.includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

/** Ouvre le lien dans un nouvel onglet. */
export function openLink(href) {
  const url = safeHref(href)
  if (url) window.open(url, "_blank", "noopener,noreferrer")
  return Boolean(url)
}

/** Liens, tags et notes ouverts d'un simple clic (option clickOpensLinks ou lecture seule). */
export const directOpen = Facet.define({ combine: (values) => values.some(Boolean) })

/** Le simple clic suffit-il dans cet état ? */
export function opensOnClick(state) {
  return state.readOnly || state.facet(directOpen)
}

/** Clic d'ouverture : Ctrl (Cmd sur Mac), ou simple clic si opensOnClick. */
export function isOpenClick(event, state) {
  return event.button === 0 && (opensOnClick(state) || event.ctrlKey || event.metaKey)
}
