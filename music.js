// Finds songs and checks answers against Deezer's live catalogue.
// Deezer only answers web pages through script tags, so those run in a sealed frame that can't touch the game.
let frame, seq = 0; const waiting = new Map();
function warm(){
  if (frame) return; frame = document.createElement('iframe'); frame.setAttribute('sandbox','allow-scripts'); frame.hidden = true; frame.title = 'Music lookup';
  frame.ready = new Promise(ok => frame.onload = ok);
  frame.srcdoc = `<script>onmessage=e=>{const{id,url}=e.data,s=document.createElement('script'),n='cb'+id;window[n]=d=>{parent.postMessage({id,d},'*');delete window[n];s.remove()};s.onerror=()=>parent.postMessage({id,d:null},'*');s.src=url+(url.includes('?')?'&':'?')+'output=jsonp&callback='+n;document.head.append(s)}<\/script>`;
  addEventListener('message', e => { if (e.source!==frame.contentWindow || !e.data) return; const f = waiting.get(e.data.id); if (f) { waiting.delete(e.data.id); f(e.data.d); } });
  document.body.append(frame);
}
const wait = ms => new Promise(ok => setTimeout(ok,ms));
async function deezer(path, tries = 3){
  warm(); await frame.ready; const id = ++seq;
  const d = await new Promise(ok => { waiting.set(id,ok); setTimeout(() => { if (waiting.delete(id)) ok(null); },7000); frame.contentWindow.postMessage({id,url:'https://api.deezer.com/'+path},'*'); });
  if (d && !d.error) return d;
  if (tries>1 && (!d || d.error.code===4)) { await wait(d?1500:400); return deezer(path,tries-1); } // code 4 = too many requests
  throw Error(d ? 'Deezer: '+(d.error.message||d.error.type) : 'Deezer did not answer');
}

