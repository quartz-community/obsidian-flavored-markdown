---
"@quartz-community/obsidian-flavored-markdown": patch
---

Folded callouts in the search window's preview open and close when you select their title, like those on the page (quartz-community/search#14). The preview shows copies of a page's elements, which didn't get the click listener that each callout title got when the page loaded. One listener on the document now handles every callout title, including those in popovers.
