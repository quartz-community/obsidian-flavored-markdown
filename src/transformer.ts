import type {
  Root,
  Html,
  BlockContent,
  PhrasingContent,
  DefinitionContent,
  Code,
  Parent,
  Literal,
  Image,
  ImageReference,
  Definition,
  Link,
} from "mdast";
import type { Node } from "unist";
import { find, html, svg, type Schema } from "property-information";
import type {
  Element as HastElement,
  ElementContent,
  Properties as HastProperties,
  Root as HastRoot,
} from "hast";
import type { PluggableList } from "unified";
import type {
  BuildCtx,
  QuartzTransformerPlugin,
  JSResource,
  CSSResource,
  StaticAsset,
} from "@quartz-community/types";
import path from "path";
import fs from "fs";
import { createRequire } from "module";
import remarkObsidian from "@quartz-community/remark-obsidian";
import rehypeObsidian from "@quartz-community/rehype-obsidian";
import rehypeRaw from "rehype-raw";
import { SKIP, visit } from "unist-util-visit";
import {
  pathToRoot,
  slugHeading,
  slugTag,
  slugifyFilePath,
  capitalize,
} from "@quartz-community/utils";
import type { FilePath, FullSlug } from "@quartz-community/utils";
// @ts-expect-error -- inline script import
import calloutScript from "./scripts/callout.inline";
// @ts-expect-error -- inline script import
import checkboxScript from "./scripts/checkbox.inline";
// @ts-expect-error -- inline script import
import mermaidScript from "./scripts/mermaid.inline";
import mermaidStyle from "./styles/mermaid.inline.scss";
// @ts-expect-error -- inline script import
import peleScript from "./scripts/pele.inline";
import peleStyle from "./styles/pele.inline.scss";
import tagsStyle from "./styles/tags.inline.scss";
import highlightsStyle from "./styles/highlights.inline.scss";
// @ts-expect-error -- inline script import
import foldScript from "./scripts/fold.inline";
import foldStyle from "./styles/fold.inline.scss";
import listsStyle from "./styles/lists.inline.scss";
import { toHast } from "mdast-util-to-hast";
import {
  hoistSurplusCellFootnotes,
  removeSurplusFootnoteReferences,
} from "./util/surplus-footnotes";
import { withoutMathSyntax } from "./util/math-syntax";
import { removeWikilinkMarkers, wikilinkData, WIKILINK_ATTRIBUTE } from "./util/wikilink-marker";

export type DiagramRenderer = "mermaid" | "pele";

/**
 * Whether an inline `#tag` has a page to link to. Tags are parsed before any page is emitted, so
 * this can't look the page up: a tag has a page when a page type named `TagPage` (the tag-page
 * plugin) is enabled, or when the content has a hand-written `tags/<tag>` or `tags/<tag>/index`
 * page. Without a build context (older Quartz, tests) every tag links, as before.
 */
export function tagPageChecker(
  ctx: Partial<Pick<BuildCtx, "cfg" | "allSlugs">> | undefined,
): (tag: string) => boolean {
  if (!ctx?.cfg) return () => true;
  const plugins = ctx.cfg.plugins as Partial<Record<string, Array<{ name?: string }>>> | undefined;
  const generated = [...(plugins?.pageTypes ?? []), ...(plugins?.emitters ?? [])].some(
    (plugin) => plugin?.name === "TagPage",
  );
  if (generated) return () => true;
  const slugs = new Set<string>(ctx.allSlugs ?? []);
  return (tag) => slugs.has(`tags/${tag}`) || slugs.has(`tags/${tag}/index`);
}

/**
 * Whether an embedded attachment (`![[file.pdf]]`) is in the content, by the path as written:
 * some file's path ends with it, as Obsidian finds `sample.pdf` in any folder. Without the
 * build's slugs (older Quartz, tests) every attachment is there, as before.
 */
