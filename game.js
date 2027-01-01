{
const $ = id => document.getElementById(id), app = $('app'), esc = s => String(s).replace(/[&<>"]/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const load = (k,d) => { try { return JSON.parse(localStorage.getItem('bg.'+k)) || d; } catch(e) { return d; } }, save = (k,v) => { try { localStorage.setItem('bg.'+k,JSON.stringify(v)); } catch(e) {} };
const CLIPS = [2,5,10,20], MULT = [4,3,2,1,0], BASE = 25, ROUNDS = 5, DIG = 30, NAME = 60;
const MIX = 1281; // changing this deals every genre a new order
const EPOCH = Date.UTC(2026,11,28), today = () => { const d = new Date(); return Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-EPOCH)/864e5)+1; };

// ---- Picking songs. Everyone gets the same five each day; practice is random.
function shuffled(list, seed){
  let a = seed>>>0; const r = seed==null ? Math.random : () => { a = a+0x6D2B79F5|0; let t = Math.imul(a^a>>>15,1|a); t = t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
  const l = [...list]; for (let i=l.length-1;i>0;i--) { const j = Math.floor(r()*(i+1)); [l[i],l[j]] = [l[j],l[i]]; }
  for (let i=0;i<l.length;i++) { const set = l.slice(i-i%ROUNDS,i).map(s => s.artist); if (set.includes(l[i].artist)) { const j = l.findIndex((s,k) => k>i && !set.includes(s.artist)); if (j>0) [l[i],l[j]] = [l[j],l[i]]; } }
  return l;
}
// No artist twice in one day's five: trade a repeat for a song from another day, if that suits both days
// lone also keeps it to one one-hit wonder a day
function apart(l, lone){
  const day = i => l.slice(i-i%ROUNDS,i-i%ROUNDS+ROUNDS), one = s => lone && WONDERS.has(s.artist), fits = (i,s,out) => !day(i).some(x => x!==out && (x.artist===s.artist || one(x) && one(s)));
  for (let i=0;i<l.length;i++) if (!fits(i,l[i],l[i])) for (let k=1;k<l.length;k++) { const j = (i+k)%l.length; if (Math.floor(i/ROUNDS)!==Math.floor(j/ROUNDS) && fits(i,l[j],l[i]) && fits(j,l[i],l[j])) { [l[i],l[j]] = [l[j],l[i]]; break; } }
  return l;
}
// One-hit wonders are a treat, not the game: only enough stay in the pile for about one set in five
function rare(songs, seed){ const hits = songs.filter(s => WONDERS.has(s.artist)), keep = Math.floor((songs.length-hits.length)/ROUNDS*.2), out = new Set(shuffled(hits,seed).slice(keep)); return songs.filter(s => !out.has(s)); }
function pickSet(genre, day, fixed){
  if (fixed) return {songs:fixed, spare:shuffled(GENRES[genre].songs)};
  const all = day && day<3 ? OLD[genre] : GENRES[genre].songs, thin = seed => day && day<3 ? all : rare(all,seed), per = Math.floor(thin(0).length/ROUNDS); if (!day) { const heard = load('heard',[]), now = pickSet(genre,today()).songs, w = s => now.includes(s) ? 2 : heard.includes(s.ref) ? 1 : 0, l = apart(shuffled(thin()).sort((a,b) => w(a)-w(b)),true);
    // A song missed earlier comes back third, once a few others have gone by
    const lost = load('lost',[]).filter(r => !heard.slice(0,8).includes(r) && !now.some(s => s.ref===r)), ref = lost.find(r => all.some(s => s.ref===r)), old = ref && all.find(s => s.ref===ref); if (!old) return {songs:l.slice(0,ROUNDS), spare:l.slice(ROUNDS)};
    const rest = l.filter(s => s!==old), four = rest.slice(0,ROUNDS*2).filter(s => s.artist!==old.artist && !(WONDERS.has(old.artist) && WONDERS.has(s.artist))).slice(0,ROUNDS-1); return {songs:[...four.slice(0,2),old,...four.slice(2)], spare:rest.filter(s => !four.includes(s)), again:ref}; }
  const d = Math.max(0,day-1), seed = Math.floor(d/per)*7919+[...genre].reduce((n,c) => n*31+c.charCodeAt(0),MIX), l = apart(shuffled(thin(seed),seed),day>=3), at = d%per*ROUNDS;
  return {songs:l.slice(at,at+ROUNDS), spare:[...l.slice(at+ROUNDS),...l.slice(0,at)]};
}

// ---- Sound. One player for everything, unlocked by the first tap because phones insist on it.
const audio = new Audio(); audio.preload = 'auto'; let stopAt = 0, spin;
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
function unlock(){ if (!audio.src) { audio.src = SILENT; audio.play().catch(() => {}); } }
function hush(){ audio.pause(); stopAt = 0; paint(); }
async function play(url, secs){ if (!url) return 'none'; if (audio.src!==url) audio.src = url; stopAt = secs||0; try { audio.currentTime = 0; await audio.play(); return true; } catch(e) { return e.name==='AbortError' || e.name; } finally { paint(); } }
// Clip links expire after a while, so a failed one is looked up again
let disc = null; // the song on the record now
async function sound(t, secs){
  Mic.stop(); disc = t; const me = run, r = await play(t.preview,secs); if (r===true) return true; if (r==='NotAllowedError' || !(t.id>0) || me!==run) return false;
  try { const f = await deezer('track/'+t.id); if (me!==run || !f.preview) return me!==run; t.preview = f.preview; return await play(t.preview,secs)===true; } catch(e) { return false; }
}
function paint(){
  cancelAnimationFrame(spin); const on = !audio.paused, s = $('sleeve'), now = audio.currentTime;
  if (on && stopAt && now>=stopAt) { audio.pause(); audio.currentTime = 0; stopAt = 0; return paint(); }
  if (s) s.classList.toggle('on',on); const h = $('hold'); if (h) { h.classList.toggle('off',!on); h.setAttribute('aria-label',on ? 'Pause the music' : 'Play the music'); } if ($('fill')) $('fill').style.width = (on&&stopAt ? now/stopAt*100 : 0)+'%';
  if ($('play')) { $('play').textContent = on ? 'Stop' : 'Play'; }
  if (on) spin = requestAnimationFrame(paint);
}
audio.addEventListener('ended',paint); audio.addEventListener('pause',paint);

// Tap the record to pause, tap again to carry on from the same spot. The dig clock keeps running.
async function lift(){
  if (!disc) return; if ($('play')) return $('play').click(); if (!audio.paused) return audio.pause();
  try { await audio.play(); paint(); } catch(e) { if (e.name!=='AbortError') sound(disc); }
}

// ---- Home
let g = null, run = 0, ticker;
const leave = () => { Party.quit(); halt(); }, halt = () => { run++; Mic.stop(); g = null; hush(); clearInterval(ticker); heat(0); vinyl(load('stats',{})); };
// Every screen is a step in the browser's history, so swiping back goes back a screen instead of leaving
const DEEP = {lobby:1,stats:1,party:1,play:2}; let last;
function mark(v, genre){ const s = history.state||{}, r = s.r||0, up = DEEP[v]>r; last = genre||last; history[up?'pushState':'replaceState']({v,genre,r:DEEP[v],d:(s.d||0)+(up?1:0)},''); }
const back = all => { const d = (history.state||{}).d||0; d ? history.go(all?-d:-1) : home(); };
function show(){ const c = readLink(), s = history.state, room = /^#party-([a-z]{4})$/i.exec(location.hash); if (room) { history.replaceState(null,'',location.pathname); party(Party.tidy(room[1])); } else if (c) challenge(c); else if (s && s.v==='stats') stats(); else if (s && s.v==='party') { const was = Party.last(); was ? enter(was.code,false,was) : party(); } else if (s && s.r) lobby(Object.hasOwn(GENRES,last||s.genre) ? last||s.genre : 'mix'); else home(); }
const theme = genre => { const c = genre ? GENRES[genre].color : '#f2553d'; document.documentElement.style.setProperty('--c',c); document.querySelector('meta[name=theme-color]').content = '#'+[1,3,5].map((p,k) => Math.round(parseInt(c.slice(p,p+2),16)*.15+[11,8,12][k]*.85).toString(16).padStart(2,'0')).join(''); };
// A song has two separate halves of 100: naming it (25 times the clip's multiplier), then how niche the second answer is
const guessPts = r => BASE*MULT[r.s], nichePts = r => r.l>=0 ? LEVELS[r.l].pts : 0, FULL = ROUNDS*200;
const total = res => res.reduce((n,r) => n+guessPts(r)+nichePts(r),0), daily = genre => { const d = load('day',{}); return d.n===today() ? d[genre] : null; };
const sum = k => ((load('stats',{}).g||{})[k]||{}).sum||0, tier = k => tierOf(sum(k)); // daily points in a genre, and the sleeve they've earned
// Songs named in a row, counting back from the latest
const inRow = () => { let n = 0; while (n<g.res.length && g.res[g.res.length-1-n].s<CLIPS.length) n++; return n; };
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const state = k => { const d = daily(k); return d ? d.length>=ROUNDS ? `${total(d)} today` : `${d.length} of ${ROUNDS} played` : ''; };
// Today's sets across every genre
const finished = () => Object.keys(GENRES).map(daily).filter(d => d && d.length>=ROUNDS);
const sweep = () => { const k = Object.keys(GENRES), done = finished(), pts = done.reduce((n,d) => n+total(d),0); return done.length ? `<p class="today"><b>${done.length===k.length ? 'Clean sweep' : `${done.length} of ${k.length}`}</b> ${done.length===k.length ? `today, ${pts} points` : `sets done today, ${pts} points`}</p>` : ''; };
let front = load('front','pop'); // the record facing the player
function home(){
  leave(); const live = streak(load('stats',{}),today()), keys = Object.keys(GENRES); if (!keys.includes(front)) front = keys[0]; theme(front);
  app.className = 'home'; app.innerHTML = `<div class="room"></div><div class="room"></div><div class="top"><span id="tag">${finished().length>1 ? finished().length===keys.length ? '<b class="live">Clean sweep</b> today' : `<b class="live">${finished().length} of ${keys.length}</b> done today` : live>1 ? `<b class="live">${live}</b> day streak` : 'Hear it. Name it. Go niche.'}</span><button id="stats" class="quiet">Your crate</button><a class="quiet" href="about.html">About</a></div><h1>Banger</h1>
  <nav id="flow" class="flow" aria-label="Genres">${keys.map(k => `<button class="band" data-g="${k}" style="--b:${GENRES[k].color}" aria-label="${esc([GENRES[k].name,state(k)].filter(Boolean).join(', '))}"><span class="in t${tier(k)}"><span class="vinyl"></span><img src="${artwork(k)}" alt="" style="position:relative" draggable="false"></span></button>`).join('')}</nav>
  <section class="now"><h2 id="name"></h2><p id="note"></p><div class="duo"><button id="go" class="main"></button><button id="party" class="second">Party <small>test</small></button></div></section>
  <div class="minis">${keys.map(k => `<button data-to="${k}" aria-label="Show ${esc(GENRES[k].name)}"><i class="${(daily(k)||[]).length>=ROUNDS ? 'done' : ''}"></i></button>`).join('')}</div>`;
  $('stats').onclick = stats; $('party').onclick = () => { unlock(); party(); }; const flow = $('flow'), all = [...flow.children], minis = [...app.querySelectorAll('.minis button')]; let queued = 0, named = '';
  // The room is two layers, even records under odd ones, so a swipe only fades one of them
  const rooms = [...app.querySelectorAll('.room')], last = all.length-1, best = load('stats',{}).g||{}, now = app.querySelector('.now'), dots = app.querySelector('.minis');
  const info = keys.map(k => { const d = daily(k), top = (best[k]||{}).best; return {d, note:[state(k) || (top && !GENRES[k].note ? `Your best is ${top}. Beat it` : ''),GENRES[k].note].filter(Boolean).join('. ') || 'Five new songs today'}; });
  const pose = o => { const a = Math.min(1,Math.abs(o)), s = Math.sign(o); return `perspective(900px) translateX(${-s*(a*30+Math.max(0,Math.abs(o)-1)*42)}%) translateZ(${-a*150}px) rotateY(${-s*a*52}deg)`; };
  // Records turn to face the front as they reach the middle. Newer browsers tie that to the scroll itself, so it never trails the finger
  let tied = false; try { if (window.ScrollTimeline) { all.forEach((b,i) => { const at = [...new Set([0,i-1,i,i+1,last])].filter(x => x>=0 && x<=last).sort((a,b) => a-b); b.firstElementChild.animate(at.map(x => ({offset:x/last,transform:pose(i-x)})),{timeline:new ScrollTimeline({source:flow,axis:'x'}),fill:'both'}); }); tied = true; } } catch(e) {}
  const paintRoom = (r,i) => { const c = GENRES[keys[i]].color; if (r.dataset.c!==c) { r.dataset.c = c; r.style.setProperty('--c',c); } };
  let glide = 0; const settle = () => { cancelAnimationFrame(glide); flow.style.scrollSnapType = ''; };
  let timer, mid = -1; const rest = () => { if (!flow.isConnected) return; flow.classList.remove('moving'); theme(front); save('front',front); mid = keys.indexOf(front); all.forEach((b,i) => b.classList.toggle('mid',i===mid)); };
  const lay = () => {
    queued = 0; if (!flow.isConnected) return; const x = Math.max(0,Math.min(last,flow.scrollLeft/all[0].offsetWidth)), near = Math.round(x), low = Math.min(last-1,Math.floor(x)), odd = low%2 ? low : low+1;
    if (!tied) all.forEach((b,i) => { b.firstElementChild.style.transform = pose(i-x); });
    paintRoom(rooms[0],low%2 ? low+1 : low); paintRoom(rooms[1],odd); rooms[1].style.opacity = 1-Math.abs(x-odd);
    const k = keys[near]; if (k===named) return; named = front = k; if (mid>=0 && mid!==near) { all[mid].classList.remove('mid'); mid = -1; }
    all.forEach((b,i) => { b.style.zIndex = 50-Math.abs(i-near); }); [now,dots].forEach(e => e.style.setProperty('--c',GENRES[k].color)); $('name').textContent = GENRES[k].name; const {d,note} = info[near]; $('note').textContent = note; $('go').textContent = d ? d.length>=ROUNDS ? 'See your score' : 'Finish today' : 'Play';
    minis.forEach(m => m.setAttribute('aria-pressed',m.dataset.to===k));
  };
  const face = (k,smooth) => { settle(); flow.scrollTo({left:keys.indexOf(k)*all[0].offsetWidth,behavior:smooth&&!calm()?'smooth':'instant'}); }, open = k => { const b = all[keys.indexOf(k)].firstElementChild.getBoundingClientRect(); front = k; save('front',k); lobby(k); arrive(b); };
  flow.onscroll = () => { flow.classList.add('moving'); clearTimeout(timer); timer = setTimeout(rest,120); queued = queued || requestAnimationFrame(lay); }; all.forEach(b => { b.onclick = () => open(b.dataset.g); b.onfocus = () => { if (b.matches(':focus-visible')) setTimeout(() => flow.isConnected && face(b.dataset.g),30); }; }); minis.forEach(m => m.onclick = () => face(m.dataset.to,true)); $('go').onclick = () => open(front);
  // On a computer, hold and drag to flick through the records. Phones already do this themselves.
  flow.onpointerdown = e => {
    if (e.pointerType!=='mouse' || e.button) return; settle(); const x0 = e.clientX, from = flow.scrollLeft, w = all[0].offsetWidth; let on = false, trail = [[e.timeStamp,x0]]; const ac = new AbortController(), {signal} = ac;
    const up = e => {
      ac.abort(); flow.classList.remove('held'); if (!on) return;
      const eat = c => { c.preventDefault(); c.stopPropagation(); }; addEventListener('click',eat,true); setTimeout(() => removeEventListener('click',eat,true),60); // letting go isn't a click on the record underneath
      const [t,x] = trail.find(p => e.timeStamp-p[0]<90) || [e.timeStamp,e.clientX], speed = e.type==='pointerup' ? (x-e.clientX)/Math.max(16,e.timeStamp-t) : 0, a = flow.scrollLeft, begun = Math.round(from/w);
      let to = Math.round((a+speed*220)/w); if (to===begun && Math.abs(speed)>.35) to += Math.sign(speed); to = Math.max(0,Math.min(last,to))*w; // a quick flick always moves on at least one
      if (calm()) { flow.scrollLeft = to; return settle(); } const t0 = performance.now(), ms = Math.min(620,260+Math.abs(to-a)*.45);
      const step = n => { const p = Math.min(1,Math.max(0,n-t0)/ms); flow.scrollLeft = a+(to-a)*(1-(1-p)**3); if (p<1 && flow.isConnected) glide = requestAnimationFrame(step); else settle(); }; glide = requestAnimationFrame(step);
    };
    addEventListener('pointermove',e => { if (!(e.buttons&1)) return up(e); const d = x0-e.clientX; if (!on && Math.abs(d)<6) return; if (!on) { on = true; flow.classList.add('held'); flow.style.scrollSnapType = 'none'; } trail = [...trail.filter(p => e.timeStamp-p[0]<90),[e.timeStamp,e.clientX]]; flow.scrollLeft = from+d; },{signal});
    addEventListener('pointerup',up,{signal}); addEventListener('pointercancel',up,{signal});
  };
  onresize = () => { if (flow.isConnected) { face(front); lay(); } }; face(front); lay(); rest(); scrollTo(0,0);
}
// The record picked at home travels to its place on the genre page
function arrive(from){ const el = app.querySelector('.hero .face'); if (!el || calm() || !from.width) return; const to = el.getBoundingClientRect(); el.animate([{transform:`translate(${from.left+from.width/2-to.left-to.width/2}px,${from.top+from.height/2-to.top-to.height/2}px) translateX(-17%) scale(${from.width/to.width})`},{}],{duration:480,easing:'cubic-bezier(.2,.8,.2,1)'}); }
const hero = k => `<div class="hero"><div class="face t${tier(k)}"><div class="vinyl"></div><img src="${artwork(k)}" alt="" style="position:relative"></div></div>`;
// ---- Challenges. The link carries the genre, the five songs and the score to beat: #2-rock-3a-31-3k-3p-37-560
const link = () => `${location.origin}${location.pathname}#2-${[g.genre,...g.res.map(r => r.ref),total(g.res)].join('-')}`;
function readLink(){
  const now = location.hash.startsWith('#2-'), p = location.hash.slice(now?3:1).split('-'), genre = p[0], songs = p.slice(1,-1).map(r => Object.hasOwn(BYREF,r) ? BYREF[r] : null), beat = now ? +p.at(-1) : null;
  return Object.hasOwn(GENRES,genre) && songs.length===ROUNDS && songs.every(Boolean) && (!now || (Number.isInteger(beat) && beat>=0 && beat<=FULL)) ? {genre,songs,beat} : null;
}
function challenge({genre,songs,beat}){
  leave(); warm(); theme(genre); app.className = 'lobby'; app.innerHTML = `<div class="top"><button id="back" class="quiet">All genres</button></div>${hero(genre)}<h1>${beat==null ? 'Your turn' : `Beat ${beat}`}</h1><p class="lead">${beat==null ? 'A friend sent you a' : `A friend scored ${beat} in`} ${esc(GENRES[genre].name)}${beat==null ? ' set' : ''}. You get the same five songs.</p><div class="go"><button id="free" class="main">Take the challenge</button></div>${RULES}`;
  const clear = () => history.replaceState(null,'',location.pathname); $('back').onclick = () => { clear(); home(); }; $('free').onclick = () => { clear(); unlock(); start(genre,0,{songs,beat}); }; scrollTo(0,0);
}
const RULES = `<ol class="rules"><li><b>1</b><span><strong>Name the song.</strong> Up to 100 points. The less you hear, the more you get.</span></li><li><b>2</b><span><strong>Go niche.</strong> Up to 100 points. Name another song by that artist. The less popular, the more you get.</span></li></ol>
  <p class="small">Music from Deezer. <a href="about.html">About and privacy</a></p>`;
const rack = () => { const l = load('crate',[]).map((x,i) => ({...x,i})).sort((a,b) => b.l-a.l || a.i-b.i), counts = LEVELS.map((L,i) => [L.name,l.filter(x => x.l===i).length,i]).reverse().filter(c => c[1]); return l.length ? `<p class="lead"><b>${l.length}</b> ${l.length===1?'song':'songs'} collected</p><p class="tally">${counts.map(c => `<span class="r${c[2]}"><b>${c[1]}</b> ${c[0]}</span>`).join('')}</p><div class="rack">${l.slice(0,60).map(x => { const pic = /^https:\/\//.test(x.c) ? `<img src="${esc(x.c)}" alt="" loading="lazy">` : '', tag = x.id>0 ? 'a' : 'div'; return `<${tag}${x.id>0 ? ` href="https://www.deezer.com/track/${+x.id}" target="_blank" rel="noopener"` : ''} class="rec r${+x.l}"><i>${pic}</i><b>${esc(x.d)}</b><span>${esc(x.a)}</span></${tag}>`; }).join('')}</div>` : '<p class="lead">Every niche song you name gets collected here. The more niche, the rarer the record.</p>'; };
function stats(){
  leave(); theme(); mark('stats'); const st = load('stats',{}), by = st.g||{}, all = Object.values(by), n = all.reduce((s,x) => s+x.n,0);
  app.className = 'lobby stats'; app.innerHTML = `<div class="top"><button id="back" class="quiet">All genres</button></div><h1>Your crate</h1>${streakPanel(st,today())}${rack()}
  <p class="lead">${n ? `<b>${n}</b> daily ${n===1?'set':'sets'} played. Longest streak: ${st.max||st.streak||0}.` : 'Finish a daily set and your scores show up below.'}</p>${st.deep ? `<p class="lead">Deepest pick: "${esc(st.deep.d)}" by ${esc(st.deep.a)}, ${st.deep.p ? `their #${st.deep.p} most played song` : 'not even in their most played list'}.</p>` : ''}
  <ol>${Object.entries(GENRES).map(([k,x]) => `<li><i class="mini t${tier(k)}"><img src="${artwork(k)}" alt=""></i><div><b>${esc(x.name)}</b><span>${by[k] ? `${by[k].n} played, average ${Math.round(by[k].sum/by[k].n)}. ${upgrade(k)}` : 'Not played yet'}</span></div><b>${by[k] ? by[k].best : ''}</b></li>`).join('')}</ol><p class="small">Best score on the right. Stats are kept in this browser only.</p><button id="fx" class="second" aria-pressed="${Fx.on}">Sound effects ${Fx.on?'on':'off'}</button>`;
  $('fx').onclick = () => { const on = Fx.flip(); $('fx').textContent = `Sound effects ${on?'on':'off'}`; $('fx').setAttribute('aria-pressed',on); }; $('back').onclick = () => back(); scrollTo(0,0);
}
// Every niche pick goes in your crate once. Newest first.
function collect(r){ const l = load('crate',[]), k = flat(r.d)+'|'+flat(r.a); if (l.some(x => flat(x.d)+'|'+flat(x.a)===k)) return; l.unshift({d:r.d,a:r.a,c:r.c,l:r.l,id:r.id}); save('crate',l.slice(0,3000)); g.fresh = (g.fresh||0)+1; }
function record(r, L){ // after every pull, and once more when a daily set ends
  const st = load('stats',{}); if (r.l>=0 && !r.w && (!st.deep || L.pts>st.deep.pts || (L.pts===st.deep.pts && (r.p||999)>(st.deep.p||999)))) st.deep = {d:r.d,a:r.a,p:r.p,pts:L.pts};
  if (g.day && g.res.length===ROUNDS) { g.got = runOn(st,g.day); const t = total(g.res), x = (st.g = st.g||{})[g.genre] = st.g[g.genre]||{n:0,sum:0,best:0}; g.top = x.n>0 && t>x.best; const was = tierOf(x.sum); x.n++; x.sum += t; if (tierOf(x.sum)>was) g.up = tierOf(x.sum); x.best = Math.max(x.best,t); }
  save('stats',st);
}
const upgrade = k => { const next = TIERS[tier(k)+1]; return next ? `${next[1]} sleeve in ${next[0]-sum(k)} points` : 'Holographic sleeve'; };
function lobby(genre){
  leave(); warm(); theme(genre); mark('lobby',genre); const x = GENRES[genre], d = daily(genre), done = d && d.length>=ROUNDS;
  if (!done) { ahead = make(genre,today()); prepare(ahead,ahead.res.length)?.catch(() => {}); } // so the first clip is ready when they tap Play
  app.className = 'lobby'; app.innerHTML = `<div class="top"><button id="back" class="quiet">All genres</button></div>${hero(genre)}<h1>${esc(x.name)}</h1>${x.note ? `<p class="lead">${esc(x.note)}</p>` : ''}
  <div class="go"><button id="day" class="main">${done ? "See today's result" : d&&d.length ? "Finish today" : "Play today"}</button><button id="free" class="second">Practice</button></div>
  <p class="until">New songs in <b>${until()}</b></p>${RULES}`;
  $('back').onclick = () => back(true); $('free').onclick = () => { unlock(); start(genre,0); };
  $('day').onclick = () => { unlock(); if (done) { g = {genre,day:today(),res:d,seen:true}; results(); } else start(genre,today()); }; scrollTo(0,0);
}

// ---- A set
let ahead = null;
const make = (genre,day,duel) => { const {songs,spare,again} = pickSet(genre,day,duel&&duel.songs); return {again, genre, day, beat:duel&&duel.beat, songs, spare, res:day ? [...(daily(genre)||[])] : [], ready:[]}; };
// Where a daily song was left, so leaving and coming back can't win back a multiplier
const keep = x => { if (!g.day) return; const o = load('mid',{}), now = o.n===g.day ? o : {n:g.day}; now[g.genre] = {i:g.res.length,...x}; save('mid',now); };
const kept = () => { const o = g.day ? load('mid',{}) : {}, x = o.n===g.day && o[g.genre]; return x && x.i===g.res.length && MULT[x.s]!=null ? x : null; };
function start(genre, day, duel){
  leave(); theme(genre); mark('play',genre); g = day && ahead && ahead.genre===genre && ahead.day===day ? ahead : make(genre,day,duel); ahead = null; prepare(g,g.res.length)?.catch(() => {}); round();
}
// Fetch a round's song and its artist's list ahead of time. A song that can't be found is swapped for a spare.
function prepare(game, i){
  if (i>=ROUNDS) return; return game.ready[i] = game.ready[i] || (async () => {
    for (let s = game.songs[i], n = 0; s && n<6; n++, s = nextSpare(game)) { const song = await findSong(s); if (!song) continue; const list = await catalogue(song.artistId,song), wonder = WONDERS.has(s.artist); if (list.length<(wonder?3:8)) continue; if (wonder) { song.wonder = true; choices(s,song,list).then(p => { song.picks = p; }).catch(() => {}); } return {song,list}; }
    throw Error('No songs found');
  })().catch(e => { game.ready[i] = null; throw e; });
}
// Four titles for a one-hit wonder: one of theirs, three by other one-hit wonders in the genre. The same four for everyone.
async function choices(s, song, list){
  const seed = parseInt(s.ref,36), home = Object.values(GENRES).find(x => x.songs.includes(s)), ok = t => t.title.length<=38 && !SKIT.test(norm(t.title)) && !/remix|mix\b|live|edit|version|acoustic/i.test(t.full), other = t => ok(t) && titleGap(t.title,song.title,song.artist)>=9;
  const real = shuffled(list.filter(t => t.pos<=12 && other(t)),seed)[0]; if (!real) return null; const names = x => x.artist!==s.artist && WONDERS.has(x.artist), near = home ? home.songs.filter(names) : [], pool = shuffled(near,seed), more = shuffled(GENRES.mix.songs.filter(x => names(x) && !near.includes(x)),seed);
  const fakes = (await Promise.all([...pool,...more].filter((x,i,l) => l.findIndex(y => y.artist===x.artist)===i).slice(0,5).map(async x => { try { const f = await findSong(x); if (!f) return null; const top = (await deezer(`artist/${f.artistId}/top?limit=14`)).data||[]; return shuffled(top.map(t => ({title:nice(t.title),full:t.title})).filter(t => ok(t) && titleGap(t.title,f.title,f.artist)>=9 && !list.some(y => flat(core(y.full))===flat(core(t.full)))),seed)[0]; } catch(e) { return null; } }))).filter((t,i,l) => t && l.findIndex(y => y && flat(y.title)===flat(t.title))===i).slice(0,3);
  return fakes.length===3 ? shuffled([{title:real.title,real},...fakes],seed+1) : null;
}
const nextSpare = game => { const k = game.spare.findIndex(s => !game.songs.some(x => x.artist===s.artist)); return k<0 ? null : game.spare.splice(k,1)[0]; };
const bar = () => `<div class="top"><button id="back" class="quiet">Exit</button><span>${esc(GENRES[g.genre].name)} ${Math.min(g.res.length+1,ROUNDS)}/${ROUNDS}</span><b>${total(g.res)} pts</b></div>`;
async function round(){
  const me = ++run, game = g, i = g.res.length; if (i>=ROUNDS) return results(); clearInterval(ticker); hush(); heat(inRow());
  app.className = 'play'; app.innerHTML = `${bar()}<div class="stage"><button id="hold" class="off" aria-label="Play the music" hidden><i></i></button><div id="sleeve" class="sleeve"><div class="sway"><div class="tilt" id="tilt"><div class="box" id="box"><div class="cover"></div><div class="q"><span>?</span></div><s class="l"></s><s class="r"></s><s class="t"></s><s class="b"></s></div></div></div><div class="deck"><div class="disc"><div class="plate"><i></i></div><div class="sheen"></div></div><div class="arm"></div></div></div></div><div class="desk"><h2 id="ask">Loading the next song…</h2><p id="sub"></p><div id="clips" class="clips" hidden>${CLIPS.map((s,k) => `<i><b>×${MULT[k]}</b><em>${s} sec</em></i>`).join('')}</div><div id="clock" class="clock" hidden><div></div></div>
  <form id="f" autocomplete="off" hidden><input id="ans" type="text" enterkeyhint="go" autocapitalize="words" autocorrect="off" spellcheck="false" maxlength="90" aria-label="Your answer">${Speech ? '<button id="mic" type="button" aria-label="Say your answer" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5"/><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3"/></svg></button>' : ''}<button class="main">Go</button></form><p id="msg" role="status"></p><div id="acts" class="acts"></div></div>`;
  disc = null; $('hold').onclick = lift; $('hold').onpointerdown = $('hold').onmousedown = e => e.preventDefault(); // keeps the keyboard up while typing
  $('back').onclick = () => back(); scrollTo(0,0); let r;
  try { r = await prepare(game,i); } catch(e) { if (me!==run) return; $('ask').textContent = "Couldn't reach the music"; $('sub').textContent = 'Deezer, which plays the clips, didn\'t answer. Check your connection and try again.'; $('acts').innerHTML = '<button id="again" class="main">Try again</button>'; $('again').onclick = round; return; }
  if (me!==run) return; prepare(game,i+1)?.catch(() => {}); listen(me,r);
}
const kind = song => song.works ? 'piece' : 'song';
function shake(msg){ $('msg').textContent = msg; $('ans').value = ''; $('ans').focus({preventScroll:true}); $('f').classList.remove('shake'); void $('f').offsetWidth; $('f').classList.add('shake'); }
// Tap the mic, say it. best(guesses) picks which of the phone's guesses to use; then(text) runs once it's in the box.
function talk(me, best, then){
  const b = $('mic'); if (!b) return; b.onclick = () => {
    if (Mic.on) return Mic.stop(); hush(); const box = $('ans'), hint = box.placeholder, mine = () => me===run && box.isConnected; box.blur(); box.value = ''; box.placeholder = 'Listening…'; $('msg').textContent = ''; b.classList.add('on'); b.setAttribute('aria-pressed','true');
    Mic.start({hear:t => { if (mine()) box.value = t; }, say:l => { if (mine()) then(box.value = best(l)); }, fail:m => { if (mine()) $('msg').textContent = m; }, done:() => { b.classList.remove('on'); b.setAttribute('aria-pressed','false'); if (box.placeholder==='Listening…') box.placeholder = hint; }});
  };
}
// Spell check happens before an answer counts. Pause and it offers the right spelling; press Go and it fixes the box, then the next Go submits.
// spell(text) -> true when it changed the box, so there's something to look at first
function speller(pages, mend = fix){
  const box = $('ans'), msg = $('msg'); let timer, mine = '';
  const ask = (html,label,tap) => { msg.innerHTML = `${html} <button type="button" class="word">${esc(label)}</button>`; const b = msg.lastElementChild; b.onpointerdown = b.onmousedown = e => e.preventDefault(); b.onclick = () => { clearTimeout(timer); msg.textContent = ''; tap(); }; };
  box.oninput = () => { clearTimeout(timer); if (msg.querySelector('.word')) msg.textContent = ''; timer = setTimeout(() => { const v = box.value.trim(); if (!v || v===mine || Mic.on || !box.isConnected || !box.offsetParent) return; const f = mend(v,pages()); if (f) ask('Did you mean',f,() => { box.value = f; }); },450); };
  return v => { clearTimeout(timer); const f = v!==mine && mend(v,pages()); if (!f) return false; box.value = f; ask('Corrected. Tap Go to submit.','Undo',() => { box.value = mine = v; }); return true; };
}
function listen(me, {song,list}){
  const was = kept(); let step = was ? Math.min(was.s,CLIPS.length-1) : 0; save('heard',[song.ref,...load('heard',[]).filter(r => r!==song.ref)].slice(0,60)); const zones = [...$('clips').children], worth = () => { $('more').textContent = step<CLIPS.length-1 ? `Hear ${CLIPS[step+1]} seconds` : 'Give up'; zones.forEach((z,k) => { z.className = k<step ? 'gone' : k===step ? 'now' : ''; }); if (step===CLIPS.length-1) $('sub').textContent = `Hint: it's by ${song.artist}`; $('fill')?.remove(); zones[step].insertAdjacentHTML('beforeend','<u id="fill"></u>'); };
  $('ask').textContent = `What's this ${kind(song)}?`; if (g.again===song.ref) $('sub').textContent = 'Rematch. You missed this one before.'; $('hold').hidden = false; $('clips').hidden = $('f').hidden = false; $('ans').placeholder = song.works ? 'Piece name' : 'Song title';
  $('acts').innerHTML = '<button id="play" class="main">Play</button><button id="more" class="second"></button>'; worth();
  const clip = async () => { Fx.needle(); if (!await sound(song,CLIPS[step]) && me===run) $('msg').textContent = 'Tap "Play" to start the music.'; };
  const more = () => { if (step>=CLIPS.length-1) return named(me,{song,list},CLIPS.length); step++; keep({s:step}); worth(); clip(); };
  $('play').onclick = () => { $('msg').textContent = ''; audio.paused ? clip() : hush(); }; $('more').onclick = () => { $('msg').textContent = ''; more(); };
  // A wrong guess here costs a clip, so what the phone heard waits in the box for them to check
  const names = song.works ? pieceBook() : bank(), mend = song.works ? fixPiece : fix, spell = speller(() => names,mend);
  talk(me, l => { const t = l.find(t => isIt(t,song,list)) || l[0]; return mend(t,names) || t; }, () => { $('msg').textContent = 'Heard you right? Tap Go.'; });
  $('f').onsubmit = e => { e.preventDefault(); const v = $('ans').value.trim(); if (!v) return; Mic.stop();
    const who = near(flat(v),flat(song.artist))<9; if (!who && !(song.works && isPiece(v,song)) && spell(v)) return;
    if (isIt(v,song,list)) return named(me,{song,list},step); if (who) return shake(`${song.artist} is right. Which ${kind(song)}?`);
    if (song.works && isVague(parts(asked(v,song.artist)))) return shake('Which one? Add a number or a nickname.');
    const last = step>=CLIPS.length-1; if (last) return named(me,{song,list},CLIPS.length); more(); shake(`Not "${v}". Here's more of it.`); };
  // In a party the first half is on a clock too, so nobody is left waiting
  if (g.party) { const end = Date.now()+NAME*1000, hand = $('clock').firstElementChild; $('clock').hidden = false; clearInterval(ticker); ticker = setInterval(() => { const l = end-Date.now(), v = $('ans').value.trim(); hand.style.width = Math.max(0,l/NAME/10)+'%'; $('clock').classList.toggle('late',l<10000); if (l<=0 && !Mic.on) named(me,{song,list},v && isIt(v,song,list) ? step : CLIPS.length); },100); }
  if (was && was.named) return named(me,{song,list},was.s); clip();
}
// The sleeve turns round to show its cover; a later change of cover spins it a full turn
const cover = (url,alt) => { const s = $('sleeve'), c = s.querySelector('.cover'), put = () => { c.innerHTML = ''; if (/^https:\/\//.test(url)) { const im = new Image(); im.alt = alt; im.src = url; c.append(im); } };
  if (!s.classList.contains('open')) { put(); s.classList.add('open'); return; }
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return put(); $('box').animate([{transform:'rotateY(0deg)'},{transform:'rotateY(360deg)'}],{duration:850,easing:'cubic-bezier(.3,.6,.2,1)'}); setTimeout(put,190); };
addEventListener('pointermove',e => { const t = $('tilt'); if (t) t.style.transform = `rotateY(${(e.clientX/innerWidth-.5)*34}deg) rotateX(${(.5-e.clientY/innerHeight)*20}deg)`; },{passive:true});
function named(me, {song,list}, step){
  const at = g.res.length, m = MULT[step], pts = BASE*m, sum = total(g.res)+pts; sound(song); keep({s:step,named:1}); cover(song.cover,`${song.title} by ${song.artist}`); app.classList.add('dig'); clearInterval(ticker); $('clock').hidden = true; $('clock').classList.remove('late');
  save('lost',[...(m ? [] : [song.ref]),...load('lost',[]).filter(r => r!==song.ref)].slice(0,80));
  $('clips').remove(); $('f').hidden = true; $('msg').textContent = ''; $('ans').blur();
  $('ask').insertAdjacentHTML('beforebegin',`<div class="win"><b id="won">${m ? BASE : 0}</b><span>points</span>${m>1 ? `<strong id="times">×${m}</strong>` : ''}</div>`); $('ask').textContent = m ? g.again===song.ref ? 'Got it this time' : 'You got it' : 'Missed it'; $('sub').textContent = `"${song.title}" by ${song.artist}`; const hot = m ? inRow()+1 : 0; if (m) heat(hot); else { heat(0); flash('out'); Fx.miss(); } if (hot>1) $('sub').insertAdjacentHTML('afterend',`<p class="hot">${hot===ROUNDS ? 'All five' : `${hot} in a row`}</p>`);
  $('acts').innerHTML = '<button id="on" class="main">Go niche</button>'; $('on').onclick = () => { app.querySelector('.win').remove(); app.querySelector('.hot')?.remove(); reveal(me,{song,list},step); }; $('on').focus({preventScroll:true}); scrollTo(0,0); if (g.party) setTimeout(() => { if (me===run && $('on')) $('on').click(); },6000);
  const top = app.querySelector('.top b'); if (!m) return; const w = $('won'), slam = () => { if (me!==run) return; if (g.res.length===at) top.textContent = sum+' pts'; if (!w.isConnected) return; w.textContent = pts; w.parentNode.classList.add('pop'); Fx.slam(m); flash(m===4?'glow':''); if (m===4) burst(24); }; m>1 ? setTimeout(slam,650) : slam();
}
function reveal(me, {song,list}, step){
  $('f').hidden = false; $('clock').hidden = false; const picks = song.picks; $('clock').insertAdjacentHTML('beforebegin',song.wonder ? '' : meter()); $('ask').innerHTML = `Name another <mark>${esc(song.artist)}</mark> ${kind(song)}`; $('sub').textContent = song.wonder ? 'One-hit wonder. Type any other song of theirs for 100 points.' : 'The more niche, the more points.';
  $('msg').textContent = ''; $('ans').value = ''; $('ans').placeholder = song.works ? 'Piece name' : 'Song title'; $('ans').focus({preventScroll:true});
  $('acts').innerHTML = `<button id="pass" class="second">Pass</button>${picks ? '<button id="help" class="second">Show 4 options</button>' : ''}`; let left = DIG*1000, at = Date.now(), busy = false, over = false, bell = false; const hand = $('clock').firstElementChild;
  const end = hit => { if (over || me!==run) return; over = true; Mic.stop(); clearInterval(ticker); score({song,list},step,hit); };
  clearInterval(ticker); ticker = setInterval(() => { const n = Date.now(); if (!busy) left -= n-at; at = n; hand.style.width = Math.max(0,left/DIG/10)+'%'; $('clock').classList.toggle('late',left<8000); if (left<=0 && !busy && !Mic.on) { if (!bell && $('ans').value.trim()) { bell = true; $('f').requestSubmit(); } else end(null); } },100);
  const pages = song.works ? pieceBook(song,list) : book(list), mend = song.works ? fixPiece : fix, spell = speller(() => pages,mend);
  // A wrong try costs nothing here, so it goes straight in
  const fit = t => song.works ? isVague(parts(asked(t,song.artist))) ? 9 : pages.some(x => titleGap(t,x.from,song.artist)<9) || list.some(x => holds(x.p,asked(t,song.artist))) ? 0 : 8 : Math.min(9,...list.map(x => titleGap(t,x.full,song.artist)));
  talk(me, l => l.map((t,i) => ({t,i,d:fit(t)})).sort((a,b) => a.d-b.d || a.i-b.i).map(x => mend(x.t,pages) || x.t)[0], () => $('f').requestSubmit());
  $('pass').onclick = () => end(null);
  // A one-hit wonder is hard to answer cold, so help is there for whoever wants it
  if (picks) $('help').onclick = () => {
    Mic.stop(); $('help').remove(); $('ans').blur(); $('msg').textContent = ''; $('sub').textContent = 'One of these is real, for 60 points. Or type a niche one for 100.'; $('ans').placeholder = 'Or type one'; $('clock').insertAdjacentHTML('beforebegin',`<div id="picks" class="picks">${picks.map(x => `<button class="second">${esc(x.title)}</button>`).join('')}</div>`);
    [...$('picks').children].forEach((b,i) => b.onclick = () => { if (!busy) end(picks[i].real ? {...picks[i].real,lv:3} : null); });
  };
  $('f').onsubmit = async e => { e.preventDefault(); const v = $('ans').value.trim(); if (!v || busy || over) return; Mic.stop(); if (!bell && spell(v)) return; busy = true; $('msg').textContent = 'Checking…'; let r;
    try { r = await dig(song,list,v); } catch(e) { r = {down:true}; } if (me!==run || over) return; busy = false;
    if (r.hit) return end(song.wonder ? {...r.hit,lv:LEVELS.length-1} : r.hit); if (bell) { if (!r.down) return end(null); bell = false; left = 6000; } shake(r.vague ? 'Which one? Add a number or a nickname.' : r.skit ? "Intros, outros and skits don't count. Name a real song." : r.same ? "That's the one you just heard. Name a different one." : r.down ? "Couldn't check that one. Try again." : `Couldn't find "${v}" by ${song.artist}. Try another.`); };
}
function score({song,list}, step, hit){
  const n = list.length, lv = hit ? hit.lv ?? levelFor(hit.pos,n) : -1, wonder = song.wonder, answer = wonder && song.picks && song.picks.find(x => x.real).title, L = LEVELS[lv];
  const row = {ref:song.ref, id:hit&&hit.id||0, h:song.title,a:song.artist,c:hit&&hit.cover||song.cover,s:step,d:hit?hit.title:'',p:hit?hit.pos:0,l:lv}; if (wonder) row.w = 1; g.res.push(row);
  if (g.day) { const d = load('day',{}), now = d.n===g.day ? d : {n:g.day}; now[g.genre] = g.res; save('day',now); }
  record(row,L); if (hit) collect(row);
  if (hit) { sound(hit.preview ? hit : song); if (hit.cover) cover(hit.cover,`${hit.title} by ${song.artist}`); }
  const near = !wonder && hit && hit.pos && lv<LEVELS.length-1 ? [1,2,3].find(k => hit.pos+k<=n && levelFor(hit.pos+k,n)>lv) : 0, at = hit ? hit.pos || n+1 : 0, deeper = list.filter(t => t.pos>Math.max(at,n*.5) && t.preview), tip = deeper[Math.floor(deeper.length*.6)], sum = total(g.res);
  app.classList.add('dig'); app.querySelector('.desk').innerHTML = `<div class="win"><b id="won">0</b><span>points</span></div><h2 id="lv">${hit ? '&nbsp;' : 'No points this time'}</h2>${meter(hit&&(wonder ? 'One-hit wonder' : hit.pos?'#'+hit.pos:'Off the chart'))}
  <p>${wonder ? hit ? `"${esc(hit.title)}" is one of theirs. ${lv===5 ? `Hardly anyone can name a second ${esc(song.artist)} song.` : 'Nice pick.'}` : answer ? `The real one was "${esc(answer)}".` : `You needed another ${esc(song.artist)} song.` : hit ? hit.pos ? `"${esc(hit.title)}" is ${esc(song.artist)}'s #${hit.pos} most played ${kind(song)}.${near ? ` So close: ${near} ${near===1?'spot':'spots'} from ${LEVELS[levelFor(hit.pos+near,n)].pts} points.` : ''}` : `"${esc(hit.title)}" isn't even in ${esc(song.artist)}'s top ${n}.` : `You needed another ${esc(song.artist)} ${kind(song)}.`}${tip && !wonder && !near ? ` ${hit ? 'Even more niche' : 'You could have said'}: "${esc(tip.title)}".` : ''}</p><p class="goal">${goal(sum)}</p>
  <div class="acts"><button id="next" class="main">${g.party ? 'Leaderboard' : g.res.length<ROUNDS ? 'Next song' : 'See your score'}</button></div>`;
  $('next').onclick = g.party ? board : round; if (g.party) { const was = run; setTimeout(() => { if (was===run && scene==='score') board(); },8000); scored(); } $('next').focus({preventScroll:true}); scrollTo(0,0);
  const top = app.querySelector('.top b'); if (hit) land(me(),hit.pos,n,lv,() => { top.textContent = sum+' pts'; });
}
const me = () => run;
// ---- The popular to niche bar. Each zone shows the points it is worth.
const meter = tag => `<div class="meter"><div class="ends"><span>Popular</span><span>Niche</span></div><div class="bar" id="bar">${LEVELS.map((l,i) => `<i style="--k:${[12,28,45,64,82,100][i]}%">${l.pts}</i>`).join('')}${tag ? `<u id="pin"><em>${tag}</em></u>` : ''}</div></div>`;
// Slide the pin from popular to where the song sits, counting points up on the way
function land(turn, pos, n, lv, done){
  const from = lv ? LEVELS[lv-1].to : 0, to = lv<LEVELS.length-1 ? LEVELS[lv].to : 110, d = Math.min(to,depth(pos,n)), end = (lv+Math.min(.88,Math.max(.12,(d-from)/(to-from))))/LEVELS.length;
  const pin = $('pin'), zones = [...$('bar').querySelectorAll('i')], calm = matchMedia('(prefers-reduced-motion:reduce)').matches, ms = calm ? 0 : 700+lv*260, t0 = performance.now(); let was = -1;
  const step = now => { if (turn!==run || !pin.isConnected) return; const p = ms ? Math.min(1,Math.max(0,now-t0)/ms) : 1, x = end*(1-(1-p)**3), z = Math.min(lv,Math.floor(x*LEVELS.length));
    pin.style.left = x*100+'%'; pin.style.setProperty('--x',x*100); if (z!==was) { was = z; zones.forEach((el,i) => el.classList.toggle('hit',i===z)); $('won').textContent = LEVELS[z].pts; $('lv').textContent = LEVELS[z].name; Fx.tick(z); }
    if (p<1) return requestAnimationFrame(step); app.querySelector('.win').classList.add('pop'); pin.classList.add('set'); done(); Fx.land(lv); if (lv===5) { $('lv').textContent = "That's a banger!"; $('lv').classList.add('banger'); flash('glow'); if (!calm) { boom('100'); burst(50); } } };
  step(t0); requestAnimationFrame(step);
}
// The big one: 100 fills the whole room for a moment
function boom(text){ const s = document.createElement('div'); s.className = 'boom'; s.setAttribute('aria-hidden','true'); s.innerHTML = `<b>${text}</b>`; document.body.append(s); setTimeout(() => s.remove(),1500); }
function burst(count){
  const box = $('won').getBoundingClientRect(), colors = Object.values(GENRES).map(x => x.color);
  for (let i=0;i<count;i++) { const s = document.createElement('i'); s.className = 'bit'; s.style.cssText = `left:${box.left+box.width/2}px;top:${box.top+box.height/2}px;background:${i%3 ? colors[i%6] : '#fff8ec'}`; document.body.append(s);
    const a = Math.random()*6.283, r = 90+Math.random()*190; s.animate([{transform:'translate(0,0)'},{transform:`translate(${Math.cos(a)*r}px,${Math.sin(a)*r-60}px) rotate(${r*2}deg)`,opacity:1,offset:.6},{transform:`translate(${Math.cos(a)*r*1.1}px,${Math.sin(a)*r+160}px) rotate(${r*4}deg)`,opacity:0}],{duration:1100+Math.random()*500,easing:'cubic-bezier(.15,.7,.4,1)'}).onfinish = () => s.remove(); }
}
// ---- Ranks for a set of five
const RANKS = [[0,'Casual listener'],[200,'Fan'],[400,'Collector'],[600,'Selector'],[750,'Crate digger'],[900,'Banger']];
const rankOf = t => RANKS.findLastIndex ? RANKS.findLastIndex(r => t>=r[0]) : RANKS.filter(r => t>=r[0]).length-1;
function goal(t){ const left = ROUNDS-g.res.length, next = RANKS[rankOf(t)+1]; if (g.beat!=null && t<=g.beat && left) return `${g.beat-t+1} more to beat your friend.`; return next && left ? `<b>${next[0]-t} more</b> to reach ${next[1]}.` : `You're a <b>${RANKS[rankOf(t)][1]}</b>.`; }

// ---- Results
const ladder = t => { const k = rankOf(t), next = RANKS[k+1]; return `<div class="ladder"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="82" pathLength="100"/><circle class="arc" cx="100" cy="100" r="82" pathLength="100" style="--v:${t/FULL*100}"/>${RANKS.slice(1).map(r => { const a = r[0]/FULL*6.2832, x = Math.cos(a), y = Math.sin(a); return `<path d="M${100+x*76} ${100+y*76}L${100+x*88} ${100+y*88}"/>`; }).join('')}</svg><div><h1 id="won" aria-label="${t} points">${t}</h1><p>of ${FULL}</p></div></div>${g.top ? '<h2 class="banger">New best!</h2>' : ''}${g.up ? `<div class="up"><i class="mini t${g.up}"><img src="${artwork(g.genre)}" alt=""></i><p><b>${TIERS[g.up][1]} sleeve</b><br>You upgraded ${esc(GENRES[g.genre].name)}.</p></div>` : ''}<h2>${RANKS[k][1]}</h2><p class="small">${next ? `${next[0]-t} more points for ${next[1]}.` : 'The highest rank there is.'}</p>`; };
const share = () => `Banger: ${GENRES[g.genre].name} ${g.day ? '#'+g.day : g.beat!=null ? 'challenge' : 'practice'}\n🎧 ${g.res.map(r => ['4️⃣','3️⃣','2️⃣','1️⃣','❌'][r.s]).join('')}\n💿 ${g.res.map(r => r.l<0 ? '❌' : LEVELS[r.l].e).join('')}\n${total(g.res)} of ${FULL}, ${RANKS[rankOf(total(g.res))][1]}${location.protocol==='https:' ? '\n'+location.origin+location.pathname : ''}`;
const until = () => { const n = new Date(), s = Math.max(0,new Date(n.getFullYear(),n.getMonth(),n.getDate()+1)-n)/6e4, h = Math.floor(s/60), min = Math.floor(s%60); return h ? `${h} hr ${min} min` : min ? `${min} min` : "under a minute"; };
// What to play next: today's sets that aren't finished yet
const upNext = (genre,fresh) => { const k = Object.keys(GENRES), i = k.indexOf(genre), l = [...(fresh?[genre]:[]),...k.slice(i+1),...k.slice(0,i)].filter(x => (daily(x)||[]).length<ROUNDS).slice(0,2);
  return `<section class="next">${l.length ? `<h2>${fresh ? 'New songs are out' : 'Up next'}</h2><div>${l.map(x => `<button class="band" data-g="${x}"><i><img src="${artwork(x)}" alt=""></i><b>${esc(GENRES[x].name)}</b></button>`).join('')}</div>` : '<h2>You finished every genre</h2>'}${fresh ? '' : sweep()}<p class="until">New songs in <b>${until()}</b></p></section>`; };
const pickNext = () => app.querySelectorAll('.next .band').forEach(b => b.onclick = () => { unlock(); start(b.dataset.g,today()); });
function count(el, to){ if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; const me = run, t0 = performance.now(), f = now => { if (me!==run) return; const p = Math.min(1,Math.max(0,now-t0)/1000); el.textContent = Math.round(to*(1-(1-p)**3)); if (p<1) requestAnimationFrame(f); }; el.textContent = 0; requestAnimationFrame(f); }
function results(){
  mark('play',g.genre); vinyl(load('stats',{})); heat(inRow()); run++; hush(); clearInterval(ticker); const t = total(g.res), best = [...g.res].filter(r => r.l>=0 && !r.w).sort((a,b) => b.l-a.l || b.p-a.p)[0], genre = g.genre, can = g.res.every(r => r.ref);
  app.className = 'results'; app.innerHTML = `<div class="top"><button id="back" class="quiet">All genres</button><span>${esc(GENRES[genre].name)} ${g.day ? '#'+g.day : g.beat!=null ? 'challenge' : 'practice'}</span></div>${ladder(t)}<p class="lead">${g.beat==null ? '' : t>g.beat ? `You win. Your friend scored ${g.beat}.` : t===g.beat ? `A tie, ${t} each.` : `Your friend wins with ${g.beat}.`}${best ? ` Deepest pick: "${esc(best.d)}" by ${esc(best.a)}.` : ''}${g.fresh ? ` ${g.fresh} new in your crate.` : ''}</p>
  <div class="go">${g.beat!=null ? '<button id="reply" class="main">Send your score back</button>' : ''}${can ? `<button id="duel" class="${g.beat!=null?'second':'main'}">${g.beat!=null ? 'Challenge someone else' : 'Challenge a friend'}</button>` : ''}<button id="pic" class="${can?'second':'main'}">Share picture</button><button id="free" class="second">Practice</button></div>${g.day ? streakPanel(load('stats',{}),today(),g.got)+upNext(genre,g.day<today()) : ''}
  <ol>${g.res.map(r => `<li>${/^https:\/\//.test(r.c)?`<img src="${esc(r.c)}" alt="" loading="lazy">`:''}<div><b>${r.d ? r.id>0 ? `<a href="https://www.deezer.com/track/${+r.id}" target="_blank" rel="noopener">${esc(r.d)}</a>` : esc(r.d) : 'No answer'}</b><span>${esc(r.a)}. ${r.s<CLIPS.length ? 'Named' : 'Missed'} "${esc(r.h)}"<br>Guess ${guessPts(r)}, niche ${nichePts(r)}</span></div><b>${guessPts(r)+nichePts(r)}</b></li>`).join('')}</ol>${genre==='house' || genre==='mix' ? '<p class="small">Know your house music? <a href="https://dj7969.github.io/afters/">Play Afters</a>, our house trivia game.</p>' : ''}`;
  count($('won'),t); if (!g.seen) { g.seen = true; if (g.top || rankOf(t)===RANKS.length-1) burst(60); }
  pickNext(); $('back').onclick = () => back(true); $('free').onclick = () => { unlock(); start(genre,0); };
  if (can) $('duel').onclick = async () => { const text = `I scored ${t} in ${GENRES[genre].name} on Banger. Same five songs, your turn.`; if (navigator.share) { try { await navigator.share({text,url:link()}); return; } catch(e) { if (e.name==='AbortError') return; } } copy($('duel'),text+'\n'+link(),'Link copied'); };
  if ($('reply')) $('reply').onclick = async () => { const n = GENRES[genre].name, url = location.origin+location.pathname, text = t>g.beat ? `I beat your ${g.beat} in ${n} on Banger with ${t}. Send me another one.` : t===g.beat ? `We tied on ${t} in ${n} on Banger. Send me another one.` : `You got me in ${n} on Banger, ${g.beat} to ${t}. Rematch?`; if (navigator.share) { try { await navigator.share({text,url}); return; } catch(e) { if (e.name==='AbortError') return; } } copy($('reply'),text+'\n'+url,'Copied'); };
  scrollTo(0,0);
  // Drawn ahead of time, because phones only open the share sheet straight from a tap
  const me = run, words = share(); const drawn = poster({art:artwork(genre),name:GENRES[genre].name,color:GENRES[genre].color,tag:g.day ? 'Daily set #'+g.day : g.beat!=null ? 'Challenge' : 'Practice',score:t,full:FULL,rank:RANKS[rankOf(t)][1],rounds:g.res.map(r => ({pts:guessPts(r)+nichePts(r),by:r.s<CLIPS.length ? `${CLIPS[r.s]} sec` : 'missed'}))}).then(b => b && new File([b],'banger.png',{type:'image/png'})).catch(() => null);
  $('pic').onclick = async () => { const file = await drawn; if (me!==run) return; if (!file) { $('pic').textContent = 'Picture not available'; return; }
    if (navigator.canShare && navigator.canShare({files:[file]})) { try { await navigator.share({files:[file],text:words}); return; } catch(e) { if (e.name==='NotAllowedError') $('pic').textContent = 'Picture ready, tap again'; if (e.name==='NotAllowedError' || e.name==='AbortError') return; } }
    const a = document.createElement('a'), u = URL.createObjectURL(file); a.href = u; a.download = 'banger.png'; a.click(); setTimeout(() => URL.revokeObjectURL(u),9000); $('pic').textContent = 'Picture saved'; };
}
// ---- Party. A room of friends on the same five songs, with the leaderboard between rounds. party.js carries the notes; this draws them.
let scene = '', due = 0, order = '';
const P = Party.S, put = (el,html) => { if (el && el.dataset.h!==html) { el.dataset.h = html; el.innerHTML = html; } }, nameOf = id => (Party.everyone().find(p => p.id===id)||{}).name || 'the host';
const topBar = right => `<div class="top"><button id="back" class="quiet">Leave</button><span id="net">${right}</span></div>`;
const exit = () => { $('back').onclick = () => { if (!P.room || P.room.phase!=='play' || confirm('Leave the party? Your score in this game will be lost.')) back(); }; };
function party(code = ''){
  leave(); warm(); theme(front); mark('party'); scene = 'door'; app.className = 'lobby party'; app.innerHTML = `<div class="top"><button id="back" class="quiet">All genres</button></div><h1>${code ? `Join room ${code}` : 'Party'}</h1><p class="lead">Everyone plays the same five songs at the same time. The leaderboard comes up after every round.</p>
  <form id="door"><label for="who">Your name</label><input id="who" class="field" maxlength="14" autocomplete="nickname" autocapitalize="words" placeholder="Name" value="${esc(load('name',''))}">${code ? '<div class="go"><button class="main">Join</button></div>' : '<div class="go"><button id="new" type="button" class="main">Create a room</button></div><label for="code">Or join a friend\'s room</label><div class="pair"><input id="code" class="field" maxlength="4" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="Code"><button class="second">Join</button></div>'}</form><p id="msg" role="status"></p><p class="small">Party mode is a test, so it might be a bit rough. <a href="about.html">How your data is used</a></p>`;
  const go = (c,made) => { const n = Party.clean($('who').value); if (!n) { $('msg').textContent = 'Add your name first.'; return $('who').focus(); } if (c.length<4) { $('msg').textContent = 'The code is four letters.'; return $('code').focus(); } save('name',n); unlock(); enter(c,made); };
  $('back').onclick = () => back(); $('door').onsubmit = e => { e.preventDefault(); go(code || Party.tidy($('code').value),false); }; if (!code) { $('new').onclick = () => go(Party.code(),true); $('code').oninput = () => { $('code').value = Party.tidy($('code').value); }; } scrollTo(0,0);
}
function enter(code, made, was){ leave(); warm(); mark('party'); scene = ''; order = ''; due = 0; Party.watch(sync); Party.open(code,was ? was.name : load('name',''),made && front,was); sync(); }
// Called whenever anything in the room changes, and once a second
function sync(){
  if (!P.on) return; const r = P.room; if (!r) return seek(); if (r.phase==='lobby') return hall();
  if (P.game!==r.game) { const late = P.fresh || r.round>0; P.game = r.game; P.r = []; P.rows = []; g = null; scene = ''; if (late) miss(r.round+1); return Party.tell(); } // joined halfway: in from the next round
  if (P.rows.length<r.round) { miss(r.round); return Party.tell(); }
  if (r.phase==='play' && P.rows.length===r.round) { if (scene!=='play'+r.round) begin(r); return; }
  if (r.full && Party.host && r.phase==='play') { if (r.round===ROUNDS-1) return onward(); if (due && Date.now()>=due) return onward(); }
  if (r.full && !due) due = Date.now()+14000; if (scene!=='score') board();
}
const miss = n => { while (P.rows.length<n) { const s = BYREF[P.room.refs[P.rows.length]]; P.rows.push({ref:s.ref,id:0,h:s.title,a:s.artist,c:'',s:CLIPS.length,d:'',p:0,l:-1}); } P.r = P.rows.map(x => [guessPts(x),nichePts(x),x.d]); };
const onward = () => { const r = P.room; due = 0; r.round<ROUNDS-1 ? Party.move({round:r.round+1,full:0}) : Party.move({phase:'end',full:0}); };
function scored(){ scene = 'score'; P.r = g.res.map(x => [guessPts(x),nichePts(x),x.d]); Party.tell(); }
function begin(r){
  due = 0; const songs = r.refs.map(x => BYREF[x]); if (!g || g.party!==r.game) g = {party:r.game,genre:r.genre,day:0,songs:songs.slice(0,ROUNDS),spare:songs.slice(ROUNDS),res:P.rows,ready:[]};
  scene = 'play'+r.round; theme(r.genre); if (r.round) return round(); // straight on, unless it's the first
  const me = ++run; hush(); clearInterval(ticker); prepare(g,0)?.catch(() => {}); app.className = 'lobby party count'; app.innerHTML = `${topBar(esc(GENRES[r.genre].name))}<div class="three"><p class="lead">Get ready</p><b id="three">3</b></div>`; exit(); scrollTo(0,0);
  [2,1,0].forEach((n,i) => setTimeout(() => { if (me!==run) return; if (!n) return round(); $('three').textContent = n; Fx.tick(3-n); },900*(i+1)));
}
// Looking for a friend's room
function seek(){
  if (scene!=='find') { halt(); scene = 'find'; P.upAt = 0; app.className = 'lobby party'; app.innerHTML = `${topBar('')}<h1>Room ${P.code}</h1><p id="msg" class="lead" role="status"></p><div class="go" id="again" hidden><button class="main">Try another code</button></div>`; exit(); $('again').firstElementChild.onclick = () => party(); scrollTo(0,0); }
  if (Party.up && !P.upAt) P.upAt = Date.now(); const none = P.upAt && Date.now()-P.upAt>8000, stuck = !Party.up && Date.now()-P.since>12000; $('msg').textContent = P.trouble==='full' ? 'This room is full.' : none ? `Nobody is in room ${P.code}. Check the code with your friend.` : stuck ? "Can't connect. Check your internet, or switch between wifi and mobile data." : 'Looking for your friends…'; $('again').hidden = !(none || stuck || P.trouble);
}
function hall(){
  const r = P.room, l = Party.here(), url = `${location.origin}${location.pathname}#party-${P.code}`;
  if (scene!=='room') {
    halt(); scene = 'room'; order = ''; app.className = 'lobby party'; app.innerHTML = `${topBar('')}<p class="lead">Room code</p><h1 class="code">${P.code}</h1><div class="go"><button id="invite" class="second">Invite friends</button></div><h2 id="many"></h2><ul id="who" class="who"></ul><div id="genres" class="chips"></div><div class="go"><button id="begin" class="main"></button></div>`; exit(); scrollTo(0,0);
    $('invite').onclick = async () => { const text = `Join my Banger party. Room code ${P.code}`; if (navigator.share) { try { await navigator.share({text,url}); return; } catch(e) { if (e.name==='AbortError') return; } } copy($('invite'),text+'\n'+url,'Link copied'); };
    $('genres').onclick = e => { const b = e.target.closest('[data-g]'); if (b && Party.host) Party.move({genre:b.dataset.g}); };
    $('begin').onclick = () => { const now = P.room; if (!Party.host || Party.here().length<2) return; unlock(); const {songs,spare} = pickSet(now.genre,0); Party.move({phase:'play',game:now.game+1,round:0,full:0,refs:[...songs,...spare.slice(0,6)].map(s => s.ref)}); };
  }
  theme(r.genre); $('net').textContent = Party.up ? '' : 'Connecting…'; $('many').textContent = l.length===1 ? 'Just you so far' : `${l.length} players`;
  put($('who'),l.map(p => `<li>${esc(p.name)}${p.me ? ' <span>you</span>' : ''}${p.id===r.host ? ' <span>host</span>' : ''}</li>`).join(''));
  put($('genres'),Party.host ? Object.entries(GENRES).map(([k,x]) => `<button data-g="${k}" aria-pressed="${k===r.genre}" style="--b:${x.color}">${esc(x.name)}</button>`).join('') : `<p class="lead">${esc(nameOf(r.host))} picked <b>${esc(GENRES[r.genre].name)}</b></p>`);
  const b = $('begin'); b.disabled = !Party.host || l.length<2; b.textContent = l.length<2 ? 'Waiting for a friend' : Party.host ? 'Start' : `Waiting for ${nameOf(r.host)} to start`;
}
const place = n => n+(['th','st','nd','rd'][n%100>10&&n%100<14 ? 0 : n%10]||'th');
function board(){
  const r = P.room, fin = r.phase==='end', at = r.round, id = 'board'+r.game+(fin ? 'end' : at); if (!P.on) return;
  const sumTo = (p,n) => p.game===r.game ? p.r.slice(0,n).reduce((t,x) => t+x[0]+x[1],0) : 0, all = Party.everyone().filter(p => p.game===r.game || Party.active(p));
  if (scene!==id) {
    const old = scene; scene = id; run++; Mic.stop(); clearInterval(ticker); app.className = 'lobby party'; app.innerHTML = `${topBar(`${esc(GENRES[r.genre].name)} ${fin ? 'final' : `${at+1}/${ROUNDS}`}`)}<h1 id="won"></h1><p id="sub" class="lead"></p><ol id="board" class="board"></ol><p id="msg" role="status"></p><div class="acts" id="acts"></div>`; exit(); scrollTo(0,0); order = '';
    if (!fin && at && !calm()) { const me = run; draw(all,p => sumTo(p,at),at); setTimeout(() => { if (me===run) sync(); },900); P.hold = Date.now()+850; } else P.hold = 0; // last round's order first, then everyone moves
    if (fin) { const top = Math.max(...all.map(p => sumTo(p,ROUNDS))); if (sumTo(all.find(p => p.me),ROUNDS)===top && top) { Fx.land(5); setTimeout(() => $('won') && burst(60),200); } }
  }
  if (Date.now()<P.hold) return;
  const n = at+1, l = draw(all,p => sumTo(p,n),n), mine = l.find(p => p.me), t = sumTo(mine,n), first = l[0], best = sumTo(first,n), ties = l.filter(p => sumTo(p,n)===best);
  $('won').textContent = fin ? ties.length>1 ? "It's a tie" : first.me ? 'You win!' : `${first.name} wins` : `Round ${n}`; const rank = 1+l.filter(p => sumTo(p,n)>t).length;
  $('sub').textContent = fin ? `${best} of ${FULL}${first.me || ties.length>1 ? '' : `. You came ${place(rank)} with ${t}`}.` : rank>1 ? `You're ${place(rank)}, ${best-t} behind ${first.name}.` : ties.length>1 ? `You're tied for first on ${t}.` : l.length>1 ? `You're first, ${t-sumTo(l[1],n)} ahead.` : '';
  const slow = Party.here().filter(p => !(p.game===r.game && p.r.length>at)); if (!fin && slow.length && rank===1) $('sub').textContent = "You're first so far."; const left = Math.max(0,Math.ceil((due-Date.now())/1000));
  $('msg').textContent = !Party.up ? 'Reconnecting…' : fin ? Party.host ? '' : `Waiting for ${nameOf(r.host)} to go again.` : slow.length ? `Waiting for ${slow.map(p => p.name).join(', ')}` : r.full && due ? `Next round in ${left}` : 'Next round soon';
  put($('acts'),!Party.host ? '' : fin ? '<button class="main">Play again</button>' : slow.length ? '<button class="second">Go on without them</button>' : '<button class="main">Next round</button>'); const b = $('acts').firstElementChild; if (b) b.onclick = () => fin ? Party.move({phase:'lobby',full:0}) : onward();
}
// The rows slide to their new places when the order changes
function draw(all, points, n){
  const l = [...all].sort((a,b) => points(b)-points(a) || (a.id<b.id ? -1 : 1)), box = $('board'), was = new Map([...box.children].map(e => [e.dataset.id,e.getBoundingClientRect().top]));
  l.forEach((p,i) => {
    let e = [...box.children].find(x => x.dataset.id===p.id); if (!e) { e = document.createElement('li'); e.dataset.id = p.id; } if (box.children[i]!==e) box.insertBefore(e,box.children[i]||null); const x = p.game===P.room.game && p.r[n-1], up = Party.active(p), now = P.room.round+1===n;
    e.className = (p.me ? 'me' : '')+(up ? '' : ' off'); put(e,`<b>${1+l.filter(q => points(q)>points(p)).length}</b><div><b>${esc(p.name)}${p.me ? ' <small>you</small>' : ''}</b><span>${!up ? 'Lost connection' : !now ? '' : !x ? 'Still playing' : `<i>+${x[0]+x[1]}</i> ${x[2] ? `"${esc(x[2])}"` : 'No niche answer'}`}</span></div><b>${points(p)}</b>`);
  });
  [...box.children].forEach(e => { if (!l.some(p => p.id===e.dataset.id)) return e.remove(); const a = was.get(e.dataset.id), d = a==null ? 0 : a-e.getBoundingClientRect().top; if (Math.abs(d)>2 && !calm()) e.animate([{transform:`translateY(${d}px)`},{}],{duration:520,easing:'cubic-bezier(.2,.9,.3,1)'}); }); return l;
}
async function copy(btn, s, done){ try { await navigator.clipboard.writeText(s); btn.textContent = done; } catch(e) { const a = document.createElement('textarea'); a.value = s; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); btn.textContent = ok ? done : "Couldn't copy"; } }
{ const st = load('stats',{}); if (st.v!==2) { delete st.g; st.v = 2; save('stats',st); } }
// Day 1 was dealt again: a game already played that day is taken back out, once, so it can be replayed with the new songs. The crate stays.
{ const d = load('day',{}), st = load('stats',{}); if (!load('redo',0) && d.n===1) {
  for (const k in GENRES) { const x = st.g && st.g[k]; if (!x || !d[k] || d[k].length<ROUNDS) continue; x.n--; x.sum -= total(d[k]); if (x.n<1) delete st.g[k]; }
  if (st.last===1) { delete st.last; st.streak = 0; st.max = 0; } save('stats',st); save('day',{}); save('mid',{}); } save('redo',1); }
let shown = today(); addEventListener('popstate',show);
// Keeps the countdown moving and brings out the new songs the moment it's midnight where the player is. A song in progress is left alone.
function tick(){
  if (document.hidden) return; const u = app.querySelector('.until b'); if (u) { const t = until(); if (u.textContent!==t) u.textContent = t; }
  if (shown===today()) return; shown = today(); if (/home|lobby/.test(app.className) && !/party/.test(app.className)) return show();
  const n = app.querySelector('.next'); if (n && g) { n.outerHTML = upNext(g.genre,true); pickNext(); }
}
setInterval(tick,1000); document.addEventListener('visibilitychange',tick);
if (!readLink() && (history.state||{}).v==='play') history.back(); // a refresh mid-song returns to the genre page
show();
}
