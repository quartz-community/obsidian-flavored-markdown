import { removeDiagramPopup, setupDiagramPopup } from "./diagram-popup";
import { onPopover } from "./popover";

const cssVars = [
  "--secondary",
  "--tertiary",
  "--gray",
  "--light",
  "--lightgray",
  "--highlight",
  "--dark",
  "--darkgray",
  "--codeFont",
] as const;

let colorCanvas: CanvasRenderingContext2D | null | undefined;

/**
 * Mermaid's colour parser only understands plain colour literals, so theme variables such as
 * `hsl(calc(...))`, `var(--other)` or `oklch(...)` would make it throw. Let the browser resolve the
 * variable to a concrete colour, falling back to the raw value.
 */
function resolveColor(name: string, raw: string): string {
  if (!raw.trim() || !CSS.supports("color", raw.trim())) return raw;

  const probe = document.createElement("span");
  probe.style.display = "none";
  probe.style.color = `var(${name})`;
  document.body.appendChild(probe);
  const computed = window.getComputedStyle(probe).color;
  probe.remove();

  if (/^(rgba?\(|#)/.test(computed)) return computed;

  // Other colour spaces (e.g. oklch) serialize as-is; rasterize to get sRGB values.
  if (colorCanvas === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    colorCanvas = canvas.getContext("2d", { willReadFrequently: true });
  }
  if (!colorCanvas || !computed) return computed || raw;
  colorCanvas.clearRect(0, 0, 1, 1);
  colorCanvas.fillStyle = computed;
  colorCanvas.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = colorCanvas.getImageData(0, 0, 1, 1).data;
  return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${(a! / 255).toFixed(3)})`;
}

let mermaidImport = undefined;
async function loadMermaid() {
  if (window.quartzOffline) {
    // A site opened from disk (Quartz's offline builds) can't import modules: Mermaid's classic
    // build, which Quartz bundles from this URL for offline sites and serves locally.
    mermaidImport ||= {
      default: await new Promise((resolve, reject) => {
        if (window.mermaid) return resolve(window.mermaid);
        const script = document.createElement("script");
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/mermaid/11.4.0/mermaid.min.js";
        script.onload = () => resolve(window.mermaid);
        script.onerror = () => reject(new Error(`Could not load ${script.src}`));
        document.head.appendChild(script);
      }),
    };
  }
  mermaidImport ||= await import(
    // @ts-expect-error -- remote ESM import
    "https://cdnjs.cloudflare.com/ajax/libs/mermaid/11.4.0/mermaid.esm.min.mjs"
  );
  return mermaidImport.default;
}

/**
 * Render diagrams, and render them again when the theme changes. `inPreview`: a popover
 * preview's, which stays in the page across navigations (so nothing is cleaned up on the next
 * one) and has no full-screen popup.
 */
async function renderDiagrams(nodes: HTMLElement[], inPreview: boolean) {
  const mermaid = await loadMermaid();

  const textMapping: WeakMap<HTMLElement, string> = new WeakMap();
  for (const node of nodes) {
    textMapping.set(node, node.innerText);
  }

  async function renderMermaid() {
    // de-init any other diagrams
    for (const node of nodes) {
      node.removeAttribute("data-processed");
      const oldText = textMapping.get(node);
      if (oldText) {
        node.innerHTML = oldText;
      }
    }

    const computedStyleMap = cssVars.reduce(
      (acc, key) => {
        const raw = window.getComputedStyle(document.documentElement).getPropertyValue(key);
        acc[key] = key === "--codeFont" ? raw : resolveColor(key, raw);
        return acc;
      },
      {} as Record<(typeof cssVars)[number], string>,
    );

    const darkMode = document.documentElement.getAttribute("saved-theme") === "dark";
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "loose",
      theme: darkMode ? "dark" : "base",
      themeVariables: {
        fontFamily: computedStyleMap["--codeFont"],
        primaryColor: computedStyleMap["--light"],
        primaryTextColor: computedStyleMap["--darkgray"],
        primaryBorderColor: computedStyleMap["--tertiary"],
        lineColor: computedStyleMap["--darkgray"],
        secondaryColor: computedStyleMap["--secondary"],
        tertiaryColor: computedStyleMap["--tertiary"],
        clusterBkg: computedStyleMap["--light"],
        edgeLabelBackground: computedStyleMap["--highlight"],
      },
    });

    await mermaid.run({ nodes });
  }

  await renderMermaid();
  document.addEventListener("themechange", renderMermaid);
  if (inPreview) return;
  window.addCleanup(() => document.removeEventListener("themechange", renderMermaid));

  for (const codeBlock of nodes) setupDiagramPopup(codeBlock);
}

async function renderMermaidDiagrams() {
  // `.center` is rendered by the Quartz page frame; fall back to the whole document so
  // custom frames/page types without it still get their diagrams rendered.
  const root: Element | Document = document.querySelector(".center") ?? document;
  const nodes = [...root.querySelectorAll<HTMLElement>("code.mermaid")].filter(
    // a popover preview's diagrams are rendered once, when it is added (below)
    (node) => !node.closest("body > .popover"),
  );
  if (nodes.length === 0) return;
  await renderDiagrams(nodes, false);
}

/** A popover preview's diagrams; Mermaid is downloaded only if it has any. */
async function renderPreviewDiagrams(preview: HTMLElement) {
  const nodes = [...preview.querySelectorAll<HTMLElement>("code.mermaid")];
  if (nodes.length === 0) return;
  // the full-screen popup is the page's, not a hover preview's
  for (const node of nodes) removeDiagramPopup(node);
  await renderDiagrams(nodes, true);
}

document.addEventListener("nav", renderMermaidDiagrams);
document.addEventListener("render", renderMermaidDiagrams);
onPopover((preview) => void renderPreviewDiagrams(preview));
