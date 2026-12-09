# NoXoZ Generic UI Behavior — v7.0.3

## 1. Scope and immutable distribution

- **1.1.** This is the reusable browser-extension display standard for Brave, Chrome and Chromium. The application owns all product actions, external APIs, file operations and job lifecycles; the Generic UI owns the shared display contract and reusable components.
- **1.2.** The reference package is `NoXoZ_GENERIC_UI_v7.0.3.zip`. Keep it unchanged in the `ui/` directory of every receiving extension. The standalone delivered ZIP and the embedded ZIP must be byte-identical.
- **1.3.** Extract the generic modules without editing them. Put host-specific adapters, configuration overrides, palettes and business logic outside the immutable source ZIP. Do not fork the standard silently.
- **1.4.** Only an explicit user instruction specifically authorizing a Generic UI evolution permits changes. Any extension-development chat may implement such an authorized evolution, with a new versioned Generic UI ZIP and consolidated specifications. That new ZIP becomes the immutable reference when distributed; no chat is the exclusive source owner.

## 2. Display modes, navigation and initial visibility

- **2.1.** Four logical levels: BUTTON, MINI, MAXI USER, MAXI DEV.
- **2.2.** `<` and `>` move exactly one level backward/forward, without wraparound. No dot toggle or double-click mode switching. Arrows are on the controls row below the title in MINI and MAXI. BUTTON retains its compact expansion arrow.
- **2.3.** First idle startup is hidden; first toolbar opening without a remembered mode is MINI. Subsequent toolbar Hide / Show restores the last mode, position and dimensions, not MINI unconditionally. BUTTON is included.
- **2.4.** An ordinary refresh hides the UI when Always Visible is OFF and no batch is active. An idle tab explicitly hidden via the toolbar stays hidden. An active multi-page host operation forces visibility to preserve progress and Stop access; the historical active-batch toolbar hide restriction remains.
- **2.5.** Reload X is the existing extension reload action, not a reset. Save and restore the exact logical mode, position and dimensions after the extension/page reload. Reload X is available in MAXI DEV; User/Dev transitions retain their original semantics.

## 3. Geometry and persistence

- **3.1.** First use of each mode defaults to bottom-left, 8 px safe margin. Clamp restored geometry to the viewport when necessary.
- **3.2.** All modes are draggable. MINI, MAXI USER and MAXI DEV have eight edge/corner resize handles; BUTTON is fixed-size. No usability-oriented minimum: technical floor 24 × 24 px for resizable modes. Content can be clipped or scrolled at very small sizes.
- **3.3.** Save independent position and dimension records for each logical mode. Restore on Hide / Show, transitions, navigation, Reload X and restart. MINI keeps its intrinsic first-use size; MAXI defaults retain the host's established widths and use the useful viewport height.
- **3.4.** Persist the Always Visible preference, last mode and split ratio in host extension local storage; retain per-tab visibility/mode in session storage when available. Host is responsible for storage and operation state. Do not reset geometry during ordinary updates.

## 4. Always Visible (VIS)

- **4.1.** Generic control in the upper-right of the title row in MINI, MAXI USER and MAXI DEV. MINI displays `VIS`; both MAXI modes display `Always Visible`. Retain the existing visibility toggle in BUTTON with the compact VIS label.
- **4.2.** Compact rounded rectangle, intentionally smaller than ordinary buttons, minimal text-to-border padding. The border follows the host's button border token; pastel red `#E9A5A5` means OFF, pastel green `#A8D5B5` means ON. Accessible pressed state and tooltip. OFF by default, preserving existing stored preferences.
- **4.3.** ON restores a previously visible panel after navigation or refresh in the same tab. OFF preserves hidden-on-refresh behavior when idle. Active batch restoration takes precedence independently of the preference. A browser document replacement can briefly remove the UI; this is not a browser-level overlay.

## 5. MAXI DEV splitter

- **5.1.** A horizontal draggable line immediately above the Developer Mode section, using the host extension's outline color and width (`--noxoz-outline-color`, `--noxoz-outline-width`). The larger transparent hit area does not increase the visible line thickness.
- **5.2.** Drag up to enlarge Developer and reduce User; drag down to enlarge User and reduce Developer. Both sections scroll independently. Keyboard Up/Down also adjusts the focused separator.
- **5.3.** Persist its relative position so it restores after mode changes, Hide / Show and reload/navigation, even if the outer panel dimensions change. Only MAXI DEV has this separator.

