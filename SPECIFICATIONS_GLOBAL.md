<!--
DOCUMENT INFORMATION
Document Name: SPECIFICATIONS_GLOBAL.md
Author: Bruno DELNOZ / @NoXoZ.be
Email: bruno.delnoz@protonmail.com
Version: v7.0.8
Date / Time: 2026-12-29 03:09 +0100
Project: ChatGPT Export
Short description: Stable repository baseline and acceptance requirements.
-->

# Global specifications

## 1. Purpose and scope

1.1. Export current ChatGPT conversations, complete Projects and discovered account chats locally into readable Markdown ZIP archives.
1.2. Chromium is the reference platform; Chrome and Brave are compatibility targets.

## 2. Architecture and inputs

2.1. Manifest V3 loads the generic UI configuration and JavaScript before the host content script, then the generic and host CSS.
2.2. The content script owns conversation collection, Markdown creation, file inventory, ZIP assembly and UI state. The background service worker coordinates navigation, downloads and batch jobs. The offscreen document manages large ZIP transfers.
2.3. Inputs are authenticated ChatGPT page/API responses, user-selected export options and optional target folder. No separate NoXoZ backend.
2.4. `ui/` contains the immutable Generic UI v7.0.3 modules, documentation and source ZIP. Root `GENERIC_UI_SPECIFICATIONS.md` defines the UI contract.

## 3. Functional requirements

3.1. Current chat FULL, START and END; START/END use the message limit. FULL PROJECT and ALL FULL CHAT use whole chats and sequential batches with `#inZip`.
3.2. Markdown per chat, indexed multi-chat ZIP batches, optional Upload and Download files. Preserve valid payload checks and report unavailable downloads.
3.3. Clipboard preference defaults ON for FULL current chat only and copies exactly the generated Markdown after successful save initiation; clipboard failure is separate.
3.4. Project identity uses the immutable project ID; keep actual project name mandatory and reject foreign projects.
3.5. Four UI levels: BUTTON, MINI, MAXI USER, MAXI DEV. Persist independent geometry; draggable panels, resizable MINI and MAXI, persistent developer splitter, VIS and batch restoration. Preserve STOP, log controls, folder selection and Reload X behavior.
3.6. Collect structured API references and explicit Markdown sandbox links in visible assistant messages; exclude code examples and bare paths; retain source IDs.

## 4. Non-functional and safety requirements

4.1. Local processing, no telemetry, no new permissions without approval. Use authenticated ChatGPT endpoints only as needed. Do not fabricate unavailable bytes.
4.2. Preserve functional behavior and historical documentation; synchronize visible version and manifest. Generic UI remains immutable. No remote Git writes.
4.3. Input and output directories and controls are defined in README, INSTALL and the generic UI specification; no CLI is provided by this extension.

## 5. Acceptance and boundaries

5.1. Verify manifest assets, syntax, ZIP integrity, UI source parity and source changes against the reference version. Test functional behavior in the supported browser when available; distinguish static and simulated tests from authenticated live tests.
5.2. Task-specific changes are recorded in SPECIFICATIONS.md. New features and server-side behavior not authorized by the task are out of scope.
5.3. Existing verified baseline: supplied v7.0.4 code and exact UI module match; previous authenticated download failures remain unresolved by evidence.

## Changelog

- v7.0.5 — 2026-12-02 17:12 +0100 — initial global specification based on the supplied v7.0.4 source and existing documentation.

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
