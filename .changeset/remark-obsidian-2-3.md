---
"@quartz-community/obsidian-flavored-markdown": patch
---

Built with `@quartz-community/remark-obsidian` 2.3.0 (was 2.2.4) and `@quartz-community/rehype-obsidian` 1.6.2 (was 1.6.0), which this plugin bundles:

- A callout marker followed by a no-break space or another Unicode space makes a callout, as in Obsidian.
- Under `preset: strict`, callouts read as Obsidian reads them in more cases: inside an indented list item or footnote, with a fenced code block or a footnote in the body, a marker followed only by spaces (the type becomes the title), a `%%` comment in a title.
- A callout's metadata (`[!note|wide]`) still reaches `data-callout-metadata`: remark-obsidian now gives it on its own, and the plugin reads it from there.
- A block identifier on its own line (`^id`) no longer leaves an empty paragraph behind.
- `rehype-obsidian` is about twice as fast.
