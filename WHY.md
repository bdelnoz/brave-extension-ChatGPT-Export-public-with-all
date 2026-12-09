<!--
DOCUMENT INFORMATION
Document Name: WHY.md
Author: Bruno DELNOZ / @NoXoZ.be
Email: bruno.delnoz@protonmail.com
Version: v7.0.6
Date / Time: 2026-12-02 17:25 +0100
Project: ChatGPT Export
Short description: Project rationale, design and limitations.
-->

# Why ChatGPT Export exists

1. **Purpose.** Create readable, portable local archives of ChatGPT conversations, projects and account history.
2. **Design.** Markdown is searchable and independently readable. Indexed ZIP batches bound peak memory and group attachments with their source conversations.
3. **Privacy.** Processing stays in the browser; the extension has no separate export backend or telemetry. The optional donation link is user initiated.
4. **UI reuse.** The immutable Generic UI separates presentation and geometry from the host export logic, making common controls reusable without replacing business behavior.
5. **Limits.** ChatGPT backend availability, authentication, expired file links and browser memory affect export success. Not all server-side files are retrievable. Live browser compatibility must be verified.
