'use strict';
// Only this fixed, locally built helper observes held middle-button drags. It starts on a
// committed screen share and dies on stop, navigation, renderer loss or exit.
const path = require('node:path');
const { spawn } = require('node:child_process');
function helperLocation(root = __dirname) {
  // spawn cannot execute an ASAR member, even when Electron marks it unpacked.
  // Use the actual packaged file, as the other fixed native helpers do.
  const unpacked = root.replace(/([\\/])app\.asar(?=[\\/]|$)/i, '$1app.asar.unpacked');
  return path.join(unpacked, 'helpers', 'screen-drawing-helper.exe');
}
function normalizeStroke(value, shareId, sourceId, activationId) {
  if (!value || !['start', 'points', 'end'].includes(value.phase) || typeof value.id !== 'string' || value.id.length > 80) return null;
  const points = Array.isArray(value.points) ? value.points.slice(0, 128).filter(p => Array.isArray(p) && p.length === 2 && p.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1)) : [];
  if (value.phase !== 'end' && !points.length) return null;
  return { shareId, ...(sourceId ? { sourceId } : {}), ...(activationId !== undefined ? { activationId } : {}), id: value.id, phase: value.phase, points, at: Date.now() };
}
function createScreenDrawing({ ipcMain, screen, getCaptureSources, log = () => {}, spawnImpl = spawn, platform = process.platform }) {
  let contents = null, helper = null, generation = 0, requestSerial = 0, shareId = '', sourceId = '', call = null, disposed = false, removers = [];
  let committed = null, helperReady = false, geometryDirty = false, geometryTimer = null, starting = null;
  const valid = event => !disposed && contents && !contents.isDestroyed() && event.sender === contents && event.senderFrame === contents.mainFrame && /^chatapp:\/\/app\//.test(contents.getURL());
  function stop() { generation++; shareId = ''; sourceId = ''; committed = null; helperReady = false; geometryDirty = false; starting = null; clearTimeout(geometryTimer); geometryTimer = null; if (helper) { const old = helper; helper = null; old.stdin?.end(); old.kill(); } }
  function updateCall(state) { call = state; if (!state?.active || !state.controls?.sharing || state.enabled === false) { requestSerial++; stop(); } }
  function bindContents(next) {
    requestSerial++; stop(); for (const off of removers) off(); removers = []; contents = next; call = null;
    if (!next) return;
    for (const event of ['render-process-gone', 'destroyed']) { const fn = () => { requestSerial++; stop(); }; next.on(event, fn); removers.push(() => next.removeListener(event, fn)); }
    const navigation = (_event, _url, inPlace, mainFrame) => { if (mainFrame && !inPlace) { requestSerial++; stop(); } }; next.on('did-start-navigation', navigation); removers.push(() => next.removeListener('did-start-navigation', navigation));
  }
  async function setSource(event, value) {
    if (!valid(event)) return false;
    requestSerial++;
    if (value?.active !== true) { stop(); return true; }
    if (platform !== 'win32' || typeof value.shareId !== 'string' || !value.shareId || value.shareId.length > 256 || typeof value.sourceId !== 'string') return false;
    const activationId = value.activationId;
    if (activationId !== undefined && (!Number.isSafeInteger(activationId) || activationId < 1)) return false;
    if (!call?.active || !call.controls?.sharing || value.roomId !== call.roomId || value.sessionId !== call.sessionId) return false;
    // A source request can race the overlay preference update. Treat disabled
    // overlay as a handled suspension; never start a hook or report a failure.
    if (call.enabled === false) { stop(); return true; }
    if (helper && shareId === value.shareId && sourceId === value.sourceId && committed?.value.activationId === activationId) return starting || true;
    // The web capture is already committed. Never leave an old-source input
    // helper alive when a new-source activation cannot proceed.
    stop();
    const selected = getCaptureSources().find(item => item.id === value.sourceId); if (!selected) return false;
    const args = ['--source', value.sourceId];
    if (selected.id.startsWith('screen:')) {
      const display = screen.getAllDisplays().find(item => String(item.id) === String(selected.display_id)); if (!display) return false;
      const physical = screen.dipToScreenRect ? screen.dipToScreenRect(null, display.bounds) : { x: display.bounds.x * display.scaleFactor, y: display.bounds.y * display.scaleFactor, width: display.bounds.width * display.scaleFactor, height: display.bounds.height * display.scaleFactor };
      args.push('--rect', [physical.x, physical.y, physical.width, physical.height].map(Math.round).join(','));
    } else if (!/^window:\d+:\d+$/.test(selected.id)) return false;
    shareId = value.shareId; sourceId = value.sourceId;
    const activation = activationId !== undefined ? { activationId } : {};
    committed = { event: { sender: contents, senderFrame: contents.mainFrame }, value: { active: true, sourceId, shareId, ...activation, roomId: value.roomId, sessionId: value.sessionId } };
    const current = generation, currentContents = contents, currentShare = shareId;
    const startup = new Promise(resolve => {
      let settled = false, started = false, buffer = '';
      const finish = value => { if (!settled) { settled = true; clearTimeout(timeout); if (current === generation) starting = null; resolve(value); } };
      const child = spawnImpl(helperLocation(), args, { windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'pipe'] }); helper = child;
      const timeout = setTimeout(() => { if (helper === child) stop(); finish(false); }, 30000); timeout.unref?.();
      child.stdout.on('data', bytes => {
        if (current !== generation || contents !== currentContents) return;
        buffer += bytes.toString('utf8');
        let index;
        while ((index = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, index); buffer = buffer.slice(index + 1);
          if (line.length > 65536) { stop(); finish(false); return; }
          let data; try { data = JSON.parse(line); } catch { continue; }
          if (data.ready === true) { started = true; helperReady = true; finish(true); if (geometryDirty) geometryChanged(); continue; }
          const stroke = normalizeStroke(data, currentShare, value.sourceId, activationId); if (stroke && !currentContents.isDestroyed()) currentContents.send('chat-drawing:stroke', stroke);
        }
        if (buffer.length > 65536) { stop(); finish(false); }
      });
      child.stderr.on('data', bytes => log('Screen indicators: ' + bytes.toString('utf8').slice(0, 500)));
      child.once('error', error => { log(`Screen indicators unavailable: ${error.message}`); if (helper === child) stop(); finish(false); });
      child.once('exit', () => { if (helper === child) {
        if (started && current === generation && contents === currentContents && !currentContents.isDestroyed()) currentContents.send('chat-drawing:stroke', { shareId: currentShare, sourceId: value.sourceId, ...activation, phase: 'error', message: 'Screen drawing stopped. Stop and restart sharing to retry.' });
        helper = null; shareId = ''; sourceId = ''; committed = null; helperReady = false;
      } finish(false); });
    });
    starting = startup; return startup;
  }
  function geometryChanged() {
    if (disposed || !helper || !committed) return;
    if (!helperReady) { geometryDirty = true; return; }
    clearTimeout(geometryTimer);
    geometryTimer = setTimeout(async () => {
      geometryTimer = null;
      const previous = committed, owner = contents;
      if (!previous || !valid(previous.event)) return;
      const activation = previous.value.activationId !== undefined ? { activationId: previous.value.activationId } : {};
      owner.send('chat-drawing:stroke', { shareId: previous.value.shareId, sourceId: previous.value.sourceId, ...activation, phase: 'reset' });
      stop();
      const pending = setSource(previous.event, previous.value), serial = requestSerial;
      let ready = false; try { ready = await pending; } catch {}
      if (!ready && requestSerial === serial && contents === owner && !owner.isDestroyed() && call?.active && call.controls?.sharing) owner.send('chat-drawing:stroke', { shareId: previous.value.shareId, sourceId: previous.value.sourceId, ...activation, phase: 'error', message: 'Screen drawing could not follow the display change. Stop and restart sharing to retry.' });
    }, 80); geometryTimer.unref?.();
  }
  for (const event of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on?.(event, geometryChanged);
  ipcMain.handle('chat-drawing:source', setSource);
  function destroy() { if (disposed) return; disposed = true; bindContents(null); for (const event of ['display-metrics-changed', 'display-added', 'display-removed']) screen.removeListener?.(event, geometryChanged); ipcMain.removeHandler('chat-drawing:source'); }
  return { bindContents, updateCall, destroy, stop };
}
module.exports = { createScreenDrawing, normalizeStroke, helperLocation };
// Fixed helper modes for one registered hotkey and user-selected window playback.
function createWindowsCallTools({ app, getContents, onShortcut }) {
  const fs = require('node:fs');
  const { createInterface } = require('node:readline');
  const exe = path.join(path.dirname(helperLocation()),'desktop-presentation.exe');
  const settingsFile = path.join(app.getPath('userData'),'mute-shortcut.json');
  let call = null, binding = '', shortcut = null, bindingRevision = 0;
  const audio = new Map();
  const approval = new WeakMap();
  function keys(value) {
    if (typeof value !== 'string' || value.length > 45) return null;
    const parts=value.split('+'), key = parts.pop();
    const modifiers = { Ctrl:2, Alt:1, Shift:4, Win:8 };
    let mask = 0;
    for (const part of parts) {
      if (!modifiers[part] || mask & modifiers[part]) return null;
      mask |= modifiers[part];
    }
    const virtualKey = /^[A-Z0-9]$/.test(key) ? key.charCodeAt(0)
      : /^F([1-9]|1[0-9]|2[0-4])$/.test(key) ? 111+Number(key.slice(1)) : { Space:32, Home:36, End:35, Insert:45, Delete:46, PageUp:33, PageDown:34 }[key];
    return virtualKey && (mask || /^F\d+$/.test(key)) ? [mask, virtualKey] : null;
  }
  try { const v=JSON.parse(fs.readFileSync(settingsFile,'utf8')); if(keys(v))binding=v; } catch {}
  async function register(value) {
    const pair = keys(value); if (!pair) return null;
    const proc = spawn(exe,['--mute-shortcut',...pair.map(String)],{windowsHide:true});
    const lines=createInterface({input:proc.stdout}); proc.stderr.resume();
    const ready=await new Promise(resolve=>{
      const timeout=setTimeout(()=>resolve(false),8000);
      const finish=v=>{clearTimeout(timeout);resolve(v);};
      lines.on('line', line=>{
        if(line==='READY') finish(true);
        else if(line==='PRESS' && proc===shortcut && call?.active && !call.controls?.listenOnly && !call.controls?.deafened) onShortcut(call);
      });
      proc.once('error',()=>finish(false)); proc.once('exit',()=>finish(false));
    });
    if(!ready){proc.kill();return null;} return proc;
  }
  async function setBinding(value) {
    if(value!=='' && !keys(value)) return false;
    if(value===binding && shortcut) return true;
    const seq=++bindingRevision;
    const candidate=value ? await register(value) : null;
    if(seq!==bindingRevision || value && !candidate){candidate?.kill();return false;}
    try {
      fs.writeFileSync(settingsFile+'.tmp',JSON.stringify(value),'utf8');
      fs.renameSync(settingsFile+'.tmp',settingsFile);
    } catch { candidate?.kill(); return false; }
    shortcut?.kill(); shortcut = call?.active ? candidate : null;
    if(candidate && !shortcut) {
      // Registration is held until Windows tears down the helper's window.
      // A Join immediately after editing must be able to claim the same keys.
      await new Promise(resolve=>{candidate.once('exit',resolve); candidate.kill();});
    }
    binding=value; return true;
  }
  function update(next) {
    const previous=!!call?.active; call=next;
    if(previous===!!call?.active) return;
    const seq=++bindingRevision;
    if(!call?.active) {shortcut?.kill();shortcut=null; resetAudio();return;}
    if(binding) register(binding).then(child=>{
      if(!call?.active || seq!==bindingRevision) child?.kill(); else shortcut=child;
    });
  }
  function stopAudio(id) {
    const entry=audio.get(id); if(!entry) return;
    audio.delete(id); entry.child.kill();
  }
  function resetAudio() { for(const id of audio.keys()) stopAudio(id); }
  function authorize(wc,frame,choice) {
    approval.set(wc,{frame,mode:choice.audioMode || (choice.audio?'system':'off'),source:choice.id,expires:Date.now()+15000});
  }
  async function openAudio(wc,frame) {
    const record=approval.get(wc); approval.delete(wc);
    if(!record || record.frame!==frame || record.expires<Date.now()) return {mode:'off'};
    if(record.mode!=='app') return {mode:record.mode};
    const match=/^window:(\d+):\d+$/.exec(record.source);
    if(!match || !call?.active || audio.size>1) return {mode:'failed'};
    const id=require('node:crypto').randomUUID();
    const child=spawn(exe,['--window-playback',match[1],String(process.pid)],{windowsHide:true});
    const entry={child,wc,frame}; audio.set(id,entry);
    function current(){return audio.get(id)===entry && !wc.isDestroyed() && getContents()===wc && wc.mainFrame===frame;}
    const ready=await new Promise(resolve=>{
      const timer=setTimeout(()=>finish(false),8500);
      let settled=false;
      function finish(v){if(!settled){settled=true;clearTimeout(timer);resolve(v);}}
      const status=createInterface({input:child.stderr});
      status.on('line',line=>{if(line==='READY') finish(true);});
      let remainder=Buffer.alloc(0);
      child.stdout.on('data',chunk=>{
        if(!current()){stopAudio(id);return;}
        const bytes=remainder.length?Buffer.concat([remainder,chunk]):chunk;
        const aligned=bytes.length-(bytes.length%4);
        remainder=bytes.subarray(aligned);
        if(aligned) wc.send('chat-capture:pcm',id,bytes.subarray(0,aligned));
      });
      child.once('error',()=>finish(false));
      child.once('exit',()=>{finish(false);if(current())wc.send('chat-capture:pcm',id,null);audio.delete(id);});
    });
    if(!ready || !current()){stopAudio(id);return {mode:'failed'};}
    return {mode:'app',id};
  }
  return { update, setBinding, getBinding:()=>binding, authorize, openAudio, stopAudio, resetAudio,
    destroy(){++bindingRevision;shortcut?.kill();shortcut=null;resetAudio();}
  };
}
module.exports.createWindowsCallTools = createWindowsCallTools;

