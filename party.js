// ---- Party rooms. There's no server: phones pass notes through free public relays, and every phone keeps its own copy of the room.
// Each player repeats their whole state every few seconds, so a lost message or a dropped phone mends itself.
const RELAYS = window.BANGER_RELAYS || ['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://mqtt.eclipseprojects.io:443/mqtt'];
const Wire = (() => {
  const enc8 = new TextEncoder(), dec8 = new TextDecoder(), hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256',enc8.encode(s)));
  const text = s => { const b = enc8.encode(s); return [b.length>>8,b.length&255,...b]; };
  const packet = (type, body) => { const len = []; let n = body.length; do { len.push(n>127 ? n%128+128 : n); n = Math.floor(n/128); } while (n); return new Uint8Array([type,...len,...body]); };
  // One relay: connect, subscribe, and keep trying for as long as the party lasts
  function relay(url, topic, heard, changed){
    let ws, buf = new Uint8Array(0), ping, retry, tries = 0, dead = false; const r = {up:false};
    const send = b => { try { if (ws && ws.readyState===1) ws.send(b); } catch(e) {} }, down = () => { clearInterval(ping); if (r.up) { r.up = false; changed(); } };
    const open = () => {
      clearTimeout(retry); if (dead) return; buf = new Uint8Array(0); let mine; try { mine = ws = new WebSocket(url,'mqtt'); } catch(e) { return; } mine.binaryType = 'arraybuffer';
      const slow = setTimeout(() => { if (mine===ws && !r.up) mine.close(); },9000);
      mine.onopen = () => send(packet(0x10,[...text('MQTT'),4,2,0,60,...text('bngr'+Math.random().toString(36).slice(2,14))]));
      mine.onmessage = e => { if (mine!==ws) return; const b = new Uint8Array(e.data), all = new Uint8Array(buf.length+b.length); all.set(buf); all.set(b,buf.length); buf = all; read(); };
      mine.onclose = () => { clearTimeout(slow); if (mine!==ws) return; down(); if (!dead) retry = setTimeout(open,Math.min(15000,800*2**tries++)); };
    };
    const read = () => { for (;;) {
      let at = 1, len = 0, mul = 1, b; do { if (at>=buf.length) return; b = buf[at++]; len += (b&127)*mul; mul *= 128; } while (b&128 && at<5); if (buf.length<at+len) return;
      const type = buf[0]>>4, body = buf.slice(at,at+len); buf = buf.slice(at+len);
      if (type===2 && body[1]===0) send(packet(0x82,[0,1,...text(topic),0])); else if (type===2) ws.close();
      if (type===9) { r.up = true; tries = 0; ping = setInterval(() => send(new Uint8Array([0xc0,0])),20000); changed(); }
      if (type===3) heard(body.slice(2+body[0]*256+body[1]));
    } };
    r.say = data => { if (r.up) send(packet(0x30,[...text(topic),...data])); }; r.wake = () => { if (!ws || ws.readyState>1) { tries = 0; open(); } }; r.stop = () => { dead = true; clearTimeout(retry); down(); try { ws.close(); } catch(e) {} }; open(); return r;
  }
  // Notes are scrambled with a key made from the room code, because the relays are public
  return async (code, heard, changed) => {
    const topic = 'bngr1/'+[...(await hash('banger room '+code)).slice(0,12)].map(b => b.toString(16).padStart(2,'0')).join(''), key = await crypto.subtle.importKey('raw',await hash('banger key '+code),'AES-GCM',false,['encrypt','decrypt']);
    const got = async b => { try { heard(JSON.parse(dec8.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12))))); } catch(e) {} };
    const all = RELAYS.map(u => relay(u,topic,got,changed));
    return {get up(){ return all.filter(r => r.up).length; }, wake(){ all.forEach(r => r.wake()); }, stop(){ setTimeout(() => all.forEach(r => r.stop()),250); }, // a moment for the goodbye to leave
      async say(o){ const iv = crypto.getRandomValues(new Uint8Array(12)), body = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc8.encode(JSON.stringify(o)))), b = new Uint8Array(12+body.length); b.set(iv); b.set(body,12); all.forEach(r => r.say(b)); }};
  };
})();

