# Codex: import Markdown files as pages

Bring existing Markdown notes (typically an Obsidian vault) into a codex. This first version
imports **files as pages**; importing a whole folder (with its sub-folders) comes later.

## Entry points

- "Import Markdown…" under + New page in the page list (beside + New folder), for editors only
  (Edit on the codex). It targets the codex's top level; the dialog has a folder select.
- The folder ⋯ menu gets "Import Markdown here…", which opens the same dialog with that folder
  preselected.
- No drag and drop.

## The Import dialog

1. The user picks one or more `.md` files (multi-select, at most 50). The browser reads them
   before anything is sent.
2. One row per file: file name, an editable **title**, and a state.
   - Title starts as the file name without `.md`, with the characters titles refuse
     (`[ ] # |`) dropped, whitespace collapsed, cut to 120 characters.
   - A file that can't be imported is shown but not selectable: "Can't import: too long"
     (over 100,000 characters after conversion), "not text" (not valid UTF-8), "empty".
     A leading BOM is removed and CRLF becomes LF.
   - A row whose title is already a page **title** in the codex (any folder; compared with
     `NormName`) says "Already exists: {title}" and has a select:
     *Import as "{title} (2)"* / *Overwrite* / *Skip* (default Skip).
   - A row whose title is another page's **alias** offers only *Import as "(2)"* or *Skip*.
   - Two rows of the batch with the same title: the later one is treated as a clash with the
     earlier one and offers only *(2)* or *Skip*.
   - Editing a title re-checks it.
3. Import writes every selected row in one request; Cancel closes the dialog and writes nothing.

"(2)" is the first free of " (2)", " (3)" … among titles and aliases of the codex and the
batch, as elsewhere in the app. Links in the imported text to `[[Title]]` still point at the
original page, not the copy.

## Conversions (in the browser, before preview)

- **Frontmatter**: a YAML block at the very top (`---` … `---`) is removed from the text.
  Its `tags:` (list or inline `[a, b]`, a leading `#` dropped) become codex tags (missing
  ones created, same rules as `PUT .../tags`; invalid names skipped) and its `aliases:`
  (or `alias:`) become page aliases; an alias equal to the title, used by another page or
  invalid is skipped. Every other key is dropped. Inline `#tags` in the text stay text.
- **Leading heading**: if the text (after frontmatter) starts with `# {title}`, that line and
  the blank lines after it are dropped; the page shows its title anyway.
- **Markdown links to notes**: `[text](Some%20Page.md)` (URL-decoded, optional `#heading`)
  becomes `[[Some Page|text]]` (`[[Some Page#heading|text]]`); when the text equals the page
  name it's just `[[Some Page]]`. Links to web addresses and non-`.md` files stay as written.
- **Wiki-link paths**: `[[Folder/Sub/Page]]` and `[[Page.md]]` lose the path and the `.md`
  (`[[Page]]`), keeping any `#section` and `|label`. Picture embeds `![[...]]` are left
  untouched and show "Missing image" until someone uploads the picture.
- The server then applies its usual create rules (typed `@username` becomes a mention, as
  for every create and save).

## Writing

- New pages are articles (`kind` `lore`) in the chosen folder, revision 1 noted
  "Imported from {file}.md". Folder default templates are not used: the text is the file's.
- **Overwrite** saves the file's text as a new revision of the existing page, noted
  "Imported from {file}.md"; history stays, so the old text can be restored from History.
  The page stays in its own folder, keeps its title, tags, aliases, pictures, attachments
  and backlinks; the file's frontmatter tags and aliases are **added** (nothing removed).
  Refused for a map or timeline page (no text). Someone else's open edit of that page gets
  the usual `stale_base` conflict on save.
- The server checks everything again (rights, titles, clashes, sizes) and writes the whole
  batch in one transaction, ending with one `resolveCodexLinks` for the codex, so links
  between files of the batch resolve to each other. If anything is refused (for example a
  title was taken meanwhile), nothing is written and the dialog shows the conflict again.
- Rights: Edit on the codex (`checkCodex(..., true)`), 404 when it isn't visible.

## Afterwards

- Link targets in the imported texts that resolve to no page or alias in the codex (picture
  embeds skipped, deduped across the batch, at most 20) open the existing **Create missing**
  dialog, each row's folder preset to the import's target folder and its default template.
  Just save / Esc skips it.
- Then: one page imported or overwritten → it opens; several → stay on the screen, the tree
  refreshes and a toast says "Imported 7 pages, overwrote 1, skipped 2" (parts with 0 left out).

## API

`POST /api/codices/c/{id}/import`, body
`{folder_id, pages: [{file, title, body, tags, aliases, action}]}` where `action` is
`create`, `copy` (the "(2)" choice; the server picks the free title) or `overwrite`
(with `page_id`, the page the dialog showed). Skipped rows are not sent.
Answers 201 `{pages: [{id, title, action}]}`; 409 `name_taken` with `conflicts` when a
create clashes, 409 `import_changed` when an overwrite target is gone or no longer has that
title, 400 for bad sizes, kinds or folder. Limits: 50 pages, bodies as `maxPageBodyRunes`,
request body capped accordingly.

The dialog's clash check uses the codex payload it already has (`pages` titles, aliases).

## Scope extras

- One Playwright spec: import two linked files, one clashing (Overwrite) and one with
  frontmatter tags; check the links resolve, the tag shows, the old text is in History and
  Create missing lists the outside target.
- No notifications, no schema change, no env vars.

*Later:* importing a folder (sub-folders become codex folders), pictures picked with the
files attached as the page's pictures, export to Markdown.
