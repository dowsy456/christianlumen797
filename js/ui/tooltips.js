/* One tooltip portal for app-owned controls. Never traverse activity/preview
 * iframes, capitalize user content, or replace the interactive rich tooltips. */
(function (App) {
  "use strict";
  const CONTROL = 'button, [role="button"], a[aria-label]';
  const FACE = '[data-avatar-display-name], [data-avatar-usercode]';
  const IDENTITY_CONTROL = '.member-row, .user-profile-classmate, .sched-person-card, .ping-item, .music-user-card, .calendar-author-button:not(:disabled), #room-search-suggestions > button';
  const CANDIDATE = `${CONTROL}, ${FACE}, .user-profile-classmate, [title], [data-tooltip], [data-ui-tooltip]`;
  const RICH = '.bubble-time, .call-viewers-eye, .member-activity-more, .member-activities, [data-sched-class-hover], [data-ui-tooltip="off"]';
  const DESCRIPTIVE = '#btn-time-display, #btn-sidebar-call-open, .me-pill-dock, .sched-preview-btn, [data-media-zoom="reset"], [data-tooltip-descriptive]';
  const PRESERVE_CASE = '[data-tooltip-preserve-case], [data-calendar-tooltip], .room-row, [data-room-row], .sidebar-call-summary, .me-pill-dock, .spotify-play, .sticker-tile, .database-toggle, [data-db-action], [data-usercode], [data-avatar-usercode], [data-sticker-id], [data-html-options-id], [data-color-swatch], .file-remove, .att-dl, .att-media, .att-video-card, .ping-item';
  const minorWords = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'per', 'the', 'to', 'via', 'vs']);
  const labels = new WeakMap();
  const symbols = new Map([['×', 'Close'], ['✕', 'Close'], ['✖', 'Close'], ['+', 'Add'], ['−', 'Remove'], ['…', 'More Options'], ['...', 'More Options'], ['↻', 'Refresh'], ['‹', 'Previous'], ['›', 'Next']]);
  const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
  const set = (el, name, value) => { if (el.getAttribute(name) !== value) el.setAttribute(name, value); };

  // For short application action labels only. Mixed-case names and acronyms
  // survive; content-bearing tooltips opt out or use the protected selectors.
  App.uiTitleCase = function (value) {
    const words = clean(value).split(' ');
    return words.map((word, i) => {
      const lower = word.toLowerCase();
      if (i > 0 && i < words.length - 1 && minorWords.has(lower)) return lower;
      return word.replace(/^([^\p{L}]*)(\p{L})/u, (_, prefix, letter) => prefix + letter.toUpperCase());
    }).join(' ');
  };

  function visibleWords(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const words = [];
    while (walker.nextNode()) {
      const node = walker.currentNode, parent = node.parentElement;
      if (!parent || !clean(node.nodeValue) || parent.closest('svg, [hidden], [aria-hidden="true"], .sr-only, .visually-hidden')) continue;
      let visible = true;
      for (let part = parent; part && el.contains(part); part = part.parentElement) {
        const style = getComputedStyle(part);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0' || (part !== el && parseFloat(style.width) <= 1 && style.overflow === 'hidden')) { visible = false; break; }
      }
      if (visible) words.push(node.nodeValue);
    }
    return clean(words.join(' '));
  }

  // Each label belongs to one face. A message can also contain a reply and
  // several readers, even when the very same person appears in all three.
  const identityLabels = [
    ['.message-seen-avatars', null], ['.user-profile-classmate', null],
    ['.poll-voter', '.poll-user-name'], ['.system-message', '.system-message-name'],
    ['.reply-preview', '.reply-preview-author'], ['.msg-row', ':scope > .bubble > .bubble-top > .bubble-name'],
    ['.reply-target-row', '.reply-target-name'], ['.member-row', '.member-name'],
    ['.me-pill-dock', '.me-name'], ['.user-profile-body', '.user-profile-display'],
    ['.sched-person-card', '.sched-person-name'], ['.sched-view-head', '.sched-person-title'],
    ['.call-participant', '.call-participant-name'], ['.call-share-overlay', '.call-share-name'],
    ['.people-tooltip-person', ':scope > span:last-child'], ['.room-activity-player', '[data-display-name-usercode]'],
    ['.ping-item', '.ping-item-name'], ['#room-search-suggestions > button', ':scope > span:last-child'],
    ['.music-user-card', '.music-card-name'], ['.music-user-heading', 'h1'],
    ['.calendar-author-button', '.calendar-author-username'], ['.html-hub-card-owner', '.html-hub-owner-username'],
    ['.sticker-viewer-uploader', '[data-username-usercode]']
  ];
  const scopes = identityLabels.map(([scope]) => scope).join(',');
  function associatedNameIsVisible(face, name, inspectLayout) {
    const row = face.closest(scopes);
    if (!row) return false;
    const selector = identityLabels.find(([scope]) => row.matches(scope))?.[1];
    const label = selector && row.querySelector(selector);
    if (!label) return false;
    // Select only the name, even when a handle or “'s Camera” shares its line.
    const first = label.firstChild;
    if (first?.nodeType !== Node.TEXT_NODE) return false;
    const text = first.textContent.trimStart();
    if (!(text.trimEnd() === name || text.startsWith(name + "'s ") || text.startsWith(name + "’s "))) return false;
    // Rendering a scrollback never measures every author's label. Only the
    // currently pointed-at or keyboard-focused identity needs its geometry.
    if (!inspectLayout) return true;
    if (label.closest('[hidden], .sr-only, .visually-hidden') || !label.getClientRects().length) return false;
    if (label.checkVisibility && !label.checkVisibility({checkOpacity:true, checkVisibilityCSS:true})) return false;
    const range = document.createRange(), start = first.length - text.length;
    range.setStart(first, start); range.setEnd(first, start + name.length);
    const rect = range.getBoundingClientRect();
    let left = Math.max(rect.left, 0), right = Math.min(rect.right, innerWidth);
    let top = Math.max(rect.top, 0), bottom = Math.min(rect.bottom, innerHeight);
    // A truncated name is still a visible identity. Only suppress its caption
    // as a source of context when the entire text is clipped out.
    for (let part = label; part; part = part.parentElement) {
      const style = getComputedStyle(part);
      if (style.visibility !== 'visible' || style.opacity === '0') return false;
      if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
        const bounds = part.getBoundingClientRect();
        if (style.overflowX !== 'visible') { left = Math.max(left, bounds.left); right = Math.min(right, bounds.right); }
        if (style.overflowY !== 'visible') { top = Math.max(top, bounds.top); bottom = Math.min(bottom, bounds.bottom); }
      }
    }
    return right - left > 1 && bottom - top > 1;
  }

  function avatarTooltip(el, action, explicit, inspectLayout) {
    const face = el.matches(FACE) ? el : el.matches(IDENTITY_CONTROL) ? el.querySelector(FACE) : null;
    if (!face || face.closest('[data-media-preview]')) return null;
    const code = face.dataset.avatarUsercode || face.dataset.usercode;
    const profile = code && App.getCachedPublicProfile?.(code);
    const legacy = action.match(/^(?:open|view) (?:profile for (.+)|(.+)['’]s profile)$/i);
    const name = face.closest('[data-avatar-display-name]')?.dataset.avatarDisplayName || profile?.displayName || profile?.username ||
      (legacy && !/^user$/i.test(legacy[2]) && (legacy[1] || legacy[2])) || (!/^(?:open|view)\b.*\bprofile\b/i.test(explicit) && explicit);
    if (!name) return '';
    if (el.classList.contains('user-profile-classmate')) set(el, 'aria-label', name);
    return associatedNameIsVisible(face, name, inspectLayout) ? '' : name;
  }

  function normalize(el, inspectLayout = false) {
    if (!el?.matches?.(CANDIDATE) || el.matches('iframe, object, embed') || el.closest('[contenteditable="true"], [data-user-content]')) return '';
    if (el.closest(".auth-view, .auth-notice")) {
      el.removeAttribute("title"); el.removeAttribute("data-tooltip");
      el.removeAttribute("data-ui-tooltip"); labels.delete(el); return "";
    }
    const native = clean(el.getAttribute('title'));
    const explicit = clean(el.getAttribute('data-tooltip'));
    const state = labels.get(el) || {};
    const aria = clean(el.getAttribute('aria-label'));
    const identity = avatarTooltip(el, aria || native || explicit, explicit, inspectLayout);
    if (identity !== null && !el.matches(RICH)) {
      if (native && el.matches(CONTROL) && !aria && !el.hasAttribute('aria-labelledby')) set(el, 'aria-label', native);
      el.removeAttribute('title');
      if (inspectLayout) return identity;
      if (identity) { set(el, 'data-tooltip', identity); set(el, 'data-ui-tooltip', 'on'); }
      else { el.removeAttribute('data-tooltip'); el.removeAttribute('data-ui-tooltip'); }
      return identity;
    }
    if (state.aria && aria !== state.aria && explicit === state.rendered && !native) {
      for (const key of ['explicit', 'native']) if (state[key]?.toLowerCase() === state.aria.toLowerCase()) state[key] = '';
    }
    state.aria = aria;
    if (explicit && explicit !== state.rendered) { state.explicit = explicit; state.native = ''; }
    if (native) { state.native = native; state.explicit = ''; }
    labels.set(el, state);
    const isControl = el.matches(CONTROL);
    if (native) {
      if (isControl && !el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby')) set(el, 'aria-label', native);
      el.removeAttribute('title');
    }
    // Dismiss controls and message content need no hover explanation. Keep
    // accessible names and nested download/playback actions independently usable.
    const closeAction = isControl && !el.matches("#btn-sidebar-call-open") && (el.matches('#btn-modal-close, #btn-cancel-edit, .file-remove') || /^(?:close|dismiss)\b/i.test(aria || explicit || native) || el.matches('.modal-close:not(.sticker-save-action):not([aria-label*="Expand"]):not([aria-label*="Chat"]), .overlay-close, .file-remove, .user-profile-close, .voice-close, .chat-popup-close, .reply-bar-close') && /close|dismiss|remove/i.test(aria || explicit || native));
    const contentSurface = el.matches('.att-item, .att-file, .att-media, .att-media-card, .att-video-card, .sticker-message') || (!!el.closest('.att-item, .sticker-message') && !isControl && !el.closest('.att-dl'));
    if (closeAction || contentSurface) {
      el.removeAttribute('data-tooltip'); el.removeAttribute('data-ui-tooltip');
      labels.delete(el);
      return '';
    }
    if (el.matches(RICH)) return '';
    const text = isControl ? visibleWords(el) : '';
    const letterIcon = /^[A-Za-z]$/.test(text) && clean(el.getAttribute('aria-label')).toLowerCase() !== text.toLowerCase();
    const hasWords = /[\p{L}\p{N}]/u.test(text) && !symbols.has(text) && !letterIcon;
    if (isControl && hasWords && !el.matches(DESCRIPTIVE)) {
      el.removeAttribute('data-tooltip');
      el.removeAttribute('data-ui-tooltip');
      return '';
    }
    let label = state.explicit || state.native || (isControl ? aria : '');
    if (!label && isControl) {
      label = clean(el.querySelector('svg title')?.textContent || el.querySelector('img[alt]')?.getAttribute('alt')) || symbols.get(text) || '';
    }
    if (!label) return '';
    const content = !isControl || el.matches(PRESERVE_CASE) || el.matches('#btn-time-display') || /[.!?](?:\s|$)|\n/.test(label);
    if (!content) label = App.uiTitleCase(label);
    if (isControl && !el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby')) set(el, 'aria-label', label);
    state.rendered = label;
    set(el, 'data-tooltip', label);
    set(el, 'data-ui-tooltip', 'on');
    return label;
  }

  App.refreshTooltips = function (root = document) {
    if (root.nodeType === 1) normalize(root);
    root.querySelectorAll?.(CANDIDATE).forEach(el => normalize(el));
  };

  // All tooltips should have the same hover and unhover animation. Allow both
  // transitions to paint before hiding a surface, including rapid re-entry.
  const hideTimers = new WeakMap();
  App.setTooltipVisible = function (surface, visible, visibleClass = 'is-visible') {
    clearTimeout(hideTimers.get(surface));
    hideTimers.delete(surface);
    if (visible) {
      if (surface.hidden) {
        surface.hidden = false;
        void surface.offsetWidth;
      }
      surface.classList.add(visibleClass);
    } else {
      surface.classList.remove(visibleClass);
      if (surface.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) surface.hidden = true;
      else hideTimers.set(surface, setTimeout(() => { surface.hidden = true; hideTimers.delete(surface); }, 130));
    }
  };

  App.register('ui/tooltips', function initializeTooltips() {
    const tip = document.createElement('div');
    tip.id = 'sidebar-tooltip';
    tip.className = 'sidebar-tooltip';
    tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
    let anchor = null;
    let quietFace = null;
    let source = 'pointer';
    let watchedRow = null;
    const layoutObserver = new MutationObserver(() => { if (anchor || quietFace) show(anchor || quietFace); });
    function watchIdentityLayout(hit) {
      const row = hit?.matches(`${FACE}, ${IDENTITY_CONTROL}`) ? hit.closest(scopes) : null;
      if (watchedRow === row) return;
      watchedRow = row;
      layoutObserver.disconnect();
      if (!row) return;
      const attributes = {attributes:true, attributeFilter:['class', 'style']};
      layoutObserver.observe(row, {...attributes, subtree:true});
      for (let part = row.parentElement; part; part = part.parentElement) layoutObserver.observe(part, attributes);
    }
    function hide() {
      quietFace = null;
      watchIdentityLayout(null);
      if (anchor) {
        const ids = (anchor.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== tip.id);
        if (ids.length) anchor.setAttribute('aria-describedby', ids.join(' ')); else anchor.removeAttribute('aria-describedby');
      }
      anchor = null;
      tip.classList.remove('is-visible');
    }
    App.hideAppTooltip = hide;
    function show(target, trigger = source) {
      if (document.body.dataset.mode !== "chat") return hide();
      // The status text has its own details action. Every part of the summary
      // describes the same live connection when hovered or focused.
      const avatar = target?.closest?.(`${FACE}, .user-profile-classmate`);
      const control = target?.closest?.(`[data-calendar-tooltip], ${CONTROL}, [data-ui-tooltip]`);
      const hit = avatar ? (control && avatar.contains(control) ? control : avatar) : target?.closest?.('#btn-sidebar-call-open') || control;
      if (!hit || !hit.isConnected || hit.closest('[hidden], [inert]') || hit.matches(RICH) || !hit.getClientRects().length) return hide();
      const calendar = hit.hasAttribute('data-calendar-tooltip');
      if (calendar && hit.scrollWidth <= hit.clientWidth && hit.scrollHeight <= hit.clientHeight) return hide();
      const label = calendar ? hit.getAttribute('data-tooltip') : normalize(hit, true);
      if (!label) {
        hide();
        if (hit.matches(`${FACE}, ${IDENTITY_CONTROL}`)) { quietFace = hit; source = trigger; watchIdentityLayout(hit); }
        return;
      }
      if (anchor !== hit) hide();
      anchor = hit; source = trigger;
      watchIdentityLayout(hit);
      tip.classList.toggle('calendar-full-note-tooltip', calendar);
      if (tip.textContent !== label) tip.textContent = label;
      const ids = new Set((hit.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
      ids.add(tip.id); set(hit, 'aria-describedby', [...ids].join(' '));
      const rect = hit.getBoundingClientRect(), bounds = tip.getBoundingClientRect(), viewport = window.visualViewport;
      const x = viewport?.offsetLeft || 0, y = viewport?.offsetTop || 0;
      const width = viewport?.width || innerWidth, height = viewport?.height || innerHeight;
      let left = rect.left + (rect.width - bounds.width) / 2, top = rect.top - bounds.height - 9;
      if (top < y + 8) top = rect.bottom + 9;
      left = Math.max(x + 8, Math.min(left, x + width - bounds.width - 8));
      top = Math.max(y + 8, Math.min(top, y + height - bounds.height - 8));
      tip.style.left = `${Math.round(left)}px`; tip.style.top = `${Math.round(top)}px`;
      tip.classList.add('is-visible');
    }
    App.showAppTooltip = show;
    document.addEventListener('pointerover', event => { if (event.pointerType !== 'touch') show(event.target, 'pointer'); });
    document.addEventListener('pointerout', event => { const current = anchor || quietFace; if (source === 'pointer' && current && !current.contains(event.relatedTarget)) hide(); });
    document.addEventListener('focusin', event => { if (event.target.matches?.(':focus-visible')) show(event.target, 'focus'); });
    document.addEventListener('focusout', event => { const current = anchor || quietFace; if (current && !current.contains(event.relatedTarget)) hide(); });
    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('pointercancel', hide, true);
    document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
    document.addEventListener('scroll', hide, { passive: true, capture: true });
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('blur', hide);
    function refreshPosition() {
      const current = anchor || quietFace;
      hide();
      if (current?.matches(source === 'focus' ? ':focus-visible' : ':hover')) show(current);
    }
    window.addEventListener('resize', () => { App.refreshTooltips(); refreshPosition(); }, { passive: true });
    window.visualViewport?.addEventListener('resize', refreshPosition, { passive: true });
    window.visualViewport?.addEventListener('scroll', hide, { passive: true });
    App.refreshTooltips();
    const pending = new Set();
    let scheduled = false;
    const enqueue = node => { if (node?.nodeType === 1 && !tip.contains(node)) pending.add(node); };
    // Reconcile only changed subtrees, rather than rescanning the app whenever
    // a chat timestamp or live status changes. Own writes are idempotent.
    new MutationObserver(records => {
      let refreshCurrent = false;
      for (const record of records) {
        if (tip.contains(record.target)) continue;
        refreshCurrent = true;
        if (record.type === 'childList') record.addedNodes.forEach(enqueue);
        enqueue(record.target.nodeType === 1 ? record.target.closest(CONTROL) || (record.type === 'attributes' ? record.target : null) : record.target.parentElement?.closest(CONTROL));
      }
      if (scheduled || (!pending.size && !(refreshCurrent && (anchor || quietFace)))) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        const changes = [...pending]; pending.clear();
        changes.forEach(node => { if (node.isConnected) App.refreshTooltips(node); });
        if (anchor || quietFace) show(anchor || quietFace);
      });
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'data-tooltip', 'data-avatar-display-name', 'aria-label', 'hidden', 'aria-hidden'] });
  });
})(globalThis.ChatApp);
