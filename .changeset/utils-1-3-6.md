---
"@quartz-community/obsidian-flavored-markdown": patch
---

Built with `@quartz-community/utils` 1.3.6 instead of 1.3.2. The plugin bundles utils, so this fix reaches it only now: a path ending in "undefined" keeps it, so a note named `JavaScript undefined` gets the slug `javascript-undefined` instead of `javascript-` (utils 1.3.3).
