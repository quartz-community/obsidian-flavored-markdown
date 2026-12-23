---
"@quartz-community/obsidian-flavored-markdown": patch
---

Loose list items keep their bullet on the first line in Firefox. The empty `span.list-bullet` (Obsidian's bullet markup) is floated, as Obsidian floats it; unfloated, it made an empty line before the item's paragraph that Firefox put the bullet on.
