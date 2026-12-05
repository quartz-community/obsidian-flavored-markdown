---
"@quartz-community/obsidian-flavored-markdown": patch
---

Embedded SVG files (`![[file.svg]]`) render as images (`<img>`), as in Obsidian, instead of `<object>`. They're no longer drawn on a white box in dark mode, an SVG that adapts to dark mode itself still does, and themes' image styles apply to them. As with Obsidian, scripts and links inside an embedded SVG don't run.
