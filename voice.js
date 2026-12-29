// Say your answer. Uses the browser's own speech recognition; where there is none, the button never shows.
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
const Mic = {
  now: null,
  get on(){ return !!this.now; },
  // Stop listening and forget whatever was being said
  stop(){ const r = this.now; if (!r) return; this.now = null; clearTimeout(r.limit); r.done(); try { r.abort(); } catch(e) {} },
  // hear(text) while they talk, say(guesses) once they finish, fail(message), done() whenever listening ends
  start({hear, say, fail, done}){
    this.stop(); let r, last = [], why = ''; try { r = new Speech(); } catch(e) { return fail('Voice isn\'t available here. Type it instead.'); }
    r.lang = 'en-US'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 5; r.done = done; const live = () => this.now===r, tidy = s => s.replace(/\s+/g,' ').replace(/[.?!,\s]+$/,'').trim();
    r.onresult = e => { if (!live()) return; const l = [...e.results]; last = (l.length===1 ? [...l[0]].map(a => a.transcript) : [l.map(x => x[0].transcript).join(' ')]).map(tidy).filter(Boolean); if (last[0]) hear(last[0]); };
    r.onerror = e => { why = e.error; if (!live()) return; if (why==='not-allowed') why = 'Microphone is blocked. Allow it in your browser\'s settings, or type it.'; else if (why==='service-not-allowed') why = 'Voice is off on this device. On iPhone, turn on Siri or Dictation in Settings, or type it.'; else if (why==='audio-capture') why = 'No microphone found. Type it instead.'; else if (why==='network') why = 'Voice needs a connection. Type it instead.'; else why = ''; };
    r.onend = () => { if (!live()) return; this.now = null; clearTimeout(r.limit); done(); last.length ? say(last) : fail(why || "Didn't catch that. Tap the mic and try again."); };
    this.now = r; r.limit = setTimeout(() => { if (!live()) return; try { r.stop(); } catch(e) {} setTimeout(() => { if (live()) r.onend(); },1500); },8000);
    try { r.start(); } catch(e) { this.stop(); fail('Voice isn\'t available here. Type it instead.'); }
  }
};
