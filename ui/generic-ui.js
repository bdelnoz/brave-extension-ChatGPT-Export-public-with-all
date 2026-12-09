/*
 * NoXoZ Generic UI - generic-ui.js
 * Reusable display-state helpers. Contains no ChatGPT export logic.
 * Modes: BUTTON <-> MINI <-> MAXI USER <-> MAXI DEV.
 */
(function initNoXoZGenericUI(global) {
  'use strict';
  const cfg = global.NoXoZGenericUIConfig || { safeMargin: 8, modes: {} };
  const ORDER = Object.freeze(['button', 'mini', 'maxiUser', 'maxiDev']);

  function logicalMode(state) {
    if (state?.mode === 'button') return 'button';
    if (state?.mode === 'mini') return 'mini';
    if (state?.mode === 'maxi') return state?.dev ? 'maxiDev' : 'maxiUser';
    return 'mini';
  }

  function applyLogicalMode(state, mode) {
    if (!state || !ORDER.includes(mode)) return state;
    if (mode === 'button') { state.mode = 'button'; state.dev = false; }
    else if (mode === 'mini') { state.mode = 'mini'; state.dev = false; }
    else if (mode === 'maxiUser') { state.mode = 'maxi'; state.dev = false; }
    else if (mode === 'maxiDev') { state.mode = 'maxi'; state.dev = true; }
    return state;
  }

  function next(mode) {
    const i = ORDER.indexOf(mode);
    return i >= 0 && i < ORDER.length - 1 ? ORDER[i + 1] : null;
  }

  function previous(mode) {
    const i = ORDER.indexOf(mode);
    return i > 0 ? ORDER[i - 1] : null;
  }

  function storageKey(mode) {
    return ORDER.includes(mode) ? mode : 'mini';
  }

  function defaultSize(mode, viewportWidth, viewportHeight) {
    if (mode !== 'maxiUser' && mode !== 'maxiDev') return null;
    const spec = cfg.modes?.[mode] || {};
    const safe = Number(cfg.safeMargin || 8);
    const minWidth = Number(spec.minWidth || 248);
    const width = Math.max(minWidth, Math.min(Number(spec.defaultWidth || 274), viewportWidth - safe * 2));
    // First initialization uses all useful vertical space while staying inside viewport.
    const height = Math.max(260, viewportHeight - safe * 2);
    return { width: Math.round(width), height: Math.round(height) };
  }

  function defaultPosition(widgetWidth, widgetHeight, viewportWidth, viewportHeight) {
    const safe = Number(cfg.safeMargin || 8);
    return {
      left: safe,
      top: Math.max(safe, Math.round(viewportHeight - widgetHeight - safe))
    };
  }

  function clampPosition(pos, widgetWidth, widgetHeight, viewportWidth, viewportHeight) {
    const safe = Number(cfg.safeMargin || 8);
    const maxLeft = Math.max(safe, viewportWidth - widgetWidth - safe);
    const maxTop = Math.max(safe, viewportHeight - widgetHeight - safe);
    return {
      left: Math.max(safe, Math.min(Number(pos?.left) || safe, maxLeft)),
      top: Math.max(safe, Math.min(Number(pos?.top) || safe, maxTop))
    };
  }

  function shouldRestoreVisibility(alwaysVisible, wasVisible, activeOperation) {
    return Boolean(activeOperation || (alwaysVisible && wasVisible));
  }

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const signature = () => cfg.signature || '@NoXoZ.be';
  function openRemembered(state, tabMode) {
    applyLogicalMode(state, ORDER.includes(tabMode) ? tabMode : logicalMode(state));
    state.visible = true;
    return state;
  }
  function toggleVisibilityPreference(state) { state.alwaysVisible = !state.alwaysVisible; return state.alwaysVisible; }
  function visibilityButton(state, mode) {
    const on = Boolean(state.alwaysVisible);
    return `<button type="button" class="noxoz-ui-vis ${on?'on':'off'}" data-action="toggle-av" aria-pressed="${on}" aria-label="Always Visible" title="Always Visible: ${on?'ON':'OFF'}">${mode === 'mini' || mode === 'button' ? 'VIS' : 'Always Visible'}</button>`;
  }
  function navControls(mode) {
    return `<div class="noxoz-ui-nav"><button class="cgx-head-btn noxoz-ui-arrow" data-action="mode-down" title="Smaller display" ${previous(mode)?'':'disabled'}>&lt;</button><button class="cgx-head-btn noxoz-ui-arrow" data-action="mode-up" title="Larger display" ${next(mode)?'':'disabled'}>&gt;</button></div>`;
  }
  function header(state, {name, version}) {
    return `<div class="cgx-header" data-drag="true"><div class="cgx-title-row"><div class="cgx-title" title="${esc(name)} ${esc(signature())} - v${esc(version)}">${esc(name)}  ${esc(signature())} - v${esc(version)}</div>${visibilityButton(state,logicalMode(state))}</div><div class="cgx-controls-row"><button class="cgx-head-btn ${state.dev?'on':''}" data-action="toggle-dev">${state.dev?'User':'Dev'}</button>${state.dev?'<button class="cgx-head-btn reload" data-action="reload">Reload X</button>':''}<span class="cgx-spacer"></span>${navControls(logicalMode(state))}</div></div>`;
  }
  function miniFooter(version) { return `<div class="cgx-footer-mini">${esc(signature())}<br>v${esc(version)}</div>`; }
  function supportButton(mode) {
    return `<a class="cgx-donate-mini" href="${esc(cfg.supportUrl)}" target="_blank" rel="noopener noreferrer" title="Support this project via Stripe">${mode==='mini'?'♡  Support This Project':'♡  Click to Support This Project  ♡'}</a>`;
  }
  function developerHeader() { return `<div class="cgx-dev-header">
          <div class="cgx-dev-title">DEVELOPER MODE</div>
          <div class="cgx-dev-log-actions" aria-label="Developer log actions">
            <button class="cgx-dev-log-btn" data-action="clear-log" title="Clear Log" aria-label="Clear Log">×</button>
            <button class="cgx-dev-log-btn" data-action="copy-log" title="Copy Log" aria-label="Copy Log">⧉</button>
            <button class="cgx-dev-log-btn" data-action="export-log" title="Export Log" aria-label="Export Log">⇩</button>
          </div>
        </div>`; }
  function targetFolder(folder) {
    return `<div class="cgx-row target"><span class="cgx-label">Target Folder</span><span class="cgx-folder" title="${esc(folder)}">${esc(folder)}</span><button class="cgx-small" data-action="pick-folder">Pick</button><button class="cgx-small" data-action="clear-folder">Clear</button></div>`;
  }
  function resizeHandles() { return ['n','e','s','w','ne','nw','se','sw'].map(d=>`<span class="cgx-resize-handle cgx-resize-${d}" data-resize="${d}" title="Resize"></span>`).join(''); }
  function splitValue(value) { return typeof value==='number' && Number.isFinite(value) ? Math.max(0,Math.min(1,value)) : null; }
  function maxiLayout(head,user,dev,enabled,value) {
    const split=splitValue(value);
    return `${head}<div class="noxoz-ui-panes ${enabled?'has-dev':''}"${split!==null?' style="--noxoz-split:'+split+'"':''}><div class="noxoz-ui-user-pane" data-noxoz-scroll="user">${user}</div>${enabled?'<div class="noxoz-ui-splitter" data-noxoz-splitter role="separator" aria-orientation="horizontal" aria-label="Resize developer section" tabindex="0"></div><div class="noxoz-ui-dev-pane" data-noxoz-scroll="dev">'+dev+'</div>':''}</div>${resizeHandles()}`;
  }
  function captureScroll(widget) {
    return [...widget.querySelectorAll('[data-noxoz-scroll], .noxoz-ui-mini-scroll, .cgx-logs')].map(el=>[el.getAttribute('data-noxoz-scroll') || el.classList[0],el.scrollTop,el.scrollLeft]);
  }
  function restoreScroll(widget, records) {
    for (const el of widget.querySelectorAll('[data-noxoz-scroll], .noxoz-ui-mini-scroll, .cgx-logs')) {
      const record=records.find(r=>r[0]===(el.getAttribute('data-noxoz-scroll') || el.classList[0]));
      if(record) { el.scrollTop=record[1]; el.scrollLeft=record[2]; }
    }
  }
  function clampSize(mode,size,vw,vh) {
    const spec=cfg.modes?.[mode]||{}, safe=Number(cfg.safeMargin||8), mw=Number(spec.minWidth||24), mh=Number(spec.minHeight||24);
    const bound=(n,min,max,fallback)=>Number.isFinite(Number(n))?Math.max(min,Math.min(max,Math.round(Number(n)))):Math.max(min,Math.min(max,fallback));
    return {width:bound(size?.width,mw,Math.max(mw,vw-2*safe),Number(spec.defaultWidth||274)),height:bound(size?.height,mh,Math.max(mh,vh-2*safe),mode==='mini'?220:vh-2*safe)};
  }
  function installGeometry(widget, host) {
    let gesture=null;
    const doc=widget.ownerDocument;
    const setSplit=(value)=>{value=splitValue(value);if(value===null)return;host.setSplit(value);widget.querySelector('.noxoz-ui-panes')?.style.setProperty('--noxoz-split',value);};
    widget.addEventListener('pointerdown',e=>{
      if(e.button!==0 || gesture) return;
      const splitter=e.target.closest('[data-noxoz-splitter]'), handle=e.target.closest('[data-resize]');
      const rect=widget.getBoundingClientRect();
      if(splitter) {gesture={type:'split',id:e.pointerId};}
      else if(handle && host.mode()!=='button') {gesture={type:'resize',dir:handle.dataset.resize,id:e.pointerId,rect,x:e.clientX,y:e.clientY};}
      else if(!e.target.closest('button,input,textarea,select,a') && e.target.closest('[data-drag="true"],.cgx-title,.cgx-status,.cgx-button-shell')) {gesture={type:'drag',id:e.pointerId,rect,x:e.clientX,y:e.clientY};}
      if(!gesture)return;
      e.preventDefault();e.stopPropagation();try{widget.setPointerCapture(e.pointerId);}catch{}
    },true);
    doc.addEventListener('pointermove',e=>{
      if(!gesture || gesture.id!==e.pointerId)return;
      e.preventDefault();e.stopPropagation();
      if(gesture.type==='split') {
        const pane=widget.querySelector('.noxoz-ui-panes');if(!pane)return;
        const r=pane.getBoundingClientRect();setSplit((e.clientY-r.top)/Math.max(1,r.height));gesture.moved=true;return;
      }
      const {rect,x,y,dir}=gesture,dx=e.clientX-x,dy=e.clientY-y;
      if(!gesture.moved && Math.abs(dx)+Math.abs(dy)<=2)return;gesture.moved=true;
      if(gesture.type==='drag'){host.applyPosition({left:rect.left+dx,top:rect.top+dy});return;}
      const size=host.clampSize({width:rect.width+(dir.includes('e')?dx:dir.includes('w')?-dx:0),height:rect.height+(dir.includes('s')?dy:dir.includes('n')?-dy:0)});
      host.applyResizeBox(dir.includes('w')?rect.right-size.width:rect.left,dir.includes('n')?rect.bottom-size.height:rect.top,size.width,size.height);
    },true);
    const finish=async e=>{if(!gesture || gesture.id!==e.pointerId)return;const g=gesture;gesture=null;if(!g.moved)return;host.suppressClick?.();if(g.type!=='split'){host.saveCurrentPosition();if(g.type==='resize')host.saveCurrentSize();}await host.saveState();};
    doc.addEventListener('pointerup',finish,true);doc.addEventListener('pointercancel',finish,true);
    widget.addEventListener('keydown',async e=>{if(!e.target.closest('[data-noxoz-splitter]')||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const pane=widget.querySelector('.noxoz-ui-panes'),user=widget.querySelector('.noxoz-ui-user-pane');if(pane&&user){setSplit(user.offsetHeight/Math.max(1,pane.offsetHeight)+(e.key==='ArrowUp'?-.05:.05));await host.saveState();}});
  }

  global.NoXoZGenericUI = Object.freeze({
    shouldRestoreVisibility, openRemembered, toggleVisibilityPreference, visibilityButton, navControls, header, miniFooter, supportButton, developerHeader, targetFolder, resizeHandles, maxiLayout, captureScroll, restoreScroll, clampSize, installGeometry,
    ORDER, logicalMode, applyLogicalMode, next, previous, storageKey,
    defaultSize, defaultPosition, clampPosition
  });
}(window));
