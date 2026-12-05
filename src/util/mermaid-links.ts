import type { Element, Root } from "hast";
import { slugHeading } from "@quartz-community/utils";
import { detectType, register, render } from "pele/core";
import flowchart from "pele/diagrams/flowchart";
import { SKIP, visit } from "unist-util-visit";
import { readDiagramSource } from "./mermaid-source";

register(flowchart);

function flowchartLinks(source: string): Element[] {
  // Let Pele interpret classes, node shapes and entity escapes exactly as it does in the browser.
  if (detectType(source) !== "flowchart") return [];
  let diagram;
  try {
    diagram = render(source);
  } catch {
    // The browser renderer reports syntax errors when it displays the diagram.
    return [];
  }

  const explicitLinks = new Set(
    diagram.links.filter((link) => !link.internal).map((link) => link.id),
  );
  return diagram.links.flatMap(({ id, href, internal }) => {
    const [path = "", heading = ""] = href.split("#", 2).map((part) => part.trim());
    const anchor = heading.startsWith("^") ? heading : slugHeading(heading);
    const target = anchor ? `${path}#${anchor}` : path;
    // Obsidian classes name notes. Explicit URLs belong in a Mermaid click directive.
    if (
      !internal ||
      explicitLinks.has(id) ||
      !target ||
      URL.canParse(target) ||
      /^[\\/]{2}/.test(target.replace(/[\t\r\n]/g, ""))
    ) {
      return [];
    }
    return [
      {
        type: "element",
        tagName: "a",
        properties: { href: target, dataMermaidNode: id },
        children: [],
      },
    ];
  });
}

export function addMermaidLinks(tree: Root): void {
  visit(tree, "element", (node, _index, parent) => {
    const clipboard = node.properties.dataClipboard ?? node.properties["data-clipboard"];
    if (
      !parent ||
      (node.tagName !== "div" && node.tagName !== "code") ||
      !Array.isArray(node.properties.className) ||
      !node.properties.className.includes("mermaid") ||
      typeof clipboard !== "string" ||
      !clipboard.includes("internal-link")
    ) {
      return;
    }

    const links = flowchartLinks(readDiagramSource(clipboard, ""));
    if (links.length === 0) return;
    // Quartz resolves these links and records them as outgoing links in its LinkProcessing
    // transformer. Keep them outside the SVG container so they survive renderer redraws.
    parent.children.push({
      type: "element",
      tagName: "span",
      properties: { hidden: true, dataMermaidLinks: true },
      children: links,
    });
    return SKIP;
  });
}