export function attachmentChecker(
  ctx: Partial<Pick<BuildCtx, "allSlugs">> | undefined,
): (url: string) => boolean {
  const slugs = ctx?.allSlugs ?? [];
  if (!slugs.length) return () => true;
  const all = new Set<string>(slugs);
  return (url) => {
    const target = url.replace(/^\.\//, "");
    // Relative to the note (`../x.pdf`): not judged here.
    if (target.startsWith("../")) return true;
    if (all.has(target)) return true;
    const suffix = `/${target}`;
    for (const slug of all) if (slug.endsWith(suffix)) return true;
    return false;
  };
}

const pdfPageAnchorRegex = /^(?:#|page=)?(?<page>\d+)$/i;

/** Page number from `![[file.pdf#3]]`, `![[file.pdf#page=3]]`, or the default first page. */
function pdfPageFromAnchor(anchor: string | undefined): number {
  if (!anchor) return 1;
  const match = pdfPageAnchorRegex.exec(anchor.trim());
  const page = Number(match?.groups?.page);
  return page > 0 ? page : 1;
}

/**
 * Inline styles from a PDF embed alias written as a query string, e.g.
 * `![[file.pdf|height=100vh]]` or `![[file.pdf|?height=80vh&width=100%]]`.
 */
function pdfStyleFromAlias(alias: string | undefined): string | undefined {
  if (!alias) return;
  const query = alias.startsWith("?") ? alias.slice(1) : alias;
  if (!query.includes("=")) return;
  try {
    const style = Array.from(new URLSearchParams(query).entries())
      .filter(([key, value]) => key && value)
      .map(([key, value]) => `${key}:${value}`)
      .join(";");
    return style || undefined;
  } catch {
    return;
  }
}

function pdfEmbedProperties(
  url: string,
  anchor: string | undefined,
  alias: string | undefined,
): HastProperties {
  const page = pdfPageFromAnchor(anchor);
  const properties: HastProperties = {
    src: `${url}#page=${page}&view=FitH&pagemode=none`,
    className: ["pdf"],
  };
  const style = pdfStyleFromAlias(alias);
  if (style) properties.style = style;
  return properties;
}

/**
 * An mdast node that becomes the hast element `tagName` (remark-rehype applies `data.hName`,
 * `hProperties` and `hChildren`), properties under hast's names (`className`, `dataUrl`). Instead
 * of the element's HTML as an `html` node: a page without raw HTML needn't be re-parsed with
 * rehype-raw (see `rehypeRawIfNeeded`), which was a few percent of a build.
 */
function element(
  tagName: string,
  properties: HastProperties,
  children: ElementContent[] = [],
): Html {
  return {
    type: "ofmElement",
    data: { hName: tagName, hProperties: properties, hChildren: children },
  } as unknown as Html;
}

const hastText = (value: string): ElementContent => ({ type: "text", value });

/** Obsidian's embed of a missing attachment: `“sample.pdf” could not be found.` */
function missingAttachment(fp: string, alt: string): Html {
  return element(
    "span",
    {
      className: ["internal-embed", "is-loaded", "file-embed", "mod-empty-attachment"],
      src: fp,
      alt,
    },
    [hastText(`“${fp}” could not be found.`)],
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Pele's ESM build (lazy entry + one chunk per diagram type) and the matching CDN URL, resolved
 * from the installed `pele` dependency. The directory is shipped as a plugin asset (Quartz 5.1+);
 * the CDN URL is the fallback for older Quartz versions, which can't ship files.
 */
function peleDistribution(): { dir: string; cdn: string } {
  const pkgPath = createRequire(import.meta.url).resolve("pele/package.json");
  const version = (JSON.parse(fs.readFileSync(pkgPath, "utf8")) as { version: string }).version;
  return {
    dir: path.join(path.dirname(pkgPath), "dist", "esm"),
    cdn: `https://cdn.jsdelivr.net/npm/pele@${version}/dist/esm/lazy.js`,
  };
}

export interface ObsidianFlavoredMarkdownOptions {
  /**
   * How remark-obsidian parses Markdown. `legacy` (default) parses as Obsidian does (its
   * remark-parse 8 fork), so pages render as in the app; it replaces the Markdown parser, so
   * syntax extensions of other plugins are not consulted. `strict` parses CommonMark/GFM as
   * specified (micromark) plus Obsidian's syntax, and keeps other plugins' syntax extensions —
   * use it for TOML (`+++`) frontmatter or plugins that add Markdown syntax.
   */
  preset: "legacy" | "strict";
  /**
   * Obsidian's "Strict line breaks" setting: when `true`, a single line break inside a paragraph
   * is a space (CommonMark); when `false`, it is a `<br>`, as in Obsidian's default reading view.
   * Defaults to `false` under `preset: "legacy"` and `true` under `"strict"`.
   */
  strictLineBreaks?: boolean;
  comments: boolean;
  highlight: boolean;
  /**
   * Parse `$inline$` and `$$display$$` math, as Obsidian does. Off, dollar signs are text
   * (`cost of $2-$3`), for sites without math -- under either preset, also while the LaTeX
   * plugin is enabled (which then has no math to render).
   */
  math: boolean;
  wikilinks: boolean;
  callouts: boolean;
  mermaid: boolean;
  diagramRenderer: DiagramRenderer;
  parseTags: boolean;
  parseBlockReferences: boolean;
  enableInHtmlEmbed: boolean;
  enableYouTubeEmbed: boolean;
  enableTweetEmbed: boolean;
  enableVideoEmbed: boolean;
  enableCheckbox: boolean;
  enableObsidianUri: boolean;
  /**
   * Embed a note, canvas or base written as a Markdown image (`![](note.md)`, `![](note)`,
   * `![alt](board.canvas)`) as Obsidian does: the same transclusion as `![[note]]`, instead of a
   * broken image. Obsidian writes embeds this way when "Use [[Wikilinks]]" is off.
   */
  markdownEmbeds: boolean;
  /**
   * Wrap each of a note's top-level blocks in the div Obsidian's reading view puts it in
   * (`div.el-p > p`), which Obsidian themes space blocks with. No visible change without a theme.
   */
  blockWrappers: boolean;
  /**
   * Fold sections at their headings, as Obsidian's "Fold heading" setting does: an arrow before
   * each of the note's headings (shown on hover) hides everything up to the next heading of the
   * same or a higher level. Off by default.
   */
  foldHeadings: boolean;
  /**
   * Fold list items with a sublist, as Obsidian's "Fold indent" setting does: an arrow before the
   * item (shown on hover) hides its sublist. Off by default.
   */
  foldLists: boolean;
}

const defaultOptions: ObsidianFlavoredMarkdownOptions = {
  preset: "legacy",
  comments: true,
  highlight: true,
  math: true,
  wikilinks: true,
  callouts: true,
  mermaid: true,
  diagramRenderer: "pele",
  parseTags: true,
  parseBlockReferences: true,
  enableInHtmlEmbed: false,
  enableYouTubeEmbed: true,
  enableTweetEmbed: true,
  enableVideoEmbed: true,
  enableCheckbox: false,
  enableObsidianUri: true,
  markdownEmbeds: true,
  blockWrappers: true,
  foldHeadings: false,
  foldLists: false,
};

const calloutMapping = {
  note: "note",
  abstract: "abstract",
  summary: "abstract",
  tldr: "abstract",
  info: "info",
  todo: "todo",
  tip: "tip",
  hint: "tip",
  important: "tip",
  success: "success",
  check: "success",
  done: "success",
  question: "question",
  help: "question",
  faq: "question",
  warning: "warning",
  attention: "warning",
  caution: "warning",
  failure: "failure",
  missing: "failure",
  fail: "failure",
  danger: "danger",
  error: "danger",
  bug: "bug",
  example: "example",
  quote: "quote",
  cite: "quote",
} as const;

function canonicalizeCallout(calloutName: string): keyof typeof calloutMapping {
  const normalizedCallout = calloutName.toLowerCase() as keyof typeof calloutMapping;
  // if callout is not recognized, make it a custom one
  return calloutMapping[normalizedCallout] ?? calloutName;
}

export const externalLinkRegex = /^https?:\/\//i;

// !?                 -> optional embedding
// \[\[               -> open brace
// ([^\[\]\|\#]+)     -> one or more non-special characters ([,],|, or #) (name)
// (#[^\[\]\|\#]+)?   -> # then one or more non-special characters (heading link)
// (\\?\|[^\[\]\#]+)? -> optional escape \ then | then zero or more non-special characters (alias)
// Deprecated: retained for backwards compatibility only; parsing now uses remark-obsidian.
export const wikilinkRegex = new RegExp(
  /!?\[\[([^[\]#|\\]+)?(#+[^[\]#|\\]+)?(\\?\|[^[\]#]*)?\]\]/g,
);
/**
 * The parts of an HTML source that are not text, as `[start, end)` offsets: tags (with their
 * attributes), comments, and the contents of `<script>` and `<style>` elements.
 */
function htmlMarkupRanges(html: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const markup =
    /<!--[\s\S]*?(?:-->|$)|<(script|style)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)|<\/?[a-zA-Z!?][^>]*>?/gi;
  for (const match of html.matchAll(markup)) {
    ranges.push([match.index, match.index + match[0].length]);
  }
  return ranges;
}

// (?<=^| )             -> a lookbehind assertion, tag should start be separated by a space or be the start of the line
// #(...)               -> capturing group, tag itself must start with #
// (?:[-_\p{L}\d\p{Z}])+       -> non-capturing group, non-empty string of (Unicode-aware) alpha-numeric characters and symbols, hyphens and/or underscores
// (?:\/[-_\p{L}\d\p{Z}]+)*)   -> non-capturing group, matches an arbitrary number of tag strings separated by "/"
const videoExtensionRegex = new RegExp(/\.(mp4|webm|ogv|avi|mov|flv|wmv|mkv|mpg|mpeg|3gp|m4v)$/);
const wikilinkImageEmbedRegex = new RegExp(
  /^(?<alt>(?!^\d*x?\d*$).*?)?(\|?\s*?(?<width>\d+)(x(?<height>\d+))?)?$/,
);
// Obsidian's size suffix on Markdown images: `![alt|300](url)`, `![alt|100x145](url)`.
const markdownImageSizeRegex = /^(?<alt>.*?)\|\s*(?<width>\d+)(?:x(?<height>\d+))?\s*$/;

const imageExtensions = [".jxl", ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp", ".avif", ".svg"];

/**
 * Obsidian's image embed: the image in `<span class="internal-embed media-embed image-embed
 * is-loaded">`, which carries the link as written (`src`), the alt text and any size, so
 * Obsidian themes' image rules apply.
 */
function imageEmbed(image: Image, src: string): PhrasingContent {
  const { alt, width, height } = (image.data?.hProperties ?? {}) as Record<
    string,
    string | number | undefined
  >;
  const given = (v: string | number | undefined) => v !== undefined && v !== "auto";
  return {
    type: "emphasis",
    data: {
      hName: "span",
      hProperties: {
        className: ["internal-embed", "media-embed", "image-embed", "is-loaded"],
        src,
        alt: String(alt ?? image.alt ?? ""),
        ...(given(width) ? { width } : {}),
        ...(given(height) ? { height } : {}),
      },
    },
    children: [image],
  };
}

/** Escapes a value for a double-quoted HTML attribute. */
function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * The embed of a note, canvas or base (`![[note#heading]]`): a transclusion, which Quartz fills
 * in with the target's content when it renders the page.
 */
function transclusion(fp: string, anchor: string, alias: string | undefined): Html {
  // Keep the file extension for virtual page transclusions (e.g. ![[file.canvas]],
  // ![[file.base]]) so the links built-in can resolve the target unambiguously against
  // allSlugs. Only strip .md since Markdown files never have extensions in their slugs.
  const stripExt = path.extname(fp).toLowerCase() === ".md";
  const transcludeUrl = slugifyFilePath(fp as FilePath, stripExt);
  // Block references (^id) use exact key lookup — keep as-is. Heading anchors must be
  // slugified to match the ids that heading producers give headings (the shared slugHeading).
  const isBlockRef = anchor.startsWith("^");
  const block = anchor ? `#${isBlockRef ? anchor : slugHeading(anchor)}` : "";
  // Raw HTML, unlike the plugin's other markup: the embed is a <div>, usually alone in a
  // paragraph, and the re-parse that raw HTML gets (rehype-raw) closes the <p> before it, as
  // HTML parsing does; built as an element, the <div> would stay inside the <p>.
  return {
    type: "html",
    data: { hProperties: { transclude: true } },
    value: `<div class="transclude internal-embed markdown-embed inline-embed is-loaded" data-url="${escapeAttribute(transcludeUrl)}" data-block="${escapeAttribute(block)}" data-embed-alias="${escapeAttribute(alias ?? "")}"><a href="${escapeAttribute(
      transcludeUrl + block,
    )}" class="transclude-inner">Transclude of ${escapeHtml(transcludeUrl + block)}</a></div>`,
  };
}

/** `decodeURIComponent`, or the text as written when it is not valid percent-encoding. */
function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Extensions of the files a Markdown embed (`![](x)`) transcludes rather than shows. */
const transcludedExtensions = [".md", ".canvas", ".base"];

/**
 * Whether an extensionless link names a page, as Obsidian reads `![](note)` as `note.md`: relative
 * to the note, from the root (`/note`), or by name anywhere. Without the build's slugs (older
 * Quartz, tests) it does.
 */
export function pageChecker(
  ctx: Partial<Pick<BuildCtx, "allSlugs">> | undefined,
): (target: string, fromSlug: string) => boolean {
  const slugs = ctx?.allSlugs ?? [];
  if (!slugs.length) return () => true;
  const all = new Set<string>(slugs);
  const exists = (slug: string) => all.has(slug) || all.has(`${slug}/index`);
  return (target, fromSlug) => {
    const slug = slugifyFilePath(`${target}.md` as FilePath, true);
    if (target.startsWith("/")) return exists(slug);
    const relative = path.posix.normalize(path.posix.join(path.posix.dirname(fromSlug), slug));
    if (exists(relative) || exists(slug)) return true;
    const suffix = `/${slug}`;
    for (const s of all) if (s.endsWith(suffix) || s.endsWith(`${suffix}/index`)) return true;
    return false;
  };
}

/**
 * A `.base` embed names its file by vault path or by name, never relative to the note (that is
 * how the bases plugin finds it). A path with folders in it is resolved here, against the note's
 * folder (`../bases/x.base`) or the root (`/bases/x.base`), when that file exists.
 */
function baseEmbedPath(
  target: string,
  relativePath: string | undefined,
  allFiles: readonly string[] | undefined,
): string {
  if (!target.includes("/") || !allFiles?.length) return target;
  const resolved = target.startsWith("/")
    ? target.slice(1)
    : path.posix.normalize(path.posix.join(path.posix.dirname(relativePath ?? ""), target));
  return allFiles.includes(resolved) ? resolved : target;
}

type WikilinkNode = Node & {
  type: "wikilink";
  path?: string;
  heading?: string;
  alias?: string;
  embedded?: boolean;
};

type HighlightNode = Parent & {
  type: "highlight";
  data?: { hName?: string; hProperties?: Record<string, unknown> };
};

type TagNode = Literal & {
  type: "tag";
  value: string;
};

type CalloutNode = Parent & {
  type: "callout";
  /**
   * The type between `[!` and `]` up to a `|`, e.g. `note` (remark-obsidian 2.3+); before 2.3
   * everything between them, metadata included (`note|wide`).
   */
  calloutType: string;
  /** What follows the type's `|` (`wide` in `[!note|wide]`), remark-obsidian 2.3+. */
  calloutMetadata?: string | null;
  /** `null`: not foldable; `true`: folded (`-`); `false`: foldable, open (`+`). */
  collapsed: boolean | null;
};

/** Inline content as HTML, without the paragraph it would otherwise be wrapped in. */
const mdastInlineToHast = (children: PhrasingContent[]): ElementContent[] =>
  (toHast({ type: "paragraph", children }, { allowDangerousHtml: true }) as HastElement).children;

/** Give a remark-obsidian `callout` node Quartz's callout markup (title bar + content wrapper). */
export function renderCallout(node: CalloutNode): void {
  // 2.3+ gives the metadata on its own; split the type too, for a type that still holds it
  const [rawType = "", ...metadataParts] = node.calloutType.split("|");
  const typeString = rawType.trim();
  const calloutType = canonicalizeCallout(typeString.toLowerCase());
  const metadata = (node.calloutMetadata ?? metadataParts.join("|")).trim() || undefined;
  const collapse = node.collapsed !== null;

  const [first, ...rest] = node.children;
  const hasTitleNode = first?.type === ("calloutTitle" as string);
  const titleChildren = hasTitleNode ? ((first as Parent).children as PhrasingContent[]) : [];
  const body = (hasTitleNode ? rest : node.children) as (BlockContent | DefinitionContent)[];

  // No title at all shows the type, as Obsidian does; an explicitly empty one (`&#x20;`) stays
  // empty. The title's inline content goes straight into `.callout-title-inner`, without a <p>,
  // as in Obsidian: themes style that element, and a <p> brings paragraph margins with it.
  const title = mdastInlineToHast(
    titleChildren.length > 0
      ? titleChildren
      : [{ type: "text", value: capitalize(typeString).replace(/-/g, " ") }],
  );

  const div = (className: string[], children: ElementContent[] = []): HastElement => ({
    type: "element",
    tagName: "div",
    properties: { className },
    children,
  });
  const children: (BlockContent | DefinitionContent | Html)[] = [
    element("div", { className: ["callout-title"] }, [
      div(["callout-icon"]),
      div(["callout-title-inner"], title),
      ...(collapse
        ? [
            div(
              node.collapsed === true
                ? ["fold-callout-icon", "callout-fold", "is-collapsed"]
                : ["fold-callout-icon", "callout-fold"],
            ),
          ]
        : []),
    ]),
  ];
  // The body is wrapped in a `callout-content` div for the grid-based collapse animation.
  if (body.length > 0) {
    children.push({
      type: "blockquote",
      data: { hName: "div", hProperties: { className: ["callout-content"] } },
      children: body,
    });
  }
  node.children = children as Parent["children"];

  const classNames = ["callout", calloutType];
  if (collapse) classNames.push("is-collapsible");
  if (node.collapsed === true) classNames.push("is-collapsed");
  node.data = {
    ...node.data,
    // Obsidian renders callouts as <div class="callout">; so does Quartz, so Obsidian themes'
    // plain `blockquote` rules don't reach callouts.
    hName: "div",
    hProperties: {
      ...((node.data as { hProperties?: Record<string, unknown> } | undefined)?.hProperties ?? {}),
      className: classNames,
      "data-callout": calloutType,
      "data-callout-fold": collapse,
      "data-callout-metadata": metadata,
    },
  } as Parent["data"];
}

/**
 * Gives an element's property values the form a re-parse would (hast-util-raw goes through
 * HTML attributes): `false`, null, undefined, NaN and a falsy boolean attribute are dropped;
 * `true` on an attribute that isn't boolean becomes "" (`data-no-popover`, not "true").
 * Plugins before this one set such values; rehype-raw used to normalize them on every page.
 */
function normalizeProperties(properties: HastProperties, schema: Schema): void {
  for (const key of Object.keys(properties)) {
    const value = properties[key];
    const info = find(schema, key);
    if (
      value === false ||
      value === null ||
      value === undefined ||
      (typeof value === "number" && Number.isNaN(value)) ||
      (!value && info.boolean)
    ) {
      delete properties[key];
    } else if (value === true && !info.boolean && !info.overloadedBoolean) {
      properties[key] = "";
    }
  }
}

/**
 * One walk: normalizes every element's property values (see `normalizeProperties`) and tells
 * whether the tree holds raw HTML.
 */
function normalizeAndFindRaw(node: HastRoot | ElementContent, schema: Schema): boolean {
  if (node.type === "raw") return true;
  if (node.type !== "root" && node.type !== "element") return false;
  let inner = schema;
  if (node.type === "element") {
    if (node.tagName === "svg") inner = svg;
    normalizeProperties(node.properties, inner);
  }
  let raw = false;
  for (const child of node.children)
    if (normalizeAndFindRaw(child as ElementContent, inner)) raw = true;
  return raw;
}

/**
 * rehype-raw, on a page that holds raw HTML (written in the note, or by a plugin before this
 * one). It re-parses the whole page; this plugin's own markup is built as elements (`element`),
 * so most pages have none, and on those the property values only get the form the re-parse
 * would give them.
 */
function rehypeRawIfNeeded(this: unknown, options?: Parameters<typeof rehypeRaw>[0]) {
  const raw = rehypeRaw.call(this as never, options) as (tree: HastRoot, file: unknown) => unknown;
  return (tree: HastRoot, file: unknown) =>
    normalizeAndFindRaw(tree, html) ? raw(tree, file) : undefined;
}

export const ObsidianFlavoredMarkdown: QuartzTransformerPlugin<
  Partial<ObsidianFlavoredMarkdownOptions>
> = (userOpts) => {
  const opts = { ...defaultOptions, ...userOpts };
  // Shared with other plugins (@quartz-themes/core checks it: its theme CSS expects the wrappers).
  (globalThis as Record<string, unknown>).__quartzBlockWrappers = opts.blockWrappers;

  return {
    name: "ObsidianFlavoredMarkdown",
    markdownPlugins(ctx) {
      const plugins: PluggableList = [];
      const hasTagPage = tagPageChecker(ctx);
      const hasAttachment = attachmentChecker(ctx);
      const hasPage = pageChecker(ctx);

      plugins.push([
        remarkObsidian,
        {
          preset: opts.preset,
          wikilinks: opts.wikilinks,
          highlights: opts.highlight,
          comments: opts.comments,
          math: opts.math,
          tags: opts.parseTags,
          customTaskChars: opts.enableCheckbox,
          callouts: opts.callouts,
          // A soft line ending is a <br> unless strictLineBreaks (Obsidian's "Strict line breaks"
          // setting); by default off under `legacy`, as in Obsidian, and on under `strict`.
          positionedBreaks: !(opts.strictLineBreaks ?? opts.preset === "strict"),
        },
      ]);
      // Under `strict`, other plugins' math syntax (the LaTeX plugin's) must not parse either.
      if (!opts.math && opts.preset === "strict") plugins.push(withoutMathSyntax);

      plugins.push(() => {
        return (tree: Root, file) => {
          const base = pathToRoot(file.data.slug! as FullSlug);

          if (opts.markdownEmbeds) {
            // `![alt](note.md#heading)`: Obsidian embeds a note, canvas or base written as a
            // Markdown link just as it embeds `![[note#heading|alt]]`, and reads a link
            // without an extension (`![](note)`) as a note.
            // Reference-style embeds (`![alt][ref]` with `[ref]: note.md`) resolve through
            // their definition, as in Obsidian.
            const definitions = new Map<string, string>();
            visit(tree, "definition", (node: Definition) => {
              const id = node.identifier.toLowerCase();
              if (!definitions.has(id)) definitions.set(id, node.url);
            });
            visit(tree, (node, index, parent) => {
              if (!parent || index === undefined) return;
              let url: string;
              let altText: string | null | undefined;
              if (node.type === "image") {
                url = (node as Image).url ?? "";
                altText = (node as Image).alt;
              } else if (node.type === "imageReference") {
                const ref = node as ImageReference;
                const definition = definitions.get(ref.identifier.toLowerCase());
                if (definition === undefined) return;
                url = definition;
                altText = ref.alt;
              } else return;
              if (url === "" || url.startsWith("#")) return;
              if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) return;
              const hash = url.indexOf("#");
              const location = hash === -1 ? url : url.slice(0, hash);
              // A query (`note.md?x=1`) names no file: Obsidian forbids `?` in file names.
              const query = location.indexOf("?");
              const target = safeDecode(query === -1 ? location : location.slice(0, query));
              const anchor = hash === -1 ? "" : safeDecode(url.slice(hash + 1)).trim();
              if (target === "" || target.endsWith("/")) return;
              const ext = path.extname(target).toLowerCase();
              if (
                ext === ""
                  ? !hasPage(target, file.data.slug ?? "")
                  : !transcludedExtensions.includes(ext)
              )
                return;
              const fp =
                ext === ".base"
                  ? baseEmbedPath(target, file.data.relativePath, ctx?.allFiles)
                  : target.replace(/^\//, "");
              const alias = altText?.trim() || undefined;
              parent.children.splice(index, 1, transclusion(fp, anchor, alias) as never);
              return SKIP;
            });
          }

          if (opts.wikilinks) {
            visit(
              tree,
              (node) => node.type === "wikilink",
              (node, index: number | undefined, parent: Parent | undefined) => {
                if (parent == null || index == null) return;
                const wikilinkNode = node as WikilinkNode;

                const fp = wikilinkNode.path?.trim() ?? "";
                const anchor = wikilinkNode.heading?.trim() ?? "";
                const aliasRaw = wikilinkNode.alias?.trim() ?? "";
                const alias = aliasRaw.length > 0 ? aliasRaw : undefined;

                let replacement: BlockContent | PhrasingContent | Html;

                if (wikilinkNode.embedded) {
                  const ext: string = path.extname(fp).toLowerCase();
                  const url = slugifyFilePath(fp as FilePath);
                  const attachment = [
                    ".jxl",
                    ".png",
                    ".jpg",
                    ".jpeg",
                    ".gif",
                    ".bmp",
                    ".webp",
                    ".avif",
                    ".svg",
                    ".mp4",
                    ".webm",
                    ".ogv",
                    ".avi",
                    ".mov",
                    ".flv",
                    ".wmv",
                    ".mkv",
                    ".mpg",
                    ".mpeg",
                    ".3gp",
                    ".m4v",
                    ".mp3",
                    ".wav",
                    ".m4a",
                    ".ogg",
                    ".oga",
                    ".aac",
                    ".flac",
                    ".pdf",
                  ].includes(ext);
                  if (attachment && !hasAttachment(url)) {
                    const alias_ = wikilinkImageEmbedRegex.exec(alias ?? "")?.groups?.alt;
                    replacement = missingAttachment(fp, alias_ || fp);
                  } else if (imageExtensions.includes(ext)) {
                    const match = wikilinkImageEmbedRegex.exec(alias ?? "");
                    // As in Obsidian: the alias, or the path as written when the alias is empty or
                    // only a size (`![[pic.png]]` and `![[pic.png|100]]` → alt "pic.png"), which
                    // also names a missing file (“missing%20file.png”, not percent-decoded)
                    const alt = match?.groups?.alt || fp;
                    // No size attributes unless one is given, as in Obsidian: themes'
                    // `img:not([width])` rules must still match
                    const width = match?.groups?.width;
                    const height = match?.groups?.height;
                    const imageNode: Image = {
                      type: "image",
                      url,
                      alt: "",
                      data: {
                        hProperties: {
                          ...(width ? { width } : {}),
                          ...(height ? { height } : {}),
                          alt,
                        },
                      },
                    };
                    replacement = imageEmbed(imageNode, fp);
                  } else if (
                    [
                      ".mp4",
                      ".webm",
                      ".ogv",
                      ".avi",
                      ".mov",
                      ".flv",
                      ".wmv",
                      ".mkv",
                      ".mpg",
                      ".mpeg",
                      ".3gp",
                      ".m4v",
                    ].includes(ext)
                  ) {
                    replacement = element("video", { src: url, controls: true });
                  } else if (
                    [".mp3", ".wav", ".m4a", ".ogg", ".oga", ".aac", ".flac"].includes(ext)
                  ) {
                    replacement = element("audio", { src: url, controls: true });
                  } else if ([".pdf"].includes(ext)) {
                    replacement = element("iframe", pdfEmbedProperties(url, anchor, alias));
                  } else {
                    replacement = transclusion(fp, anchor, alias);
                  }
                } else if (fp.match(externalLinkRegex)) {
                  const linkNode: Link = {
                    type: "link",
                    url: fp,
                    children: [{ type: "text", value: alias ?? fp }],
                    data: wikilinkData(),
                  };
                  replacement = linkNode;
                } else {
                  // Heading anchors must be slugified to match the ids that
                  // heading producers give headings (the shared slugHeading).
                  // Block references (^id) use exact key lookup — keep as-is.
                  const isBlockRef = anchor.startsWith("^");
                  const anchorPart = anchor ? `#${isBlockRef ? anchor : slugHeading(anchor)}` : "";
                  const linkNode: Link = {
                    type: "link",
                    url: fp + anchorPart,
                    children: [
                      {
                        type: "text",
                        value: alias ?? (fp && anchor ? `${fp} > ${anchor}` : fp || anchor),
                      },
                    ],
                    data: wikilinkData(),
                  };
                  replacement = linkNode;
                }

                parent.children[index] = replacement;
                return SKIP;
              },
            );
          }

          if (opts.highlight) {
            visit(
              tree,
              (node) => node.type === "highlight",
              (node) => {
                // Keep the node and its children (formatting, links, tags) and render it as
                // <mark>, as Obsidian does. rehype-obsidian then colours a highlight that starts
                // with a colour emoji (`==🔴 text==` → <mark data-highlight="red">).
                const highlightNode = node as HighlightNode;
                highlightNode.data = {
                  ...highlightNode.data,
                  hName: "mark",
                  hProperties: { className: ["text-highlight"] },
                };
              },
            );
          }

          if (opts.parseTags) {
            visit(
              tree,
              (node) => node.type === "tag",
              (node, index: number | undefined, parent: Parent | undefined) => {
                if (parent == null || index == null) return;
                const tagNode = node as TagNode;
                if (/^[/\d]+$/.test(tagNode.value ?? "")) {
                  parent.children[index] = {
                    type: "text",
                    value: `#${tagNode.value ?? ""}`,
                  };
                  return SKIP;
                }

                const tag = slugTag(tagNode.value);
                if (file.data.frontmatter) {
                  const frontmatter = file.data.frontmatter as { tags?: string[] };
                  const noteTags = frontmatter.tags ?? [];
                  frontmatter.tags = [...new Set([...noteTags, tag])];
                }

                if (!hasTagPage(tag)) {
                  // No page for this tag (tag-page disabled): a tag without a link.
                  parent.children[index] = {
                    type: "text",
                    value: tag,
                    data: { hName: "span", hProperties: { className: ["tag-link", "tag"] } },
                  };
                  return SKIP;
                }

                const tagLink: Link = {
                  type: "link",
                  url: base + `/tags/${tag}`,
                  data: {
                    hProperties: {
                      // `tag` is Obsidian's class, so Obsidian themes style tags.
                      className: ["tag-link", "tag"],
                    },
                  },
                  children: [{ type: "text", value: tag }],
                };
                parent.children[index] = tagLink;
                return SKIP;
              },
            );
          }

          if (opts.enableInHtmlEmbed) {
            visit(tree, "html", (node: Html) => {
              if (opts.wikilinks) {
                node.value = node.value.replace(
                  wikilinkRegex,
                  (fullMatch, rawFp?: string, rawHeading?: string, rawAlias?: string) => {
                    const fp = rawFp?.trim() ?? "";
                    const anchor = rawHeading?.trim().replace(/^#+/, "") ?? "";
                    const isEmbed = fullMatch.startsWith("!");
                    let alias = rawAlias?.replace(/^\\\||\|/, "").trim() ?? "";
                    if (alias.length === 0)
                      alias = fp && anchor ? `${fp} > ${anchor}` : fp || anchor;

                    if (isEmbed) {
                      return fullMatch;
                    }

                    const isBlockRef = anchor.startsWith("^");
                    const anchorPart = anchor
                      ? `#${isBlockRef ? anchor : slugHeading(anchor)}`
                      : "";
                    if (fp.match(externalLinkRegex)) {
                      return `<a href="${fp}" ${WIKILINK_ATTRIBUTE}>${alias}</a>`;
                    }
                    return `<a href="${fp}${anchorPart}" ${WIKILINK_ATTRIBUTE}>${alias}</a>`;
                  },
                );
              }

              if (opts.highlight) {
                node.value = node.value.replace(
                  /==((?!=).+?)==/g,
                  `<mark class="text-highlight">$1</mark>`,
                );
              }

              if (opts.parseTags) {
                // in the text only: not in tags (`style="color: #f00"`), comments, scripts or styles
                const markup = htmlMarkupRanges(node.value);
                node.value = node.value.replace(
                  /(?<=^|\s)#((?:[-_\p{L}\d])+(?:\/[-_\p{L}\d]+)*)/gu,
                  (match: string, tag: string, offset: number) => {
                    if (markup.some(([start, end]) => offset >= start && offset < end))
                      return match;
                    if (/^[\d/]+$/.test(tag)) return `#${tag}`;
                    const slug = slugTag(tag);
                    if (!hasTagPage(slug))
                      return `<span class="tag-link tag">${escapeHtml(slug)}</span>`;
                    return `<a href="${base}/tags/${slug}" class="tag-link tag">${slug}</a>`;
                  },
                );
              }
            });
          }
        };
      });

      // `![alt|300](url)`: Obsidian reads a trailing `|width` or `|widthxheight` in a Markdown
      // image's alt text as its size (jackyzha0/quartz#2505).
      plugins.push(() => {
        return (tree: Root) => {
          visit(tree, "image", (node) => {
            const match = markdownImageSizeRegex.exec(node.alt ?? "");
            if (!match?.groups) return;
            const { alt = "", width, height } = match.groups;
            node.alt = alt.trim();
            node.data ??= {};
            node.data.hProperties = {
              ...(node.data.hProperties ?? {}),
              width,
              ...(height ? { height } : {}),
            };
          });
        };
      });

      // Local Markdown images (`![alt](pic.png)`) are image embeds in Obsidian too; external
      // ones (`https://…`) stay bare images.
      plugins.push(() => {
        return (tree: Root) => {
          visit(tree, "image", (node, index, parent) => {
            if (!parent || index === undefined) return;
            if ((parent.data as { hName?: string } | undefined)?.hName === "span") return;
            if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(node.url)) return;
            const ext = path.extname(node.url.split(/[?#]/)[0] ?? "").toLowerCase();
            if (!imageExtensions.includes(ext)) return;
            node.data ??= {};
            node.data.hProperties = { alt: node.alt ?? "", ...(node.data.hProperties ?? {}) };
            parent.children.splice(index, 1, imageEmbed(node, node.url) as never);
            return SKIP;
          });
        };
      });

      if (opts.enableVideoEmbed) {
        plugins.push(() => {
          return (tree: Root, _file) => {
            visit(tree, "image", (node, index, parent) => {
              if (parent && index !== undefined && videoExtensionRegex.test(node.url)) {
                const newNode = element("video", { controls: true, src: node.url });

                parent.children.splice(index, 1, newNode);
                return SKIP;
              }
            });
          };
        });
      }

      // remark-obsidian reads Obsidian's inline footnotes (`text^[note]`) as `footnote` nodes,
      // which mdast-util-to-hast no longer renders (they became a bare <div>). Turn each into a
      // reference + definition, so it is numbered with the other footnotes, as in Obsidian.
      plugins.push(() => {
        return (tree: Root) => {
          let count = 0;
          visit(
            tree,
            (node) => node.type === "footnote",
            (node, index, parent) => {
              if (!parent || index === undefined) return;
              const identifier = `inline-footnote-${++count}`;
              parent.children.splice(index, 1, {
                type: "footnoteReference",
                identifier,
                label: identifier,
                position: node.position,
              } as PhrasingContent);
              // appended to the root while visiting, so footnotes nested in this one are
              // converted too
              tree.children.push({
                type: "footnoteDefinition",
                identifier,
                label: identifier,
                children: [
                  { type: "paragraph", children: (node as Parent).children as PhrasingContent[] },
                ],
              });
            },
          );
          // After the inline footnotes became references, so those in surplus cells count too.
          hoistSurplusCellFootnotes(tree);
        };
      });

      if (opts.callouts) {
        // remark-obsidian parses `> [!type|metadata]± Title` into a `callout` node holding a
        // `calloutTitle` and the body; render it with Quartz's callout markup.
        plugins.push(() => {
          return (tree: Root) => {
            visit(
              tree,
              (node) => node.type === "callout",
              (node) => {
                renderCallout(node as CalloutNode);
              },
            );
          };
        });
      }

      if (opts.mermaid) {
        plugins.push(() => {
          return (tree: Root, file) => {
            visit(tree, "code", (node: Code, index, parent) => {
              if (node.lang !== "mermaid") return;
              file.data.hasMermaidDiagram = true;
              if (opts.diagramRenderer === "pele" && parent && index !== undefined) {
                // As in Obsidian, whose diagrams are Pele's too: a `<div class="mermaid">`, not
                // a code block, so themes' code block rules don't reach it.
                parent.children.splice(index, 1, {
                  type: "mermaidDiagram",
                  data: {
                    hName: "div",
                    hProperties: {
                      className: ["mermaid"],
                      "data-clipboard": JSON.stringify(node.value),
                    },
                    hChildren: [{ type: "text", value: node.value }],
                  },
                } as never);
                return SKIP;
              }
              node.data = {
                hProperties: {
                  className: ["mermaid"],
                  "data-clipboard": JSON.stringify(node.value),
                },
              };
            });
          };
        });
      }

      return plugins;
    },
    htmlPlugins() {
      const plugins: PluggableList = [rehypeRawIfNeeded];

      plugins.push([
        rehypeObsidian,
        {
          blockReferences: opts.parseBlockReferences,
          youTubeEmbed: opts.enableYouTubeEmbed,
          tweetEmbed: opts.enableTweetEmbed,
          checkbox: opts.enableCheckbox,
          mermaid: opts.mermaid,
          obsidianUri: opts.enableObsidianUri,
          blockWrappers: opts.blockWrappers,
        },
      ]);
      // After rehype-obsidian, whose footnote renumbering must still count the references
      // in surplus table cells (see util/surplus-footnotes.ts).
      plugins.push(() => removeSurplusFootnoteReferences);
      // rehype-obsidian has read the wikilink marker (a wikilink's `^id` names no block)
      plugins.push(() => removeWikilinkMarkers);

      return plugins;
    },
    externalResources(ctx) {
      // Default looks go in Quartz's base layer, so themes (e.g. @quartz-themes/core's
      // `obsidian` layer) can override them; within the layer they still beat Quartz's
      // base rules by specificity.
      const baseLayer = (style: string) => `@layer quartz-base {\n${style}\n}`;
      const js: JSResource[] = [];
      const css: CSSResource[] = [];
      const assets: StaticAsset[] = [];

      // rehype-obsidian always writes Obsidian's bullet markup
      css.push({
        content: baseLayer(listsStyle),
        inline: true,
      });

      if (opts.highlight) {
        css.push({
          content: baseLayer(highlightsStyle),
          inline: true,
        });
      }

      if (opts.parseTags) {
        css.push({
          content: baseLayer(tagsStyle),
          inline: true,
        });
      }

      if (opts.foldHeadings || opts.foldLists) {
        const fold = { headings: opts.foldHeadings, lists: opts.foldLists };
        js.push({
          script: `const __OFM_FOLD__ = ${JSON.stringify(fold)};\n${foldScript}`,
          loadTime: "afterDOMReady",
          contentType: "inline",
        });
        css.push({
          content: baseLayer(foldStyle),
          inline: true,
        });
      }

      if (opts.enableCheckbox) {
        js.push({
          script: checkboxScript,
          loadTime: "afterDOMReady",
          contentType: "inline",
        });
      }

      if (opts.callouts) {
        js.push({
          script: calloutScript,
          loadTime: "afterDOMReady",
          contentType: "inline",
        });
      }

      if (opts.mermaid) {
        if (opts.diagramRenderer === "pele") {
          // Only a small loader runs on every page; Pele itself is imported on pages with a
          // Mermaid fence (see pele.inline.ts).
          const { dir, cdn } = peleDistribution();
          js.push({
            script: `const __OFM_PELE_FALLBACK__ = ${JSON.stringify(cdn)};\n${peleScript}`,
            loadTime: "afterDOMReady",
            contentType: "inline",
            moduleType: "module",
          });
          assets.push({ from: dir, to: "obsidian-flavored-markdown/pele" });
          // Offline builds (Quartz 5.6+ `--offline`, opened from disk) can't import modules from
          // files: they get Pele's classic build, which pele.inline.ts loads with <script>.
          if ((ctx?.argv as { offline?: boolean } | undefined)?.offline) {
            assets.push({
              from: path.join(dir, "..", "pele.global.js"),
              to: "obsidian-flavored-markdown/pele.global.js",
            });
          }

          css.push({
            content: baseLayer(peleStyle),
            inline: true,
          });
        } else {
          js.push({
            script: mermaidScript,
            loadTime: "afterDOMReady",
            contentType: "inline",
            moduleType: "module",
          });

          css.push({
            content: baseLayer(mermaidStyle),
            inline: true,
          });
        }
      }

      return { js, css, assets };
    },
  };
};
