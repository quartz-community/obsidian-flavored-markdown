import type { Mounted } from "pele/lazy";
import { setupDiagramPopup } from "./diagram-popup";
import { diagramNoteLinks } from "./diagram-links";
import { readDiagramSource } from "../util/mermaid-source";

type PeleLazy = typeof import("pele/lazy");

// Prepended by the transformer: where to load Pele from when this Quartz can't ship it.
declare const __OFM_PELE_FALLBACK__: string;

/**
 * Pele is loaded only on pages that have a Mermaid fence, with `import()`:
 *
 * - Quartz 5.1+ copies Pele's ESM build to static/plugins/obsidian-flavored-markdown/pele/
 *   (plugin assets) — self-hosted, and `pele/lazy` fetches only the chunks for the diagram
 *   types on the page;
 * - older Quartz versions can't ship files, so the same Pele version is loaded from jsDelivr
 *   (like the Mermaid.js renderer, which always loads from a CDN).
 */
let pele: Promise<PeleLazy> | undefined;
function loadPele(): Promise<PeleLazy> {
  pele ??= (async () => {
    const staticUrl = window.quartzStaticUrl;
    if (staticUrl) {
      const url = new URL("plugins/obsidian-flavored-markdown/pele/lazy.js", staticUrl).href;
      try {
        return (await import(/* @vite-ignore */ url)) as PeleLazy;
      } catch (err) {
        console.warn(`[obsidian-flavored-markdown] Could not load ${url}; using the CDN.`, err);
      }
    }
    return (await import(/* @vite-ignore */ __OFM_PELE_FALLBACK__)) as PeleLazy;
  })();
  pele.catch(() => {
    pele = undefined; // let the next navigation retry
  });
  return pele;
}

function updateDiagramLinks(node: HTMLElement): void {
  // An explicit Mermaid click link wraps the whole node. Let it own clicks on the label too.
  for (const anchor of node.querySelectorAll(".pele-node > a[href] > a.internal-link")) {
    anchor.replaceWith(...anchor.childNodes);
  }
  const links = diagramNoteLinks(node);
  if (!links.size) return;
  for (const anchor of node.querySelectorAll<SVGAElement>(
    ".pele-node[data-id] > a.internal-link",
  )) {
    const href = links.get(anchor.parentElement!.getAttribute("data-id")!);
    if (href === undefined) continue;
    anchor.setAttribute("href", href);
    anchor.setAttribute("data-href", href);
  }
}

// One mount per code block, stored *before* awaiting it: `nav` and `render` can both run while
// a mount is still pending, and must share it instead of mounting twice.
const mounts = new WeakMap<HTMLElement, Promise<Mounted | undefined>>();

function mountDiagram(node: HTMLElement, source: string): Promise<Mounted | undefined> {
  const existing = mounts.get(node);
  if (existing) {
    return existing.then((mounted) => {
      if (mounted && mounted.source !== source) mounted.update(source);
      return mounted;
    });
  }
  const pending = loadPele()
    .then(({ mountAsync }) =>
      mountAsync(node, source, { onRender: () => updateDiagramLinks(node) }),
    )
    .catch((err: unknown) => {
      console.error("[obsidian-flavored-markdown] Could not render a Mermaid diagram:", err);
      mounts.delete(node);
      return undefined;
    });
  mounts.set(node, pending);
  window.addCleanup(() => {
    mounts.delete(node);
    void pending.then((mounted) => mounted?.destroy());
  });
  return pending;
}

async function renderPeleDiagrams() {
  // `.center` is rendered by the Quartz page frame; fall back to the whole document so custom
  // frames/page types without it still get their diagrams rendered.
  const root: Element | Document = document.querySelector(".center") ?? document;
  // `div.mermaid`, as in Obsidian; `code.mermaid` from sites built before Pele's markup.
  const nodes = [...root.querySelectorAll<HTMLElement>("div.mermaid, code.mermaid")];
  if (nodes.length === 0) return; // no diagrams → Pele is never downloaded

  await Promise.all(
    nodes.map(async (node) => {
      const source = readDiagramSource(node.getAttribute("data-clipboard"), node.textContent ?? "");
      const mounted = await mountDiagram(node, source);
      if (mounted) setupDiagramPopup(node);
    }),
  );
}

document.addEventListener("nav", () => void renderPeleDiagrams());
document.addEventListener("render", () => void renderPeleDiagrams());
