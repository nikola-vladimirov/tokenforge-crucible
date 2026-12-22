# TokenForge Crucible changelog

All the changes to TokenForge Crucible, newest first.

## Unreleased

- The SCSS panel in the builder and the block editor now opens your SCSS files too: pick a partial or a page file in its header, edit it and save it there. Files are still added, renamed and deleted in the dashboard.
- The live preview shows partials before you save them, and a page file on the pages it loads on.
- Bricks 2.5.1: the new inline and block controls for margin, padding and position stay in step with the Global SCSS, both ways. Classes synced before keep their values until you edit them.
- Fixed: typing your SCSS back to the saved text no longer shows it as unsaved.
- Fixed: a value set in the builder could be written inside the Custom CSS part of a class and then be lost.
- Fixed: a value written after a line without a semicolon no longer breaks the SCSS.
- Tested with WordPress 7.2.

## 0.5.3

- The readme names TokenForge 0.58.2: from that version the canvas copy of the TokenForge stylesheet keeps the Global SCSS marker, so the dock's live preview replaces your saved SCSS instead of sitting on top of it.

## 0.5.2

- The SCSS dock in the block editor, Etch, Elementor and Divi now uses the WordPress code editor, in the dock's dark colours: line numbers, SCSS highlighting, bracket matching and suggestions. Before, it was a plain text box there. Users who turned off syntax highlighting in their profile keep the text box, and so do Bricks, Oxygen and Breakdance for now.
- Versions: comparing a version with now also shows when a page file only changed where it loads (its pages or post types), as a "Loads on" line.
- On the Plugins and TokenForge screens, a notice says when the dock cannot load in the active builder because TokenForge is older than 0.58.0 (only while the Global SCSS is on).
- The readme names TokenForge 0.58.0 as the version the dock needs in Etch, Oxygen, Breakdance, Elementor and Divi.

## 0.5.1

- "View details" for a Crucible update now shows the Crucible banner, the icon and a description of what Crucible does, next to the changelog.
- The readme describes every feature, including those added in 0.5.0.

## 0.5.0

Versions, token lint, a site CSS report, SCSS files and per-page SCSS, AI abilities, and the dock in more builders (needs TokenForge 0.54.2 or later; the dock outside Bricks and the block editor needs a TokenForge version with the builder hook).

- Global SCSS dock in more builders: the dock now also opens in Etch, Oxygen, Breakdance, Elementor and Divi (Alt+Shift+S or the SCSS tab at the bottom of the window). It floats over the bottom of the builder, shows what you type in the canvas right away, and "Go to class" opens the class of the selected element. For administrators, with the Global SCSS on. Needs a TokenForge version with the builder hook; with an older TokenForge nothing changes. There is no live sync with the builder's own classes in these builders.
- SCSS files (Global SCSS section, new "SCSS files" panel): split your SCSS into files, in folders if you like. A line @use "name"; (or @import "name";) in the Global SCSS or in another file is replaced by that file, each file once; a compile error names the file and the line. A file with "Loads on" is a page file: it is compiled by itself and added only to the pages, builder templates or post types you choose (also in the block editor canvas of that page), so it costs nothing elsewhere. Files are part of Export, Import, History, Versions (with a line by line diff for each file) and Reset, and the AI abilities can read a file and write a class into it. Classes in files are not paired with builder classes: only the Global SCSS is.
- AI abilities for the Global SCSS (when "AI abilities" is on in TokenForge): an AI agent can read the Global SCSS or one class of it, check a new or changed class (does it compile, with the line of the error; which hard-coded values have a token) and save it only when asked and it compiles, find hard-coded values in SCSS text or in the custom CSS of the builder on one page, run the site CSS report, list the versions with what changed since one of them, and save a version with a name. Every save keeps a copy in History first, so it can be undone. Reads are for administrators; writes follow the same rule as the Global SCSS editor. An agent cannot restore a version: that stays a click in TokenForge.
- Unused and duplicate CSS (Site report panel): "Scan the site" now also lists the classes of your Global SCSS that nothing on the site uses (content, the data of the builder, menus and widgets are read; the classes on the "Always keep" list of TokenForge are left out), the classes that do the same as another one (in the builder and in the Global SCSS), and the biggest classes with the size of the compiled CSS. The panel has four views: Values, Unused, Duplicates and Sizes; "Go to" opens the class in the editor. A report only: nothing is removed or merged. On a site with more posts than one scan reads, no class is called unused.
- Token lint (Global SCSS section and the dock): Check lists the hard-coded values in your SCSS that have a token, with the line; "Use var(--x)" or "Use all suggested tokens" puts the token into the editor and Save keeps it. The new Site report panel has "Scan the site": it also reads the custom CSS of the builder (elements, classes, page and site CSS), counts the hard-coded values and lists them by place with the replacement and an Edit link. Nothing in the builder is changed.
- Versions (Global SCSS section): every save of the Global SCSS, its switches or your recipes can be undone. TokenForge keeps a copy first (History shows "Before a save"), you can save a version with a name or keep a recent save under a name, see what changed since then (classes, SCSS lines, recipes, tokens) and restore only the parts you tick.
- Builder dock on the left or right: a compile error now wraps onto several lines (and scrolls when long) instead of being cut off.

