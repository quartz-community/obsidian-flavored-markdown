import { onPopover } from "./popover";

function toggleCallout(title: HTMLElement) {
  const outerBlock = title.parentElement!;
  const collapsed = outerBlock.classList.toggle("is-collapsed");
  // Obsidian marks the fold indicator too (themes rotate it).
  outerBlock.querySelector(".callout-fold")?.classList.toggle("is-collapsed", collapsed);
  const content = outerBlock.getElementsByClassName("callout-content")[0] as HTMLElement;
  if (!content) return;
  content.style.gridTemplateRows = collapsed ? "0fr" : "1fr";
}

// One listener for every callout, also those the page didn't have when it loaded: the search
// preview shows clones of a page's nodes, and clones carry no listeners (search#14).
function onCalloutClick(event: MouseEvent) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const title = target.closest(".callout-title");
  if (!(title instanceof HTMLElement)) return;
  if (!title.parentElement?.classList.contains("is-collapsible")) return;
  toggleCallout(title);
}

function setupCallout(root: Document | Element = document) {
  const collapsible = root.getElementsByClassName(
    `callout is-collapsible`,
  ) as HTMLCollectionOf<HTMLElement>;
  for (const div of collapsible) {
    const content = div.getElementsByClassName("callout-content")[0] as HTMLElement;
    if (!content) continue;
    const collapsed = div.classList.contains("is-collapsed");
    content.style.gridTemplateRows = collapsed ? "0fr" : "1fr";
  }
}

document.addEventListener("click", onCalloutClick);
document.addEventListener("nav", () => setupCallout());
document.addEventListener("render", () => setupCallout());
// Previews: their callouts' state shows through CSS alone, but the fold animation needs the
// explicit rows the first toggle starts from.
onPopover(setupCallout);
