// ---- Sound effects, made on the spot so there is nothing to download
const Fx = (() => {
  let ctx = null, on = true; try { on = localStorage.getItem('bg.fx')!=='off'; } catch(e) {}
  const wake = () => { if (!on) return; try { ctx = ctx || new (window.AudioContext||window.webkitAudioContext)(); if (ctx.state!=='running') ctx.resume().catch(() => {}); } catch(e) {} };
  const ready = () => on && ctx && ctx.state==='running';
  function tone(f, at, len, vol, type = 'sine', to = f){ const t = ctx.currentTime+at, o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f,t); if (to!==f) o.frequency.exponentialRampToValueAtTime(to,t+len); v.gain.setValueAtTime(.0001,t); v.gain.exponentialRampToValueAtTime(vol,t+.008); v.gain.exponentialRampToValueAtTime(.0001,t+len); o.connect(v).connect(ctx.destination); o.start(t); o.stop(t+len+.02); }
  function hiss(at, len, vol, hz){ const n = Math.ceil(ctx.sampleRate*len), b = ctx.createBuffer(1,n,ctx.sampleRate), d = b.getChannelData(0); for (let i=0;i<n;i++) d[i] = (Math.random()*2-1)*(Math.random()<.004 ? 1 : .22)*(1-i/n); const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), v = ctx.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = hz; q.Q.value = .6; v.gain.value = vol; s.connect(q).connect(v).connect(ctx.destination); s.start(ctx.currentTime+at); }
  const NOTES = [262,311,349,392,466,523,622,698,784,932,1047], buzz = p => { if (on && navigator.vibrate) navigator.vibrate(p); };
  for (const e of ['pointerup','keydown']) addEventListener(e,wake,{passive:true});
  return {
    get on(){ return on; }, flip(){ on = !on; try { localStorage.setItem('bg.fx',on?'on':'off'); } catch(e) {} if (on) { wake(); setTimeout(() => ready() && tone(523,0,.15,.08),60); } return on; },
    needle(){ if (!ready()) return; tone(95,0,.09,.16,'sine',48); hiss(0,.28,.2,2600); },
    tick(i){ if (ready()) tone(NOTES[i+1],0,.09,.07,'triangle'); buzz(8); },
    slam(m){ if (ready()) { tone(150,0,.22,.3,'sine',44); for (let i=0;i<m;i++) tone(NOTES[3+i*2],.03+i*.07,.24,.07,'triangle'); } buzz([18,30,30]); },
    land(lv){ if (ready()) { tone(120,0,.25,.24,'sine',42); [0,3,5,8,10].slice(0,Math.max(1,lv)).forEach((n,i) => tone(NOTES[n],i*.055,.5,.06,'triangle')); if (lv===5) { hiss(0,.9,.35,5000); tone(44,0,.9,.4,'sine',30); } } buzz(lv===5 ? [40,40,40,40,140] : 25); },
    miss(){ if (ready()) { tone(230,0,.6,.09,'sawtooth',38); hiss(0,.3,.18,900); } buzz(60); }
  };
})();

// ---- Heat. Songs named in a row light the room up; a miss kills the lights.
document.body.insertAdjacentHTML('afterbegin',`<div id="rig" aria-hidden="true">${'<u class="beam"></u>'.repeat(5)}${Array.from({length:14},(_,i) => `<s style="left:${(i*37+9)%100}%;animation-delay:-${(i*1.7)%7}s;animation-duration:${5+i%4}s"></s>`).join('')}<b></b></div>`);
function heat(n){ document.documentElement.dataset.heat = n; document.documentElement.style.setProperty('--hot',n); }
function flash(kind){ const b = document.querySelector('#rig b'); b.className = ''; void b.offsetWidth; b.className = kind; }

// ---- Sleeves improve with every daily point scored in their genre
const TIERS = [[0,'Standard'],[1500,'Silver'],[4000,'Gold'],[10000,'Holographic']];
const tierOf = pts => TIERS.reduce((n,t,i) => pts>=t[0] ? i : n,0);
// ---- Streaks. Every 7th day in a row earns a free missed day, two at most.
const PRIZES = [[7,'colour vinyl'],[30,'gold vinyl'],[100,'holographic vinyl']];
const streak = (st, now) => st.last && now-st.last-1<=(st.free||0) ? st.streak : 0;
function runOn(st, day){ // returns what happened, for the results page
  if (st.last>=day) return {}; const missed = day-(st.last||0)-1, saved = !!st.last && missed>0 && missed<=(st.free||0), was = st.max||0;
  if (saved) st.free -= missed; st.streak = st.last && (missed===0 || saved) ? st.streak+1 : 1; st.last = day; st.max = Math.max(was,st.streak);
  const free = st.streak%7===0 && (st.free||0)<2; if (free) st.free = (st.free||0)+1; return {saved,free,prize:(PRIZES.find(p => p[0]===st.max && was<p[0])||[])[1]};
}
const vinyl = st => { document.documentElement.dataset.vinyl = PRIZES.filter(p => (st.max||0)>=p[0]).length; };
function streakPanel(st, now, got = {}){
  const n = streak(st,now), on = n ? (n-1)%7+1 : 0, next = PRIZES.find(p => p[0]>Math.max(n,st.max||0)), free = st.free||0;
  return `<section class="streak"><b class="num">${n}</b><div><strong>day streak</strong><span class="pips" role="img" aria-label="${on} of 7 days towards a free missed day">${Array.from({length:7},(_,i) => `<i class="${i<on?'on':''}"></i>`).join('')}</span><p class="small">${[got.prize && `You unlocked ${got.prize}.`, got.saved && 'A free day saved your streak.', got.free && 'You earned a free missed day.', !got.free && free && `${free} free missed ${free===1?'day':'days'} ready.`, !got.prize && next && `${next[1][0].toUpperCase()+next[1].slice(1)} at ${next[0]} days.`].filter(Boolean).slice(0,3).join(' ')}</p></div></section>`;
}

