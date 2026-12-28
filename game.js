{
const $ = id => document.getElementById(id), app = $('app'), esc = s => String(s).replace(/[&<>"]/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const load = (k,d) => { try { return JSON.parse(localStorage.getItem('bg.'+k)) || d; } catch(e) { return d; } }, save = (k,v) => { try { localStorage.setItem('bg.'+k,JSON.stringify(v)); } catch(e) {} };
const CLIPS = [2,5,10,20], TIMES = [3,2.5,2,1.5,1], ROUNDS = 5, DIG = 30;
const EPOCH = Date.UTC(2026,11,28), today = () => { const d = new Date(); return Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-EPOCH)/864e5)+1; };

// ---- Picking songs. Everyone gets the same five each day; practice is random.
function shuffled(list, seed){
  let a = seed>>>0; const r = seed==null ? Math.random : () => { a = a+0x6D2B79F5|0; let t = Math.imul(a^a>>>15,1|a); t = t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
  const l = [...list]; for (let i=l.length-1;i>0;i--) { const j = Math.floor(r()*(i+1)); [l[i],l[j]] = [l[j],l[i]]; }
  for (let i=0;i<l.length;i++) { const set = l.slice(i-i%ROUNDS,i).map(s => s.artist); if (set.includes(l[i].artist)) { const j = l.findIndex((s,k) => k>i && !set.includes(s.artist)); if (j>0) [l[i],l[j]] = [l[j],l[i]]; } }
  return l;
}
function pickSet(genre, day){
  const all = GENRES[genre].songs, per = Math.floor(all.length/ROUNDS); if (!day) { const l = shuffled(all); return {songs:l.slice(0,ROUNDS), spare:l.slice(ROUNDS)}; }
  const d = Math.max(0,day-1), l = shuffled(all, Math.floor(d/per)*7919+[...genre].reduce((n,c) => n*31+c.charCodeAt(0),7)), at = d%per*ROUNDS;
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
  if (s) s.classList.toggle('on',on); if ($('fill')) $('fill').style.width = (on&&stopAt ? now/CLIPS.at(-1)*100 : 0)+'%';
  if ($('play')) { $('play').textContent = on ? 'Stop' : 'Play clip'; }
  if (on) spin = requestAnimationFrame(paint);
}
audio.addEventListener('ended',paint); audio.addEventListener('pause',paint);

// ---- Home
let g = null, run = 0, ticker;
const leave = () => { run++; g = null; hush(); clearInterval(ticker); };
const theme = genre => { document.documentElement.style.setProperty('--c',genre ? GENRES[genre].color : '#f4efe4'); document.querySelector('meta[name=theme-color]').content = genre ? GENRES[genre].color : '#f4efe4'; };
const total = res => res.reduce((n,r) => n+r.score,0), daily = genre => { const d = load('day',{}); return d.n===today() ? d[genre] : null; };
function home(){
  leave(); theme(); const st = load('stats',{}), live = st.last>=today()-1 ? st.streak : 0;
  app.className = 'home'; app.innerHTML = `<header><h1>Banger</h1><p>Hear it. Name it. Then go deeper.</p>${live>1?`<p class="small">${live} day streak</p>`:''}</header>
  <nav aria-label="Pick a genre">${Object.entries(GENRES).map(([k,x]) => { const d = daily(k); return `<button class="band" data-g="${k}" style="--b:${x.color}"><b>${esc(x.name)}</b><span>${d ? d.length>=ROUNDS ? `${total(d)} today` : `${d.length} of ${ROUNDS} played` : ''}</span></button>`; }).join('')}</nav>`;
  app.querySelectorAll('.band').forEach(b => b.onclick = () => lobby(b.dataset.g)); scrollTo(0,0);
}
function lobby(genre){
  leave(); warm(); theme(genre); const x = GENRES[genre], d = daily(genre), done = d && d.length>=ROUNDS;
  app.className = 'lobby'; app.innerHTML = `<div class="top"><button id="back" class="quiet">All genres</button></div><h1>${esc(x.name)}</h1>
  <div class="go"><button id="day" class="main">${done ? "See today's result" : d&&d.length ? "Finish today" : "Play today"}</button><button id="free" class="second">Practice</button></div>
  <dl><dt>Hear it</dt><dd>You get two seconds of a song. Need more? Longer clips are there, but they're worth less.</dd><dt>Name it</dt><dd>Type the title. Getting it early multiplies what comes next, up to three times.</dd><dt>Go deeper</dt><dd>Name another song by the same artist. The fewer people play it, the more it scores, and then you get to hear it.</dd></dl>
  <p class="small">Clips and play counts come live from Deezer. What you type is sent there to check it.</p>`;
  $('back').onclick = home; $('free').onclick = () => { unlock(); start(genre,0); };
  $('day').onclick = () => { unlock(); if (done) { g = {genre,day:today(),res:d}; results(); } else start(genre,today()); }; scrollTo(0,0);
}

// ---- A set
function start(genre, day){
  leave(); theme(genre); const {songs,spare} = pickSet(genre,day); g = {genre, day, songs, spare, res:day ? [...(daily(genre)||[])] : [], ready:[]}; prepare(g,g.res.length); round();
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
  app.className = 'play'; app.innerHTML = `${bar()}<div class="stage"><div id="sleeve" class="sleeve"><div class="disc"><i></i></div><div class="cover"><span>?</span></div></div></div><div class="desk"><h2 id="ask">Finding the next record…</h2><p id="sub"></p><div id="clips" class="clips" hidden><div id="fill"></div>${CLIPS.map((s,k) => `<span style="left:${s/CLIPS.at(-1)*100}%"><em>${s}s</em></span>`).join('')}</div><div id="clock" class="clock" hidden><div></div></div>
  <form id="f" autocomplete="off" hidden><input id="ans" type="text" enterkeyhint="go" autocapitalize="words" autocorrect="off" spellcheck="false" maxlength="90" aria-label="Your answer"><button class="main">Go</button></form><p id="msg" role="status"></p><div id="acts" class="acts"></div></div>`;
  $('back').onclick = () => lobby(game.genre); scrollTo(0,0); let r;
  try { r = await prepare(game,i); } catch(e) { if (me!==run) return; $('ask').textContent = "Couldn't reach the music"; $('sub').textContent = 'Deezer, which plays the clips, didn\'t answer. Check your connection and try again.'; $('acts').innerHTML = '<button id="again" class="main">Try again</button>'; $('again').onclick = round; return; }
  if (me!==run) return; prepare(game,i+1)?.catch(() => {}); listen(me,r);
}
function shake(msg){ $('msg').textContent = msg; $('ans').value = ''; $('ans').focus({preventScroll:true}); $('f').classList.remove('shake'); void $('f').offsetWidth; $('f').classList.add('shake'); }
function listen(me, {song,list}){
  let step = 0; const worth = () => { $('sub').textContent = `Name it now and your next answer counts ×${TIMES[step]}.`; $('more').textContent = step<CLIPS.length-1 ? `Hear ${CLIPS[step+1]}s` : 'Give up'; $('clips').style.setProperty('--at',CLIPS[step]/CLIPS.at(-1)*100+'%'); };
  $('ask').textContent = "What's this song?"; $('clips').hidden = $('f').hidden = false; $('ans').placeholder = 'Song title';
  $('acts').innerHTML = '<button id="play" class="main">Play clip</button><button id="more" class="second"></button>'; worth();
  const clip = async () => { if (!await play(song.preview,CLIPS[step]) && me===run) $('msg').textContent = 'Tap "Play clip" to start the music.'; };
  const more = () => { if (step>=CLIPS.length-1) return reveal(me,{song,list},CLIPS.length); step++; worth(); clip(); };
  $('play').onclick = () => { $('msg').textContent = ''; audio.paused ? clip() : hush(); }; $('more').onclick = () => { $('msg').textContent = ''; more(); };
  $('f').onsubmit = e => { e.preventDefault(); const v = $('ans').value.trim(); if (!v) return;
    if (Math.min(titleGap(v,song.title,song.artist),titleGap(v,song.full,song.artist))<9) return reveal(me,{song,list},step);
    if (gap(flat(v),flat(song.artist))<9) return shake(`${song.artist} is right. Which song?`);
    const last = step>=CLIPS.length-1; if (last) return reveal(me,{song,list},CLIPS.length); more(); shake(`Not "${v}". Here's a longer clip.`); };
  clip();
}
const cover = (url,alt) => { const c = $('sleeve').querySelector('.cover'); c.innerHTML = ''; if (/^https:\/\//.test(url)) { const im = new Image(); im.alt = alt; im.src = url; c.append(im); } $('sleeve').classList.add('open'); };
function reveal(me, {song,list}, step){
  const times = TIMES[step]; play(song.preview); cover(song.cover,`${song.title} by ${song.artist}`);
  $('clips').hidden = true; $('clock').hidden = false; $('ask').innerHTML = `Now name another <mark>${esc(song.artist)}</mark> song`; $('sub').textContent = `${step<CLIPS.length ? 'Yes' : 'It was'}: "${song.title}". ${times>1 ? `Your next answer counts ×${times}. ` : ''}Less played scores more.`;
  $('msg').textContent = ''; $('ans').value = ''; $('ans').placeholder = `Another ${song.artist} song`; $('ans').focus({preventScroll:true});
  $('acts').innerHTML = '<button id="pass" class="second">Pass</button>'; let left = DIG*1000, at = Date.now(), busy = false, over = false; const hand = $('clock').firstElementChild;
  const end = hit => { if (over || me!==run) return; over = true; clearInterval(ticker); score({song,list},step,hit); };
  clearInterval(ticker); ticker = setInterval(() => { const n = Date.now(); if (!busy) left -= n-at; at = n; hand.style.width = Math.max(0,left/DIG/10)+'%'; $('clock').classList.toggle('late',left<8000); if (left<=0) end(null); },100);
  $('pass').onclick = () => end(null);
  $('f').onsubmit = async e => { e.preventDefault(); const v = $('ans').value.trim(); if (!v || busy || over) return; busy = true; $('msg').textContent = 'Digging through the crate…'; let r;
    try { r = await dig(song,list,v); } catch(e) { r = {down:true}; } if (me!==run || over) return; busy = false;
    if (r.hit) return end(r.hit); shake(r.same ? "That's the one you just heard. Name a different one." : r.down ? "Couldn't check that one. Try again." : `Couldn't find "${v}" by ${song.artist}. Try another.`); };
}
function score({song,list}, step, hit){
  const n = list.length, lv = hit ? levelFor(hit.pos,n) : -1, L = LEVELS[lv], times = TIMES[step], pts = hit ? L.pts*times : 0;
  g.res.push({h:song.title,a:song.artist,c:hit&&hit.cover||song.cover,s:step,d:hit?hit.title:'',p:hit?hit.pos:0,l:lv,score:pts});
  if (g.day) { const d = load('day',{}), now = d.n===g.day ? d : {n:g.day}; now[g.genre] = g.res; save('day',now); if (g.res.length===ROUNDS) { const st = load('stats',{}); if (st.last!==g.day) save('stats',{last:g.day, streak:st.last===g.day-1 ? st.streak+1 : 1}); } }
  if (hit) { play(hit.preview||song.preview); if (hit.cover) cover(hit.cover,`${hit.title} by ${song.artist}`); }
  const at = hit ? hit.pos || n+1 : 0, bars = Math.min(n+1,120), heard = list.find(t => flat(core(t.full))===flat(core(song.full))), x = p => Math.min(bars-1,Math.round((p-1)/n*(bars-1)));
  const deeper = list.filter(t => t.pos>Math.max(at,n*.5) && t.preview), tip = deeper[Math.floor(deeper.length*.6)];
  app.querySelector('.top b').textContent = total(g.res)+' pts';
  app.querySelector('.desk').innerHTML = `<h2>${hit ? esc(L.name) : 'No pull this time'}</h2><p>${hit ? `"${esc(hit.title)}" ${hit.pos ? `is number ${hit.pos} of ${esc(song.artist)}'s ${n} most played songs.` : `is so deep it isn't even in ${esc(song.artist)}'s ${n} most played songs.`}` : `"${esc(song.title)}" by ${esc(song.artist)} was the easy part.`}</p>
  <div class="crate" aria-hidden="true">${Array.from({length:bars},(_,i) => `<i style="--h:${62+(i*37%23)}%" class="${hit&&i===x(at)?'you':heard&&i===x(heard.pos)?'heard':''}"></i>`).join('')}</div><div class="ends small"><span>Most played</span><span>Least played</span></div>
  ${hit ? `<p class="sum"><b>${pts}</b> points <span>${L.pts} for depth${times>1?` × ${times} for naming it`:''}</span></p>` : ''}${tip ? `<p class="small">Deeper still: "${esc(tip.title)}", number ${tip.pos}.</p>` : ''}
  <div class="acts"><button id="next" class="main">${g.res.length<ROUNDS ? 'Next record' : 'See your set'}</button></div>`;
  $('next').onclick = round; $('next').focus({preventScroll:true}); scrollTo(0,0);
}

// ---- Results
const share = () => `Banger: ${GENRES[g.genre].name} ${g.day ? '#'+g.day : 'practice'}\n${g.res.map(r => r.l<0 ? '⬛' : LEVELS[r.l].e).join('')}\n${total(g.res)} of 1500${location.protocol==='https:' ? '\n'+location.origin+location.pathname : ''}`;
function results(){
  run++; hush(); clearInterval(ticker); const t = total(g.res), best = [...g.res].filter(r => r.l>=0).sort((a,b) => b.l-a.l || b.p-a.p)[0], genre = g.genre;
  app.className = 'results'; app.innerHTML = `<div class="top"><button id="back" class="quiet">All genres</button><span>${esc(GENRES[genre].name)} ${g.day ? '#'+g.day : 'practice'}</span></div><h1>${t}</h1><p>out of 1500.${best ? ` Deepest pull: "${esc(best.d)}" by ${esc(best.a)}.` : ''}</p>
  <div class="go"><button id="copy" class="main">Copy result</button><button id="free" class="second">Practice ${esc(GENRES[genre].name)}</button></div>
  <ol>${g.res.map(r => `<li>${/^https:\/\//.test(r.c)?`<img src="${esc(r.c)}" alt="" loading="lazy">`:''}<div><b>${r.d ? esc(r.d) : 'No pull'}</b><span>${esc(r.a)}. ${r.s<CLIPS.length ? `Named "${esc(r.h)}" in ${CLIPS[r.s]}s` : `Missed "${esc(r.h)}"`}${r.l>=0 ? `. ${LEVELS[r.l].name}` : ''}</span></div><b>${r.score}</b></li>`).join('')}</ol>${g.day ? '<p class="small">New songs in every genre at midnight.</p>' : ''}`;
  $('back').onclick = home; $('free').onclick = () => { unlock(); start(genre,0); };
  $('copy').onclick = async () => { const s = share(); try { await navigator.clipboard.writeText(s); $('copy').textContent = 'Copied'; } catch(e) { const a = document.createElement('textarea'); a.value = s; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); $('copy').textContent = ok ? 'Copied' : 'Couldn\'t copy'; } }; scrollTo(0,0);
}
home();
}
