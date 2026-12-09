/* chat/message-menu: methods register before ordered initialization. */
(function (App) {
  "use strict";
App.MESSAGE_PIN_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 3 6 0-1 6 3 4v2H7v-2l3-4-1-6ZM12 15v6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
App.getMessagePinIcon = function () {
  return App.MESSAGE_PIN_ICON;
};
App.syncMessagePinMenu = function (message) {
  if (!message?._key || App.msgMenuCtx?.key !== message._key) return;
  App.msgMenuCtx.message = message;
  const button = App.msgMenuEl?.querySelector('[data-act="pinMessage"]');
  if (button) button.querySelector('.msg-menu-label').textContent = message.pinned ? "Unpin" : "Pin";
};
App.syncRetainedPinnedMessage = async function (room, key) {
  const source = await App.db.ref(`messages/${room}/${key}`).once("value");
  const message = source.val();
  if (!message?.pinned) return;
  return App.db.ref(`pinnedMessages/${room}/${key}`).transaction(current => {
    // Never recreate a pin removed concurrently by another participant.
    if (current === null) return null;
    if (!current || JSON.stringify(current) === JSON.stringify(message)) return;
    return message;
  }, undefined, false);
};
App.toggleMessagePin = async function (context, desired = null) {
  const room = App.sanitizeRoomCode(context?.roomId || App.currentRoomId), key = String(context?.key || "");
  if (!App.currentUser || !room || !key || /[.#$\[\]/\u0000-\u001f]/.test(key)) return;
  const [live, pin] = await Promise.all([App.db.ref(`messages/${room}/${key}`).once("value"), App.db.ref(`pinnedMessages/${room}/${key}`).once("value")]);
  const message = live.val() || pin.val();
  if (!message) return;
  const pinned = desired === null ? !!(pin.exists() || message.pinned) : !desired;
  const { _key, ...clean } = message;
  const next = { ...clean, pinned: !pinned };
  // A separate retained copy makes pins survive clearing the timeline, even
  // when an older client performs the clear. Unpin restores it until recleared.
  const changed = await App.db.ref(`messages/${room}/${key}`).transaction(current => {
    if (current === null) return pin.exists() ? next : null;
    if (!App.isValidChatMessageRecord(current)) return;
    return { ...current, pinned: !pinned };
  }, undefined, false);
  if (!changed.committed || !App.isValidChatMessageRecord(changed.snapshot.val())) return;
  await App.db.ref(`pinnedMessages/${room}/${key}`).set(pinned ? null : changed.snapshot.val());
  if (!pinned) await App.syncRetainedPinnedMessage(room, key);
};
App.closePinnedMessages = function () {
  const state = App.pinnedMessagePanelState;
  App.pinnedMessagePanelState = null;
  if (state) {
    state.ref?.off("value", state.callback);
    for (const [ref, cb] of state.messageListeners?.values() || []) ref.off("value", cb);
    for (const row of state.rows?.values() || []) App.disposeRoomSearchRow?.(row);
  }
  const panel = App.$("pinned-messages-panel");
  if (panel) { panel.hidden = true; panel.classList.remove("open"); panel.replaceChildren(); }
  App.$("btn-pinned-messages")?.setAttribute("aria-expanded", "false");
};
App.stopPinnedMessages = App.closePinnedMessages;
App.watchPinnedMessages = function () {};
App.positionPinnedMessages = function () {
  const panel = App.$("pinned-messages-panel"), anchor = App.$("btn-pinned-messages");
  if (!panel || panel.hidden || !anchor) return;
  const rect = anchor.getBoundingClientRect(), viewport = window.visualViewport;
  const left = viewport?.offsetLeft || 0, top = viewport?.offsetTop || 0;
  const width = viewport?.width || innerWidth, height = viewport?.height || innerHeight;
  const w = Math.max(1, Math.min(500, width - 16));
  panel.style.setProperty("--chat-popup-width", `${w}px`);
  panel.style.setProperty("--chat-popup-max-height", `${Math.max(120, height - rect.bottom - 16)}px`);
  panel.style.setProperty("--chat-popup-left", `${Math.max(left + 8, Math.min(rect.right - w, left + width - w - 8))}px`);
  panel.style.setProperty("--chat-popup-top", `${Math.max(top + 8, Math.min(rect.bottom + 8, top + height - panel.offsetHeight - 8))}px`);
};
// Save only encrypted references. The built-in account model also exposes
// public profiles, so naming a database branch after its owner is insufficient.
const vaultKeys = new WeakMap();
const bytes64 = data => btoa(String.fromCharCode(...new Uint8Array(data)));
const from64 = value => Uint8Array.from(atob(value),c=>c.charCodeAt(0));
const textBytes = value => new TextEncoder().encode(value);
async function passwordWrappingKey(code,password) {
  const raw = await crypto.subtle.importKey("raw",textBytes(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt:textBytes("Chat App Saved Messages/"+code),iterations:210000,hash:"SHA-256"},
    raw,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function seal(key,bytes) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  return {iv:bytes64(iv),data:bytes64(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,bytes))};
}
function unseal(key,record) {
  return crypto.subtle.decrypt({name:"AES-GCM",iv:from64(record.iv)},key,from64(record.data));
}
async function openSavedVault(user,create) {
  if (!user?.password || !user?.code || !user?.credentialHash) throw new Error("Sign In Required");
  const cached=vaultKeys.get(user);
  if (cached?.credential===user.credentialHash) return cached.vault;
  const hash=user.credentialHash;
  const ref=App.db.ref(`savedMessageKeys/${user.code}/${hash}`);
  let record=(await ref.once("value")).val();
  if (!record && !create) return null;
  const wrap=await passwordWrappingKey(user.code,user.password);
  if (!record) {
    const proposal=await seal(wrap,crypto.getRandomValues(new Uint8Array(64)));
    const created=await ref.transaction(current=>current || proposal,undefined,false);
    record=created.snapshot.val();
  }
  const material=new Uint8Array(await unseal(wrap,record));
  const cipher=await crypto.subtle.importKey("raw",material.slice(0,32),"AES-GCM",false,["encrypt","decrypt"]);
  const mac=await crypto.subtle.importKey("raw",material.slice(32),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const vault={
    records:App.db.ref("savedMessages/"+user.code),
    id:async (room,key)=>Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",mac,textBytes(room+"/"+key))),n=>n.toString(16).padStart(2,"0")).join(""),
    seal:entry=>seal(cipher,textBytes(JSON.stringify(entry))),
    read:async record=>JSON.parse(new TextDecoder().decode(await unseal(cipher,record))),
    wrap:async password=>seal(await passwordWrappingKey(user.code,password),material)
  };
  if (user.credentialHash===hash) vaultKeys.set(user,{credential:hash,vault});
  return vault;
}
App.rewrapSavedMessages = async function(user,password,hash) {
  // Reserve a wrapping key even for an empty collection. A concurrent first
  // save and a password change then agree on the same original key.
  const vault=await openSavedVault(user,true);
  await App.db.ref(`savedMessageKeys/${user.code}/${hash}`).set(await vault.wrap(password));
};
App.openSavedVault = openSavedVault;
App.openPinnedMessages = function (before = null, pages = [], tab = "pinned") {
  const room = App.currentCallRoomId && App.$("room-toolbar")?.classList.contains("in-call") ? App.currentCallRoomId : App.currentRoomId;
  if (!room || !App.currentUser) return;
  App.closePinnedMessages(); App.closeRoomSearch?.();
  let panel = App.$("pinned-messages-panel");
  if (!panel) {
    panel = document.createElement("section"); panel.id = "pinned-messages-panel";
    panel.className = "room-search-panel chat-popup"; panel.setAttribute("aria-label", "Pinned and Saved Messages");
    document.body.append(panel);
  }
  panel.innerHTML = '<div class="room-search-panel-head"><div class="saved-message-tabs"><button class="btn tiny" type="button" data-tab="pinned">Pinned</button><button class="btn tiny" type="button" data-tab="saved">Saved</button></div><button type="button" class="chat-icon-button" aria-label="Close Pinned and Saved Messages"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg></button></div><div class="pinned-message-results"><p class="room-search-empty">Loading Pinned Messages…</p></div><div class="pinned-message-pages"></div>';
  panel.querySelector('.chat-icon-button').onclick = () => { App.closePinnedMessages(); App.$('btn-pinned-messages')?.focus({preventScroll:true}); };
  const state = App.pinnedMessagePanelState = {room, rows:new Map(), messageListeners:new Map(), values:new Map(), liveMessages:new Map(), pages, before};
  const list = panel.querySelector('.pinned-message-results');
  for (const item of panel.querySelectorAll("[data-tab]")) {
    item.setAttribute("aria-pressed",String(item.dataset.tab === tab));
    item.onclick=() => App.openPinnedMessages(null,[],item.dataset.tab);
  }
  if (tab === "saved") {
    const owner = App.currentUser.code;
    const valid = () => App.pinnedMessagePanelState === state && owner === App.currentUser?.code;
    list.textContent = "Loading Saved Messages…";
    panel.hidden = false; panel.classList.add("open");
    App.$("btn-pinned-messages")?.setAttribute("aria-expanded","true"); App.positionPinnedMessages();
    openSavedVault(App.currentUser,true).then(vault => {
      if (!valid()) return;
      state.ref = vault.records;
      let revision=0; state.tab="saved";
      state.callback = async snapshot => {
        if (!valid()) return;
        const seq=++revision;
        let entries;
        try {
          entries=(await Promise.all(Object.entries(snapshot.val() || {}).map(async ([id,value])=>({...await vault.read(value),id}))))
            .filter(entry=>App.membershipMap.has(entry.room));
        } catch { if(valid() && seq===revision) list.textContent="Saved Messages Unavailable"; return; }
        if (!valid() || seq!==revision) return;
        entries.sort((a,b) => b.at-a.at);
        const active = new Set(entries.map(e => e.room+"/"+e.key));
        for (const [id,[ref,cb]] of state.messageListeners) if (!active.has(id)) {
          ref.off("value",cb); state.messageListeners.delete(id); state.values.delete(id);
          App.disposeRoomSearchRow?.(state.rows.get(id)); state.rows.delete(id);
        }
        state.order = entries;
        const renderSaved = () => {
          if (!valid()) return;
          const rows = state.order.map(e => state.rows.get(e.room+"/"+e.key)).filter(Boolean);
          if (!rows.length) { const empty = document.createElement("p"); empty.className="room-search-empty"; empty.textContent=state.order.length ? "Loading Saved Messages…" : "No Saved Messages"; list.replaceChildren(empty); }
          else App.reconcileChildren(list,rows);
          App.positionPinnedMessages();
        };
        for (const entry of entries) {
          const id = entry.room+"/"+entry.key;
          if (state.messageListeners.has(id)) continue;
          const ref = App.db.ref(`messages/${id}`);
          const cb = source => {
            if (!valid() || !state.messageListeners.has(id)) return;
            const msg=source.val();
            if (!msg || msg.deleted) { state.ref.child(entry.id).remove().catch(() => {}); return; }
            const old = state.rows.get(id);
            if (old && App.sameMessageContent(old.__sourceMessage, msg)) {
              old.__sourceMessage = msg;
              App.renderMessageReactions(old.querySelector(".bubble"), msg, entry.room, entry.key);
              return;
            }
            if (old) App.disposeRoomSearchRow?.(old);
            const row = document.createElement("article"); row.className="room-search-result";
            row.__sourceMessage = msg;
            const name=document.createElement("strong"); name.className="saved-message-room"; name.textContent=App.roomDisplayName(entry.room,App.roomsMetaCache.get(entry.room)); row.append(name);
            const preview=document.createElement("div"); row.append(preview);
            App.appendMessageRow({...msg,_key:entry.key},{target:preview,preview:true,suppressScroll:true,roomId:entry.room,onReplyJump:k=>App.jumpToRoomMessage(k,{roomId:entry.room})});
            const actions=document.createElement("div"); actions.className="pinned-message-actions";
            const jump=document.createElement("button"); jump.className="room-search-jump pinned-message-jump"; jump.type="button"; jump.textContent="Jump";
            jump.onclick=async () => {
              jump.disabled=true;
              try {
                const access=await App.db.ref(`memberships/${owner}/${entry.room}`).once("value");
                if (valid() && access.exists() && App.membershipMap.has(entry.room)) await App.jumpToRoomMessage(entry.key,{roomId:entry.room});
              } finally { jump.disabled=false; }
            };
            const unsave=document.createElement("button"); unsave.className="room-search-jump"; unsave.type="button"; unsave.textContent="Unsave";
            unsave.onclick=async () => {
              if (!valid() || unsave.disabled) return;
              unsave.disabled=true;
              try { await state.ref.child(entry.id).remove(); }
              catch { if(valid()){unsave.disabled=false;App.showToast({title:"Could Not Update Saved Messages",duration:2500});} }
            };
            actions.append(jump,unsave); row.append(actions); state.rows.set(id,row); renderSaved();
          };
          state.messageListeners.set(id,[ref,cb]); ref.on("value",cb,()=>{ if(valid()) list.textContent="Saved Messages Unavailable"; });
        }
        renderSaved();
      };
      state.ref.on("value",state.callback,()=>{if(valid())list.textContent="Saved Messages Unavailable";});
    }).catch(()=>{if(valid())list.textContent="Saved Messages Unavailable";});
    return;
  }
  const render = () => {
    if (App.pinnedMessagePanelState !== state) return;
    const nodes = [];
    for (const [key, retained] of state.values) {
      const message = state.liveMessages.get(key) || retained;
      let row = state.rows.get(key);
      if (row && App.sameMessageContent(row.__sourceMessage, message)) {
        if (row.__sourceMessage !== message) App.renderMessageReactions(row.querySelector(".bubble"), message, room, key);
      } else {
        if (row) App.disposeRoomSearchRow?.(row);
        row = document.createElement("article"); row.className = "room-search-result";
        const preview = document.createElement("div");
        App.appendMessageRow({...message,_key:key,pinned:true}, {target:preview, preview:true, suppressScroll:true, roomId:room, onReplyJump:replyKey => App.jumpToRoomMessage(replyKey, {roomId:room, retainedPin:true})});
        row.append(preview);
        const actions = document.createElement("div"); actions.className="pinned-message-actions";
        const jump = document.createElement("button"); jump.type="button"; jump.className="room-search-jump pinned-message-jump"; jump.textContent="Jump";
        jump.onclick = async () => { jump.disabled=true; try { await App.jumpToRoomMessage(key, {roomId:room, retainedPin:true}); } finally { jump.disabled=false; } };
        actions.append(jump);
        const unpin = document.createElement("button"); unpin.type="button"; unpin.className="room-search-jump"; unpin.textContent="Unpin";
        unpin.onclick = () => { unpin.disabled=true; App.toggleMessagePin({roomId:room,key}, false).catch(() => { unpin.disabled=false; App.showToast({title:"Could Not Unpin Message",body:"Try again.",duration:2500}); }); };
        actions.append(unpin); row.append(actions); state.rows.set(key,row);
      }
      row.__sourceMessage = message;
      nodes.push(row);
    }
    for (const [key,row] of state.rows) if (!state.values.has(key)) { App.disposeRoomSearchRow?.(row); state.rows.delete(key); }
    if (!nodes.length) { const empty=document.createElement("p"); empty.className="room-search-empty"; empty.textContent="No Pinned Messages"; nodes.push(empty); }
    App.reconcileChildren(list,nodes);
    App.positionPinnedMessages();
  };
  const queue = () => App.queueLiveUpdate("pinned-messages", render);
  let ref = App.db.ref(`pinnedMessages/${room}`).orderByKey();
  if (before) ref = ref.endAt(before);
  state.ref = ref.limitToLast(before ? 52 : 51);
  state.callback = snapshot => {
    if (App.pinnedMessagePanelState !== state) return;
    const entries=[]; snapshot.forEach(child => {if(child.key!==before) entries.push([child.key,child.val()]);});
    const hasMore=entries.length>50, visible=entries.slice(-50).reverse();
    state.values=new Map(visible);
    for(const [key,[messageRef,cb]] of state.messageListeners) if(!state.values.has(key)){ messageRef.off("value",cb); state.messageListeners.delete(key); state.liveMessages.delete(key); }
    for(const [key] of visible) if(!state.messageListeners.has(key)) {
      const messageRef=App.db.ref(`messages/${room}/${key}`);
      const cb=live => { if(App.pinnedMessagePanelState!==state || !state.values.has(key))return; if(live.exists())state.liveMessages.set(key,live.val()); else state.liveMessages.delete(key); queue(); };
      state.messageListeners.set(key,[messageRef,cb]); messageRef.on("value",cb);
    }
    const controls=panel.querySelector('.pinned-message-pages'); controls.replaceChildren();
    if(pages.length){const button=document.createElement('button');button.className='btn tiny';button.textContent='Newer';button.onclick=()=>App.openPinnedMessages(pages.at(-1),pages.slice(0,-1));controls.append(button);}
    if(hasMore){const button=document.createElement('button');button.className='btn tiny';button.textContent='Older';button.onclick=()=>App.openPinnedMessages(visible.at(-1)[0],[...pages,before]);controls.append(button);}
    queue();
  };
  panel.hidden=false; panel.classList.add("open");
  App.$("btn-pinned-messages")?.setAttribute("aria-expanded","true");
  App.positionPinnedMessages();
  state.ref.on("value",state.callback,() => { if(App.pinnedMessagePanelState===state)list.textContent="Unable to Load Pinned Messages. Reopen to Retry."; });
};

// Keep the original four identifiers so older hosts and existing votes agree.
const legacyReactions = [
  ["like", "👍", "Thumbs Up"], ["heart", "❤️", "Heart"], ["laugh", "😂", "Laugh"], ["check", "✅", "Check Mark"]
];
let reactionTip, reactionAnchor, reactionScope, reactionObserver, heldReaction, reactionPress, dismissedReaction;
const reactionPeople = new WeakMap();
function hideReactionTip() {
  reactionObserver?.disconnect();
  reactionAnchor?.removeAttribute("aria-describedby");
  reactionAnchor = reactionScope = null;
  if (reactionTip) App.setTooltipVisible(reactionTip,false);
}
function positionReactionTip() {
  if (!reactionAnchor) return;
  const rect = reactionAnchor.getBoundingClientRect();
  const bounds = reactionScope.getBoundingClientRect();
  if (!reactionAnchor.isConnected || rect.bottom <= Math.max(0,bounds.top) || rect.top >= Math.min(innerHeight,bounds.bottom)) return hideReactionTip();
  const box = reactionTip.getBoundingClientRect();
  reactionTip.style.left = Math.max(8,Math.min(rect.left,innerWidth-box.width-8))+"px";
  reactionTip.style.top = Math.max(8,rect.bottom+box.height+15 <= innerHeight ? rect.bottom+7 : rect.top-box.height-7)+"px";
}
function showReactionTip(button, refresh = false) {
  if (!button?.isConnected || (!refresh && reactionAnchor===button) || dismissedReaction===button.dataset.reactionKey) return;
  const members=reactionPeople.get(button);
  if (!members?.length) return;
  if (button !== reactionAnchor) hideReactionTip();
  if (!reactionTip) {
    reactionTip=document.createElement("div");
    reactionTip.className="call-viewers-floating reaction-people-tooltip";
    reactionTip.hidden=true;
    document.body.append(reactionTip);
  }
  reactionAnchor=button;
  reactionScope=button.closest("#pinned-messages-panel,#room-search-panel,#messages") || button.parentElement;
  const users=members.map(code=>{
    App.ensureLiveUserListener?.(code);
    return App.getUserIdentity(code);
  });
  const content=App.buildNamedPeopleTooltip(users,"Reacted");
  reactionTip.replaceChildren(content);
  button.setAttribute("aria-describedby",content.id);
  App.setTooltipVisible(reactionTip,true);
  positionReactionTip();
  if (!reactionAnchor) return;
  // An edit can replace the row. Keep the tooltip attached in its original surface.
  reactionObserver ||= new MutationObserver(()=>{
    if (!reactionAnchor) return;
    if (reactionScope.hidden) return hideReactionTip();
    if (reactionAnchor.isConnected) return;
    const key=reactionAnchor.dataset.reactionKey;
    const replacement=[...reactionScope.querySelectorAll("[data-reaction-key]")].find(b=>b.dataset.reactionKey===key);
    if (replacement) showReactionTip(replacement); else hideReactionTip();
  });
  reactionObserver.observe(reactionScope,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
}
function cancelReactionPress() {
  if (reactionPress) clearTimeout(reactionPress.timer);
  reactionPress=null;
}
function bindReactionTip(button,room,key,id,members) {
  button.dataset.reactionKey=JSON.stringify([room,key,id]);
  button.dataset.uiTooltip="off";
  reactionPeople.set(button,members);
  button.addEventListener("pointerenter",e=>{if(e.pointerType!=="touch")showReactionTip(button);});
  button.addEventListener("pointerleave",e=>{
    if(e.pointerType!=="touch" && reactionAnchor===button && button.isConnected && !button.matches(":focus-visible"))hideReactionTip();
  });
  button.addEventListener("focus",()=>{if(button.matches(":focus-visible"))showReactionTip(button);});
  button.addEventListener("blur",()=>queueMicrotask(()=>{
    if(reactionAnchor===button && button.isConnected && !button.matches(":hover"))hideReactionTip();
  }));
  button.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="touch")return;
    cancelReactionPress();
    reactionPress={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
      if(button.isConnected){heldReaction=button.dataset.reactionKey;showReactionTip(button);}
    },450)};
  });
  button.addEventListener("pointermove",e=>{
    if(reactionPress && Math.hypot(e.clientX-reactionPress.x,e.clientY-reactionPress.y)>8)cancelReactionPress();
  });
  button.addEventListener("contextmenu",e=>{
    if (reactionPress || heldReaction===button.dataset.reactionKey) {e.preventDefault();e.stopPropagation();}
  });
}
const reactionViews = new WeakMap();
const pendingReactions = new Map();
const reactionTarget = (owner, room, key) => JSON.stringify([owner, room, key]);
const validStickerId = id => typeof id === "string" && /^[\w-]{1,128}$/.test(id);

function reactionChoice(input) {
  const legacy = legacyReactions.find(([id, glyph]) => id === input || glyph === input?.emoji);
  if (legacy) return { id: legacy[0], vote: true };
  const sticker = input?.sticker;
  if (validStickerId(sticker?.id)) {
    return { id: "sticker_" + sticker.id, vote: {
      name: App.cleanStickerName(sticker.name) || "Sticker", kind: sticker.kind === "video" ? "video" : "image"
    }};
  }
  const glyph = input?.emoji;
  if (typeof glyph !== "string" || glyph.length > 48 || !App.getReactionEmojiName?.(glyph)) return null;
  return { id: "emoji_" + Array.from(glyph, char => char.codePointAt(0).toString(16)).join("-"), vote: true };
}
function describeReaction(id, vote) {
  const legacy = legacyReactions.find(item => item[0] === id);
  if (legacy) return { glyph: legacy[1], label: legacy[2] };
  if (id.startsWith("sticker_") && validStickerId(id.slice(8))) {
    const sticker = { id: id.slice(8), name: App.cleanStickerName(vote?.name) || "Sticker", kind: vote?.kind === "video" ? "video" : "image" };
    return { sticker, label: sticker.name };
  }
  if (!/^emoji_[\da-f]{1,6}(?:-[\da-f]{1,6}){0,23}$/.test(id)) return null;
  const points = id.slice(6).split("-").map(part => parseInt(part, 16));
  if (points.some(n => n > 0x10ffff)) return null;
  const glyph = String.fromCodePoint(...points);
  const label = App.getReactionEmojiName?.(glyph);
  return label ? { glyph, label } : null;
}
function applyReactionVotes(reactions, owner, changes) {
  const next = { ...reactions };
  for (const [id, change] of changes) {
    const members = { ...next[id] };
    if (change.vote) members[owner] = change.vote;
    else delete members[owner];
    if (Object.keys(members).length) next[id] = members;
    else delete next[id];
  }
  return next;
}
function mountedReactionViews(room, key) {
  return [...document.querySelectorAll(`[data-msgkey="${CSS.escape(key)}"] > .bubble`)]
    .filter(bubble => reactionViews.get(bubble)?.room === room);
}
function loadReactionSticker(icon, meta) {
  const fallback = App.$("btn-stickers")?.querySelector("svg")?.cloneNode(true);
  if (fallback) icon.append(fallback);
  const load = () => {
    delete icon.dataset.retrySticker;
    const cached = App.stickerAssetCache.get(meta.id);
    if (cached?.url) App.renderStickerMedia(icon, meta, cached);
    else void App.loadStickerAsset(meta).then(asset => App.renderStickerMedia(icon, meta, asset)).catch(() => {
      if (icon.isConnected) icon.dataset.retrySticker = meta.id;
    });
  };
  icon.__loadReactionSticker = load;
  if (icon.isConnected && App.stickerAssetCache.get(meta.id)?.url) load();
  else App.observeMessageMedia(icon, load);
}
function paintReactionView(bubble) {
  const view = reactionViews.get(bubble), owner = App.currentUser?.code;
  const pending = pendingReactions.get(reactionTarget(owner, view.room, view.key));
  const reactions = pending ? applyReactionVotes(view.reactions, owner, pending.changes) : view.reactions;
  let bar = bubble.querySelector(":scope > .msg-reactions");
  const existing = new Map(Array.from(bar?.children || [], button => [button.dataset.reactionId, button]));
  for (const [id, members] of Object.entries(reactions || {})) {
    const people = Object.keys(members || {}).filter(code => members[code]);
    if (!people.length) continue;
    const info = describeReaction(id, members[people[0]]);
    if (!info) continue;
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "msg-reactions";
      bubble.append(bar);
    }
    let button = existing.get(id);
    existing.delete(id);
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "reaction-chip";
      button.dataset.reactionId = id;
      const icon = document.createElement("span");
      icon.className = "reaction-glyph" + (info.sticker ? " reaction-sticker" : "");
      icon.setAttribute("aria-hidden", "true");
      const count = document.createElement("span");
      button.append(icon, count);
      bindReactionTip(button, view.room, view.key, id, people);
      button.onclick = () => {
        if (heldReaction === button.dataset.reactionKey) { heldReaction = null; return; }
        void App.toggleReaction(view.room, view.key, info.sticker ? { sticker: info.sticker } : { emoji: info.glyph });
      };
      bar.append(button);
      if (info.sticker) loadReactionSticker(icon, info.sticker);
      else icon.textContent = info.glyph;
    }
    button.disabled = !owner || !App.membershipMap.has(view.room) || view.disabled;
    const count = String(people.length);
    if (button.lastElementChild.textContent !== count) button.lastElementChild.textContent = count;
    button.setAttribute("aria-label", info.label + ", " + count);
    button.setAttribute("aria-pressed", String(!!members[owner]));
    const previous = reactionPeople.get(button);
    reactionPeople.set(button, people);
    if (button === reactionAnchor && !App.messagePayloadsEqual(previous, people)) showReactionTip(button, true);
  }
  for (const button of existing.values()) {
    if (button === reactionAnchor) hideReactionTip();
    App.releaseMessageMedia(button);
    button.remove();
  }
  if (bar && !bar.childElementCount) bar.remove();
}
App.renderMessageReactions = function (bubble, message, room, key) {
  if (!key || !bubble) return;
  reactionViews.set(bubble, { room, key, reactions: message.reactions, disabled: !!(message.__stub || message.deleted) });
  paintReactionView(bubble);
};
App.sameMessageContent = function (a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  const { reactions: oldVotes, ...oldContent } = a;
  const { reactions: newVotes, ...newContent } = b;
  return App.messagePayloadsEqual(oldContent, newContent);
};
async function writeReactionChanges(target, pending, owner, room, key) {
  const stillMember = () => App.currentUser?.code === owner && App.membershipMap.has(room);
  try {
    while (pending.changes.size) {
      const batch = new Map(pending.changes);
      const update = message => {
        if (!stillMember()) return;
        // A cold cache can be null. Compare at the server without recreating a deleted row.
        if (!message) return null;
        if (message.deleted || message.t === "system" || !App.isValidChatMessageRecord(message)) return;
        return { ...message, reactions: applyReactionVotes(message.reactions, owner, batch) };
      };
      let saved;
      try {
        const source = await App.db.ref(`messages/${room}/${key}`).transaction(update, undefined, false);
        saved = source.committed && source.snapshot.val();
        if (!saved && pending.retained && stillMember() && !source.snapshot.val()) {
          const retained = await App.db.ref(`pinnedMessages/${room}/${key}`).transaction(update, undefined, false);
          saved = retained.committed && retained.snapshot.val();
        } else if (saved?.pinned) {
          await App.db.ref(`pinnedMessages/${room}/${key}`).transaction(update, undefined, false);
        }
        if (!saved) throw new Error("Message Unavailable");
      } catch {
        if (stillMember()) App.showToast({ title: "Could Not Update Reaction", duration: 2500 });
      }
      for (const [id, change] of batch) {
        if (pending.changes.get(id) === change) pending.changes.delete(id);
      }
      if (stillMember()) for (const bubble of mountedReactionViews(room, key)) {
        const view = reactionViews.get(bubble);
        if (saved) view.reactions = applyReactionVotes(view.reactions, owner, batch);
        paintReactionView(bubble);
      }
    }
  } finally {
    pendingReactions.delete(target);
  }
}
App.toggleReaction = function (room, key, input, sourceMessage) {
  const owner = App.currentUser?.code;
  const choice = reactionChoice(input);
  if (!owner || !choice || !key || !App.membershipMap.has(room)) return;
  const bubbles = mountedReactionViews(room, key);
  const view = reactionViews.get(bubbles[0]);
  const source = sourceMessage || (room === App.currentRoomId && App.msgDataByKey.get(key));
  if (view?.disabled || source?.t === "system" || source?.deleted || source?.__stub) return;
  const target = reactionTarget(owner, room, key);
  let pending = pendingReactions.get(target);
  if (!pending) {
    pending = { changes: new Map(), retained: !!source?.pinned || bubbles.some(b => b.closest("[data-pinned='1']")) };
    pendingReactions.set(target, pending);
  }
  const previous = pending.changes.get(choice.id);
  const selected = previous ? previous.vote : (view ? view.reactions : source?.reactions)?.[choice.id]?.[owner];
  pending.changes.set(choice.id, { vote: selected ? null : choice.vote });
  for (const bubble of bubbles) paintReactionView(bubble);
  pending.writing ||= Promise.resolve().then(() => writeReactionChanges(target, pending, owner, room, key));
  return pending.writing;
};