// ---- Comparing titles
const NUM = {zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,seventeen:17,mister:'mr',and:''};
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\$/g,'s').replace(/['’‘`´]/g,'').replace(/ø/g,'o').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const flat = s => norm(s).replace(/^(the|a) (?=.)/,'').split(' ').map(w => Object.hasOwn(NUM,w) ? NUM[w] : w).join('');
const noFeat = s => s.replace(/\s*[([](feat|ft|with)\b[^)\]]*[)\]]/gi,'').replace(/\s+(feat|ft)\.? .*$/i,'');
const VERSION = /\b(remaster|remastered|version|edit|mix|remix|live|mono|stereo|acoustic|demo|deluxe|explicit|clean|bonus|single|instrumental|from|soundtrack)\b/i;
const core = s => { const t = noFeat(s).replace(/\s+-\s+([^-]*)$/,(m,x) => VERSION.test(x)?'':m), u = t.replace(/\s*[([][^)\]]*[)\]]\s*/g,' ').trim(); return u || t.trim() || s; };
const nice = s => noFeat(s).replace(/\s*[([][^)\]]*[)\]]/g,m => VERSION.test(m)?'':m).replace(/\s+-\s+([^-]*)$/,(m,x) => VERSION.test(x)?'':m).trim() || s;
function dist(a,b,max){
  if (Math.abs(a.length-b.length)>max) return max+1; let p = Array.from({length:b.length+1},(_,i) => i), pp;
  for (let i=1;i<=a.length;i++) { const c = [i]; for (let j=1;j<=b.length;j++) { c[j] = Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); if (i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]) c[j] = Math.min(c[j],pp[j-2]+1); } pp = p; p = c; }
  return p[b.length];
}
const digits = s => s.replace(/\D/g,'');
// 0 = same, 1 or 2 = small typo, 9 = different
function gap(a,b){ if (!a || !b) return 9; if (a===b) return 0; const n = Math.min(a.length,b.length), max = n>=9?2:n>=5?1:0; if (!max || digits(a)!==digits(b)) return 9; const d = dist(a,b,max); return d<=max?d:9; }
// Spell check for what players type. Two or three wrong letters pass in a long name, fewer in a short one.
// Slips people really make (a wrong vowel, c for k, a doubled or silent letter) cost half, so random letters run out of room.
const ALIKE = ['aeiouy','ckqsxz','dt','mn','fvp','bp','gj'], swap = (a,b) => ALIKE.some(g => g.includes(a) && g.includes(b)) ? .5 : 1, vowels = s => s.replace(/[^aeiouy]/g,'');
function slips(a,b,most){
  const extra = (s,i) => s[i-1]===s[i-2] || s[i-1]===s[i] || 'aeiouh'.includes(s[i-1]) ? .5 : 1, add = (x,c) => [x[0]+c,x[1]+1], low = (x,y) => y[0]<x[0] || y[0]===x[0] && y[1]<x[1] ? y : x;
  let p = [[0,0]], pp, was = 0; for (let j=1;j<=b.length;j++) p.push(add(p[j-1],extra(b,j)));
  for (let i=1;i<=a.length;i++) { const c = [add(p[0],extra(a,i))]; for (let j=1;j<=b.length;j++) { let m = a[i-1]===b[j-1] ? p[j-1] : add(p[j-1],swap(a[i-1],b[j-1])); m = low(low(m,add(p[j],extra(a,i))),add(c[j-1],extra(b,j))); if (i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]) m = low(m,add(pp[j-2],1)); c.push(m); } pp = p; p = c; const least = Math.min(...c.map(x => x[0])); if (least>most && was>most) return [9,9]; was = least; }
  return p[b.length]; // [cost, letters changed]
}
// 0 = same, up to 3 = misspelled, 9 = different
function near(a,b){
  if (!a || !b) return 9; if (a===b) return 0; const n = Math.min(a.length,b.length); if (n<4 || digits(a)!==digits(b)) return 9;
  const [most,max] = n>=12 ? [3,4] : n>=10 ? [3,3] : n>=7 ? [2,3] : n>=5 ? [1,2] : [.5,1]; if (Math.abs(a.length-b.length)>max) return 9; const [cost,letters] = slips(a,b,most); if (n===4 && a.length===b.length && vowels(a)!==vowels(b)) return 9; return cost<=most && letters<=max ? cost : 9;
}
// What the player may have meant: the words as typed, without "by Artist", and without "I think it's"
let lastRead = '', lastOut; // the same answer is checked against hundreds of titles in a row
function readings(typed, artist){
  const key = typed+'\n'+artist; if (key===lastRead) return lastOut;
  const t = norm(typed), a = norm(artist), out = [t, t.replace(/ by .*$/,'')];
  for (const cut of [' by '+a,' '+a]) if (t.endsWith(cut)) out.push(t.slice(0,-cut.length)); if (t.startsWith(a+' ')) out.push(t.slice(a.length+1));
  const w = t.split(' '), k = a.split(' ').length; if (a.length>4 && w.length>k) { if (near(flat(w.slice(-k).join(' ')),flat(a))<9) out.push(w.slice(0,-k).join(' ').replace(/ by$/,'')); if (near(flat(w.slice(0,k).join(' ')),flat(a))<9) out.push(w.slice(k).join(' ')); }
  for (const o of [...out]) out.push(o.replace(/^((um|uh|oh|maybe|i think|i know|is it|is this|it is|its|this is|thats|that is) )+/,''));
  lastRead = key; return lastOut = [...new Set(out.map(flat))].filter(Boolean);
}
// Stylised titles, and how people actually type them
const SPOKEN = Object.fromEntries(Object.entries({'EVIL J0RDAN':'evil jordan','FE!N':'fein|fiend','good 4 u':'good for you|good for u','EARFQUAKE':'earthquake','BAND4BAND':'band for band','act ii: date @ 8':'act 2 date at 8|act ii date at 8|act two date at eight|date at 8|date @ 8','PRBLMS':'problems','fukumean':'fuck you mean|fuk u mean|fuck u mean','XO Tour Llif3':'xo tour life|xo tour lif3','Sally, When The Wine Runs Out':'sally|when the wine runs out','thank u, next':'thank you next','U Got It Bad':'you got it bad','Thinkin Bout You':'thinking about you|thinkin about you','Sorry Bout That':'sorry about that','Pink + White':'pink and white','In Ha Mood':'in her mood','We R Who We R':'we are who we are','California Gurls':'california girls','Come & Get It':'come and get it','We Are Never Ever Getting Back Together':'we are never getting back together|never getting back together','Lovin On Me':'loving on me',"Boo'd Up":'booed up'}).map(([t,l]) => [flat(t),l.split('|').map(flat)]));
const spellings = title => { const base = [...new Set([core(title),nice(title),noFeat(title)].map(flat))]; return base.concat(base.flatMap(f => Object.hasOwn(SPOKEN,f) ? SPOKEN[f] : [])); };
function titleGap(typed, title, artist){
  let best = 9; const forms = spellings(title); for (const t of readings(typed,artist)) for (const f of forms) best = Math.min(best,near(t,f)); return best;
}
// Spell check: the title this was meant to be, or null when it's already right or like nothing we know
const book = songs => { const seen = new Set(); return songs.flatMap(t => { const title = nice(t.full||t.title), k = flat(title); if (seen.has(k)) return []; seen.add(k); return [{title,forms:spellings(t.full||t.title)}]; }); };
let everySong, everyone; const bank = () => { everyone = everyone || new Set(Object.values(BYREF).map(s => flat(s.artist))); return everySong = everySong || book(Object.values(BYREF).filter(s => !s.works)); };
function fix(text, pages){
  const said = readings(text,''); if (pages===everySong && everyone.has(flat(text))) return null; let best = null, low = 9;
  for (const x of pages) for (const f of x.forms) for (const t of said) { const d = near(t,f); if (d===0) return null; if (d<low) { low = d; best = x.title; } } return best;
}
// Is this the song playing? A near miss doesn't count when it's exactly the name of some other song.
function isIt(text, song, list){
  if (song.works) return isPiece(text,song);
  const d = Math.min(titleGap(text,song.title,song.artist),titleGap(text,song.full,song.artist)); if (d===0 || d===9) return d===0;
  return ![...Object.values(BYREF).filter(s => !s.works).map(s => s.title),...list.map(t => t.full)].some(t => { const f = flat(core(t)); return f!==flat(core(song.full)) && f!==flat(core(song.title)) && readings(text,song.artist).includes(f); });
}

