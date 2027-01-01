// Classical works by composer and piece, not by artist and track. The same piece has many names ("Moonlight Sonata", "Piano Sonata No. 14", "Op. 27 No. 2"),
// so titles are compared by the words and numbers in them.
const COMPOSERS = {Beethoven:'Ludwig van Beethoven',Mozart:'Wolfgang Amadeus Mozart',Bach:'Johann Sebastian Bach',Chopin:'Frédéric Chopin',Tchaikovsky:'Pyotr Ilyich Tchaikovsky',Vivaldi:'Antonio Vivaldi',Debussy:'Claude Debussy',Satie:'Erik Satie',Pachelbel:'Johann Pachelbel',Grieg:'Edvard Grieg','Johann Strauss':'Johann Strauss II','Richard Strauss':'Richard Strauss',Wagner:'Richard Wagner',Orff:'Carl Orff','Rimsky-Korsakov':'Nikolai Rimsky-Korsakov',Rossini:'Gioachino Rossini',Bizet:'Georges Bizet',Puccini:'Giacomo Puccini',Verdi:'Giuseppe Verdi',Handel:'George Frideric Handel',Ravel:'Maurice Ravel',Holst:'Gustav Holst','Dvořák':'Antonín Dvořák',Liszt:'Franz Liszt',Brahms:'Johannes Brahms','Saint-Saëns':'Camille Saint-Saëns',Gershwin:'George Gershwin',Barber:'Samuel Barber',Prokofiev:'Sergei Prokofiev',Shostakovich:'Dmitri Shostakovich',Mussorgsky:'Modest Mussorgsky',Schubert:'Franz Schubert',Rachmaninoff:'Sergei Rachmaninoff',Mendelssohn:'Felix Mendelssohn'};
const FORMS = new Set('symphony sonata concerto nocturne prelude etude waltz suite quartet quintet trio ballade scherzo mazurka polonaise rhapsody dance gymnopedie gnossienne impromptu fugue partita invention march minuet bagatelle arabesque serenade variation mass caprice consolation romance song cantata overture toccata divertimento liebestraum'.split(' '));
const PLAIN = new Set('piano violin cello flute string orchestra orchestral clarinet horn trumpet harpsichord organ guitar movement allegro adagio andante presto largo allegretto moderato vivace opera aria theme part act music classical piece solo'.split(' '));
const SAME = {symphonie:'symphony',sinfonie:'symphony',sinfonia:'symphony',sonate:'sonata',konzert:'concerto',klavier:'piano',nr:'no',number:'no',num:'no',opus:'op',kv:'k',walzer:'waltz',valse:'waltz',waltze:'waltz',waltzes:'waltz',symphonies:'symphony',danse:'dance',praeludium:'prelude',ouverture:'overture',und:'and',tocatta:'toccata',strings:'string'};
const NTH = {first:1,second:2,third:3,fourth:4,fifth:5,sixth:6,seventh:7,eighth:8,ninth:9}, CATALOG = new Set(['op','bwv','k','rv','hwv','d','woo','s','l','b','m','wwv']);
const SMALL = new Set('the of and for in a an de la le les du des der die das von no to on by with from i ii iii iv v vi vii viii ix x el il lo un una et major minor sharp flat'.split(' '));
// "Symphony No. 5 in C Minor, Op. 67" -> symphony, symphony5, no5, cminor, op67
function parts(s){
  const w = norm(s).replace(/([a-z])(\d)/g,'$1 $2').split(' ').filter(Boolean).map(x => { if (SAME[x]) return SAME[x]; const one = x.length>4 && /[^s]s$/.test(x) ? x.slice(0,-1) : x; return SAME[one] || one; }), out = new Set();
  let form = '', nth = 0, cat = false;
  for (let i=0;i<w.length;i++) { const x = w[i], next = w[i+1]||'', ord = Object.hasOwn(NTH,x) ? NTH[x] : /^\d+$/.test(x) && /^(st|nd|rd|th)$/.test(next) ? +x : (x.match(/^(\d+)(st|nd|rd|th)$/)||[])[1];
    if (ord) { nth = +ord; continue; }
    if (CATALOG.has(x) && /^\d/.test(next)) { out.add(x+next); cat = true; i++; continue; }
    if (/^[a-g]$/.test(x)) { const k = /^(sharp|flat)$/.test(next) ? 1 : 0, m = w[i+1+k]; if (/^(major|minor)$/.test(m||'')) { out.add(x+(k?next:'')+m); i += 1+k; } continue; }
    if (FORMS.has(x)) { out.add(x); form = x; cat = false; if (nth) { out.add(x+nth).add('no'+nth); nth = 0; } continue; }
    if (/^\d+$/.test(x)) { const by = w[i-1]; if (by==='no' || FORMS.has(by)) { out.add('no'+(+x)); if (form && !cat) out.add(form+(+x)); } else out.add(x); continue; }
    if (!SMALL.has(x)) out.add(x); }
  if (nth) out.add('symphony').add('symphony'+nth).add('no'+nth); // "Beethoven's fifth"
  return out;
}
const isVague = p => ![...p].some(x => x.length>1 && !FORMS.has(x) && !PLAIN.has(x) && !/^(no)?\d{1,2}$/.test(x));
const surname = who => norm(who).split(' ').at(-1);
// The typed words without the composer's name
function asked(text, who){ const names = norm(who+' '+(COMPOSERS[who]||'')).split(' ').filter(x => x.length>2); return norm(text).split(' ').filter(w => !names.some(n => w===n || w===n+'s' || gap(w,n)<9)).join(' '); }
const real = w => FORMS.has(w) || PLAIN.has(w);
// Does this title contain everything asked for?
function holds(title, want){
  const t = title instanceof Set ? title : parts(title), p = want instanceof Set ? want : parts(want); if (!p.size) return false;
  return [...p].every(x => { if (t.has(x)) return true; const m = x.match(/^([a-z]+)(\d+)$/); if (m) return FORMS.has(m[1]) && t.has(m[1]) && t.has('no'+m[2]); return x.length>=5 && !real(x) && [...t].some(y => gap(x,y)<9 && !(typeof want==='string' && real(y))); }); // spring isn't string
}
const anyOf = (title, finds) => finds.some(f => holds(title,f));
const ROUGH = /karaoke|tribute|made famous|originally performed|in the style of|workout|8-?bit|commentary|voice memo/i; // lullabies are fine here
const NOPE = /\b(remix|lo-?fi|trap|metal|ukulele|music box|babies|techno|cover|for kids|ringtone|hip hop|dubstep|edm)\b/i;
const trim = (title,who) => nice(title).replace(new RegExp(`^[^:]*${surname(who)}[^:]*:\\s*`,'i'),v => /\d/.test(v) ? v : '').trim() || title;