App.ensureMsgMenu = function () {
  if (App.msgMenuEl) return;
  App.msgMenuEl = document.createElement("div");
  App.msgMenuEl.id = "msg-menu";
  App.msgMenuEl.className = "msg-menu";
  App.msgMenuEl.hidden = true;
  App.msgMenuEl.innerHTML = `
    <div class="msg-menu-user"></div>
    <button class="msg-menu-btn" type="button" data-act="edit">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M5 19h4.2L18.6 9.6a2 2 0 0 0 0-2.8l-1.4-1.4a2 2 0 0 0-2.8 0L5 14.8V19Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M13.5 6.3l4.2 4.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </span>
      <span class="msg-menu-label">Edit</span>
    </button>
    <button class="msg-menu-btn" type="button" data-act="reply">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M10 8L5 12l5 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 12h8a5 5 0 0 1 5 5v1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </span>
      <span class="msg-menu-label">Reply</span>
    </button>
    <button class="msg-menu-btn" type="button" data-act="copy">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M8 8h10v12H8V8Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M6 16H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </span>
      <span class="msg-menu-label">Copy</span>
    </button>
    <button class="msg-menu-btn" type="button" data-act="copyImageAddress">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M10 13a4 4 0 0 0 5.7.2l2.1-2.1a4 4 0 1 0-5.7-5.7l-1.2 1.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M14 11a4 4 0 0 0-5.7-.2l-2.1 2.1a4 4 0 1 0 5.7 5.7l1.2-1.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </span>
      <span class="msg-menu-label">Copy PFP Address</span>
    </button>
    <button class="msg-menu-btn" type="button" data-act="downloadImage">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M12 4v10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8 10l4 4 4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 20h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </span>
      <span class="msg-menu-label">Download PFP</span>
    </button>
    <button class="msg-menu-btn" type="button" data-act="editRoomIcon">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M4 7a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5 17l4.2-4.2a2 2 0 0 1 2.8 0L15 16" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M15.5 20.5l4.2-4.2a1.5 1.5 0 0 0-2.1-2.1l-4.2 4.2V21h2.1Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
      </span>
      <span class="msg-menu-label">Icon</span>
    </button>
    <button class="msg-menu-btn" type="button" data-act="leaveRoom">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M15 8l4 4-4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 12h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </span>
      <span class="msg-menu-label">Leave</span>
    </button>
    ${[["moveRoomUp", "Move Up", "m6 14 6-6 6 6"], ["moveRoomDown", "Move Down", "m6 10 6 6 6-6"]].map(([act, label, path]) => `<button class="msg-menu-btn" type="button" data-act="${act}"><span class="msg-menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="${path}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="msg-menu-label">${label}</span></button>`).join("")}
    <button class="msg-menu-btn" type="button" data-act="showRoomPassword">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M15 7.5a4.5 4.5 0 1 1-1.5 3.36L21 18.36V21h-2.64l-1.4-1.4h-2v-2l-1.54-1.54" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8.5" cy="7.5" r=".75" fill="currentColor"/></svg>
      </span>
      <span class="msg-menu-label">Password</span>
    </button>
    <button class="msg-menu-btn" type="button" data-act="toggleRoomAccess">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M7 11V8a5 5 0 0 1 10 0v3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6 11h12v9H6v-9Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 15v2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </span>
      <span class="msg-menu-label">Toggle Access</span>
    </button>
    <button class="msg-menu-btn" type="button" data-act="copyBannerAddress">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M4 6h16v8H4V6Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 18h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M10 14l-2.2-2.2a2.7 2.7 0 0 1 0-3.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M14 14l2.2-2.2a2.7 2.7 0 0 0 0-3.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </span>
      <span class="msg-menu-label">Copy Banner Address</span>
    </button>
    <button class="msg-menu-btn" type="button" data-act="downloadBanner">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M4 5h16v10H4V5Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 11v8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8.5 15.5L12 19l3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </span>
      <span class="msg-menu-label">Download Banner</span>
    </button>
    <button class="msg-menu-btn" type="button" data-act="viewSchedule">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M3 10.5 12 5l9 5.5-9 5.5-9-5.5Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M6.5 13v4.2c1.6 1.2 3.4 1.8 5.5 1.8s3.9-.6 5.5-1.8V13" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M21 10.5v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </span>
      <span class="msg-menu-label">Schedule</span>
    </button>
    <button class="msg-menu-btn" type="button" data-act="viewMusic">
      <span class="msg-menu-icon" aria-hidden="true">${App.musicIconMarkup()}</span>
      <span class="msg-menu-label">Music</span>
    </button>
    <button class="msg-menu-btn danger" type="button" data-act="clearRoomMessages">
      <span class="msg-menu-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M9 7V4h6v3" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M6.5 7l.8 13h9.4l.8-13" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10 11v5M14 11v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </span>
      <span class="msg-menu-label">Clear</span>
    </button>
  `;
  const renameButton = document.createElement("button");
  renameButton.type = "button";
  renameButton.className = "msg-menu-btn";
  renameButton.dataset.act = "editRoomName";
  renameButton.innerHTML = '<span class="msg-menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M4 20h4L20 8l-4-4L4 16v4Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></span><span class="msg-menu-label">Name</span>';
  App.msgMenuEl.querySelector('[data-act="editRoomIcon"]').before(renameButton);
  const pinMessage = document.createElement("button"); pinMessage.type="button"; pinMessage.className="msg-menu-btn"; pinMessage.dataset.act="pinMessage";
  pinMessage.innerHTML='<span class="msg-menu-icon" aria-hidden="true">'+App.getMessagePinIcon()+'</span><span class="msg-menu-label">Pin</span>';
  App.msgMenuEl.querySelector('[data-act="reply"]').after(pinMessage);
  for (const [id,label,anchor,icon] of [
    ["react","React","reply","M8 14q4 4 8 0M8 9h.1M16 9h.1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0"],
    ["saveForMe","Save for Me","pinMessage","M6 3h12v18l-6-4-6 4V3Z"]
  ]) {
    const button = document.createElement("button"); button.type="button"; button.className="msg-menu-btn"; button.dataset.act=id;
    button.innerHTML=`<span class="msg-menu-icon"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="${icon}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="msg-menu-label">${label}</span>`;
    App.msgMenuEl.querySelector(`[data-act="${anchor}"]`).after(button);
  }
  const define = document.createElement("button");
  define.type = "button"; define.className = "msg-menu-btn"; define.dataset.act = "defineWord"; define.hidden = true;
  define.innerHTML = '<span class="msg-menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M5 4h14v16H7a2 2 0 0 1-2-2V4Zm0 12h14M9 8h6M9 12h4" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></span><span class="msg-menu-label">Define</span>';
  App.msgMenuEl.querySelector('[data-act="copy"]').after(define);
  App.msgMenuGroups = [];
  const addGroup = (name, label, actions, icon) => {
    const group = document.createElement("div");
    group.className = "msg-menu-group";
    group.innerHTML = `<button class="msg-menu-btn msg-menu-group-toggle" type="button" data-menu-group="${name}" aria-expanded="false" aria-controls="msg-menu-${name}"><span class="msg-menu-icon" aria-hidden="true">${icon}</span><span class="msg-menu-label">${label}</span></button><div class="msg-menu-group-content" id="msg-menu-${name}" inert><div class="msg-menu-group-inner"></div></div>`;
    const items = actions.map(action => App.msgMenuEl.querySelector(`[data-act="${action}"]`)).filter(Boolean);
    items[0].before(group);
    for (const item of items) group.querySelector('.msg-menu-group-inner').appendChild(item);
    const button = group.querySelector('button'), content = group.querySelector('.msg-menu-group-content');
    button.addEventListener('click', event => {
      event.stopPropagation();
      const open = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(open));
      group.classList.toggle('expanded', open); content.inert = !open;
      App.positionMsgMenuFromAnchor();
    });
    App.msgMenuGroups.push({ group, button, content, items });
  };
  addGroup('assets', 'Assets', ['downloadImage', 'downloadBanner', 'copyImageAddress', 'copyBannerAddress'], '<svg viewBox="0 0 24 24" fill="none"><path d="M3 6h7l2 2h9v12H3V6Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>');
  addGroup('room', 'Edit', ['editRoomName', 'editRoomIcon', 'toggleRoomAccess'], '<svg viewBox="0 0 24 24" fill="none"><path d="M4 20h4L20 8l-4-4L4 16v4Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>');
  document.body.appendChild(App.msgMenuEl);
  App.msgMenuResizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => App.positionMsgMenuFromAnchor()) : null;
  App.msgMenuResizeObserver?.observe(App.msgMenuEl);
  App.msgMenuUserEl = App.msgMenuEl.querySelector(".msg-menu-user");
  App.msgMenuBtns = {
    edit: App.msgMenuEl.querySelector('button[data-act="edit"]'),
    reply: App.msgMenuEl.querySelector('button[data-act="reply"]'),
    copy: App.msgMenuEl.querySelector('button[data-act="copy"]'),
    copyImageAddress: App.msgMenuEl.querySelector('button[data-act="copyImageAddress"]'),
    downloadImage: App.msgMenuEl.querySelector('button[data-act="downloadImage"]'),
    editRoomIcon: App.msgMenuEl.querySelector('button[data-act="editRoomIcon"]'),
    leaveRoom: App.msgMenuEl.querySelector('button[data-act="leaveRoom"]'),
    showRoomPassword: App.msgMenuEl.querySelector('button[data-act="showRoomPassword"]'),
    toggleRoomAccess: App.msgMenuEl.querySelector('button[data-act="toggleRoomAccess"]'),
    downloadBanner: App.msgMenuEl.querySelector('button[data-act="downloadBanner"]'),
    copyBannerAddress: App.msgMenuEl.querySelector('button[data-act="copyBannerAddress"]'),
    viewSchedule: App.msgMenuEl.querySelector('button[data-act="viewSchedule"]'),
    viewMusic: App.msgMenuEl.querySelector('button[data-act="viewMusic"]'),
    clearRoomMessages: App.msgMenuEl.querySelector('button[data-act="clearRoomMessages"]')
  };
  App.msgMenuEl.addEventListener("click", async e => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const act = btn.getAttribute("data-act");
    if (act === "react") {
      const ctx = App.msgMenuCtx, anchor = App.msgMenuAnchorEl;
      App.closeMsgMenu(true);
      App.openEmojiPopover({ reactionTarget: { ctx, anchor, code: App.currentUser?.code, search: !!anchor?.closest("#room-search-results") } });
      return;
    }
    if (act === "saveForMe") {
      const ctx = App.msgMenuCtx, user = App.currentUser;
      if (!ctx?.key || !user || !App.membershipMap.has(ctx.roomId)) return;
      App.closeMsgMenu();
      try {
        const vault=await openSavedVault(user,true), id=await vault.id(ctx.roomId,ctx.key);
        if (user!==App.currentUser || !App.membershipMap.has(ctx.roomId)) return;
        const record=ctx.saved ? null : await vault.seal({room:ctx.roomId,key:ctx.key,at:Date.now()});
        await vault.records.child(id).set(record);
      }
      catch { App.showToast({title:"Could Not Update Saved Messages",duration:2500}); }
      return;
    }
    if (act === "pinMessage") {
      const context=App.msgMenuCtx; App.closeMsgMenu();
      try { await App.toggleMessagePin(context); } catch { App.showToast({title:"Could Not Update Pin",body:"Try again. Check database permissions if this continues.",duration:3000}); }
      return;
    }
    if (act === "editRoomName") {
      const roomId = App.msgMenuCtx?.roomId;
      App.closeMsgMenu();
      if (roomId) App.openRoomNameEditor(roomId);
      return;
    }
    if (act === "edit") {
      const context = App.msgMenuCtx;
      if (context?.key) {
        if (context.roomId && context.roomId !== App.currentRoomId) await App.openRoom(context.roomId, { quiet: true });
        if (context.roomId && context.roomId !== App.currentRoomId) return;
        App.closeRoomSearch?.();
        App.beginEditMessage(App.msgDataByKey.get(context.key) || context.message || {
          ...context,
          _key: context.key
        });
      }
      App.closeMsgMenu();
      return;
    }
    if (act === "reply") {
      const context = App.msgMenuCtx;
      if (context?.key) {
        if (context.roomId && context.roomId !== App.currentRoomId) await App.openRoom(context.roomId, { quiet: true });
        if (context.roomId && context.roomId !== App.currentRoomId) return;
        App.closeRoomSearch?.();
        try {
          if (await App.ensureReplyAttachment(context) && App.currentRoomId === context.roomId) App.setReplyState(context);
          else App.showToast({title:"Attachment Unavailable",duration:2500});
        } catch { App.showToast({title:"Attachment Unavailable",duration:2500}); }
      }
      App.closeMsgMenu();
      return;
    }
    if (act === "defineWord") {
      const ctx = App.msgMenuCtx;
      if (!ctx?.lookupText) return;
      const box = App.msgMenuEl.getBoundingClientRect();
      App.openMsgTextMenu({ x: ctx.pointerX ?? box.left, y: ctx.pointerY ?? box.top, text: ctx.lookupText, word: ctx.lookupText, username: ctx.username });
      void App.loadMsgTextDefinitions();
      return;
    }
    if (act === "copy") {
      await App.copyMessageText(App.msgMenuCtx?.text || "");
      App.closeMsgMenu();
      return;
    }
    if (act === "copyImageAddress") {
      await App.copyImageAddress(App.msgMenuCtx?.imageDataURL || "");
      App.closeMsgMenu();
      return;
    }
    if (act === "downloadImage") {
      await App.downloadFileViaObjectURL(App.msgMenuCtx?.imageDataURL || "", App.msgMenuCtx?.imageFileName || "avatar.png");
      App.closeMsgMenu();
      return;
    }
    if (act === "editRoomIcon") {
      if (App.msgMenuCtx?.roomId) App.openRoomIconEditor(App.msgMenuCtx.roomId);
      App.closeMsgMenu();
      return;
    }
    if (act === "moveRoomUp" || act === "moveRoomDown") {
      const id = App.msgMenuCtx?.roomId;
      const target = App.adjacentVisibleRoom(id, act === "moveRoomDown" ? 1 : -1);
      App.closeMsgMenu();
      if (target) void App.moveRoom(id, target, act === "moveRoomDown");
      return;
    }
    if (act === "leaveRoom") {
      if (App.msgMenuCtx?.roomId) App.confirmLeaveRoom(App.msgMenuCtx.roomId);
      App.closeMsgMenu();
      return;
    }
    if (act === "showRoomPassword") {
      if (App.msgMenuCtx?.roomId) App.openRoomPasswordModal(App.msgMenuCtx.roomId);
      App.closeMsgMenu();
      return;
    }
    if (act === "toggleRoomAccess") {
      if (App.msgMenuCtx?.roomId) App.openToggleRoomAccessModal(App.msgMenuCtx.roomId);
      App.closeMsgMenu();
      return;
    }
    if (act === "downloadBanner") {
      if (App.msgMenuCtx?.bannerDataURL) {
        await App.downloadFileViaObjectURL(App.msgMenuCtx.bannerDataURL, App.msgMenuCtx.bannerFileName || "banner.png");
      }
      App.closeMsgMenu();
      return;
    }
    if (act === "copyBannerAddress") {
      await App.copyImageAddress(App.msgMenuCtx?.bannerDataURL || "");
      App.closeMsgMenu();
      return;
    }
    if (act === "viewMusic") {
      const code = App.msgMenuCtx?.userCode;
      App.closeMsgMenu(true);
      if (code) App.openMusic({ kind: "user", id: code });
      return;
    }
    if (act === "viewSchedule") {
      const uname = String(App.msgMenuCtx?.username || "").trim();
      App.showSchedulesPage(uname || null);
      App.closeMsgMenu();
      return;
    }
    if (act === "clearRoomMessages") {
      const roomId = App.sanitizeRoomCode(App.msgMenuCtx?.roomId);
      App.closeMsgMenu();
      if (roomId && App.isVinny()) App.confirmClearRoomMessages(roomId);
      return;
    }
  });
  document.addEventListener("pointerdown", e => {
    if (!App.msgMenuEl || App.msgMenuEl.hidden) return;
    if (App.msgMenuEl.contains(e.target)) return;
    App.closeMsgMenu();
  }, {
    capture: true
  });
  window.addEventListener("blur", () => App.closeMsgMenu(true));
  window.addEventListener("resize", () => App.closeMsgMenu(true));
  const onMsgScroll = App.rafThrottle(() => {
    if (App.msgMenuEl && !App.msgMenuEl.hidden) {
      App.positionMsgMenuFromAnchor();
    }
    App.maybeLoadOlderMessages();
    const stickyPinActive = Date.now() <= (App.stickyBottomPinUntil || 0);
    const nearBottom = stickyPinActive || App.isNearBottom(180);
    if (nearBottom) {
      App.clearLiveUnreadForCurrentRoom();
    }
  });
  App.messagesEl.addEventListener("scroll", onMsgScroll, {
    passive: true
  });
};
App.positionMsgMenuFromAnchor = function () {
  if (!App.msgMenuEl || App.msgMenuEl.hidden) return;
  let bubble = App.msgMenuAnchorBubble?.isConnected ? App.msgMenuAnchorBubble : App.msgMenuAnchorEl?.querySelector?.(".bubble") || App.msgMenuAnchorEl;
  if (!bubble || !bubble.isConnected) {
    App.closeMsgMenu(true);
    return;
  }
  let r = bubble.getBoundingClientRect();
  // An extremely narrow companion pane can collapse the text bubble while
  // its message row/avatar remains visible and receives the context click.
  // Anchor to that visible row rather than immediately dismissing the menu.
  if ((r.width <= 0 || r.height <= 0) && App.msgMenuAnchorEl?.isConnected) {
    const rowRect = App.msgMenuAnchorEl.getBoundingClientRect();
    if (rowRect.width > 0 && rowRect.height > 0) {
      bubble = App.msgMenuAnchorEl; r = rowRect;
      App.msgMenuPlacement = { ...App.msgMenuPlacement, anchor: bubble };
    }
  }
  App.msgMenuAnchorBubble = bubble;
  if (r.width <= 0 || r.height <= 0) {
    App.closeMsgMenu(true);
    return;
  }
  App.positionContextMenu(App.msgMenuEl, App.msgMenuPlacement || { anchor: bubble });
};
App.refreshUserMenuLinks = function () {
  if (!App.msgMenuBtns) return;
  const context = App.msgMenuCtx;
  const isUser = context?.menu === "avatar";
  const code = isUser && context.userCode;
  const user = code && (App.liveUserCache?.get(code) || App.schedulesPeopleByCode?.get(code));
  const hasSchedule = isUser && !!App._findConfiguredScheduleUsername?.(user?.username || context.username);
  const hasMusic = !!code && (App.musicGetPlaylists?.(code)?.length > 0 || App.musicGetAudios?.(code)?.length > 0);
  for (const [button, show] of [[App.msgMenuBtns.viewSchedule, hasSchedule], [App.msgMenuBtns.viewMusic, hasMusic]]) {
    const display = show ? "" : "none";
    if (button && button.style.display !== display) button.style.display = display;
  }
};
App.syncRoomMenuEditPermissions = function (id, meta) {
  const menu = App.msgMenuEl;
  if (!menu || App.msgMenuCtx?.menu !== "roomButton" || App.msgMenuCtx.roomId !== id) return;
  menu.querySelector('[data-act="toggleRoomAccess"] .msg-menu-label').textContent = App.isPrivateRoomMeta(meta) ? "Make Public" : "Make Private";
  const permissions = {
    editRoomName: App.canEditRoomField(id, meta, "membersEditName"),
    editRoomIcon: App.canEditRoomField(id, meta, "membersEditIcon"),
    toggleRoomAccess: App.canManageRoom(meta)
  };
  for (const [action, visible] of Object.entries(permissions)) {
    menu.querySelector(`[data-act="${action}"]`).style.display = visible ? "" : "none";
  }
  const group = menu.querySelector('[data-menu-group="room"]')?.closest(".msg-menu-group");
  if (group) group.hidden = !Object.values(permissions).some(Boolean);
};
App.openMsgMenuFor = function (rowEl, ctx) {
  App.ensureMsgMenu();
  App.msgMenuCtx = ctx || null;
  const eligible = ctx?.key && ctx.canReply && !ctx.message?.__stub && !ctx.message?.deleted && ctx.message?.t !== "system" && App.membershipMap.has(ctx.roomId);
  App.msgMenuEl.querySelector('[data-act="react"]').hidden = !eligible;
  const saveButton = App.msgMenuEl.querySelector('[data-act="saveForMe"]');
  saveButton.hidden = !eligible; saveButton.disabled = true;
  saveButton.querySelector(".msg-menu-label").textContent = "Save for Me";
  delete saveButton.dataset.tooltip;
  if (eligible) openSavedVault(App.currentUser,false).then(async vault => {
    const saved = vault ? (await vault.records.child(await vault.id(ctx.roomId,ctx.key)).once("value")).exists() : false;
    if (App.msgMenuCtx !== ctx) return;
    ctx.saved = saved;
    saveButton.querySelector(".msg-menu-label").textContent = saved ? "Remove from Saved" : "Save for Me";
    saveButton.disabled = false;
  }).catch(() => { if (App.msgMenuCtx === ctx) saveButton.dataset.tooltip="Saved Messages Unavailable"; });
  if (!App.msgMenuEl) return;
  App.closeCallScreenContextMenu?.(true);

  // If we’re switching menus while a close animation is pending, cancel it.
  App.msgMenuCloseSeq += 1;
  if (App.msgMenuCloseOnEnd) {
    App.msgMenuEl.removeEventListener("animationend", App.msgMenuCloseOnEnd);
    App.msgMenuCloseOnEnd = null;
  }
  const define = App.msgMenuEl.querySelector('[data-act="defineWord"]');
  define.hidden = !App.getMessageDefinitionLookupWord?.(App.msgMenuCtx?.lookupText);
  define.querySelector(".msg-menu-label").textContent = `Define ${App.msgMenuCtx?.lookupText || "word"}`;
  const isAvatarMenu = App.msgMenuCtx?.menu === "avatar";
  const isRoomIconMenu = App.msgMenuCtx?.menu === "roomIcon";
  const isRoomButtonMenu = App.msgMenuCtx?.menu === "roomButton";
  const editBtn = App.msgMenuBtns?.edit || App.msgMenuEl.querySelector('button[data-act="edit"]');
  const replyBtn = App.msgMenuBtns?.reply || App.msgMenuEl.querySelector('button[data-act="reply"]');
  const copyTextBtn = App.msgMenuBtns?.copy || App.msgMenuEl.querySelector('button[data-act="copy"]');
  const copyImageAddrBtn = App.msgMenuBtns?.copyImageAddress || App.msgMenuEl.querySelector('button[data-act="copyImageAddress"]');
  const downloadImageBtn = App.msgMenuBtns?.downloadImage || App.msgMenuEl.querySelector('button[data-act="downloadImage"]');
  const editRoomIconBtn = App.msgMenuBtns?.editRoomIcon || App.msgMenuEl.querySelector('button[data-act="editRoomIcon"]');
  const leaveRoomBtn = App.msgMenuBtns?.leaveRoom || App.msgMenuEl.querySelector('button[data-act="leaveRoom"]');
  const showRoomPasswordBtn = App.msgMenuBtns?.showRoomPassword || App.msgMenuEl.querySelector('button[data-act="showRoomPassword"]');
  const toggleRoomAccessBtn = App.msgMenuBtns?.toggleRoomAccess || App.msgMenuEl.querySelector('button[data-act="toggleRoomAccess"]');
  const downloadBannerBtn = App.msgMenuBtns?.downloadBanner || App.msgMenuEl.querySelector('button[data-act="downloadBanner"]');
  const copyBannerAddrBtn = App.msgMenuBtns?.copyBannerAddress || App.msgMenuEl.querySelector('button[data-act="copyBannerAddress"]');
  const clearRoomMessagesBtn = App.msgMenuBtns?.clearRoomMessages || App.msgMenuEl.querySelector('button[data-act="clearRoomMessages"]');
  if (App.msgMenuUserEl) App.msgMenuUserEl.style.display = isRoomIconMenu ? "none" : "";
  if (App.msgMenuUserEl) App.msgMenuUserEl.textContent = isRoomIconMenu ? "" : String(App.msgMenuCtx?.username || "User");
  if (editBtn) editBtn.style.display = !isAvatarMenu && !isRoomIconMenu && !isRoomButtonMenu && App.msgMenuCtx?.canEdit ? "" : "none";
  if (replyBtn) replyBtn.style.display = !isAvatarMenu && !isRoomIconMenu && !isRoomButtonMenu && App.msgMenuCtx?.canReply ? "" : "none";
  if (copyTextBtn) copyTextBtn.style.display = !isAvatarMenu && !isRoomIconMenu && !isRoomButtonMenu ? "" : "none";
  if (copyImageAddrBtn) copyImageAddrBtn.style.display = isAvatarMenu || isRoomIconMenu || isRoomButtonMenu ? "" : "none";
  if (downloadImageBtn) downloadImageBtn.style.display = isAvatarMenu || isRoomIconMenu || isRoomButtonMenu ? "" : "none";
  const menuRoom = App.msgMenuCtx?.roomId;
  const roomButtonMeta = isRoomButtonMenu ? App.roomsMetaCache.get(menuRoom) || null : null;
  if (!isRoomButtonMenu && editRoomIconBtn) editRoomIconBtn.style.display = "none";
  for (const [action, offset] of [["moveRoomUp", -1], ["moveRoomDown", 1]]) {
    App.msgMenuEl.querySelector(`[data-act="${action}"]`).style.display = isRoomButtonMenu && App.adjacentVisibleRoom(menuRoom, offset) ? "" : "none";
  }
  if (leaveRoomBtn) leaveRoomBtn.style.display = isRoomButtonMenu ? "" : "none";
  if (showRoomPasswordBtn) {
    showRoomPasswordBtn.style.display = isRoomButtonMenu && App.membershipMap.has(App.sanitizeRoomCode(App.msgMenuCtx?.roomId)) && App.isPrivateRoomMeta(roomButtonMeta) ? "" : "none";
  }
  if (isRoomButtonMenu) App.syncRoomMenuEditPermissions(menuRoom, roomButtonMeta);
  else {
    if (toggleRoomAccessBtn) toggleRoomAccessBtn.style.display = "none";
    App.msgMenuEl.querySelector('[data-act="editRoomName"]').style.display = "none";
  }
  if (copyBannerAddrBtn) copyBannerAddrBtn.style.display = isAvatarMenu && !!App.msgMenuCtx?.bannerDataURL ? "" : "none";
  if (downloadBannerBtn) downloadBannerBtn.style.display = isAvatarMenu && !!App.msgMenuCtx?.bannerDataURL ? "" : "none";
  App.refreshUserMenuLinks();
  if (clearRoomMessagesBtn) clearRoomMessagesBtn.style.display = isRoomButtonMenu && App.isVinny() ? "" : "none";
  for (const { group, button, content, items } of App.msgMenuGroups || []) {
    group.hidden = !items.some(item => item.style.display !== 'none');
    group.classList.remove('expanded'); button.setAttribute('aria-expanded', 'false'); content.inert = true;
  }
  const setMenuButtonLabel = (btn, label) => {
    const labelEl = btn?.querySelector?.(".msg-menu-label");
    if (labelEl) labelEl.textContent = label;else if (btn) btn.textContent = label;
  };
  setMenuButtonLabel(copyImageAddrBtn, isRoomIconMenu ? "Copy Address" : isRoomButtonMenu ? "Copy Icon Address" : "Copy PFP Address");
  setMenuButtonLabel(downloadImageBtn, isRoomIconMenu ? "Download" : isRoomButtonMenu ? "Download Icon" : "Download PFP");
  setMenuButtonLabel(copyBannerAddrBtn, "Copy Banner Address");
  const pinMessageButton=App.msgMenuEl.querySelector('[data-act="pinMessage"]');
  pinMessageButton.style.display=ctx?.key && !isAvatarMenu && !isRoomIconMenu && !isRoomButtonMenu ? "" : "none";
  pinMessageButton.querySelector('.msg-menu-label').textContent=(App.msgDataByKey.get(ctx?.key) || ctx?.message)?.pinned ? "Unpin" : "Pin";
  App.msgMenuAnchorEl = rowEl || null;
  App.msgMenuAnchorBubble = rowEl?.querySelector?.(".bubble") || rowEl || null;
  if (!App.msgMenuAnchorBubble) return;
  App.msgMenuPlacement = {
    anchor: App.msgMenuAnchorBubble,
    x: ctx?.pointerX,
    y: ctx?.pointerY,
    preserveSide: true,
    avoidAnchor: !Number.isFinite(ctx?.pointerX) || !Number.isFinite(ctx?.pointerY)
  };
  App.openContextMenu(App.msgMenuEl);
  App.callSyncRingMenu?.();
  App.positionMsgMenuFromAnchor();
  requestAnimationFrame(() => {
    if (!App.msgMenuEl || App.msgMenuEl.hidden) return;
    App.positionMsgMenuFromAnchor();
  });
};
App.closeMsgMenu = function (immediate = false) {
  App.closeContextMenu(App.msgMenuEl, { immediate, onClosed() {
    App.msgMenuAnchorEl = null;
    App.msgMenuAnchorBubble = null;
  } });
};
App.copyMessageText = async function (text) {
  const t = String(text || "").trim();
  if (!t) {
    App.showToast({
      title: "Nothing to Copy",
      body: "This message has no text.",
      duration: 1600
    });
    return;
  }
  try {
    await App.copyTextToClipboard(t);
    App.showToast({
      title: "Copied",
      body: "Message text copied.",
      duration: 1400
    });
  } catch {
    App.showToast({
      title: "Copy Failed",
      body: "Could not copy text.",
      duration: 2000
    });
  }
};
App.inferImageExt = function (dataURL) {
  const m = /^data:image\/([^;]+);/i.exec(String(dataURL || ""));
  if (!m) return "png";
  const t = String(m[1] || "").toLowerCase();
  if (t === "jpeg") return "jpg";
  if (t === "svg+xml") return "svg";
  return t.replace(/[^a-z0-9]+/g, "") || "png";
};
App.safeFileBaseName = function (name) {
  const base = String(name || "").trim();
  const cleaned = base.replace(/[^a-z0-9._-]+/gi, "_").replace(/^_+|_+$/g, "");
  return cleaned.slice(0, 40) || "avatar";
};
App.copyImageAddress = async function (dataURL) {
  const u = String(dataURL || "").trim();
  if (!u) {
    App.showToast({
      title: "Nothing to Copy",
      body: "No image address found.",
      duration: 1600
    });
    return;
  }
  try {
    await App.copyTextToClipboard(u);
    App.showToast({
      title: "Copied",
      body: "Image address copied.",
      duration: 1400
    });
  } catch {
    App.showToast({
      title: "Copy Failed",
      body: "Could not copy image address.",
      duration: 2000
    });
  }
};
App.lockChatScroll = function () {
  if (App._scrollLocked || !App.messagesEl) return;
  App._scrollLocked = true;
  App.messagesEl.classList.add("scroll-locked");
  App.messagesEl.addEventListener("wheel", App._preventScroll, {
    passive: false
  });
  App.messagesEl.addEventListener("touchmove", App._preventScroll, {
    passive: false
  });
};
App.unlockChatScroll = function () {
  if (!App._scrollLocked) return;
  App._scrollLocked = false;
  App.messagesEl.classList.remove("scroll-locked");
  App.messagesEl.removeEventListener("wheel", App._preventScroll, {
    passive: false
  });
  App.messagesEl.removeEventListener("touchmove", App._preventScroll, {
    passive: false
  });
};
App.waitForScrollStop = function (done) {
  const start = performance.now();
  let last = App.messagesEl.scrollTop;
  let stable = 0;
  const tick = () => {
    const cur = App.messagesEl.scrollTop;
    if (Math.abs(cur - last) < 0.6) stable++;else stable = 0;
    last = cur;
    if (stable > 6 || performance.now() - start > 1300) {
      done?.();
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
App.flashMessage = function (row) {
  const bubble = row?.querySelector?.(".bubble") || row;
  if (!bubble) return;
  const previous = App.messageJumpHighlight;
  if (previous) {
    clearTimeout(previous.timer);
    previous.bubble.classList.remove("reply-flash");
  }
  bubble.classList.remove("reply-flash");
  void bubble.offsetWidth;
  bubble.classList.add("reply-flash");
  const highlight = App.messageJumpHighlight = { bubble };
  highlight.timer = setTimeout(() => {
    bubble.classList.remove("reply-flash");
    if (App.messageJumpHighlight === highlight) App.messageJumpHighlight = null;
  }, 1150);
};
function rememberReadingPosition() {
  const current = App.getMessageWindowAnchor?.();
  if (!current) return null;
  const rows = [...App.messagesListEl.querySelectorAll("[data-msgkey]")], index = rows.indexOf(current.row);
  const keys = [current.row.dataset.msgkey];
  for (let i = 1; i < rows.length; i++) {
    if (rows[index+i]) keys.push(rows[index+i].dataset.msgkey);
    if (rows[index-i]) keys.push(rows[index-i].dataset.msgkey);
  }
  const lastKey=rows.at(-1)?.dataset.msgkey;
  return {keys, offset:current.offset, room:App.currentRoomId, owner:App.currentUser?.code,
    tail:!App.msgHasNewerHistory && App.isNearBottom(2) ? lastKey : null};
}
App.captureJumpOrigin = rememberReadingPosition;
function checkReadingPlace() {
  const origin=App.jumpOrigin, scroller=App.messagesEl;
  if(!origin || App.$("back-to-reading-place")?.disabled)return;
  const row=App.msgElByKey.get(origin.keys[0]);
  const delta=row?.isConnected ? row.getBoundingClientRect().top-scroller.getBoundingClientRect().top-origin.offset : null;
  const atTail=origin.tail && !App.msgHasNewerHistory && App.msgElByKey.get(origin.tail)?.isConnected && App.isNearBottom(2) &&
    origin.tail===App.messagesListEl.lastElementChild?.dataset.msgkey;
  if (delta!==null && Math.abs(delta)<=2 || atTail) {
    if(origin.departed)App.clearJumpOrigin();
  } else {
    // A wheel notch or touch fling can cross the original fractional pixel
    // between paints without ever landing on that exact scrollTop.
    if(delta!==null && origin.lastDelta!=null && delta*origin.lastDelta<0)App.clearJumpOrigin();
    else {origin.departed=true;origin.lastDelta=delta;}
  }
}
App.clearJumpOrigin = function () {
  App.messagesEl?.removeEventListener("scroll",checkReadingPlace);
  App.messagesEl?.removeEventListener("scrollend",checkReadingPlace);
  App.jumpOrigin = null;
  const button=App.$("back-to-reading-place");
  if(button){button.remove();App.syncChatOverlayMetrics?.();}
};
function offerReturn(origin) {
  if (!origin || App.jumpOrigin || origin.room !== App.currentRoomId || origin.owner !== App.currentUser?.code) return;
  const button = document.createElement("button");
  button.type = "button"; button.textContent = "Back to My Place"; button.className = "room-search-jump";
  button.id = "back-to-reading-place";
  App.$("chat-overlays").prepend(button);
  App.syncChatOverlayMetrics?.();
  App.jumpOrigin = origin;
  // Reply, search and pin jumps also work before a message menu has been opened.
  App.messagesEl.addEventListener("scroll",checkReadingPlace,{passive:true});
  App.messagesEl.addEventListener("scrollend",checkReadingPlace,{passive:true});
  checkReadingPlace();
  button.onclick = async () => {
    if (button.disabled) return;
    button.disabled = true;
    try {
      const key = origin.keys[0];
      let row = App.msgElByKey.get(key);
      if (!row) {
        const ref = App.db.ref(`messages/${origin.room}`).orderByKey();
        const [before, after] = await Promise.all([ref.endAt(key).limitToLast(1).once("value"), ref.startAt(key).limitToFirst(1).once("value")]);
        if (App.jumpOrigin !== origin) return;
        const choices = [...Object.keys(before.val() || {}), ...Object.keys(after.val() || {})];
        const best = origin.keys.find(item => choices.includes(item)) || choices[0];
        if (!best) { App.clearJumpOrigin(); return; }
        await App.jumpToRoomMessage(best, {roomId:origin.room, restoring:true});
        row = App.msgElByKey.get(best);
      }
      if (App.jumpOrigin !== origin || !row) return;
      App.unlockChatScroll?.();
      App.messagesEl.scrollTo({top:App.messagesEl.scrollTop,behavior:"instant"});
      App.restoreMessageWindowAnchor({row,offset:origin.offset});
      App.captureChatReadingAnchor?.(); App.clearJumpOrigin();
    } catch { App.showToast({title:"Message Unavailable", duration:2500}); }
    finally { button.disabled = false; }
  };
}
App.scrollToMessageKey = async function (key, { loadedOnly = false, origin = undefined, restoring = false, attachmentId = "" } = {}) {
  if (!key || !App.messagesEl || !App.messagesListEl) return;

  // Don’t fight the user with bottom-pinning while jumping to an older message.
  App.stopChatBottomFollowing();
  App.suspendAutoScrollUntil = Date.now() + 2500;
  App.suppressHistoryAutoLoadUntil = Date.now() + 1400;
  const findRow = () => App.msgElByKey.get(key) || App.messagesListEl.querySelector(`[data-msgkey="${CSS.escape(key)}"]`);
  let row = findRow();

  // Reply previews use the same direct bounded lookup as pins, search and
  // mentions. Distance from the live tail no longer imposes a ten-page cap.
  if (!row && !loadedOnly) return App.jumpToRoomMessage(key, { roomId: App.currentRoomId, attachmentId });
  if (!row) {
    App.showToast({
      title: "Message Unavailable",
      body: "That message has been deleted or is no longer available.",
      duration: 3000
    });
    return;
  }

  // Compute target scrollTop using layout metrics (more reliable than getBoundingClientRect during smooth scroll).
  const main = document.querySelector(".chat-main");
  const overlaysH = main ? parseFloat(getComputedStyle(main).getPropertyValue("--overlays-h")) || 0 : 0;
  const padTop = 12;
  const targetTop = Math.max(0, (row.offsetTop || 0) - padTop);
  const targetBottom = targetTop + (row.offsetHeight || 0);
  const curTop = App.messagesEl.scrollTop || 0;
  const visibleTop = curTop + padTop;
  const visibleBottom = curTop + (App.messagesEl.clientHeight || 0) - overlaysH - padTop;
  const alreadyVisible = targetTop >= visibleTop && targetBottom <= visibleBottom;
  const targetItem = attachmentId && [...row.querySelectorAll(".att-item")].find(el => el.dataset.attachmentId === attachmentId);
  if (!restoring && (!alreadyVisible || origin && !App.msgElByKey.has(origin.keys[0]))) offerReturn(origin === undefined ? rememberReadingPosition() : origin);
  if (alreadyVisible) {
    App.flashMessage(targetItem || row);
    return;
  }

  // Aim to place the message just below the top padding/overlays.
  const nextTop = Math.max(0, targetTop);
  // Mobile readers can interrupt a reply/pin jump with a finger immediately.
  // Native scrolling cancels a smooth scroll when the user takes control.
  if (document.body.dataset.mobileUi !== "1") App.lockChatScroll();
  try {
    App.messagesEl.scrollTo({
      top: nextTop,
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  } catch {
    App.messagesEl.scrollTop = nextTop;
  }
  App.waitForScrollStop(() => {
    App.unlockChatScroll();
    if (row.isConnected && row === findRow()) App.flashMessage(targetItem || row);
    // Keep the suspension alive briefly so the next incoming message doesn’t yank the view away.
    App.suspendAutoScrollUntil = Math.max(App.suspendAutoScrollUntil, Date.now() + 1200);
  });
};

App.register("chat/message-menu", function initializeFeature() {
  document.addEventListener("pointerup",cancelReactionPress,true);
  document.addEventListener("pointercancel",cancelReactionPress,true);
  document.addEventListener("pointerdown",e=>{
    heldReaction=null;
    dismissedReaction=null;
    if(reactionAnchor && !reactionAnchor.contains(e.target))hideReactionTip();
  },true);
  // Browser hit testing synthesizes pointerenter on a replacement row under
  // a stationary mouse. Only actual navigation releases an Escape dismissal.
  document.addEventListener("pointermove",e=>{
    if(dismissedReaction && e.target.closest?.("[data-reaction-key]")?.dataset.reactionKey!==dismissedReaction) dismissedReaction=null;
  },{capture:true,passive:true});
  window.addEventListener("keydown",e=>{
    if(e.key==="Tab"){dismissedReaction=null;return;}
    if(e.key!=="Escape" || !reactionAnchor)return;
    dismissedReaction=reactionAnchor.dataset.reactionKey;
    cancelReactionPress();
    hideReactionTip();
    e.preventDefault();e.stopPropagation();
  },true);
  window.addEventListener("blur",hideReactionTip);
  window.addEventListener("resize",positionReactionTip,{passive:true});
  window.addEventListener("scroll",positionReactionTip,{capture:true,passive:true});
});
})(globalThis.ChatApp);
