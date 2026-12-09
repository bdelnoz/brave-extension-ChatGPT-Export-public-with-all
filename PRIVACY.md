<!--
DOCUMENT INFORMATION
Document Name: PRIVACY.md
Author: Bruno DELNOZ / @NoXoZ.be
Email: bruno.delnoz@protonmail.com
Version: v7.0.6
Date / Time: 2026-12-02 17:25 +0100
Project: ChatGPT Export
Short description: Existing project documentation preserved and synchronized to the current release.
-->

# Privacy — ChatGPT Export by NoXoZ.be v7.0.6

> Independent project. Not affiliated with, endorsed by, sponsored by, or officially connected to OpenAI.
> Author: Bruno DELNOZ / @NoXoZ.be

The extension processes ChatGPT content **locally, in the browser**, for export purposes only.

## Data processed

Depending on enabled options, the extension can process:

- rendered conversation text;
- chat and project titles;
- account/session information used to name ALL Full Chat ZIPs when available;
- uploaded filenames and retrievable bytes;
- Assistant file-offer filenames and retrievable bytes;
- chat lists and message metadata required to build ALL Full Chat batches and indexes.

## Data destination

Exports are written to local files saved/downloaded by the user. ALL Full Chat and Full Project exports are split into sequential ZIP batches according to `Number of chats to export per ZIP` / `#inZip`.

**The extension does not intentionally send exported conversation content** to a separate NoXoZ.be analytics, advertising, telemetry, or storage service.

## What the extension does not do

- No NoXoZ.be backend for exports.
- No analytics collection.
- No telemetry.
- No resale or sharing of data with third parties.

## User responsibility

Exported chats and bundled files can contain confidential information. It is the user's responsibility to secure the storage and sharing of the generated archives (see also `SECURITY.md`).

## Optional clipboard output

For current-chat FULL export, the locally stored `Copy MD to Clipboard` preference is ON by default. Following the normal ZIP save step, the same Markdown is written to the system clipboard; it is not sent to an external service by this feature. Disable the toggle if clipboard output is not wanted. Other export modes do not automatically copy content. Operating system clipboard managers or synchronization tools may retain clipboard contents.
