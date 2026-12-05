export function readDiagramSource(clipboard: string | null, fallback: string): string {
  if (clipboard) {
    try {
      const source: unknown = JSON.parse(clipboard);
      if (typeof source === "string") return source;
    } catch {
      // Older or custom markup may only carry the source as text.
    }
  }
  return fallback;
}
