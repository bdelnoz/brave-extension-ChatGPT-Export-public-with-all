<!--
DOCUMENT INFORMATION
Document Name: README.md
Author: Bruno DELNOZ / @NoXoZ.be
Email: bruno.delnoz@protonmail.com
Version: v7.0.8
Date / Time: 2026-12-29 03:09 +0100
Project: ChatGPT Export
Short description: Existing project documentation preserved and synchronized to the current release.
-->

<div align="center">

# ChatGPT Export — by NoXoZ.be

**v7.0.8** · Independent Brave / Chromium extension

[![Version](https://img.shields.io/badge/version-7.0.8-blue)]()
[![License](https://img.shields.io/badge/license-NoXoZ%20Personal%20v1.0-lightgrey)]()
[![Platform](https://img.shields.io/badge/platform-Brave%20%7C%20Chrome%20%7C%20Chromium-informational)]()
[![Telemetry](https://img.shields.io/badge/telemetry-none-success)]()

</div>

> **Independent project.** Not affiliated with, endorsed by, sponsored by, or officially connected to OpenAI.
> Author: **Bruno DELNOZ** / **@NoXoZ.be**

---

## Overview

Browser extension for exporting ChatGPT conversations, complete ChatGPT Projects, or an entire account's chats, into structured Markdown ZIP archives.

**v7.0.0** is the major-release baseline built from the validated **v6.1.4 p24** codebase, preserving the p24 project-source official-flow fix and the existing export behavior.

## v7.0.8 — Standalone files-only exports

Four immediate actions are available in MINI (short labels) and MAXI USER / MAXI DEV (full labels):

- Export All Uploaded Files — Project
- Export All Downloaded Files — Project
- Export All Uploaded Files — Chat
- Export All Downloaded Files — Chat

Project actions operate on the current project, enumerating its conversations through the paginated project API; Chat actions use only the conversation open at click time. Uploaded means user-provided conversation attachments; downloaded means file artifacts offered for download in the conversation, not browser download history. Project Sources remains a separate feature. Each action produces one ZIP with only the selected file category, with per-conversation folders for project archives. A Markdown file originally uploaded or offered for download remains a file and is not excluded; no conversation transcript or index is generated. Homonyms are given unique names, and actual source IDs are retained during retrieval. No changes are made to the standard file toggles, clipboard or number-of-chats-per-ZIP preference. Existing Set your own location controls Save As or default Downloads. Stop Export cancels collection / pending download; a browser Save As dialog may require cancellation in the browser. Missing files or chats yield a clearly marked partial ZIP if any files were retrieved; no empty successful archive is fabricated. ZIP32 limits and file retrieval availability apply. The retained v7.0.6 PDF is historical; current release changes are documented here.

## v7.0.7 — Full Project from Pinned / Recent

If the project navigation link is missing, Full Project uses the immutable project ID from the current route to obtain the real name and the paginated chat list from the authenticated, same-origin project API. An unrelated or incomplete list must not be exported as a complete project. Normal sidebar discovery and Generic UI remain unchanged. The v7.0.6 product guide remains the historical guide; the current release notes are here and in CHANGELOG.md.

## v7.0.6 — MAXI DEV integration fix

The host initializes an absent or invalid developer split to 55% User / 45% Developer. A previously saved valid ratio is preserved. The separator, drag handling and independent panes are rendered entirely by the unchanged Generic UI v7.0.3. The host title allows wrapping so the release version remains readable. No export-engine change.

## v7.0.5 — Packaging and documentation

Chromium is the reference browser; Brave and Chrome are supported targets. The supplied Generic UI v7.0.3 is installed unchanged, including its original ZIP in `ui/`. This release changes packaging, documentation and release identification, not the export engine. Live authenticated browser regression testing remains outstanding.

See `SPECIFICATIONS_GLOBAL.md`, `SPECIFICATIONS_GLOBAL_FR.md`, `SPECIFICATIONS.md`, `SPECIFICATIONS_FR.md`, `CHANGELOG.md` and `WHY.md`.

## v7.0.4 — Downloaded Files correction

FULL CHAT and FULL PROJECT now also collect explicit Markdown sandbox download links from visible assistant messages, preserving the conversation and message IDs. Structured references and payload validation are retained. Code examples and bare paths are not treated as downloads. The immutable Generic UI remains v7.0.3. Server-side file availability and authenticated retrieval still require live validation.

## v7.0.3 — Generic UI standard

Toolbar Hide / Show restores the last mode and geometry. MINI has all eight resize handles. VIS (MINI) / Always Visible (MAXI) is on the title row with compact rounded pastel red/green states. MAXI DEV has an independently scrollable split layout and a persistent draggable horizontal separator. Shared title/signature/version, support link and Target Folder are rendered by Generic UI. Existing live batch visibility, stop, reload and export behavior are retained. The immutable, reusable `ui/NoXoZ_GENERIC_UI_v7.0.3.zip` is also distributed separately; see the consolidated specification and integration README.

## v7.0.1 — Full Project identity correction

Project navigation links and conversation URLs can represent the same project with or without its display slug. Project identity and discovery now compare the immutable project ID rather than requiring identical URL prefixes. The actual project name remains mandatory and is retrieved from the existing DOM selectors. No new API, fallback name, permissions, or navigation workflow is introduced. The previous clipboard and developer log features are retained.

## Features

| Area | Detail |
|---|---|
| Current chat export | Generates a structured ZIP for the active conversation |
| Project export | Exports a complete ChatGPT Project into a single ZIP |
| ALL export (account) | Exports **every** chat in the account, in Full mode |
| Batching | `#inZip` splits large exports into multiple ZIPs |
| Full mode only for ALL | Start/End options do not apply to an ALL export |
| Readable Markdown files | One `.md` file per chat |
| Per-chat folder structure | A dedicated folder per chat, with `Upload/` and `Download/` |
| Automatic indexes | `INDEX.md` generated for each Project / ALL batch |
| File inventory | Lists uploaded files and files offered for download |
| Upload retrieval | Optional copy of user-uploaded files |
| Download retrieval | Optional copy of assistant-offered files |
| Multiple interfaces | **Mini**, **Maxi**, and **Developer** modes |
| Project support | Optional donation button, opens Stripe only on click |
| 100% local | No NoXoZ.be backend, no telemetry, no analytics |

## Interface

### Maxi mode

| Control | Role |
|---|---|
| `Number of messages to export` | Message count used by START and END modes |
| `Number of chats to export per ZIP` | Max chats per ZIP (ALL Full Chat / Full Project) |
| `Export Full Project` | Exports the complete Project |
| `Export Uploaded Files` | Includes uploaded files |
| `Export Downloaded Files` | Includes files offered for download |
| `Export Full Chat` | Exports the current chat in full |
| `Export From Start` | Exports from the beginning, limited by message count |
| `Export From End` | Exports from the end, limited by message count |
| `Export ALL Full Chat` | Exports every chat in the account |
| `Start Export` | Launches the export |
| `Click to Support This Project` | Opens the Stripe donation page |

### Mini mode

| Control | Maxi equivalent |
|---|---|
| `#MSG` | Message count (START / END) |
| `#inZip` | Chats per ZIP |
| `FULL` / `START` / `END` | Export modes for the current chat |
| `PROJECT` | Full Project export |
| `ALL` | ALL Full Chat export |
| `UPLOAD FILES` / `DOWNLOAD FILES` | File retrieval |
| `Start Export` | Launches the export |
| `Support This Project` | Opens the Stripe donation page |

> Blue = enabled/selected · Gray = disabled/not selected.

## Message count vs. chat batching

- `Number of messages to export` / `#MSG` apply **only** to START and END modes. They do **not** limit FULL Chat, FULL Project, or ALL Full Chat.
- `Number of chats to export per ZIP` / `#inZip` apply to **ALL Full Chat** and **Full Project**. They control the batch size used to avoid processing a large export in a single giant ZIP.

## ALL Full Chat

`ALL Full Chat` exports every discovered account chat, exclusively in **FULL** mode (Start/End options are not used).

Chats are processed sequentially; each ZIP batch is finalized before moving to the next one, which reduces peak memory usage and the risk of browser crashes on accounts with many chats.

**Example**: 1,247 chats with `#inZip = 50` → 25 ZIP files.

Each batch is independently usable and contains its own `INDEX.md`. `Upload/` and `Download/` folders remain associated with the correct chat.

### Account name in ZIP filenames

When the account name is available from the active ChatGPT session, it is included in the filenames of an ALL Full Chat export. A safe fallback name is used if the account name cannot be resolved.

```text
Export ALL Full Chat - AccountName__export_YYYY-MM-DD-HH-MM-SS__part-001-of-025.zip
```

## Export structure

**Full Chat export**

```text
ChatName__export_YYYY-MM-DD-HH-MM-SS.zip
└── ChatName__export_YYYY-MM-DD-HH-MM-SS/
    ├── ChatName__export_YYYY-MM-DD-HH-MM-SS.md
    ├── Upload/
    └── Download/
```

**ALL Full Chat export**

```text
Export ALL Full Chat - AccountName__export_...__part-001-of-025.zip
├── INDEX.md
├── Chat 001/
│   ├── Chat 001__export_....md
│   ├── Upload/
│   └── Download/
├── Chat 002/
│   ├── Chat 002__export_....md
│   ├── Upload/
│   └── Download/
└── ...
```

**Full Project export**

```text
Full Project - ProjectName__export_YYYY-MM-DD-HH-MM-SS.zip
├── INDEX.md
├── Project - ProjectName - Chat01__export_.../
│   ├── Project - ProjectName - Chat01__export_....md
│   ├── Upload/
│   └── Download/
└── Project - ProjectName - Chat02__export_.../
    ├── Project - ProjectName - Chat02__export_....md
    ├── Upload/
    └── Download/
```

## Batching — worked example

`Number of chats to export per ZIP` / `#inZip` applies to **Export Full Project** and **Export ALL Full Chat**.

| Chats in Project | `#inZip` | Result |
|---|---|---|
| 12 | 5 | 3 ZIPs: 5 + 5 + 2 chats |
| 5 | 5 | 1 ZIP: 5 chats |
| 13 | 5 | 3 ZIPs: 5 + 5 + 3 chats |

Each batch is finalized before the next one starts.

## Related documentation

| Document | Content |
|---|---|
| [`INSTALL.md`](INSTALL.md) | Installation for Brave / Chrome / Chromium |
| [`PRIVACY.md`](PRIVACY.md) | Data processed, export destination |
| [`SECURITY.md`](SECURITY.md) | Security model, download validation |
| [`DONATE.md`](DONATE.md) | Voluntary project support |
| [`LICENSE`](LICENSE) | NoXoZ Personal License v1.0 |
| `ChatGPT-Export_v7.0.6_Product_Guide.pdf` | Full product guide (batching, examples, version history) |

---

<div align="center">

© 2026 Bruno DELNOZ / NoXoZ.be — All rights reserved.

</div>


## Generic UI shell (v7.0.3)

`BUTTON <-> MINI <-> MAXI USER <-> MAXI DEV` — one level per arrow. All modes remember position; MINI and both MAXI modes remember independent sizes. Toolbar reopens the last mode. Fresh idle tabs are hidden; Always Visible and live batch restoration retain their previous behavior. Reload X restores geometry and mode without resetting preferences. See `ui/GENERIC_UI_SPECIFICATIONS.md` and `ui/README.md`. The host retains its own theme and business callbacks. The versioned Generic UI ZIP is an immutable source artifact, not a runtime script.

## p31 — Copy MD to Clipboard

The **Copy MD to Clipboard** toggle is ON by default and is available in MINI, MAXI USER and MAXI DEV when the current-chat FULL export is selected. Start Export retains the normal ZIP workflow, then copies the exact Markdown included in that archive to the system clipboard. The compact EXP button also follows this preference when it forces a current-chat FULL export. OFF preserves ZIP-only behavior. START, END, Full Project, ALL Full Chat and Project Sources never copy Markdown automatically. The preference is stored locally. If the browser refuses clipboard access (for example, the page is not focused), the ZIP is retained and a separate clipboard error is reported. The new `clipboardWrite` permission allows copying after a long export.
