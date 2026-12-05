export function diagramNoteLinks(diagram: HTMLElement): Map<string, string> {
  const links = new Map<string, string>();
  const anchors = diagram.parentElement?.querySelectorAll<HTMLAnchorElement>(
    ":scope > [data-mermaid-links] > a[data-mermaid-node][href]",
  );
  for (const anchor of anchors ?? []) {
    links.set(anchor.dataset.mermaidNode!, anchor.getAttribute("href")!);
  }
  return links;
}
