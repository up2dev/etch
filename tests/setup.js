// jsdom ne calcule pas la mise en page : CodeMirror a besoin de ces méthodes
if (typeof window !== "undefined") {
  const emptyRect = { x: 0, y: 0, top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0, toJSON: () => ({}) }

  Range.prototype.getBoundingClientRect = () => emptyRect
  Range.prototype.getClientRects = () => Object.assign([], { item: () => null })
  document.elementFromPoint = () => null
}