// ---- The share picture: a gig poster of the score. It never shows a song or an artist, so it can't spoil today's set.
async function poster({art, name, color, tag, score, full, rank, rounds}){
  const W = 1080, H = 1350, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; try { await document.fonts.load('900 100px Archivo'); } catch(e) {}
  const font = (w,s,narrow) => { x.font = `${w} ${narrow?'extra-condensed ':''}${s}px Archivo, sans-serif`; }, mix = (a,k) => { const h = [1,3,5].map(i => parseInt(color.slice(i,i+2),16)); return `rgba(${h.map((v,i) => Math.round(v*k+[14,9,14][i]*(1-k))).join()},${a})`; };
  const cream = '#fff8ec', ink = '#120e10'; x.fillStyle = mix(1,.12); x.fillRect(0,0,W,H); let g = x.createRadialGradient(W/2,470,40,W/2,470,860); g.addColorStop(0,mix(1,.8)); g.addColorStop(1,mix(0,.1)); x.fillStyle = g; x.fillRect(0,0,W,H);
  for (const [a,b] of [[-420,-40],[120,470],[560,900]]) { g = x.createLinearGradient(0,0,0,1000); g.addColorStop(0,'rgba(255,248,236,.26)'); g.addColorStop(1,'rgba(255,248,236,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(W/2-20,-60); x.lineTo(W/2+20,-60); x.lineTo(W/2+b,1000); x.lineTo(W/2+a,1000); x.fill(); }
  x.textAlign = 'center'; x.fillStyle = cream; font(900,330,true); x.fillText('Banger',W/2,300,W-90);
  const disc = (cx,cy,r,label) => { x.fillStyle = ink; x.beginPath(); x.arc(cx,cy,r,0,7); x.fill(); x.strokeStyle = '#38323a'; x.lineWidth = 1.5; for (let k=r*.42;k<r;k+=7) { x.beginPath(); x.arc(cx,cy,k,0,7); x.stroke(); } x.fillStyle = label; x.beginPath(); x.arc(cx,cy,r*.36,0,7); x.fill(); x.fillStyle = ink; x.beginPath(); x.arc(cx,cy,r*.04,0,7); x.fill(); };
  const im = new Image(); im.src = art; try { await im.decode(); } catch(e) {} x.save(); x.translate(330,560); x.rotate(-.07); disc(150,0,205,color); x.shadowColor = '#000a'; x.shadowBlur = 50; x.shadowOffsetY = 26; x.fillStyle = color; x.fillRect(-220,-220,440,440); x.shadowColor = '#0000'; if (im.width) x.drawImage(im,-220,-220,440,440); x.restore();
  x.textAlign = 'left'; x.fillStyle = cream; font(900,300,true); x.fillText(String(score),725,660,310); font(650,40); x.fillText(`of ${full}`,732,722,300); font(850,74,true); x.fillText(rank,732,470-60,310);
  x.textAlign = 'center'; font(850,96,true); x.fillText(name,W/2,925,W-120); font(600,34); x.globalAlpha = .8; x.fillText(tag,W/2,974,W-120); x.globalAlpha = 1;
  rounds.forEach((r,i) => { const cx = 156+i*192; x.fillStyle = 'rgba(255,248,236,.13)'; x.beginPath(); x.roundRect ? x.roundRect(cx-84,1010,168,176,22) : x.rect(cx-84,1010,168,176); x.fill(); x.fillStyle = r.pts>=180 ? color : cream; font(900,104,true); x.fillText(String(r.pts),cx,1112,150); font(600,29); x.fillStyle = cream; x.fillText(r.by,cx,1160,150); });
  font(750,42); x.fillText('Can you beat it?',W/2,1258); font(600,32); x.globalAlpha = .8; x.fillText((location.host+location.pathname).replace(/\/(index\.html)?$/,''),W/2,1306,W-120); return new Promise(done => c.toBlob(done,'image/png'));
}