const people = new Map();
async function composer(who){
  if (people.has(who)) return people.get(who); const full = COMPOSERS[who]||who, need = norm(who).split(' ');
  const l = ((await deezer('search/artist?limit=25&q='+enc(full))).data||[]).filter(a => { const n = norm(a.name).split(' '); return need.every(x => n.some(y => x===y || gap(x,y)<9)); });
  const best = l.sort((a,b) => (flat(b.name)===flat(full))-(flat(a.name)===flat(full)) || (b.nb_fan||0)-(a.nb_fan||0))[0]||null; if (best) people.set(who,best); return best;
}
async function findPiece(s){
  const a = await composer(s.artist); if (!a) return null; const last = surname(s.artist), seen = [];
  for (const f of s.find) for (const q of [`artist:"${a.name}" track:"${f}"`,`${s.artist} ${f}`]) {
    const rows = ((await deezer('search?limit=50&q='+enc(q))).data||[]).filter(t => t.preview && t.artist && !ROUGH.test(t.title) && !NOPE.test(t.title) && holds(t.title,f))
      .map(t => ({t, off:t.artist.id===a.id ? 0 : norm(t.title+' '+t.artist.name).includes(last) ? 1 : 2}));
    seen.push(...rows); if (rows.some(r => !r.off)) break;
  }
  const best = seen.sort((x,y) => x.off-y.off || (y.t.rank||0)-(x.t.rank||0))[0]; if (!best) return null;
  return {id:best.t.id, ref:s.ref, title:s.title, full:best.t.title, artist:s.artist, artistId:a.id, preview:best.t.preview, cover:picture(best.t), works:true, find:s.find, alias:s.alias};
}
// The composer's pieces from most to least played. Different recordings of one piece count once.
async function pieces(song){
  const tops = await Promise.all([0,100,200].map(n => deezer(`artist/${song.artistId}/top?limit=100&index=${n}`).catch(e => { if (!n) throw e; return {data:[]}; }))), rows = tops.flatMap(p => p.data||[]), seen = new Map(), last = surname(song.artist);
  if (rows.length<60) rows.push(...((await deezer('search?limit=100&q='+enc(COMPOSERS[song.artist]||song.artist)).catch(() => ({data:[]}))).data||[]).filter(t => t.artist && (t.artist.id===song.artistId || norm(t.title).includes(last))));
  for (const t of rows) { if (!t.title || ROUGH.test(t.title) || NOPE.test(t.title)) continue; const title = trim(t.title,song.artist), p = parts(asked(title,song.artist)), k = [...p].sort().join() || flat(title); if (!seen.has(k)) seen.set(k,{id:t.id, title, full:t.title, preview:t.preview||'', cover:picture(t), p}); }
  return [...seen.values()].map((t,i) => ({...t, pos:i+1}));
}
const known = (text, s) => Math.min(...[s.title,...s.alias].map(t => titleGap(text,t,s.artist))); // 0 = exactly one of its names, 9 = none of them
// Does the typed name fit the piece that's playing? A near miss doesn't count when it's exactly the name of another piece.
function isPiece(text, song){
  const d = known(text,song); if (d===0) return true; if (GENRES.classical.songs.some(s => s.title!==song.title && known(text,s)===0)) return false; if (d<9) return true;
  const p = parts(asked(text,song.artist)); return !isVague(p) && [song.full,song.title,...song.find].some(t => holds(t,p));
}
// Spell check. Pieces go by many right names, so it only steps in when a word isn't one we've ever seen.
const short = t => t.replace(/\s*(,|:| - | in [A-G](?![a-z])).*$/,'').trim();
function pieceBook(song, list){
  const own = GENRES.classical.songs.filter(s => !song || s.artist===song.artist).flatMap(s => [s.title,...s.alias].map(n => ({title:s.title,forms:[flat(n)],from:n}))), more = (list||[]).map(t => short(t.title)).filter(t => !isVague(parts(t))).map(t => ({title:t,forms:[flat(t)],from:t})), l = [...own,...more];
  l.words = new Set([...l.map(x => x.from),...(list||[]).map(t => t.full),...Object.entries(COMPOSERS).flat(),...GENRES.classical.songs.map(s => s.artist)].flatMap(t => norm(t).split(' '))); return l;
}
const spelt = w => w.length<4 || /\d/.test(w) || FORMS.has(w) || PLAIN.has(w) || SMALL.has(w) || Object.hasOwn(SAME,w) || Object.hasOwn(NTH,w);
const fixPiece = (text, pages) => norm(text).split(' ').every(w => spelt(w) || pages.words.has(w)) ? null : fix(text,pages);
async function digPiece(song, list, text){
  const want = asked(text,song.artist), p = parts(want), other = GENRES.classical.songs.find(s => s.artist===song.artist && s.title!==song.title && known(text,s)<Math.min(9,known(text,song)));
  if (!other && known(text,song)<9) return {same:true};
  if (other) { const t = list.find(t => anyOf(t.full,other.find)); return {hit:t ? {...t,title:other.title} : {id:0,title:other.title,preview:'',cover:'',pos:3}}; } // well known, even if Deezer lists it under another name
  if (isVague(p)) return {vague:true};
  const heard = t => anyOf(t.full,song.find), hit = list.find(t => holds(t.p,p)); if (hit) return heard(hit) ? {same:true} : {hit};
  if (holds(song.full,p)) return {same:true};
  const seek = await Promise.all([deezer(`search?limit=50&q=${enc(`artist:"${COMPOSERS[song.artist]||song.artist}" track:"${want}"`)}`), deezer(`search?limit=50&q=${enc(song.artist+' '+want)}`)].map(x => x.catch(() => null)));
  if (seek.every(x => !x)) throw Error('Deezer did not answer');
  const t = seek.flatMap(x => x&&x.data||[]).find(t => t.title && t.artist && !ROUGH.test(t.title) && !NOPE.test(t.title) && holds(t.title,p) && (t.artist.id===song.artistId || norm(t.title).includes(surname(song.artist))));
  if (!t) return {}; return heard({full:t.title}) ? {same:true} : {hit:{id:t.id, title:trim(t.title,song.artist), full:t.title, preview:t.preview||'', cover:picture(t), pos:0}};
}
