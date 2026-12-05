---
"@quartz-community/obsidian-flavored-markdown": patch
---

`.avif` images embed as images, as in Obsidian. `![[photo.avif]]` used to be treated as an embedded note and showed nothing, and `![](photo.avif)` didn't get Obsidian's image-embed markup. A missing `.avif` file says it couldn't be found, like other attachments.
