import { describe, it, expect, vi } from "vitest";
import type { Root, Paragraph, Parent, Image, Html } from "mdast";
import type { Node } from "unist";

vi.mock("../src/scripts/callout.inline", () => ({ default: "" }));
vi.mock("../src/scripts/fold.inline", () => ({ default: "" }));
vi.mock("../src/scripts/checkbox.inline", () => ({ default: "" }));
vi.mock("../src/scripts/mermaid.inline", () => ({ default: "" }));
vi.mock("../src/styles/mermaid.inline.scss", () => ({ default: "" }));
vi.mock("../src/scripts/pele.inline", () => ({ default: "" }));
vi.mock("../src/styles/pele.inline.scss", () => ({ default: "" }));

import { ObsidianFlavoredMarkdown } from "../src/transformer";

type WikilinkNode = Node & {
  type: "wikilink";
  path?: string;
  heading?: string;
  alias?: string;
  embedded?: boolean;
};

function makeTree(wikilinkProps: Partial<WikilinkNode>): Root {
  return {
    type: "root",
    children: [
      {
        type: "paragraph",
        children: [
          {
            type: "wikilink",
            path: wikilinkProps.path ?? "image.png",
            heading: wikilinkProps.heading,
            alias: wikilinkProps.alias,
            embedded: wikilinkProps.embedded ?? true,
          } as unknown as never,
        ],
      } as Paragraph,
    ],
  };
}

function transformTree(tree: Root): Node {
  const plugin = ObsidianFlavoredMarkdown();
  const ctx = { allSlugs: [] } as never;
  const plugins = plugin.markdownPlugins!(ctx);

  // Plugin at index 1 is the wikilink/embed transformer (index 0 is remarkObsidian)
  const wikilinkTransformer = plugins[1];
  const extractedPlugin =
    typeof wikilinkTransformer === "function"
      ? wikilinkTransformer
      : Array.isArray(wikilinkTransformer)
        ? (wikilinkTransformer[0] as (...args: unknown[]) => unknown)
        : null;

  if (!extractedPlugin) throw new Error("Could not extract wikilink transformer");

  const transformFn = (
    extractedPlugin as (...args: unknown[]) => (tree: Root, file: unknown) => void
  ).call(null as never);

  const file = { data: { slug: "test/page" as never, frontmatter: {} } };
  transformFn(tree, file);

  return (tree.children[0] as Paragraph).children[0] as unknown as Node;
}

// As in Obsidian, which embeds an SVG as an <img> like any other image: no opaque backdrop on a
// dark page (an <object> got one when its colour scheme differed from the SVG's), and an SVG that
// adapts to dark mode itself still does.
describe("SVG embed handling", () => {
  it("renders SVG embeds as image nodes, in Obsidian's image-embed span", () => {
    const tree = makeTree({ path: "diagram.svg", embedded: true });
    const result = transformTree(tree) as Parent;

    expect(result.data?.hName).toBe("span");
    const image = result.children[0] as Image;
    expect(image.type).toBe("image");
    expect(image.url).toContain("diagram.svg");
  });

  it("does not render SVG embeds as <object> tags", () => {
    const tree = makeTree({ path: "diagram.svg", embedded: true });
    const result = transformTree(tree) as Parent;

    expect((result as unknown as Html).value).toBeUndefined();
    expect(result.children[0]!.type).toBe("image");
  });

  it("applies width and height from the alias", () => {
    const tree = makeTree({ path: "diagram.svg", embedded: true, alias: "400x300" });
    const image = (transformTree(tree) as Parent).children[0] as Image;

    expect(image.data?.hProperties).toMatchObject({ width: "400", height: "300" });
  });

  it("has no size attributes without a size, as in Obsidian", () => {
    const tree = makeTree({ path: "diagram.svg", embedded: true });
    const image = (transformTree(tree) as Parent).children[0] as Image;

    expect(image.data?.hProperties).not.toHaveProperty("width");
    expect(image.data?.hProperties).not.toHaveProperty("height");
  });

  it("uses the alias as alt text, else the path as written", () => {
    const named = makeTree({ path: "diagram.svg", embedded: true, alias: "My diagram" });
    expect(((transformTree(named) as Parent).children[0] as Image).data?.hProperties).toMatchObject(
      { alt: "My diagram" },
    );
    const plain = makeTree({ path: "diagram.svg", embedded: true });
    expect(((transformTree(plain) as Parent).children[0] as Image).data?.hProperties).toMatchObject(
      { alt: "diagram.svg" },
    );
  });

  it("handles uppercase .SVG extension", () => {
    const tree = makeTree({ path: "diagram.SVG", embedded: true });
    const result = transformTree(tree) as Parent;

    expect(result.children[0]!.type).toBe("image");
  });
});

describe("raster image embed handling", () => {
  it.each([".jxl", ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp", ".avif"])(
    "renders %s embeds as image nodes, in Obsidian's image-embed span",
    (ext) => {
      const tree = makeTree({ path: `photo${ext}`, embedded: true });
      const result = transformTree(tree) as Parent;

      expect(result.data?.hName).toBe("span");
      expect(result.children[0]!.type).toBe("image");
    },
  );

  it("does not render raster images as <object> tags", () => {
    const tree = makeTree({ path: "photo.png", embedded: true });
    const result = (transformTree(tree) as Parent).children[0] as Image;

    expect(result.type).toBe("image");
    expect((result as unknown as Html).value).toBeUndefined();
  });
});
