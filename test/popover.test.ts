import { describe, expect, it, vi } from "vitest";
import { onPopover, previewSlug } from "../src/scripts/popover";

describe("previewSlug", () => {
  it("is the previewed page's slug, as in <body data-slug>", () => {
    expect(previewSlug("popover-/notes/target")).toBe("notes/target");
    expect(previewSlug("popover-/target.html")).toBe("target");
  });

  it("names folder and home pages' index", () => {
    expect(previewSlug("popover-/")).toBe("index");
    expect(previewSlug("popover-/folder/")).toBe("folder/index");
  });

  it("drops the site's base path", () => {
    expect(previewSlug("popover-/docs/notes/target", "/docs")).toBe("notes/target");
    expect(previewSlug("popover-/docs/", "/docs")).toBe("index");
    expect(previewSlug("popover-/docs", "/docs")).toBe("index");
    // only a whole path segment
    expect(previewSlug("popover-/docsite/a", "/docs")).toBe("docsite/a");
  });

  it("decodes the path (link pathnames are percent-encoded)", () => {
    expect(previewSlug("popover-/caf%C3%A9/a%20b")).toBe("café/a b");
    expect(previewSlug("popover-/100%")).toBe("100%");
  });

  it("is null for anything that isn't a preview", () => {
    expect(previewSlug("")).toBeNull();
    expect(previewSlug("search-preview")).toBeNull();
  });
});

describe("onPopover", () => {
  const dispatch = (target: EventTarget, detail: unknown) =>
    target.dispatchEvent(new CustomEvent("popover", { detail }));

  it("passes the added preview element to the setup", () => {
    const target = new EventTarget();
    const setup = vi.fn();
    onPopover(setup, target);
    const element = { querySelectorAll: () => [] };
    dispatch(target, { element });
    expect(setup).toHaveBeenCalledTimes(1);
    expect(setup).toHaveBeenCalledWith(element);
  });

  it("ignores events without an element", () => {
    const target = new EventTarget();
    const setup = vi.fn();
    onPopover(setup, target);
    dispatch(target, null);
    dispatch(target, {});
    dispatch(target, { element: "not an element" });
    target.dispatchEvent(new Event("popover"));
    expect(setup).not.toHaveBeenCalled();
  });
});
