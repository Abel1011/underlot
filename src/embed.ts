/** `embed=1` adds a class to <html> that hides the header and back links of the viewer and the report. */
export function isEmbedded(): boolean {
  return new URLSearchParams(location.search).get('embed') === '1';
}

export function applyEmbed() {
  document.documentElement.classList.toggle('embed', isEmbedded());
}
