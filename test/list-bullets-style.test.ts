import fs from "node:fs";
import { describe, it, expect, vi } from "vitest";

vi.mock("../src/scripts/callout.inline", () => ({ default: "" }));
vi.mock("../src/scripts/fold.inline", () => ({ default: "" }));
vi.mock("../src/styles/fold.inline.scss", () => ({ default: "" }));
vi.mock("../src/styles/lists.inline.scss", () => ({ default: "/* lists style */" }));
vi.mock("../src/scripts/checkbox.inline", () => ({ default: "" }));
vi.mock("../src/scripts/mermaid.inline", () => ({ default: "" }));
vi.mock("../src/styles/mermaid.inline.scss", () => ({ default: "" }));
vi.mock("../src/scripts/pele.inline", () => ({ default: "" }));
vi.mock("../src/styles/pele.inline.scss", () => ({ default: "" }));

import { ObsidianFlavoredMarkdown } from "../src/transformer";

// rehype-obsidian writes an empty span.list-bullet first in every item, before the <p> of a loose
// item; unfloated, Firefox put the list marker alone on a line above the paragraph.
describe("list bullet styles", () => {
  it("ship always (rehype-obsidian always writes the markup), inline, in Quartz's base layer", () => {
    for (const opts of [{}, { foldLists: true, parseTags: false }]) {
      const r = ObsidianFlavoredMarkdown(opts).externalResources!({} as never) as {
        css: { content: string; inline?: boolean }[];
      };
      const styles = r.css.filter((s) => s.content.includes("/* lists style */"));
      expect(styles).toHaveLength(1);
      expect(styles[0]!.inline).toBe(true);
      expect(styles[0]!.content).toMatch(/^@layer quartz-base \{/);
    }
  });

  it("float the bullet span, as Obsidian does", () => {
    const scss = fs.readFileSync(
      new URL("../src/styles/lists.inline.scss", import.meta.url),
      "utf8",
    );
    expect(scss).toMatch(
      /ul\.has-list-bullet > li > \.list-bullet \{\s*float: left;\s*float: inline-start;\s*\}/,
    );
  });
});
