import { getFullSlug } from "../util/path";
import { onPopover, previewSlug } from "./popover";

const checkboxId = (slug: string, index: number) => `${slug}-checkbox-${index}`;

const setupCheckboxes = () => {
  const slug = getFullSlug(window);
  // Only the page's own checkboxes: previews of other pages (hover previews, which stay in the
  // page across navigations, and search's preview) are not this page and would shift the indices.
  const checkboxes = [
    ...document.querySelectorAll<HTMLInputElement>("input.checkbox-toggle"),
  ].filter((el) => !el.closest(".popover"));
  checkboxes.forEach((el, index) => {
    const elId = checkboxId(slug, index);

    const switchState = (e: Event) => {
      const newCheckboxState = (e.target as HTMLInputElement)?.checked ? "true" : "false";
      localStorage.setItem(elId, newCheckboxState);
    };

    el.addEventListener("change", switchState);
    window.addCleanup(() => el.removeEventListener("change", switchState));
    if (localStorage.getItem(elId) === "true") {
      el.checked = true;
    }
  });
};

const keepState = (e: Event) => e.preventDefault();

/**
 * A preview shows the previewed page's saved checkbox state, read-only: it is a copy that is not
 * refreshed while it stays in the page, and its indices may not match the full page's (only its
 * `.popover-hint` parts are shown), so toggling it would save to the wrong place.
 */
const setupPreviewCheckboxes = (preview: HTMLElement) => {
  const slug = previewSlug(preview.id, document.body.dataset.basepath);
  preview.querySelectorAll<HTMLInputElement>("input.checkbox-toggle").forEach((el, index) => {
    if (slug !== null && localStorage.getItem(checkboxId(slug, index)) === "true") {
      el.checked = true;
    }
    // no cleanup: the preview outlives the next navigation
    el.addEventListener("click", keepState);
  });
};

document.addEventListener("nav", setupCheckboxes);
document.addEventListener("render", setupCheckboxes);
onPopover(setupPreviewCheckboxes);
