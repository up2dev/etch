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

/** Clic d'ouverture : Ctrl (Cmd sur Mac), ou simple clic en lecture seule. */
export function isOpenClick(event, readOnly) {
  return event.button === 0 && (readOnly || event.ctrlKey || event.metaKey)
}
