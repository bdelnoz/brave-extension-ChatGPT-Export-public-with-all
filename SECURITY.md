<!--
DOCUMENT INFORMATION
Document Name: SECURITY.md
Author: Bruno DELNOZ / @NoXoZ.be
Email: bruno.delnoz@protonmail.com
Version: v7.0.6
Date / Time: 2026-12-02 17:25 +0100
Project: ChatGPT Export
Short description: Existing project documentation preserved and synchronized to the current release.
-->

# Security — ChatGPT Export by NoXoZ.be v7.0.6

> Independent project. Not affiliated with, endorsed by, sponsored by, or officially connected to OpenAI.
> Author: Bruno DELNOZ / @NoXoZ.be

ChatGPT Export is a fully local browser extension.

## Security model

- No NoXoZ.be export backend.
- No analytics SDK.
- No telemetry endpoint.
- Exports are generated locally as Markdown/ZIP files.
- File bundling can access eligible ChatGPT/OpenAI-hosted resources associated with the active browser session.
- `ALL Full Chat` is processed sequentially and split into ZIP batches to limit peak in-memory archive size.

## Download validation

The exporter **rejects** generic ChatGPT HTML viewer pages when a real non-HTML file is expected.

This prevents a page viewer from being incorrectly saved as a Markdown, ZIP, PDF, image, or other generated file.

## Sensitive data

Exported chats and bundled files can contain confidential information. Generated ZIP archives should be stored and shared with care.

## Reporting a security issue

Any vulnerability should be reported directly to the author:

**Bruno DELNOZ** — bruno.delnoz@protonmail.com

## Clipboard permission

The `clipboardWrite` permission enables the optional current-chat FULL Markdown copy after an asynchronous ZIP export. The extension does not request `clipboardRead` for this feature. The copy option defaults to ON; disable it when exporting sensitive content on a shared system or one with clipboard history/sync enabled. A clipboard error is reported independently of the ZIP save.
