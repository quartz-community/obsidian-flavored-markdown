/**
 * Popover previews (Quartz's hover previews of linked pages).
 *
 * Quartz 5.6+ dispatches `popover` on `document` once, when it adds a preview to the page:
 * `detail.element` is the `.popover` element appended to `<body>`, whose `.popover-inner` holds
 * the previewed page's content (its ids prefixed `popover-internal-`). `nav` and `render` run
 * before any preview exists, so content set up only on those is never set up in previews.
 * Older Quartz versions never dispatch it.
 *
 * A preview stays in the page after it is hidden and across SPA navigations (hovering the same
 * link again shows it again, without another `popover` event), so its content must not be torn
 * down by `window.addCleanup`, which runs on the next navigation.
 */
export function onPopover(
  setup: (preview: HTMLElement) => void,
  target: Pick<EventTarget, "addEventListener"> = document,
): void {
  target.addEventListener("popover", (event) => {
    const element = (event as CustomEvent<{ element?: unknown } | null>).detail?.element;
    if (element && typeof (element as Element).querySelectorAll === "function") {
      setup(element as HTMLElement);
    }
  });
}

/**
 * The slug of the page a preview shows, from its id (`popover-<link pathname>`) and the site's
 * base path (`<body data-basepath>`: "" at the root, else e.g. "/docs"), the way Quartz puts it in
 * `<body data-slug>`: `/docs/notes/a%20b` → `notes/a b`, `/docs/` → `index`,
 * `/docs/folder/` → `folder/index`. `null` if the id isn't a preview's.
 */
export function previewSlug(popoverId: string, basePath = ""): string | null {
  const prefix = "popover-";
  if (!popoverId.startsWith(prefix)) return null;
  let path = popoverId.slice(prefix.length);
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep it encoded
  }
  const base = basePath.replace(/\/+$/, "");
  if (base && (path === base || path.startsWith(`${base}/`))) path = path.slice(base.length);
  path = path.replace(/^\/+/, "").replace(/\.html$/, "");
  if (path === "" || path.endsWith("/")) path += "index";
  return path;
}
