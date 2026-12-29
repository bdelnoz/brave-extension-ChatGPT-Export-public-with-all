<!--
DOCUMENT INFORMATION
Document Name: CHANGELOG.md
Author: Bruno DELNOZ / @NoXoZ.be
Email: bruno.delnoz@protonmail.com
Version: v7.0.8
Date / Time: 2026-12-29 03:09 +0100
Project: ChatGPT Export
Short description: Release history; previous source histories remain preserved.
-->

# Changelog

This external changelog is introduced in v7.0.5. Earlier entries below are reconstructed from the supplied README, specifications and historical guide; no missing release time is inferred.

## v7.0.8 — 2026-12-29 03:09 +0100 — Bruno DELNOZ / @NoXoZ.be

- Add four independent files-only actions to MINI, MAXI USER and MAXI DEV: all uploaded or all downloaded files from the current chat or project.
- Use fresh conversation metadata and ID-scoped project pagination without navigating through chats. No conversation Markdown or clipboard action; preserve regular export options.
- Build one dedicated ZIP per action, preserve same-name files, classify by conversation within a project, use the existing Save As / Downloads flow, and expose progress, cancellation and partial failures.
- Maintain Generic UI v7.0.3 byte-for-byte and retain previous export modes and permissions.

## v7.0.7 — 2026-12-29 00:31 +0100 — Bruno DELNOZ / @NoXoZ.be

- Resolve Full Project identity from the immutable project ID when its sidebar entry is absent (Pinned/Recent/collapsed Projects).
- Retrieve the actual name from the authenticated project detail and enumerate its chats with ID-scoped pagination. Reject incomplete or mismatched responses without starting a partial batch.
- Keep normal DOM discovery when the project link is present, Generic UI v7.0.3, export engine and permissions unchanged.

## v7.0.6 — 2026-12-02 17:25 +0100 — Bruno DELNOZ / @NoXoZ.be

- Fix host initialization of the Generic UI developer split (55/45) for missing or invalid saved ratios.
- Preserve valid saved ratios; allow MAXI title wrapping for visible version.
- Generic UI package, export engine and permissions unchanged.

## v7.0.5 — 2026-12-02 17:12 +0100 — Bruno DELNOZ / @NoXoZ.be

- Reinstalled the exact supplied Generic UI v7.0.3 package; no changes to its bytes.
- Synchronized release identification, project documentation, specifications and archive contents.
- No export engine change.

## v7.0.4

- Explicit assistant Markdown sandbox link collection; existing structured references, source IDs, payload validation and Generic UI retained. Authenticated downloads still require testing.

## v7.0.3

- Standardized Generic UI; persistent geometry, VIS, eight MINI resize handles, MAXI DEV splitter and reusable source package.

## v7.0.2

- Always Visible and active batch restoration after navigation.

## v7.0.1

- Project identity comparison based on immutable project ID.

## v7.0.0 p31 CLIPBOARD

- Optional exact Markdown clipboard copy for FULL current chat, ON by default.

## v7.0.0 p30

- Inline developer log clear, copy and export controls.

## v7.0.0 p28–p29

- Reusable UI shell and persistent panel geometry; resizing corrections.

## v7.0.0 p25–p27

- Full chat and project collection, visibility filtering and model metadata handling.

## v7.0.0

- Major baseline from v6.1.4 p24; preserves project source fix and export behavior.

## v6.1.4

- Full Project batch finalization; ALL batching preserved; p24 project-source official-flow fix.

## v6.1.3

- File-download and attachment URL validation improvements.

## v6.1.2

- ALL Full Chat batching, account-aware ZIP names and documentation updates.
