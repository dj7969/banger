{
const $ = id => document.getElementById(id), app = $('app'), esc = s => String(s).replace(/[&<>"]/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const load = (k,d) => { try { return JSON.parse(localStorage.getItem('bg.'+k)) || d; } catch(e) { return d; } }, save = (k,v) => { try { localStorage.setItem('bg.'+k,JSON.stringify(v)); } catch(e) {} };
const CLIPS = [2,5,10,20], MULT = [4,3,2,1,0], BASE = 25, ROUNDS = 5, DIG = 30;
const EPOCH = Date.UTC(2026,11,28), today = () => { const d = new Date(); return Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-EPOCH)/864e5)+1; };

// ---- Picking songs. Everyone gets the same five each day; practice is random.
function shuffled(list, seed){
  let a = seed>>>0; const r = seed==null ? Math.random : () => { a = a+0x6D2B79F5|0; let t = Math.imul(a^a>>>15,1|a); t = t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
  const l = [...list]; for (let i=l.length-1;i>0;i--) { const j = Math.floor(r()*(i+1)); [l[i],l[j]] = [l[j],l[i]]; }
  for (let i=0;i<l.length;i++) { const set = l.slice(i-i%ROUNDS,i).map(s => s.artist); if (set.includes(l[i].artist)) { const j = l.findIndex((s,k) => k>i && !set.includes(s.artist)); if (j>0) [l[i],l[j]] = [l[j],l[i]]; } }
  return l;
}
// No artist twice in one day's five: trade a repeat for a song from another day, if that suits both days
function apart(l){
  const day = i => l.slice(i-i%ROUNDS,i-i%ROUNDS+ROUNDS), fits = (i,s,out) => !day(i).some(x => x!==out && x.artist===s.artist);
  for (let i=0;i<l.length;i++) if (!fits(i,l[i],l[i])) for (let k=1;k<l.length;k++) { const j = (i+k)%l.length; if (Math.floor(i/ROUNDS)!==Math.floor(j/ROUNDS) && fits(i,l[j],l[i]) && fits(j,l[i],l[j])) { [l[i],l[j]] = [l[j],l[i]]; break; } }
  return l;
}
function pickSet(genre, day, fixed){
  if (fixed) return {songs:fixed, spare:shuffled(GENRES[genre].songs)};
  const all = GENRES[genre].songs, per = Math.floor(all.length/ROUNDS); if (!day) { const l = shuffled(all); return {songs:l.slice(0,ROUNDS), spare:l.slice(ROUNDS)}; }
  const d = Math.max(0,day-1), l = apart(shuffled(all, Math.floor(d/per)*7919+[...genre].reduce((n,c) => n*31+c.charCodeAt(0),7))), at = d%per*ROUNDS;
  return {songs:l.slice(at,at+ROUNDS), spare:[...l.slice(at+ROUNDS),...l.slice(0,at)]};
}

// ---- Sound. One player for everything, unlocked by the first tap because phones insist on it.
const audio = new Audio(); audio.preload = 'auto'; let stopAt = 0, spin;
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
function unlock(){ if (!audio.src) { audio.src = SILENT; audio.play().catch(() => {}); } }
function hush(){ audio.pause(); stopAt = 0; paint(); }
async function play(url, secs){ if (!url) return false; if (audio.src!==url) audio.src = url; stopAt = secs||0; try { audio.currentTime = 0; await audio.play(); return true; } catch(e) { return e.name==='AbortError'; } finally { paint(); } }
function paint(){
  cancelAnimationFrame(spin); const on = !audio.paused, s = $('sleeve'), now = audio.currentTime;
  if (on && stopAt && now>=stopAt) { audio.pause(); audio.currentTime = 0; stopAt = 0; return paint(); }
  if (s) s.classList.toggle('on',on); if ($('fill')) $('fill').style.width = (on&&stopAt ? now/stopAt*100 : 0)+'%';
  if ($('play')) { $('play').textContent = on ? 'Stop' : 'Play'; }
  if (on) spin = requestAnimationFrame(paint);
}
audio.addEventListener('ended',paint); audio.addEventListener('pause',paint);

// ---- Home
let g = null, run = 0, ticker;
const leave = () => { run++; g = null; hush(); clearInterval(ticker); };
const theme = genre => { document.documentElement.style.setProperty('--c',genre ? GENRES[genre].color : '#f4efe4'); document.querySelector('meta[name=theme-color]').content = genre ? GENRES[genre].color : '#f4efe4'; };
// A song has two separate halves of 100: naming it (25 times the clip's multiplier), then how niche the second answer is
const guessPts = r => BASE*MULT[r.s], nichePts = r => r.l>=0 ? LEVELS[r.l].pts : 0, FULL = ROUNDS*200;
const total = res => res.reduce((n,r) => n+guessPts(r)+nichePts(r),0), daily = genre => { const d = load('day',{}); return d.n===today() ? d[genre] : null; };
const streak = st => st.last>=today()-1 ? st.streak : 0;
function home(){
  leave(); theme(); const live = streak(load('stats',{}));
  app.className = 'home'; app.innerHTML = `<header><h1>Banger</h1><p>Hear it. Name it. Go niche.</p><p class="links">${live>1?`<span>${live} day streak</span>`:''}<button id="stats" class="quiet">Your stats</button><a class="quiet" href="about.html">About</a></p></header>
  <nav aria-label="Pick a genre">${Object.entries(GENRES).map(([k,x],i) => { const d = daily(k); return `<button class="band" data-g="${k}" style="--b:${x.color};--i:${i}"><b>${esc(x.name)}</b><span class="done">${d ? d.length>=ROUNDS ? `${total(d)} today` : `${d.length} of ${ROUNDS} played` : ''}</span></button>`; }).join('')}</nav>`;
  $('stats').onclick = stats; app.querySelectorAll('.band').forEach(b => b.onclick = () => lobby(b.dataset.g)); scrollTo(0,0);
}
// ---- Challenges. The link carries the genre, the five songs and the score to beat: #2-rock-3a-31-3k-3p-37-560
const link = () => `${location.origin}${location.pathname}#2-${[g.genre,...g.res.map(r => r.ref),total(g.res)].join('-')}`;
function readLink(){
  const now = location.hash.startsWith('#2-'), p = location.hash.slice(now?3:1).split('-'), genre = p[0], songs = p.slice(1,-1).map(r => Object.hasOwn(BYREF,r) ? BYREF[r] : null), beat = now ? +p.at(-1) : null;
  return Object.hasOwn(GENRES,genre) && songs.length===ROUNDS && songs.every(Boolean) && (!now || (Number.isInteger(beat) && beat>=0 && beat<=FULL)) ? {genre,songs,beat} : null;
}
function challenge({genre,songs,beat}){
  leave(); warm(); theme(genre); app.className = 'lobby'; app.innerHTML = `<div class="top"><button id="back" class="quiet">All genres</button></div><h1>${beat==null ? 'Your turn' : `Beat ${beat}`}</h1><p class="lead">${beat==null ? 'A friend sent you a' : `A friend scored ${beat} in`} ${esc(GENRES[genre].name)}${beat==null ? ' set' : ''}. You get the same five songs.</p><div class="go"><button id="free" class="main">Take the challenge</button></div>${RULES}`;
  const clear = () => history.replaceState(null,'',location.pathname); $('back').onclick = () => { clear(); home(); }; $('free').onclick = () => { clear(); unlock(); start(genre,0,{songs,beat}); }; scrollTo(0,0);
}
const RULES = `<ol class="rules"><li><b>1</b><span><strong>Guess the song.</strong> Up to 100 points. The less you hear, the more you get.</span></li><li><b>2</b><span><strong>Go niche.</strong> Up to 100 points. Name another song by that artist. The less popular, the more you get.</span></li></ol>
  <p class="small">Music from Deezer. <a href="about.html">About and privacy</a></p>`;
function stats(){
  leave(); theme(); const st = load('stats',{}), by = st.g||{}, all = Object.values(by), n = all.reduce((s,x) => s+x.n,0);
  app.className = 'lobby stats'; app.innerHTML = `<div class="top"><button id="back" class="quiet">All genres</button></div><h1>Your stats</h1>
  <p class="lead">${n ? `${n} daily ${n===1?'set':'sets'} played. Streak: ${streak(st)}. Longest: ${st.max||st.streak||0}.` : 'Finish a daily set and your scores show up here.'}</p>${st.deep ? `<p class="lead">Deepest pick: "${esc(st.deep.d)}" by ${esc(st.deep.a)}, ${st.deep.p ? `their #${st.deep.p} most played song` : 'not even in their most played list'}.</p>` : ''}
  <ol>${Object.entries(GENRES).map(([k,x]) => `<li><i style="background:${x.color}"></i><div><b>${esc(x.name)}</b><span>${by[k] ? `${by[k].n} played, average ${Math.round(by[k].sum/by[k].n)}` : 'Not played yet'}</span></div><b>${by[k] ? by[k].best : ''}</b></li>`).join('')}</ol><p class="small">Best score on the right. Stats are kept in this browser only.</p>`;
  $('back').onclick = home; scrollTo(0,0);
}
function record(r, L){ // after every pull, and once more when a daily set ends
  const st = load('stats',{}); if (r.l>=0 && (!st.deep || L.pts>st.deep.pts || (L.pts===st.deep.pts && (r.p||999)>(st.deep.p||999)))) st.deep = {d:r.d,a:r.a,p:r.p,pts:L.pts};
  if (g.day && g.res.length===ROUNDS) { if (st.last!==g.day) { st.streak = st.last===g.day-1 ? st.streak+1 : 1; st.last = g.day; } st.max = Math.max(st.max||0,st.streak); const t = total(g.res), x = (st.g = st.g||{})[g.genre] = st.g[g.genre]||{n:0,sum:0,best:0}; x.n++; x.sum += t; x.best = Math.max(x.best,t); }
  save('stats',st);
}
function lobby(genre){
  leave(); warm(); theme(genre); const x = GENRES[genre], d = daily(genre), done = d && d.length>=ROUNDS;
  app.className = 'lobby'; app.innerHTML = `<div class="top"><button id="back" class="quiet">All genres</button></div><h1>${esc(x.name)}</h1>
  <div class="go"><button id="day" class="main">${done ? "See today's result" : d&&d.length ? "Finish today" : "Play today"}</button><button id="free" class="second">Practice</button></div>
  ${RULES}`;
  $('back').onclick = home; $('free').onclick = () => { unlock(); start(genre,0); };
  $('day').onclick = () => { unlock(); if (done) { g = {genre,day:today(),res:d}; results(); } else start(genre,today()); }; scrollTo(0,0);
}

// ---- A set
function start(genre, day, duel){
  leave(); theme(genre); const {songs,spare} = pickSet(genre,day,duel&&duel.songs); g = {genre, day, beat:duel&&duel.beat, songs, spare, res:day ? [...(daily(genre)||[])] : [], ready:[]}; prepare(g,g.res.length); round();
}
// Fetch a round's song and its artist's list ahead of time. A song that can't be found is swapped for a spare.
function prepare(game, i){
  if (i>=ROUNDS) return; return game.ready[i] = game.ready[i] || (async () => {
    for (let s = game.songs[i], n = 0; s && n<6; n++, s = nextSpare(game)) { const song = await findSong(s); if (!song) continue; const list = await catalogue(song.artistId); if (list.length<8) continue; return {song,list}; }
    throw Error('No songs found');
  })().catch(e => { game.ready[i] = null; throw e; });
}
const nextSpare = game => { const k = game.spare.findIndex(s => !game.songs.some(x => x.artist===s.artist)); return k<0 ? null : game.spare.splice(k,1)[0]; };
const bar = () => `<div class="top"><button id="back" class="quiet">Exit</button><span>${esc(GENRES[g.genre].name)} ${Math.min(g.res.length+1,ROUNDS)}/${ROUNDS}</span><b>${total(g.res)} pts</b></div>`;
async function round(){
  const me = ++run, game = g, i = g.res.length; if (i>=ROUNDS) return results(); clearInterval(ticker); hush();
  app.className = 'play'; app.innerHTML = `${bar()}<div class="stage"><div id="sleeve" class="sleeve"><div class="floor"></div><div class="sway"><div class="tilt" id="tilt"><div class="disc"><div class="under"></div><div class="plate"><i></i></div><div class="sheen"></div></div><div class="box" id="box"><div class="cover"></div><div class="q"><span>?</span></div><s class="l"></s><s class="r"></s><s class="t"></s><s class="b"></s></div></div></div></div></div><div class="desk"><h2 id="ask">Loading the next song…</h2><p id="sub"></p><div id="clips" class="clips" hidden>${CLIPS.map((s,k) => `<i><b>×${MULT[k]}</b><em>${s} sec</em></i>`).join('')}</div><div id="clock" class="clock" hidden><div></div></div>
  <form id="f" autocomplete="off" hidden><input id="ans" type="text" enterkeyhint="go" autocapitalize="words" autocorrect="off" spellcheck="false" maxlength="90" aria-label="Your answer"><button class="main">Go</button></form><p id="msg" role="status"></p><div id="acts" class="acts"></div></div>`;
  $('back').onclick = () => lobby(game.genre); scrollTo(0,0); let r;
  try { r = await prepare(game,i); } catch(e) { if (me!==run) return; $('ask').textContent = "Couldn't reach the music"; $('sub').textContent = 'Deezer, which plays the clips, didn\'t answer. Check your connection and try again.'; $('acts').innerHTML = '<button id="again" class="main">Try again</button>'; $('again').onclick = round; return; }
  if (me!==run) return; prepare(game,i+1)?.catch(() => {}); listen(me,r);
}
function shake(msg){ $('msg').textContent = msg; $('ans').value = ''; $('ans').focus({preventScroll:true}); $('f').classList.remove('shake'); void $('f').offsetWidth; $('f').classList.add('shake'); }
function listen(me, {song,list}){
  let step = 0; const zones = [...$('clips').children], worth = () => { $('more').textContent = step<CLIPS.length-1 ? `Hear ${CLIPS[step+1]} seconds` : 'Give up'; zones.forEach((z,k) => { z.className = k<step ? 'gone' : k===step ? 'now' : ''; }); $('fill')?.remove(); zones[step].insertAdjacentHTML('beforeend','<u id="fill"></u>'); };
  $('ask').textContent = "What's this song?"; $('clips').hidden = $('f').hidden = false; $('ans').placeholder = 'Song title';
  $('acts').innerHTML = '<button id="play" class="main">Play</button><button id="more" class="second"></button>'; worth();
  const clip = async () => { if (!await play(song.preview,CLIPS[step]) && me===run) $('msg').textContent = 'Tap "Play" to start the music.'; };
  const more = () => { if (step>=CLIPS.length-1) return named(me,{song,list},CLIPS.length); step++; worth(); clip(); };
  $('play').onclick = () => { $('msg').textContent = ''; audio.paused ? clip() : hush(); }; $('more').onclick = () => { $('msg').textContent = ''; more(); };
  $('f').onsubmit = e => { e.preventDefault(); const v = $('ans').value.trim(); if (!v) return;
    if (Math.min(titleGap(v,song.title,song.artist),titleGap(v,song.full,song.artist))<9) return named(me,{song,list},step);
    if (gap(flat(v),flat(song.artist))<9) return shake(`${song.artist} is right. Which song?`);
    const last = step>=CLIPS.length-1; if (last) return named(me,{song,list},CLIPS.length); more(); shake(`Not "${v}". Here's more of it.`); };
  clip();
}
// The sleeve turns round to show its cover; a later change of cover spins it a full turn
const cover = (url,alt) => { const s = $('sleeve'), c = s.querySelector('.cover'), put = () => { c.innerHTML = ''; if (/^https:\/\//.test(url)) { const im = new Image(); im.alt = alt; im.src = url; c.append(im); } };
  if (!s.classList.contains('open')) { put(); s.classList.add('open'); return; }
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return put(); $('box').animate([{transform:'rotateY(0deg)'},{transform:'rotateY(360deg)'}],{duration:850,easing:'cubic-bezier(.3,.6,.2,1)'}); const d = s.querySelector('.disc'); d.style.animation = 'none'; void d.offsetWidth; d.style.animation = ''; setTimeout(put,190); };
addEventListener('pointermove',e => { const t = $('tilt'); if (t) t.style.transform = `rotateY(${(e.clientX/innerWidth-.5)*34}deg) rotateX(${(.5-e.clientY/innerHeight)*20}deg)`; },{passive:true});
function named(me, {song,list}, step){
  const m = MULT[step], pts = BASE*m, sum = total(g.res)+pts; play(song.preview); cover(song.cover,`${song.title} by ${song.artist}`); app.classList.add('dig');
  $('clips').remove(); $('f').hidden = true; $('msg').textContent = ''; $('ans').blur();
  $('ask').insertAdjacentHTML('beforebegin',`<div class="win"><b id="won">${m ? BASE : 0}</b><span>points</span>${m>1 ? `<strong id="times">×${m}</strong>` : ''}</div>`); $('ask').textContent = m ? 'You got it' : 'Missed it'; $('sub').textContent = `"${song.title}" by ${song.artist}`;
  $('acts').innerHTML = '<button id="on" class="main">Go niche</button>'; $('on').onclick = () => { app.querySelector('.win').remove(); reveal(me,{song,list},step); }; $('on').focus({preventScroll:true}); scrollTo(0,0);
  const top = app.querySelector('.top b'); if (!m) return; const slam = () => { if (me!==run) return; top.textContent = sum+' pts'; const w = $('won'); if (!w) return; w.textContent = pts; w.parentNode.classList.add('pop'); if (m===4) burst(24); }; m>1 ? setTimeout(slam,650) : slam();
}
function reveal(me, {song,list}, step){
  $('f').hidden = false; $('clock').hidden = false; $('clock').insertAdjacentHTML('beforebegin',meter()); $('ask').innerHTML = `Name another <mark>${esc(song.artist)}</mark> song`; $('sub').textContent = 'The more niche, the more points.';
  $('msg').textContent = ''; $('ans').value = ''; $('ans').placeholder = `Another ${song.artist} song`; $('ans').focus({preventScroll:true});
  $('acts').innerHTML = '<button id="pass" class="second">Pass</button>'; let left = DIG*1000, at = Date.now(), busy = false, over = false; const hand = $('clock').firstElementChild;
  const end = hit => { if (over || me!==run) return; over = true; clearInterval(ticker); score({song,list},step,hit); };
  clearInterval(ticker); ticker = setInterval(() => { const n = Date.now(); if (!busy) left -= n-at; at = n; hand.style.width = Math.max(0,left/DIG/10)+'%'; $('clock').classList.toggle('late',left<8000); if (left<=0) end(null); },100);
  $('pass').onclick = () => end(null);
  $('f').onsubmit = async e => { e.preventDefault(); const v = $('ans').value.trim(); if (!v || busy || over) return; busy = true; $('msg').textContent = 'Checking…'; let r;
    try { r = await dig(song,list,v); } catch(e) { r = {down:true}; } if (me!==run || over) return; busy = false;
    if (r.hit) return end(r.hit); shake(r.same ? "That's the one you just heard. Name a different one." : r.down ? "Couldn't check that one. Try again." : `Couldn't find "${v}" by ${song.artist}. Try another.`); };
}
function score({song,list}, step, hit){
  const n = list.length, lv = hit ? levelFor(hit.pos,n) : -1, L = LEVELS[lv];
  const row = {ref:song.ref, id:hit&&hit.id||0, h:song.title,a:song.artist,c:hit&&hit.cover||song.cover,s:step,d:hit?hit.title:'',p:hit?hit.pos:0,l:lv}; g.res.push(row);
  if (g.day) { const d = load('day',{}), now = d.n===g.day ? d : {n:g.day}; now[g.genre] = g.res; save('day',now); }
  record(row,L);
  if (hit) { play(hit.preview||song.preview); if (hit.cover) cover(hit.cover,`${hit.title} by ${song.artist}`); }
  const at = hit ? hit.pos || n+1 : 0, deeper = list.filter(t => t.pos>Math.max(at,n*.5) && t.preview), tip = deeper[Math.floor(deeper.length*.6)], sum = total(g.res);
  app.classList.add('dig'); app.querySelector('.desk').innerHTML = `<div class="win"><b id="won">0</b><span>points</span></div><h2 id="lv">${hit ? '&nbsp;' : 'No points this time'}</h2>${meter(hit&&(hit.pos?'#'+hit.pos:'Off the chart'))}
  <p>${hit ? hit.pos ? `"${esc(hit.title)}" is ${esc(song.artist)}'s #${hit.pos} most played song.` : `"${esc(hit.title)}" isn't even in ${esc(song.artist)}'s top ${n}.` : `You needed another ${esc(song.artist)} song.`}${tip ? ` ${hit ? 'Even more niche' : 'You could have said'}: "${esc(tip.title)}".` : ''}</p><p class="goal">${goal(sum)}</p>
  <div class="acts"><button id="next" class="main">${g.res.length<ROUNDS ? 'Next song' : 'See your score'}</button></div>`;
  $('next').onclick = round; $('next').focus({preventScroll:true}); scrollTo(0,0);
  const top = app.querySelector('.top b'); if (hit) land(me(),hit.pos,n,lv,() => { top.textContent = sum+' pts'; });
}
const me = () => run;
// ---- The popular to niche bar. Each zone shows the points it is worth.
const meter = tag => `<div class="meter"><div class="ends"><span>Popular</span><span>Niche</span></div><div class="bar" id="bar">${LEVELS.map((l,i) => `<i style="--k:${[0,13,26,62,80,97][i]}%">${l.pts}</i>`).join('')}${tag ? `<u id="pin"><em>${tag}</em></u>` : ''}</div></div>`;
// Slide the pin from popular to where the song sits, counting points up on the way
function land(turn, pos, n, lv, done){
  const from = lv ? LEVELS[lv-1].to : 0, to = lv<LEVELS.length-1 ? LEVELS[lv].to : 110, d = Math.min(to,depth(pos,n)), end = (lv+Math.min(.88,Math.max(.12,(d-from)/(to-from))))/LEVELS.length;
  const pin = $('pin'), zones = [...$('bar').querySelectorAll('i')], calm = matchMedia('(prefers-reduced-motion:reduce)').matches, ms = calm ? 0 : 700+lv*260, t0 = performance.now(); let was = -1;
  const step = now => { if (turn!==run || !pin.isConnected) return; const p = ms ? Math.min(1,Math.max(0,now-t0)/ms) : 1, x = end*(1-(1-p)**3), z = Math.min(lv,Math.floor(x*LEVELS.length));
    pin.style.left = x*100+'%'; pin.style.setProperty('--x',x*100); if (z!==was) { was = z; zones.forEach((el,i) => el.classList.toggle('hit',i===z)); $('won').textContent = LEVELS[z].pts; $('lv').textContent = LEVELS[z].name; }
    if (p<1) return requestAnimationFrame(step); app.querySelector('.win').classList.add('pop'); pin.classList.add('set'); done(); if (lv===5) { $('lv').textContent = "That's a banger!"; $('lv').classList.add('banger'); } if (lv>=4 && !calm) burst(lv===5?70:22); };
  step(t0); requestAnimationFrame(step);
}
function burst(count){
  const box = $('won').getBoundingClientRect(), colors = Object.values(GENRES).map(x => x.color);
  for (let i=0;i<count;i++) { const s = document.createElement('i'); s.className = 'bit'; s.style.cssText = `left:${box.left+box.width/2}px;top:${box.top+box.height/2}px;background:${i%3 ? colors[i%6] : '#141210'}`; document.body.append(s);
    const a = Math.random()*6.283, r = 90+Math.random()*190; s.animate([{transform:'translate(0,0)'},{transform:`translate(${Math.cos(a)*r}px,${Math.sin(a)*r-60}px) rotate(${r*2}deg)`,opacity:1,offset:.6},{transform:`translate(${Math.cos(a)*r*1.1}px,${Math.sin(a)*r+160}px) rotate(${r*4}deg)`,opacity:0}],{duration:1100+Math.random()*500,easing:'cubic-bezier(.15,.7,.4,1)'}).onfinish = () => s.remove(); }
}
// ---- Ranks for a set of five
const RANKS = [[0,'Casual listener'],[200,'Fan'],[400,'Collector'],[600,'Selector'],[750,'Crate digger'],[900,'Banger']];
const rankOf = t => RANKS.findLastIndex ? RANKS.findLastIndex(r => t>=r[0]) : RANKS.filter(r => t>=r[0]).length-1;
function goal(t){ const left = ROUNDS-g.res.length, next = RANKS[rankOf(t)+1]; if (g.beat!=null && t<=g.beat && left) return `${g.beat-t+1} more to beat your friend.`; return next && left ? `<b>${next[0]-t} more</b> to reach ${next[1]}.` : `You're a <b>${RANKS[rankOf(t)][1]}</b>.`; }

// ---- Results
const ladder = t => { const k = rankOf(t), next = RANKS[k+1]; return `<h2>${RANKS[k][1]}</h2><div class="ladder" role="img" aria-label="${t} of ${FULL} points"><div style="width:${t/FULL*100}%"></div>${RANKS.slice(1).map(r => `<i style="left:${r[0]/FULL*100}%"></i>`).join('')}</div><p class="small">${next ? `${next[0]-t} more points for ${next[1]}.` : 'The highest rank there is.'}</p>`; };
const share = () => `Banger: ${GENRES[g.genre].name} ${g.day ? '#'+g.day : g.beat!=null ? 'challenge' : 'practice'}\n${g.res.map(r => r.l<0 ? '⬛' : LEVELS[r.l].e).join('')}\n${total(g.res)} of ${FULL}, ${RANKS[rankOf(total(g.res))][1]}${location.protocol==='https:' ? '\n'+location.origin+location.pathname : ''}`;
function results(){
  run++; hush(); clearInterval(ticker); const t = total(g.res), best = [...g.res].filter(r => r.l>=0).sort((a,b) => b.l-a.l || b.p-a.p)[0], genre = g.genre, can = g.res.every(r => r.ref);
  app.className = 'results'; app.innerHTML = `<div class="top"><button id="back" class="quiet">All genres</button><span>${esc(GENRES[genre].name)} ${g.day ? '#'+g.day : g.beat!=null ? 'challenge' : 'practice'}</span></div><h1>${t}</h1>${ladder(t)}<p class="lead">${g.beat==null ? '' : t>g.beat ? `You win. Your friend scored ${g.beat}.` : t===g.beat ? `A tie, ${t} each.` : `Your friend wins with ${g.beat}.`}${best ? ` Deepest pick: "${esc(best.d)}" by ${esc(best.a)}.` : ''}</p>
  <div class="go">${can ? '<button id="duel" class="main">Challenge a friend</button>' : ''}<button id="copy" class="${can?'second':'main'}">Copy result</button><button id="free" class="second">Practice ${esc(GENRES[genre].name)}</button></div>
  <ol>${g.res.map(r => `<li>${/^https:\/\//.test(r.c)?`<img src="${esc(r.c)}" alt="" loading="lazy">`:''}<div><b>${r.d ? r.id>0 ? `<a href="https://www.deezer.com/track/${+r.id}" target="_blank" rel="noopener">${esc(r.d)}</a>` : esc(r.d) : 'No answer'}</b><span>${esc(r.a)}. ${r.s<CLIPS.length ? 'Named' : 'Missed'} "${esc(r.h)}"<br>Guess ${guessPts(r)}, niche ${nichePts(r)}</span></div><b>${guessPts(r)+nichePts(r)}</b></li>`).join('')}</ol>${g.day ? '<p class="small">New songs in every genre at midnight.</p>' : ''}`;
  $('back').onclick = home; $('free').onclick = () => { unlock(); start(genre,0); };
  if (can) $('duel').onclick = async () => { const text = `I scored ${t} in ${GENRES[genre].name} on Banger. Same five songs, your turn.`; if (navigator.share) { try { await navigator.share({text,url:link()}); return; } catch(e) { if (e.name==='AbortError') return; } } copy($('duel'),text+'\n'+link(),'Link copied'); };
  $('copy').onclick = () => copy($('copy'),share(),'Copied'); scrollTo(0,0);
}
async function copy(btn, s, done){ try { await navigator.clipboard.writeText(s); btn.textContent = done; } catch(e) { const a = document.createElement('textarea'); a.value = s; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); btn.textContent = ok ? done : "Couldn't copy"; } }
function boot(){ const c = readLink(); c ? challenge(c) : home(); }
{ const st = load('stats',{}); if (st.v!==2) { delete st.g; st.v = 2; save('stats',st); } }
addEventListener('hashchange',() => { const c = readLink(); if (c) challenge(c); });
boot();
}