## 6. Shared components and host theme

- **6.1.** The generic shell provides structural dimensions, shapes, spacing and controls. The host extension retains its principal colors, outline and palette. Supply theme overrides outside the immutable package. VIS state colors and the established support-button design are shared component styles.
- **6.2.** Generic heading displays the host-supplied extension name, mandatory `@NoXoZ.be` signature and dynamic version. MINI retains the compact signature/version footer.
- **6.3.** Generic Developer Mode heading with Clear Log, Copy Log and Export Log actions; host supplies the log data and action handlers. Reload X, mode controls and their semantics are generic.
- **6.4.** Generic support link in MINI below the footer and in MAXI after primary product actions, before Developer Mode. It retains the established NoXoZ support design and configured Stripe link; no network access until clicked. Host can set the support URL outside this package.
- **6.5.** Generic Target Folder row: label, current folder/status, Pick and Clear buttons. Host provides actual directory selection, permissions, persistence and use of the folder. Render it in the Developer section.
- **6.6.** Business controls such as timeout, chat export, attachments, Markdown, ZIP creation, clipboard export and API access remain outside the generic implementation.

## 7. Implementation and integration

- **7.1.** Load `generic-ui-config.js`, then `generic-ui.js`, then the host content script; load `generic-ui.css` with the host theme. Generic selectors recognize `[data-noxoz-ui]` on the host widget; the reference class names use the `cgx-` prefix as a legacy DOM contract, not a dependency on ChatGPT.
- **7.2.** The immutable config has default dimensions, margin and support URL. Set `window.NoXoZGenericUIHostConfig` in a separate host script before loading it to override safe margin, mode defaults or support URL. Do not modify the ZIP. Supply `name` and `version` to `header()`; version should come from the host manifest or its synchronized release constant.
- **7.3.** Use `logicalMode`, `applyLogicalMode`, `next`, `previous`, `storageKey`, `defaultSize`, `defaultPosition`, `clampPosition`, `clampSize`, `openRemembered`, `shouldRestoreVisibility` for shared state. Persist the host state and per-mode geometry; initialize `mode:'mini',dev:false,visible:false,alwaysVisible:false,developerSplit:null` on first use.
- **7.4.** Render using `header`, `navControls`, `visibilityButton`, `miniFooter`, `supportButton`, `targetFolder`, `developerHeader`, `resizeHandles` and `maxiLayout`. `maxiLayout(headerHtml,userHtml,devHtml,devEnabled,split)` places generic panes and handles; place MINI content inside `.noxoz-ui-mini-scroll` and include resize handles. Host supplies business HTML and binds `data-action` events. `toggleVisibilityPreference` updates state; `captureScroll`/`restoreScroll` preserve pane scroll during rerenders.
- **7.5.** Call `installGeometry(widget, host)` once per widget. Adapter implements `mode`, `clampSize`, `applyResizeBox(left,top,width,height)`, `applyPosition({left,top})`, `saveCurrentPosition`, `saveCurrentSize`, `saveState`, `setSplit(value)`; optional `suppressClick`. Host layout must position the widget fixed and set its width/height and outline. Use host stylesheet for primary colors and business elements. See README for integration and action bindings.
- **7.6.** No product API, data collection, telemetry or new browser permission is required by Generic UI itself.

## 8. Acceptance criteria

- **8.1.** Initial hidden -> MINI on first click; each subsequent idle hide/show restores all four modes and their geometry. Independent drag/resize, eight handles in three resizable modes, BUTTON fixed.
- **8.2.** VIS labels and compact pastel states correct; title/signature/version and support placement correct, Target Folder buttons dispatch host actions.
- **8.3.** Splitter works in both directions and restores after hide/show, mode change and navigation; independent pane scrolling. Reload X and VIS/live-operation restoration retain existing behavior.
- **8.4.** Verify host product actions, no new permissions and no business-logic regression. Validate against live browser pages before declaring production acceptance.
