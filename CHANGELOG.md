# Changelog

## 2.6.3

### Patch Changes

- f2cd018: Loose list items keep their bullet on the first line in Firefox. The empty `span.list-bullet` (Obsidian's bullet markup) is floated, as Obsidian floats it; unfloated, it made an empty line before the item's paragraph that Firefox put the bullet on.

## 2.6.2

### Patch Changes

- 434c225: Mermaid diagrams, collapsible callouts, heading/list folding and task checkboxes now work inside Quartz's popover previews (Quartz 5.6+). Previews show a task list's saved state read-only, and the page's own checkboxes no longer count those of previews.

## 2.6.1

### Patch Changes

- a77fd4c: Items of a loose task list (blank lines between the items) get `data-task` and `is-checked` like those of a tight list, so Obsidian themes style their checkboxes (also alternate ones like `[?]`) and done tasks the same way (rehype-obsidian 1.6.3).

## 2.6.0

### Minor Changes

- 7b2fcf4: Mermaid diagrams render on sites built with Quartz's `--offline` (5.6+), opened from disk without a network: Pele's classic build is shipped with offline builds and loaded with a `<script>`, and the `mermaid` renderer loads Mermaid's classic build, which Quartz bundles.

## 2.5.9

### Patch Changes

- 2199ea2: Builds use less CPU (about 2–6%): callout title bars, media and PDF embeds and missing-attachment notices are built as elements instead of raw HTML, so a page without raw HTML (written in the note, or a note embed) is no longer re-parsed by rehype-raw. The pages are the same, except that whitespace between table rows stays inside the table instead of collecting before it.

## 2.5.8

### Patch Changes

- da49bcd: Built with `@quartz-community/remark-obsidian` 2.3.0 (was 2.2.4) and `@quartz-community/rehype-obsidian` 1.6.2 (was 1.6.0), which this plugin bundles:

  - A callout marker followed by a no-break space or another Unicode space makes a callout, as in Obsidian.
  - Under `preset: strict`, callouts read as Obsidian reads them in more cases: inside an indented list item or footnote, with a fenced code block or a footnote in the body, a marker followed only by spaces (the type becomes the title), a `%%` comment in a title.
  - A callout's metadata (`[!note|wide]`) still reaches `data-callout-metadata`: remark-obsidian now gives it on its own, and the plugin reads it from there.
  - A block identifier on its own line (`^id`) no longer leaves an empty paragraph behind.
  - `rehype-obsidian` is about twice as fast.

## 2.5.7

### Patch Changes

- fbcdfd5: Built with `@quartz-community/utils` 1.3.6 instead of 1.3.2. The plugin bundles utils, so this fix reaches it only now: a path ending in "undefined" keeps it, so a note named `JavaScript undefined` gets the slug `javascript-undefined` instead of `javascript-` (utils 1.3.3).

## 2.5.6

### Patch Changes

- cc32d6e: `.avif` images embed as images, as in Obsidian. `![[photo.avif]]` used to be treated as an embedded note and showed nothing, and `![](photo.avif)` didn't get Obsidian's image-embed markup. A missing `.avif` file says it couldn't be found, like other attachments.
- 1edd9d7: Folded callouts in the search window's preview open and close when you select their title, like those on the page (quartz-community/search#14). The preview shows copies of a page's elements, which didn't get the click listener that each callout title got when the page loaded. One listener on the document now handles every callout title, including those in popovers.

## 2.5.5

### Patch Changes

- b193f1f: Embedded SVG files (`![[file.svg]]`) render as images (`<img>`), as in Obsidian, instead of `<object>`. They're no longer drawn on a white box in dark mode, an SVG that adapts to dark mode itself still does, and themes' image styles apply to them. As with Obsidian, scripts and links inside an embedded SVG don't run.

## 2.5.4

### Patch Changes

- ebcbd4c: The diagram popup's zoom buttons keep the diagram centred when it is already zoomed, instead of sliding it sideways with each click.
- 06d6960: With `enableInHtmlEmbed`, `#tags` are linked only in an HTML block's text, no longer inside attribute values (`style="color: #ff0000"`), comments, scripts or styles.
- 06d6960: With `enableInHtmlEmbed`, wikilinks inside HTML blocks are turned into links again (the deprecated `wikilinkRegex` export matches wikilinks again).
- ba188d0: A footnote also referenced in a hidden table cell gets the same back-links as other footnotes: the first reads `↩︎` (not an emoji), without spaces between them.

## 2.5.3

### Patch Changes

- 1866ae1: Blocks get the id `^id` and links to them keep `#^id` (rehype-obsidian 1.6.0, utils 1.3.2), so block `^para-1` and heading `## Para 1` no longer share `#para-1` and `[[#^para-1]]` lands on the block, as in Obsidian. URLs of links to blocks change from `#id` to `#^id`.

## 2.5.2

### Patch Changes

- 28d0046: - Bundles `@quartz-community/rehype-obsidian` 1.5.1, `@quartz-community/remark-obsidian` 2.2.4 and `@quartz-community/utils` 1.3.1, so their fixes reach sites: same-page block links (`[[#^id]]`), the YouTube embed host check, the legacy parser's memory use, Latin-only diacritic stripping in slugs, and (under `preset: strict`) earlier plugins' text rewrites such as GitHub Flavored Markdown's SmartyPants and `replacements` surviving in notes with callouts.
  - `math: false` keeps dollar signs text under `preset: strict` too, also when the LaTeX plugin is enabled (its `remark-math` syntax no longer parses maths there).
  - Markdown-link embeds: a query is ignored when looking up the note (`![](note.md?x=1)` was a broken image), and reference-style embeds (`![alt][ref]` with `[ref]: note.md`) are transcluded.

## 2.5.1

### Patch Changes

- 00c0cc0: Bundles `@quartz-community/utils` 1.3, so `configuration.slugs.stripDiacritics` (Quartz 5.3) also applies to wikilinks, embeds and inline tags (so an inline tag's link and its tag page agree). Before, the plugin bundled an older utils that ignored the option, and its slugs kept their diacritics.

## 2.5.0

### Minor Changes

- 69b84aa: Embeds written as Markdown links are transcluded, as in Obsidian: `![](note.md)`, `![](note)`, `![](Other%20Note.md#Section)`, `![alt](note.md#^block)`, `![](board.canvas)` and `![](projects.base)` render like `![[note]]` instead of as broken images. Obsidian writes embeds this way when "Use [[Wikilinks]]" is off. The link resolves like any Markdown link (`configuration.links.markdownLinkResolution`). Turn off with `markdownEmbeds: false` (#17).
- 2d8fccb: `math` option, forwarded to remark-obsidian: `math: false` leaves dollar signs as text (`price: $x$`) for sites without math. On by default, as before (#10).

## 2.4.0

### Minor Changes

- 5b8cc72: New `blockWrappers` option (default `true`): each of a note's top-level blocks is wrapped in the div Obsidian's reading view puts it in (`div.el-p > p`, `div.el-h2 > h2`), through `@quartz-community/rehype-obsidian`. Obsidian themes space blocks with these wrappers; without a theme nothing changes visibly. The setting is shared as `globalThis.__quartzBlockWrappers`, which `@quartz-themes/core` checks. Tests of footnote markup accept rehype-obsidian's Obsidian footnote labels (`[1]`).
- b1a09d9: `foldHeadings` and `foldLists` options (both off by default): fold sections at their headings and list items with a sublist, as Obsidian's reading view does with "Fold heading" and "Fold indent". An arrow before the heading or item, shown on hover (always on touch screens), folds it; Obsidian themes style the arrows as in the app. Uses the fold arrows of `@quartz-community/rehype-obsidian`'s `collapseIndicators`.
- 1d9e54a: An embed of an attachment that isn't in the content (`![[missing.pdf]]`, an image, audio, video or SVG) is Obsidian's `span.internal-embed.file-embed.mod-empty-attachment` reading `“missing.pdf” could not be found.`, instead of an empty frame or a broken image. A file counts as there when some file's path ends with the path as written, as Obsidian finds `sample.pdf` in any folder.
- 3b56797: Mermaid diagrams are rendered with Pele by default (`diagramRenderer: pele`), as in Obsidian 1.15, and with Obsidian's markup: a `<div class="mermaid">` holding Pele's SVG, not a code block, so Obsidian themes' diagram styles apply and their code block styles don't. The expand button and popup sit next to it in a `div.mermaid-diagram`. Set `diagramRenderer: mermaid` for Mermaid.js, which is deprecated. The diagram styles are in Quartz's base layer, so themes can override them.

### Patch Changes

- 3b56797: Image embeds (`![[pic.png]]`, and local Markdown images) are wrapped in Obsidian's `<span class="internal-embed media-embed image-embed is-loaded">`, which carries the link as written, the alt text and any size, so Obsidian themes' image rules (rounded corners, dimmed images in dark mode, centring) apply. As in Obsidian, the image itself has no `width`/`height` unless a size is given (it had `width="auto"`, so themes' `img:not([width])` rules didn't apply), and external images stay bare. Note embeds get Obsidian's `inline-embed is-loaded` classes. A folded callout's fold indicator is marked `is-collapsed` too, as in Obsidian.

## 2.3.1

### Patch Changes

- 92bfede: A callout's title text sits in `.callout-title-inner` itself, as in Obsidian, instead of in a `<p>` inside it. Obsidian themes (`@quartz-themes/core`) gave that paragraph its margins, which pushed the title a line below its icon. Quartz 5.2 styles `.callout-title-inner` directly, so callouts look the same without a theme.

## 2.3.0

### Minor Changes

- 32a9cf0: Render callouts and transclusions as `<div>` (as Obsidian does) and add Obsidian's classes (`tag` on tags, `internal-embed markdown-embed` on transclusions) so Obsidian themes apply. Default highlight/tag/embed styles move to the `quartz-base` layer so themes can override them.

## 2.2.0

### Minor Changes

- ab9654a: Requires Quartz 5.1 (`quartz.quartzVersion: ">=5.1.0"`): it ships its diagram renderer as a plugin asset (`externalResources().assets`) and expects GitHubFlavoredMarkdown before it (orders 30/40), as Quartz 5.1 sets up. On an older Quartz the build warns, and fails in CI; update Quartz with `npx quartz upgrade`.

## 2.1.3

### Patch Changes

- 51faa79: Links and embeds as in Obsidian 1.15.0:

  - A wikilink's `^id` stays in its text and names no block: `[[n#^id]]` renders `n > ^id`, `[[n|a ^id]]` renders `a ^id`. Before, the paragraph took the id and the text lost it.
  - A wikilink image embed without alt text gets its path as written: `![[pic.png]]` and `![[pic.png|100]]` get alt `pic.png`. A missing file is named the same way (`missing%20file.png`, not percent-decoded).
  - Uses remark-obsidian 2.2.1.

## 2.1.2

### Patch Changes

- 0715361: Uses Quartz's own `preact` instead of bundling a second copy (`noExternal` in the build overrode the externals). Components now share one Preact instance with Quartz and other plugins, so hooks and context work across them, and the bundle is smaller.

## 2.1.1

### Patch Changes

- fbf54b4: Parse with `@quartz-community/remark-obsidian` 2.2.0. Under the default `legacy` preset, a deeply nested list or callout no longer fails the build with "Maximum call stack size exceeded", long runs of `==`, `~~` or unclosed `$` (a line of prices, say) no longer slow parsing to a crawl, ordinary notes parse faster, a bare `&` after a character reference and a backtick reads as in Obsidian, and a block on a callout's empty title line keeps its place in notes with Windows line endings. Under `preset: "strict"`, a callout inside a footnote definition is a callout, `$$…$$` in a callout is display math again, a title-less callout (`> [!note]`) forms over Windows line endings, and a leading byte order mark no longer changes how a note is read. The parser's new options are off by default and not used here.
- e28c5b0: Wikilink and embed anchors to headings (`[[note#Heading]]`) are slugged with the shared `slugHeading` from `@quartz-community/utils` 1.1.0, the helper the heading ids, the table of contents and link crawling use, so they keep agreeing. The output is unchanged, and `github-slugger` is no longer a dependency of its own.
- bd83c93: A footnote referenced in a table cell past the table's columns (`| a |` / `| --- |` / `| b | c[^1] |`) now renders, as in Obsidian. The cell itself stays hidden, as in Obsidian and GitHub, and was taking the footnote's definition with it. The footnote is numbered where its reference is written, so the numbers of the footnotes after it match Obsidian's too; it has no back-link, since the reference it would lead to is not shown. This covers inline footnotes (`^[...]`) in such cells as well, and a footnote also cited in the text links back to that citation only.

## 2.1.0

### Minor Changes

- 8575260: Highlights render as in Obsidian: `==text==` becomes `<mark class="text-highlight">` and keeps what's inside it. Formatting in a highlight no longer deletes text (`==**bold** and *italic*==` rendered only " and "), and links and tags in a highlight work. Coloured highlights (Obsidian 1.14) now work too: a highlight that starts with a colour emoji (🔴 🟠 🟡 🟢 🔵 🟣, or the matching squares) is coloured and the emoji removed, e.g. `==🔴 urgent==`.

## 2.0.0

### Major Changes

- 8ef556e: Parse with remark-obsidian 2.1 and render with rehype-obsidian 1.2: Markdown now renders as it does in Obsidian (remark-obsidian's `legacy` preset parses with Obsidian's own parser).

  - New `preset` option: `"legacy"` (default) parses exactly as Obsidian. It replaces the Markdown parser, so other plugins' syntax extensions are not consulted and only YAML frontmatter is recognized. `"strict"` parses CommonMark/GFM as specified plus Obsidian's syntax, and keeps other plugins' syntax extensions — use it for TOML (`+++`) frontmatter or plugins that add Markdown syntax.
  - Callouts are parsed by remark-obsidian (closer to Obsidian: titles, nesting, empty titles), rendered with the same markup as before. Callout syntax inside code blocks is no longer altered (a stray `> ` line used to be added).
  - Inline footnotes (`text^[note]`) are rendered as numbered footnotes; an undefined footnote reference shows its bare label, as in Obsidian.
  - **Line breaks now follow Obsidian:** a single line break inside a paragraph renders as `<br>`, as in Obsidian's default reading view. This changes how existing sites render. The new `strictLineBreaks` option mirrors Obsidian's "Strict line breaks" setting: set it to `true` for the previous behaviour (a space). It defaults to `true` under `preset: "strict"`. This replaces the HardLineBreaks plugin, which is deprecated.
  - Math follows Obsidian's rules, e.g. `I have $1 and you have $2` stays text.

- 552a54c: Run after `github-flavored-markdown` (`defaultOrder` 30 → 40)

  A combined micromark extension prepends its constructs, so where two plugins claim
  the same character the **later-registered** one wins. Ordered before
  `github-flavored-markdown`, this plugin lost every shared character to GFM — `~`
  most visibly — so Obsidian's own tokenizers never ran.

  Obsidian's strikethrough is not GFM's: it closes on the first `~~` it reaches,
  honours no escape, and has no single-tilde form. Reproducing that needs this plugin
  to register last.

  Measured on `remark-obsidian`'s recorded Obsidian corpus: the reorder on its own is
  behaviour-neutral (0 cases fixed, 0 broken, which also clears the one real risk —
  both plugins claim `[`, GFM's footnote against this plugin's wikilink), and it lets
  21 strikethrough cases match with no regression.

  Rendered output changes for notes using `~~`, hence the major bump.

### Minor Changes

- 4c8c26b: Markdown images read Obsidian's size suffix: `![alt|300](image.png)` and `![alt|100x145](image.png)` set the width (and height) instead of keeping `|300` in the alt text. SVG embeds now escape their alt text and URL in the generated `<object>`.
- 8ef556e: New `diagramRenderer: "pele"` option draws Mermaid fences with [Pele](https://pele.run) (default stays `"mermaid"`; Mermaid.js is deprecated). Pele is only downloaded on pages with a Mermaid fence: on Quartz 5.1+ it is self-hosted as a plugin asset and fetches only the chunks for the diagram types on the page; older Quartz versions load it from jsDelivr. Contributed by @aarnphm (#14).

  Also fixed for both renderers: reopening the expanded diagram no longer stacks pan/zoom toolbars, diagrams aren't wired up twice when `nav` and `render` both fire, and the expand button is visible when focused with the keyboard.

### Patch Changes

- 7c7b8d2: Inline `#tags` only link to a tag page that exists: when the tag-page plugin is disabled, a tag without a hand-written `tags/<tag>` page renders as `<span class="tag-link">`, styled like the link, instead of a link to a missing page.
- 0d4b377: Mermaid diagrams no longer crash when the syntax-highlighting plugin (clipboard button) is disabled; control lookups are null-guarded.
- 0a35a3c: Mermaid diagrams render with themes whose colour variables use `hsl(calc(...))`, `var(...)` or other colour spaces: theme colours are resolved to concrete colours before they are passed to Mermaid (jackyzha0/quartz#2595).
- 4c4d8a4: Embedded SVGs (`![[file.svg]]`) no longer overflow the page: wide SVGs are capped to the article width and keep their aspect ratio; small SVGs and explicit sizes are unchanged (jackyzha0/quartz#2452).

## 1.0.0

### Major Changes

- Stable 1.0 release. All `@quartz-community/*` dependencies now use `^1.0.0` ranges.

  Pre-1.0 caret ranges pinned the minor version (`^0.2.1` means `>=0.2.1 <0.3.0`), so
  published fixes to shared packages could never be resolved by dependents. Moving the
  ecosystem to 1.0 makes caret ranges behave conventionally.

## 0.1.2

### Patch Changes

- f9cf161: Fix nested callout body text leaking into the title when the body contains bold/italic formatting. Previously, inline nodes (e.g., `**bold**`) following a newline in a nested blockquote callout were incorrectly included in the callout title instead of the callout content.

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Initial Quartz community plugin template.

### Changed

- **BREAKING (inherited from `@quartz-community/utils`)**: wikilink targets are now lowercased when slugified (e.g. `[[My Note]]` resolves to `my-note` instead of `My-Note`). This matches Obsidian's case-insensitive link-matching behavior.

### Removed

- **BREAKING**: `disableBrokenWikilinks` option. The broken-link check has been moved to `@quartz-community/crawl-links`, which owns link resolution and can honor its own `markdownLinkResolution` strategy without the two plugins drifting. Users who had `disableBrokenWikilinks: true` under `ObsidianFlavoredMarkdown` must move it to `CrawlLinks`. The new location also covers broken markdown links (e.g. `[text](./nowhere)`), not just wikilinks.
