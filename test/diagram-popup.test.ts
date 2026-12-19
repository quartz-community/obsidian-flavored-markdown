import { describe, expect, it } from "vitest";
import { removeDiagramPopup } from "../src/scripts/diagram-popup";

function fakeEl(className: string, id = "") {
  const el = {
    id,
    classList: { contains: (c: string) => className.split(" ").includes(c) },
    removed: false,
    remove: () => {
      el.removed = true;
    },
  };
  return el;
}

describe("removeDiagramPopup", () => {
  it("removes a preview diagram's expand button and (id-prefixed) popup, not the diagram", () => {
    const button = fakeEl("expand-button");
    const diagram = fakeEl("mermaid");
    const popup = fakeEl("", "popover-internal-mermaid-container");
    const codeBlock = { parentElement: { children: [button, diagram, popup] } };

    removeDiagramPopup(codeBlock as unknown as HTMLElement);

    expect(button.removed).toBe(true);
    expect(popup.removed).toBe(true);
    expect(diagram.removed).toBe(false);
  });

  it("does nothing without a parent", () => {
    expect(() =>
      removeDiagramPopup({ parentElement: null } as unknown as HTMLElement),
    ).not.toThrow();
  });
});