// The room itself. room = {v,host,game,genre,refs,round,phase,full}; only the host changes it, and the newest version wins everywhere.
const Party = (() => {
  const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', AWAY = 13000, MOST = 12, S = {on:false}; let wire, beat, seq = 0, onchange = () => {};
  const clean = s => String(s||'').replace(/\s+/g,' ').trim().slice(0,14), num = (n,max) => Math.max(0,Math.min(max,Math.round(+n)||0));
  const rows = r => Array.isArray(r) ? r.slice(0,5).map(x => [num(x&&x[0],100),num(x&&x[1],100),String(x&&x[2]||'').slice(0,60)]) : [];
  const valid = r => r && Number.isInteger(r.v) && typeof r.host==='string' && Number.isInteger(r.game) && Object.hasOwn(GENRES,r.genre) && /^(lobby|play|end)$/.test(r.phase) && Number.isInteger(r.round) && r.round>=0 && r.round<5 && Array.isArray(r.refs) && (r.phase==='lobby' || r.refs.length>=5 && r.refs.every(x => Object.hasOwn(BYREF,x)));
  const keep = () => { try { S.on ? sessionStorage.setItem('bg.party',JSON.stringify({code:S.code,id:S.id,name:S.name,game:S.game,r:S.r,rows:S.rows,room:S.room})) : sessionStorage.removeItem('bg.party'); } catch(e) {} };
  const say = extra => { if (wire) { seq = Math.max(Date.now(),seq+1); wire.say({i:S.id,q:seq,n:S.name,g:S.game,r:S.r,room:S.room,...extra}); } };
  const tell = () => { keep(); say(); onchange(); };
  const active = p => p.id===S.id || S.cut || Date.now()-p.seen<AWAY;
  const everyone = () => [{id:S.id,name:S.name,game:S.game,r:S.r,me:true},...S.others.values()], here = () => everyone().filter(active);
  const newer = r => !S.room || r.v>S.room.v || r.v===S.room.v && r.host>S.room.host;
  function heard(m){
    if (!S.on || !m || typeof m.i!=='string' || m.i===S.id || !(m.q>0)) return; const had = S.others.get(m.i); if (had && m.q<=had.q || S.gone.get(m.i)>=m.q) return;
    if (m.bye) { S.others.delete(m.i); S.gone.set(m.i,m.q); onchange(); return; }
    if (!had && S.others.size>=40) return; S.others.set(m.i,{id:m.i,q:m.q,seen:Date.now(),name:clean(m.n)||'Player',game:num(m.g,1e6),r:rows(m.r)});
    if (valid(m.room) && newer(m.room)) { if (!S.room && [...S.others.values()].filter(active).length>=MOST) { S.trouble = 'full'; onchange(); return; } S.fresh = !S.room; S.room = m.room; keep(); }
    if (!had || !m.room) setTimeout(() => S.on && say(),Math.random()*250); onchange();
  }
  // Only the host moves the room along
  const move = change => { if (S.room && S.room.host===S.id) { S.room = {...S.room,...change,v:S.room.v+1}; tell(); } };
  const done = () => { const r = S.room, l = here(); return r && r.phase==='play' && l.every(p => p.game===r.game && p.r.length>r.round); };
  function tick(){
    if (!S.on) return; const up = wire ? wire.up : 0; if (!up) { S.cut = true; return onchange(); } // offline: nobody has left, we just can't hear them
    if (S.cut) { S.cut = false; S.others.forEach(p => { if (p.seen) p.seen = Date.now(); }); say(); }
    S.beats++; if (S.beats%4===0) say(); const r = S.room;
    // If the host's phone drops out, the first player left takes over
    if (r && r.host!==S.id && !here().some(p => p.id===r.host)) { S.lost = (S.lost||0)+1; if (S.lost>3 && here().map(p => p.id).sort()[0]===S.id) { S.room = {...r,host:S.id,v:r.v+1}; tell(); } } else S.lost = 0;
    if (r && r.host===S.id && !r.full && done()) move({full:1}); onchange();
  }
  async function open(code, name, made, was){
    quit(); Object.assign(S,{on:true,code,name:clean(name)||'Player',id:was ? was.id : Array.from(crypto.getRandomValues(new Uint8Array(6)),b => b.toString(36)).join(''),game:was ? was.game : 0,r:was ? rows(was.r) : [],rows:was ? was.rows||[] : [],room:was && valid(was.room) ? was.room : null,others:new Map(),gone:new Map(),trouble:'',cut:false,beats:0,since:Date.now(),fresh:false,lost:0});
    if (made) S.room = {v:1,host:S.id,game:0,genre:made,refs:[],round:0,phase:'lobby'}; keep(); const mine = S.id;
    const w = await Wire(code,heard,() => { say(); onchange(); }); if (!S.on || S.id!==mine) return w.stop(); wire = w; beat = setInterval(tick,1000); onchange();
  }
  function quit(){ if (!S.on) return; say({bye:1}); clearInterval(beat); if (wire) wire.stop(); wire = null; S.on = false; S.room = null; keep(); }
  document.addEventListener('visibilitychange',() => { if (S.on && wire && !document.hidden) { wire.wake(); say(); } });
  return {S, open, quit, move, here, everyone, active, done, tell, clean,
    code: () => Array.from(crypto.getRandomValues(new Uint8Array(4)),b => LETTERS[b%20]).join(''), tidy: s => String(s||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,4),
    get up(){ return wire ? wire.up : 0; }, get host(){ return !!S.room && S.room.host===S.id; }, watch(f){ onchange = f; },
    last(){ try { return JSON.parse(sessionStorage.getItem('bg.party')); } catch(e) { return null; } }};
})();