// ---- Finding songs
const SKIT = /^(the )?(intro|outro|interlude|skit|prelude|introduction|freestyle|untitled|commentary)( \d+)?$/;
const JUNK = /karaoke|tribute|made famous|originally performed|in the style of|workout|lullaby|8-?bit|piano version|commentary|voice memo/i, enc = encodeURIComponent;
const picture = t => (t.album&&(t.album.cover_big||t.album.cover_medium))||'';
const asSong = (s,t,artist) => ({id:t.id, ref:s.ref, title:nice(s.title), full:t.title, artist:artist.name, artistId:artist.id, preview:t.preview, cover:picture(t)});
// The song may be filed under another main artist, with ours as a guest or remixer
async function findShared(s, rows){
  const is = a => gap(flat(a.name),flat(s.artist))===0;
  for (const {t} of rows.slice(0,5)) { const f = await deezer('track/'+t.id).catch(() => null), c = f && (f.contributors||[]).find(is); if (c) return asSong(s,t,c); }
  const remix = rows.find(({t}) => flat(t.title).includes(flat(s.artist))); if (!remix) return null;
  const a = ((await deezer('search/artist?limit=10&q='+enc(s.artist))).data||[]).filter(is).sort((a,b) => b.nb_fan-a.nb_fan)[0]; return a ? asSong(s,remix.t,a) : null;
}
async function findSong(s){
  if (s.works) return findPiece(s);
  const good = l => (l.data||[]).filter(t => t.preview && t.artist && !JUNK.test(t.title+' '+t.artist.name+' '+(t.album?t.album.title:'')) && gap(flat(core(t.title)),flat(core(s.title)))<9)
    .map(t => ({t, off:(gap(flat(t.artist.name),flat(s.artist))<9 ? 0 : 10)+(VERSION.test(t.title.replace(core(t.title),''))?1:0)})).sort((a,b) => a.off-b.off || (b.t.rank||0)-(a.t.rank||0));
  let l = good(await deezer(`search?limit=40&q=${enc(`artist:"${s.artist}" track:"${core(s.title)}"`)}`));
  if (!l.length || l[0].off>=10) l = l.concat(good(await deezer(`search?limit=40&q=${enc(s.artist+' '+core(s.title))}`))).sort((a,b) => a.off-b.off);
  if (!l.length || l[0].off>=10) {
    if (s.also) l = l.concat(good(await deezer(`search?limit=40&q=${enc(s.also+' '+core(s.title))}`)));
    return await findShared(s,l) || (s.also ? findSong({...s,artist:s.also,also:''}) : null);
  }
  return asSong(s,l[0].t,l[0].t.artist);
}
// The artist's songs from most to least played, one entry per song
async function catalogue(id, song){
  if (song && song.works) return pieces(song);
  const pages = await Promise.all([deezer(`artist/${id}/top?limit=100`), ...[100,200].map(n => deezer(`artist/${id}/top?limit=100&index=${n}`).catch(() => ({data:[]})))]), seen = new Map();
  for (const t of pages.flatMap(p => p.data||[])) { if (!t.title || JUNK.test(t.title)) continue; const k = flat(core(t.title)), had = seen.get(k); if (had) { if (!had.preview) had.preview = t.preview; continue; } seen.set(k,{id:t.id, title:nice(t.title), full:t.title, preview:t.preview||'', cover:picture(t)}); }
  return [...seen.values()].map((t,i) => ({...t, pos:i+1}));
}
// Is this a different song by the same artist? -> {hit:{title,pos,...}} | {same:true} | {}
async function dig(song, list, text){
  if (song.works) return digPiece(song,list,text);
  if (titleGap(text,song.title,song.artist)===0 || titleGap(text,song.full,song.artist)===0) return {same:true};
  if (SKIT.test(norm(text).replace(new RegExp(` (by )?${norm(song.artist)}$`),''))) return {skit:true};
  const best = l => l.map(t => ({t, d:titleGap(text,t.full,song.artist)})).filter(x => x.d<9).sort((a,b) => a.d-b.d)[0];
  const isHeard = t => flat(core(t.full))===flat(core(song.full)), hit = best(list); if (hit && hit.d===0) return isHeard(hit.t) ? {same:true} : {hit:hit.t};
  const said = readings(text,song.artist).length ? norm(text) : text, seek = await Promise.all([deezer(`search?limit=50&q=${enc(`artist:"${song.artist}" track:"${said}"`)}`), deezer(`search?limit=50&q=${enc(song.artist+' '+said)}`)].map(p => p.catch(() => null)));
  if (!hit && seek.every(x => !x)) throw Error('Deezer did not answer');
  const rows = seek.flatMap(x => x&&x.data||[]).filter(t => t.title && t.artist && !JUNK.test(t.title+' '+(t.album?t.album.title:''))).map(t => ({id:t.id, by:t.artist.id, title:nice(t.title), full:t.title, preview:t.preview||'', cover:picture(t)}));
  let far = best(rows.filter(t => t.by===song.artistId));
  if (!far && !hit) { // maybe they're a guest on someone else's track
    for (const t of rows.filter(t => titleGap(text,t.full,song.artist)<9).slice(0,4)) { const f = await deezer('track/'+t.id).catch(() => null); if (f && (f.contributors||[]).some(c => c.id===song.artistId)) { far = {t,d:0}; break; } }
  }
  const win = far && (!hit || far.d<hit.d) ? far.t : hit && hit.t; if (!win) return {};
  if (isHeard(win)) return {same:true};
  const known = list.find(t => flat(core(t.full))===flat(core(win.full))); return {hit: known || {...win, pos:0}};
}

// ---- Scoring. Position in the artist's own play count list, stretched for artists with short lists.
const LEVELS = [{to:5,pts:10,name:'Big hit',e:'⚪'},{to:12,pts:20,name:'Popular',e:'🟡'},{to:25,pts:40,name:'Album track',e:'🟠'},{to:50,pts:60,name:'Deep cut',e:'🔴'},{to:90,pts:80,name:'Hidden gem',e:'🟣'},{to:Infinity,pts:100,name:'Banger',e:'💎'}];
const depth = (pos,total) => pos ? pos*Math.max(1,100/Math.max(total,20)) : 999;
const levelFor = (pos,total) => LEVELS.findIndex(l => depth(pos,total)<=l.to);
