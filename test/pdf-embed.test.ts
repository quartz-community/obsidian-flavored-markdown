import { describe, it, expect, vi } from "vitest";
import { unified } from "unified";
import { VFile } from "vfile";
import { toHast } from "mdast-util-to-hast";
import { toHtml } from "hast-util-to-html";
import type { Root } from "mdast";

vi.mock("../src/scripts/callout.inline", () => ({ default: "" }));
vi.mock("../src/scripts/checkbox.inline", () => ({ default: "" }));
vi.mock("../src/scripts/mermaid.inline", () => ({ default: "" }));
vi.mock("../src/styles/mermaid.inline.scss", () => ({ default: "" }));
vi.mock("../src/scripts/pele.inline", () => ({ default: "" }));
vi.mock("../src/styles/pele.inline.scss", () => ({ default: "" }));

import { ObsidianFlavoredMarkdown } from "../src/transformer";

async function render(markdown: string, allSlugs: string[], slug = "note") {
  const plugin = ObsidianFlavoredMarkdown();
  const ctx = { allSlugs, cfg: { plugins: { transformers: [] } } } as never;
  const processor = unified().use(plugin.markdownPlugins!(ctx));
  const file = new VFile({ value: markdown, path: "note.md" });
  file.data = { slug } as never;
  const tree = (await processor.run(processor.parse(file), file)) as Root;
  return toHtml(toHast(tree, { allowDangerousHtml: true })!, { allowDangerousHtml: true });
}

const SLUGS = ["note", "attachments/sample.pdf"];

describe("PDF embeds", () => {
  it("opens the first page and fits the width by default", async () => {
    expect(await render("![[sample.pdf]]", SLUGS)).toBe(
      '<p><iframe src="sample.pdf#page=1&#x26;view=FitH&#x26;pagemode=none" class="pdf"></iframe></p>',
    );
  });

  it("opens the page named by the embed anchor", async () => {
    expect(await render("![[sample.pdf#3]]", SLUGS)).toContain(
      'src="sample.pdf#page=3&#x26;view=FitH&#x26;pagemode=none"',
    );
    expect(await render("![[sample.pdf#page=4]]", SLUGS)).toContain(
      'src="sample.pdf#page=4&#x26;view=FitH&#x26;pagemode=none"',
    );
  });

  it("turns a query-string alias into iframe styles", async () => {
    expect(await render("![[sample.pdf|height=100vh]]", SLUGS)).toContain(
      'style="height:100vh"',
    );
    expect(await render("![[sample.pdf#2|?height=80vh&width=100%]]", SLUGS)).toContain(
      'src="sample.pdf#page=2&#x26;view=FitH&#x26;pagemode=none"',
    );
    expect(await render("![[sample.pdf#2|?height=80vh&width=100%]]", SLUGS)).toContain(
      'style="height:80vh;width:100%"',
    );
  });
});
