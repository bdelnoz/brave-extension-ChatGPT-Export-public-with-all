<!--
DOCUMENT INFORMATION
Document Name: SPECIFICATIONS.md
Author: Bruno DELNOZ / @NoXoZ.be
Email: bruno.delnoz@protonmail.com
Version: v7.0.8
Date / Time: 2026-12-29 03:09 +0100
Project: ChatGPT Export
Short description: Existing project documentation preserved and synchronized to the current release.
-->

# ChatGPT Export - Specifications

**Version:** 7.0.8  
**Developer:** @NoXoZ.be

This document records project-level behavior. The reusable display contract is defined in `GENERIC_UI_SPECIFICATIONS.md`.

## UI integration requirements

- The generic UI shell must not alter chat/project/export business logic.
- Display levels are BUTTON, MINI, MAXI USER and MAXI DEV.
- `<` and `>` navigate one level backward/forward.
- Initial position for every level is bottom-left.
- MINI is the first-use toolbar opening mode; later clicks restore the last mode and geometry.
- Fresh tabs and ordinary page refresh keep the extension UI hidden unless Always Visible restores a previously visible panel or a live batch is active.
- Position is remembered independently per display level.
- MINI, MAXI USER and MAXI DEV remember independent dimensions.
- `Reload X` is the existing extension reload action renamed; it is not a reset command.
- `Reload X` restores the current display level, position and dimensions after extension reload.
- All modes remain draggable; MINI and both MAXI modes are resizable.
- Export behavior, file handling, project export, all-chat export and Markdown generation remain outside the generic UI module.

### p29 — unrestricted panel resizing

MINI, MAXI USER and MAXI DEV can be resized in both dimensions. Their technical minimum is intentionally very small (24 x 24 px); content usability must not prevent the user from shrinking the panel. BUTTON remains fixed-size. Per-mode size persistence is unchanged.

### p31 — Current FULL chat clipboard export

- `Copy MD to Clipboard` defaults to ON, including upgrades without a saved preference; the user's selection is persisted.
- Show the toggle only for current-chat FULL in MINI, MAXI USER and MAXI DEV.
- Complete the existing ZIP save step, then copy the same Markdown string supplied to the ZIP builder, with no truncation or regeneration. The compact EXP action, which forces FULL current-chat export, honors the preference.
- OFF, START, END, Full Project, ALL Full Chat, Project Sources, cancelled or failed saves do not trigger this automatic copy.
- Report clipboard failure independently, without undoing the ZIP or treating the ZIP export as failed. Browser download mode retains its existing download-initiation semantics.
- The clipboard feature does not change project identity, discovery, Markdown formatting, ZIP building, or generic UI behavior.

### v7.0.1 — Project identity matching

- Match current and candidate project paths by their 32-hex-character `g-p-` identifier, independent of slug or `/project` suffix. Preserve legacy route matching and original navigation URLs.
- Use this comparison for existing DOM project-name discovery, project chat links, scoped-root identification and foreign-project counting. Explicitly foreign project chat links cannot pass name or scope matching.
- Keep the actual DOM-derived project name mandatory, the existing selectors, `NOT_IN_PROJECT` guard, export workflow, attachment handling, clipboard and UI unchanged.
- Release numbering is now 7.0.1 without a patch suffix.

### v7.0.3 — Generic UI standard

- VIS / Always Visible replaces AV. The preference and active-batch restoration behavior are unchanged. MINI and both MAXI modes use a top-right compact rounded pastel toggle; BUTTON retains the compact toggle.
- Toolbar opens the remembered mode and geometry; MINI has eight resize handles. MAXI DEV has a persistent draggable splitter, independent User/Developer scrolling, and shared title, support and Target Folder markup.
- Generic UI source ZIP, runtime modules, consolidated specification and integration README reside in `ui/`. The same ZIP is delivered independently and remains immutable unless a new Generic UI release is explicitly authorized.
- FULL PROJECT and ALL FULL CHAT retain existing progress and Stop behavior. Cancellation remains cooperative. No change to project identity, API, Markdown, clipboard, attachment retrieval, ZIP format or permissions.

### v7.0.4 — Downloaded Files

- Collect explicit Markdown sandbox download links in visible assistant messages in addition to existing structured API references. Preserve their original conversation, project and message IDs.
- Ignore fenced/inline code, indented code and bare paths in the additional scan; avoid duplicate structured references for the same message and sandbox path.
- Shared collector applies to FULL CHAT, FULL PROJECT and ALL FULL CHAT. Existing payload checks, upload handling, permissions and immutable Generic UI v7.0.3 remain unchanged.
- Retrieval depends on the authenticated ChatGPT backend; unavailable files must not be replaced by fabricated content.

## v7.0.5 — Task scope and acceptance

1. Purpose: synchronize delivery and documentation with the supplied Generic UI and current project conventions.
2. Inputs: complete v7.0.4 package and supplied Generic UI v7.0.3 ZIP.
3. Output: complete versioned extension ZIP and updated inner runtime ZIP; keep the standalone Generic UI ZIP byte-identical.
4. Interface: Chromium reference; Brave and Chrome compatibility targets. Preserve all host controls, preferences, export modes and file handling.
5. Constraints: no new permissions, backend endpoints, Git writes, export behavior or Generic UI edits. Preserve historical documentation and existing repository assets.
6. Acceptance: compare runtime source excluding release metadata, verify UI files and both ZIP contents, validate manifest references and JavaScript syntax; report tests not executed.
7. Out of scope: new business features, server-side file recovery and live authenticated validation.

## Changelog

- v7.0.5 — 2026-12-02 17:12 +0100 — packaging/documentation and release identification. Earlier requirements above remain in force.

## v7.0.6 — MAXI DEV integration

1. Initialize missing or invalid host split ratio to 0.55 (55% User, 45% Developer).
2. Preserve valid saved ratios. The separator, its drag handling and scrolling panes remain supplied by byte-identical Generic UI v7.0.3.
3. Allow the MAXI title to wrap so the version is visible.
4. Acceptance: both panes usable on opening, drag and persistence, no separator outside MAXI DEV, export engine and permissions parity, ZIP integrity.

Changelog: v7.0.6 — 2026-12-02 17:25 +0100 — targeted integration correction.


## v7.0.7 — Full Project from pinned / recent chats

1. Resolve the immutable project ID independently of its display slug.
2. When the project navigation link is absent, retrieve the actual name through authenticated project metadata and enumerate chats via the ID-scoped paginated conversation list.
3. Reject incomplete or mismatched responses; preserve normal DOM discovery and Generic UI v7.0.3.

Changelog: v7.0.7 — 2026-12-29 00:31 +0100 — targeted Full Project correction.


## v7.0.8 — Independent files-only exports

1. Four immediate actions: uploaded or offered-for-download files, current chat or current project, in MINI and MAXI USER/DEV.
2. Enumerate the immutable project ID through its paginated API; read each conversation's authenticated metadata without navigation or generating transcript Markdown. Project Sources remains separate.
3. One ZIP per operation, per-chat folders for project archives, preserve homonyms and original file types (including original Markdown files). No generated conversation documents or preference mutations.
4. Respect existing destination preference; progress, cancellation and explicit partial ZIP/failure reporting.
5. Preserve existing UI contracts, permissions and Generic UI v7.0.3.

Changelog: v7.0.8 — 2026-12-29 03:09 +0100 — four independent file actions.