## 0.4.0

Crucible in the WordPress block editor (needs TokenForge 0.57.0 or later; nothing changes with an older TokenForge or in the builder).

- The Global SCSS dock opens in the block editor (post editor and site editor) for administrators, when Global SCSS is switched on: an SCSS button in the editor header beside the TokenForge button, or Alt+Shift+S. The dock sits at the bottom of the editing area and leaves the sidebars free.
- Live preview: what you type shows in the editor canvas right away; nothing is saved until you press Save. Switching Live off shows the saved CSS again.
- The classes of your Global SCSS are offered by the TokenForge class field in the block sidebar, each once and with a short preview. Classes you are typing in the dock are offered right away, before you save.
- The target button in the dock jumps to the SCSS of a class on the selected block, or starts a block for it.
- The Global SCSS section is in the TokenForge window when you open that window in the block editor.
- The dock follows the dark editor look when TokenForge's dark editor interface is on.
- The builder class sync does not run in the block editor.

## 0.3.7

Fixes from a full code and security review.

- Builder sync no longer damages your Global SCSS on Save when it contains `//` inside url() or a quoted string (for example `url(//cdn.example.com/a.png)` or `content: "a//b"`). Only real comments are treated as comments.
- A builder class whose name can't be an SCSS class (for example `w-1/2`, `md:flex` or one in another alphabet) no longer copies the whole Global SCSS into itself when you save in the builder.
- Saving with many synced classes is much faster: the SCSS is read once per save instead of again for every class. The live preview checks only the classes it sent.
- In the builder, a class you change in the Style panel while the SCSS dock is still waiting for a reply keeps your change.
- Builder changes are pulled into the Global SCSS only for users who can edit it (administrators). CSS panel code with Sass logic (loops, mixins, variables) is no longer copied into the Global SCSS.
- A value you set back on purpose in the builder after a sync is no longer undone every time.
- A state block that holds only a comment, like `&:hover { /* todo */ }`, is kept.
- Quoted `}` or `;` in a class's CSS (for example `content: "}"`) no longer breaks the rules after it.
- Multisite: saving Global SCSS needs the edit_css right as well, as TokenForge does.
- Global SCSS over 100 KB is refused on Save with a message, instead of being saved and then lost on the next import or restore.
- Automatic.css import: code you type after the imported block now stays after it, so your overrides still win.
- Dashboard: the SCSS editor uses the WordPress code editor (line numbers, highlighting) again. A save conflict now shows the newer SCSS and keeps your text as a draft you can restore. Recipes can't be saved before they have loaded, and a failed save says so. Unsaved drafts are kept per site.
- Updates are only offered from this plugin's own GitHub releases.
- Two fewer database queries on every page view.

## 0.3.6

- Automatic.css import: if you edited the imported custom SCSS block in Global SCSS, a new import leaves your version as it is instead of adding a fresh copy below it (the copy used to win and undo your edit). An unedited block is still refreshed, and code typed after it still moves above it.

## 0.3.5

- The Crucible icon shows next to updates in Dashboard > Updates and on the Plugins screen.

## 0.3.4

- Updates from GitHub: new releases show in Dashboard > Updates and on the Plugins screen like any other plugin update, auto-updates included. Install 0.3.4 by hand once; later versions arrive by themselves.
- Global SCSS now shows and works in the TokenForge window on the site's pages and in the builder's TokenForge window, not only on the wp-admin dashboard. The section runs inside the window's isolated area (its own styles, switches and editor), and only for users who can open the window.

## 0.3.3

- The Global SCSS entry in the TokenForge dashboard has the Crucible icon.

## 0.3.2

- The builder Global SCSS dock shows the outline bar (Jump to, # Section, ## Sub-section) correctly in the Bricks builder.
- The compile error and save status now show in the bottom dock on their own row.
- The status stays visible when the dock is minimised.
- The plugin zip now leaves out .gitignore and .gitattributes, so the release passes Plugin Check's hidden files check.

## 0.3.1

- Fixes the variables and classes list in the builder SCSS dock, which could stay empty.

## 0.3.0

- Global SCSS and your recipes are part of Export / Import and of the Reset to defaults panel, in the 0.53.7 file format.
- Breakpoints are exported and imported with Global SCSS, as 0.53.7 did.
- Requires TokenForge 0.54.2 or later (new hooks for Export / Import and the Starter reset).
- readme.txt added; the text domain loader removed (WordPress loads it).

## 0.2.0

Restores the features the WordPress.org build of TokenForge removed, on TokenForge 0.54.1 and later:

- Global SCSS is a section of the TokenForge dashboard, with on/off switch, CSS output, draft recovery and a sync panel.
- The SCSS dock in the Bricks builder, opened with Alt+Shift+S.
- Your recipes, added to TokenForge's recipe list. Custom recipes can replace built-in ones by name.
- Two-way sync between Global SCSS and builder classes, with switches for pull and create.
- Automatic.css custom SCSS is added to Global SCSS when you import Automatic.css settings.
- The compile-scss AI ability, when AI abilities are on.
- Old settings and recipes are migrated once on update.

Requires TokenForge 0.54.1 or later.

## 0.1.0

First internal build. Global SCSS editor and custom recipes, restored from the GitHub build of TokenForge.
