---
"@quartz-community/obsidian-flavored-markdown": patch
---

Builds use less CPU (about 2–6%): callout title bars, media and PDF embeds and missing-attachment notices are built as elements instead of raw HTML, so a page without raw HTML (written in the note, or a note embed) is no longer re-parsed by rehype-raw. The pages are the same, except that whitespace between table rows stays inside the table instead of collecting before it.
