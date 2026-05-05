/* ══════════════════════════════════════════════════════════
   CANVAS PARTICLES
══════════════════════════════════════════════════════════ */
(function() {
  let canvas = document.getElementById('bg-canvas');
  let ctx = canvas.getContext('2d');
  let W, H, particles = [];

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  function Particle() {
    this.reset();
  }
  Particle.prototype.reset = function() {
    this.x = Math.random() * W;
    this.y = Math.random() * H;
    this.size = Math.random() * 1.5 + 0.3;
    this.speedX = (Math.random() - 0.5) * 0.15;
    this.speedY = (Math.random() - 0.5) * 0.15;
    this.opacity = Math.random() * 0.35 + 0.05;
    this.colors = ['139,92,246','6,182,212','236,72,153','16,185,129'];
    this.color = this.colors[Math.floor(Math.random()*this.colors.length)];
  };

  for (let i = 0; i < 80; i++) particles.push(new Particle());

  function draw() {
    ctx.clearRect(0, 0, W, H);
    particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI*2);
      ctx.fillStyle = `rgba(${p.color},${p.opacity})`;
      ctx.fill();
      p.x += p.speedX;
      p.y += p.speedY;
      if (p.x < -5 || p.x > W+5 || p.y < -5 || p.y > H+5) p.reset();
    });
    requestAnimationFrame(draw);
  }
  draw();
})();

/* ══════════════════════════════════════════════════════════
   APP STATE
══════════════════════════════════════════════════════════ */
let APP = {
  user: { name:'', age:'', class:'', goal:'' },
  subjects: [],       // {name, difficulty}
  schedule: [],       // {type, name, difficulty, startMin, endMin, durationSec, done}
  currentIdx: 0,
  timerInterval: null,
  remaining: 0,
  totalDuration: 0,
  paused: false,
  musicOn: true,
  musicType: 'binaural',
  audioCtx: null,
  gainNode: null,
  activeNodes: [],
  streak: 0,
  elapsedSec: 0,
  elapsedInterval: null,
};

let DIFF = {
  weak:   { mins:60, label:'Weak',   icon:'😰', color:'#EF4444', badge:'badge-weak' },
  medium: { mins:40, label:'Medium', icon:'😐', color:'#F59E0B', badge:'badge-medium' },
  strong: { mins:25, label:'Strong', icon:'💪', color:'#10B981', badge:'badge-strong' },
};

let MUSIC_META = {
  binaural: { name:'Binaural Beats', icon:'🧠', type:'40Hz Gamma • Deep Focus', breakName:'Theta Waves', breakIcon:'🌙' },
  lofi:     { name:'Lo-Fi Chill',    icon:'☕', type:'Warm Beats • Relaxed',    breakName:'Ambient Lofi',  breakIcon:'🌸' },
  deep:     { name:'Deep Focus',     icon:'🌊', type:'Drone Ambient • Flow State',breakName:'Soft Drones', breakIcon:'🌊' },
  nature:   { name:'Nature Sounds',  icon:'🌿', type:'Forest Ambience • Calm',  breakName:'Rain Forest',   breakIcon:'🌧' },
  rain:     { name:'Rain & Thunder', icon:'🌧️', type:'Heavy Rain • Cozy',       breakName:'Light Rain',    breakIcon:'🌦' },
  silence:  { name:'Silence',        icon:'🤫', type:'No music • Pure focus',   breakName:'Silence',       breakIcon:'🤫' },
};

let selectedDiff = 'medium';

/* ══════════════════════════════════════════════════════════
   NAVIGATION
══════════════════════════════════════════════════════════ */
function goTo(id) {
  document.querySelectorAll('.screen').forEach(s => {
    s.classList.remove('active');
    s.classList.remove('exit');
  });
  document.getElementById(id).classList.add('active');
  window.scrollTo(0,0);
}

/* ══════════════════════════════════════════════════════════
   SCREEN 1 — WELCOME
══════════════════════════════════════════════════════════ */
function submitWelcome() {
  let name = document.getElementById('inp-name').value.trim();
  let age  = document.getElementById('inp-age').value.trim();
  let cls  = document.getElementById('inp-class').value.trim();
  let goal = document.getElementById('inp-goal').value.trim();

  if (!name) { shakeEl('inp-name'); toast('⚠️','Please enter your name','amber'); return; }
  if (!cls)  { shakeEl('inp-class'); toast('⚠️','Please enter your class','amber'); return; }

  APP.user = { name, age, class:cls, goal };
  saveLocal();
  unlockAudio();

  document.getElementById('subj-greeting').textContent = `Hey ${name}! 👋 Add Your Subjects`;
  goTo('screen-subjects');
  toast('👋', `Welcome ${name}! Let's build your perfect study plan.`, 'violet');
}

/* ══════════════════════════════════════════════════════════
   SCREEN 2 — SUBJECTS
══════════════════════════════════════════════════════════ */
function setDiff(d) {
  selectedDiff = d;
  ['weak','medium','strong'].forEach(x => {
    let el = document.getElementById('dc-'+x);
    el.className = `diff-card diff-card-${x}${x===d?' selected':''}`;
  });
}

function addSubject() {
  let inp = document.getElementById('inp-subject');
  let name = inp.value.trim();
  if (!name) { shakeEl('inp-subject'); toast('📌','Enter a subject name','amber'); return; }
  if (APP.subjects.length >= 12) { toast('⚠️','Max 12 subjects allowed','amber'); return; }
  if (APP.subjects.some(s => s.name.toLowerCase()===name.toLowerCase())) {
    toast('⚠️','Subject already added','amber'); return;
  }

  APP.subjects.push({ name, difficulty: selectedDiff });
  inp.value = '';
  setDiff('medium');
  renderSubjectList();
  updateSummary();
  toast('✅', `${name} added! (${DIFF[selectedDiff].label})`, 'cyan');
}

function removeSubject(i) {
  let name = APP.subjects[i].name;
  APP.subjects.splice(i, 1);
  renderSubjectList();
  updateSummary();
  toast('🗑️', `${name} removed`, 'amber');
}

function renderSubjectList() {
  let list = document.getElementById('subj-list');
  let empty = document.getElementById('subj-empty');
  let footer = document.getElementById('subj-footer');

  if (APP.subjects.length === 0) {
    list.style.display = 'none';
    empty.style.display = 'block';
    footer.style.display = 'none';
    return;
  }
  list.style.display = 'flex';
  empty.style.display = 'none';
  footer.style.display = 'flex';
  list.innerHTML = '';

  APP.subjects.forEach((s, i) => {
    let d = DIFF[s.difficulty];
    let el = document.createElement('div');
    el.className = 'subj-item';
    el.style.animationDelay = (i * 0.04) + 's';
    el.innerHTML = `
      <div class="subj-num">${i+1}</div>
      <div class="subj-info">
        <div class="subj-name">${s.name}</div>
        <div class="subj-meta">${d.icon} ${d.label} · ${d.mins} min session</div>
      </div>
      <span class="badge ${d.badge}">${d.label}</span>
      <button class="subj-remove" onclick="removeSubject(${i})" title="Remove">×</button>
    `;
    list.appendChild(el);
  });
}

function goToSettings() {
  if (APP.subjects.length === 0) { toast('📚','Add at least one subject first!','amber'); return; }
  updateSummary();
  goTo('screen-settings');
}

/* ══════════════════════════════════════════════════════════
   SCREEN 3 — SETTINGS
══════════════════════════════════════════════════════════ */
function setTime(val) {
  document.getElementById('inp-start').value = val;
  document.querySelectorAll('.preset-chip').forEach(c => {
    c.classList.toggle('active', c.textContent.replace(' AM','').replace(' PM','') === val.replace(':00','').replace('06','6 AM').replace('09','9 AM').replace('14','2 PM').replace('18','6 PM'));
  });
  updateSummary();
}

function selectMusic(type) {
  APP.musicType = type;
  document.querySelectorAll('.music-card').forEach(c => c.classList.remove('selected'));
  document.getElementById('mc-'+type).classList.add('selected');
  updateMusicStrip();
}

function updateMusicStrip() {
  let m = MUSIC_META[APP.musicType] || MUSIC_META.binaural;
  let msIcon = document.getElementById('ms-icon');
  let msName = document.getElementById('ms-name');
  let msType = document.getElementById('ms-type');
  if (msIcon) msIcon.textContent = m.icon;
  if (msName) msName.textContent = m.name;
  if (msType) msType.textContent = m.type;
}

function updateSummary() {
  let breakMins = parseInt(document.getElementById('inp-break')?.value||10);
  let revMins   = parseInt(document.getElementById('inp-revision')?.value||25);
  let timeVal   = document.getElementById('inp-start')?.value || '09:00';
  let [hh,mm]   = timeVal.split(':').map(Number);
  let startMin  = hh*60+mm;

  let studyMins = APP.subjects.reduce((t,s) => t+DIFF[s.difficulty].mins, 0);
  let breakTotal= APP.subjects.length * breakMins;
  let total     = studyMins + breakTotal + revMins;
  let endMin    = startMin + total;
  let eh = Math.floor(endMin/60)%24, em = endMin%60;
  let ampm = eh>=12?'PM':'AM'; let eh12 = eh%12||12;
  let h = Math.floor(total/60), m = total%60;

  let sv = document.getElementById('sum-total');
  let sc = document.getElementById('sum-subjects');
  let sb = document.getElementById('sum-breaks');
  let se = document.getElementById('sum-end');
  if (sv) sv.textContent = h>0?`${h}h ${m}m`:`${m}m`;
  if (sc) sc.textContent = APP.subjects.length;
  if (sb) sb.textContent = breakTotal+'m';
  if (se) se.textContent = `${eh12}:${String(em).padStart(2,'0')} ${ampm}`;
}

/* ══════════════════════════════════════════════════════════
   GENERATE TIMETABLE
══════════════════════════════════════════════════════════ */
function generateTimetable() {
  let timeVal   = document.getElementById('inp-start').value || '09:00';
  let breakMins = Math.max(1, parseInt(document.getElementById('inp-break').value)||10);
  let revMins   = Math.max(5, parseInt(document.getElementById('inp-revision').value)||25);
  let [hh, mm]  = timeVal.split(':').map(Number);
  let startMin  = hh*60+mm;

  let cursor = startMin;
  APP.schedule = [];
  APP.currentIdx = 0;
  APP.elapsedSec = 0;

  APP.subjects.forEach((s, i) => {
    let dur = DIFF[s.difficulty].mins;
    APP.schedule.push({ type:'study', name:s.name, difficulty:s.difficulty,
      startMin:cursor, endMin:cursor+dur, durationSec:dur*60, done:false });
    cursor += dur;
    if (i < APP.subjects.length-1) {
      APP.schedule.push({ type:'break', name:'Break', startMin:cursor,
        endMin:cursor+breakMins, durationSec:breakMins*60, done:false });
      cursor += breakMins;
    }
  });

  APP.schedule.push({ type:'revision', name:'Revision', startMin:cursor,
    endMin:cursor+revMins, durationSec:revMins*60, done:false });
  cursor += revMins;

  loadStreak();
  saveLocal();

  buildSidebar(cursor);
  updateTopBar();
  updateMusicStrip();

  goTo('screen-timetable');
  setTimeout(() => startSession(), 300);
  toast('🚀', `Timetable ready! Let's go, ${APP.user.name}!`, 'violet');
}

/* ══════════════════════════════════════════════════════════
   SIDEBAR BUILDER
══════════════════════════════════════════════════════════ */
function minToTime(m) {
  let h = Math.floor(m/60)%24, min = m%60;
  let ampm = h>=12?'PM':'AM'; let h12 = h%12||12;
  return `${h12}:${String(min).padStart(2,'0')} ${ampm}`;
}

function buildSidebar(endCursor) {
  let list = document.getElementById('sidebar-list');
  let endLbl = document.getElementById('sched-end-time');
  if (endLbl) endLbl.textContent = `Ends ${minToTime(endCursor)}`;
  list.innerHTML = '';

  APP.schedule.forEach((item, i) => {
    if (item.type === 'break') {
      let el = document.createElement('div');
      el.className = 'sched-break-line';
      el.innerHTML = `<span class="sched-break-text">☕ ${item.durationSec/60}min break</span>`;
      list.appendChild(el);
      return;
    }

    let el = document.createElement('div');
    el.className = 'sched-item' + (i===0?' active-item':'');
    el.id = `si-${i}`;
    let icon = item.type==='revision' ? '🔁' :
                 item.difficulty==='weak'?'📕':item.difficulty==='medium'?'📙':'📗';
    let badgeHtml = item.type==='revision'
      ? `<span class="badge badge-violet" style="font-size:0.6rem;padding:2px 8px;">REVISION</span>`
      : `<span class="badge ${DIFF[item.difficulty].badge}" style="font-size:0.6rem;padding:2px 8px;">${DIFF[item.difficulty].label}</span>`;

    el.innerHTML = `
      <div class="sched-check" id="ck-${i}"></div>
      <div class="sched-info">
        <div class="sched-name">${icon} ${item.name} ${badgeHtml}</div>
        <div class="sched-meta">${minToTime(item.startMin)} – ${minToTime(item.endMin)}</div>
      </div>
      <div class="sched-dur mono">${item.durationSec/60}m</div>
    `;
    list.appendChild(el);
  });

  // Streak
  let sd = document.getElementById('streak-display');
  let snum = document.getElementById('streak-num');
  let sc = document.getElementById('streak-chip');
  let ss = document.getElementById('stat-streak');
  if (APP.streak > 0) {
    if (sd) { sd.style.display='flex'; snum.textContent = APP.streak; }
    if (sc) { sc.style.display='flex'; ss.textContent = APP.streak+'🔥'; }
  }
}

/* ══════════════════════════════════════════════════════════
   SESSION ENGINE
══════════════════════════════════════════════════════════ */
function startSession() {
  clearInterval(APP.timerInterval);
  if (APP.currentIdx >= APP.schedule.length) { finishAll(); return; }

  let item = APP.schedule[APP.currentIdx];
  APP.remaining = item.durationSec;
  APP.totalDuration = item.durationSec;
  APP.paused = false;
  document.getElementById('btn-pause').innerHTML = '⏸ Pause';

  updateSessionUI(item);
  startMusicForSession(item.type);
  updateNowBand(item);

  APP.timerInterval = setInterval(() => {
    if (APP.paused) return;
    APP.remaining--;
    APP.elapsedSec++;
    updateTimerRing();
    updateElapsed();
    if (APP.remaining <= 0) {
      clearInterval(APP.timerInterval);
      sessionDone();
    }
  }, 1000);
}

function updateSessionUI(item) {
  let card  = document.getElementById('session-card');
  let badge = document.getElementById('session-badge');
  let name  = document.getElementById('sess-name');
  let range = document.getElementById('sess-range');
  let ctx   = document.getElementById('diff-context');
  let prog  = document.getElementById('ring-prog');
  let glow  = document.getElementById('ring-glow');

  // Mode styling
  if (item.type === 'break') {
    card.className = 'session-card break-mode';
    badge.className = 'session-type-badge break-badge';
    badge.innerHTML = '☕ BREAK TIME';
    name.textContent = 'Rest & Recharge';
    ctx.innerHTML = '';
    prog.style.stroke = '#06B6D4';
    glow.style.stroke = '#06B6D4';
    document.getElementById('ring-time').style.color = '#22d3ee';
  } else if (item.type === 'revision') {
    card.className = 'session-card revision-mode';
    badge.className = 'session-type-badge revision-badge';
    badge.innerHTML = '🔁 REVISION';
    name.textContent = 'Revision Time';
    ctx.innerHTML = `<span style="color:var(--pink)">✨ Review everything you've studied today</span>`;
    prog.style.stroke = '#EC4899';
    glow.style.stroke = '#EC4899';
    document.getElementById('ring-time').style.color = '';
  } else {
    card.className = 'session-card';
    badge.className = 'session-type-badge study-badge';
    badge.innerHTML = '📖 STUDY SESSION';
    name.textContent = item.name;
    let d = DIFF[item.difficulty];
    ctx.innerHTML = `${d.icon} <span style="color:var(--text-3)">${d.label} level •</span> <span style="color:${d.color};font-weight:600">${d.mins} min session</span>`;
    prog.style.stroke = '#8B5CF6';
    glow.style.stroke = '#8B5CF6';
    document.getElementById('ring-time').style.color = '';
  }
  name.textContent = item.type==='break'?'Rest & Recharge':name.textContent;
  range.textContent = `${minToTime(item.startMin)} → ${minToTime(item.endMin)}`;
  updateTimerRing();
}

function updateNowBand(item) {
  let band = document.getElementById('now-band-text');
  if (!band) return;
  if (item.type==='break') band.textContent = '☕ Break time — relax and breathe';
  else if (item.type==='revision') band.textContent = '🔁 Revision session — consolidate your knowledge';
  else band.textContent = `📖 Now studying: ${item.name}`;
}

function updateTimerRing() {
  let circ = 615.75;
  let pct  = APP.remaining / APP.totalDuration;
  let offset = circ * (1 - pct);
  document.getElementById('ring-prog').style.strokeDashoffset = offset;
  document.getElementById('ring-glow').style.strokeDashoffset = offset;

  let m = Math.floor(APP.remaining/60);
  let s = APP.remaining%60;
  let timeEl = document.getElementById('ring-time');
  timeEl.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  timeEl.className = 'ring-time' + (APP.remaining<=30&&APP.schedule[APP.currentIdx]?.type!=='break'?' warning':'');

  let p = Math.round(pct*100);
  document.getElementById('ring-pct').textContent = p+'% remaining';
}

function updateElapsed() {
  let min = Math.floor(APP.elapsedSec/60);
  document.getElementById('stat-elapsed').textContent = min+'m';
}

function updateTopBar() {
  let total = APP.schedule.filter(s=>s.type!=='break').length;
  document.getElementById('stat-total').textContent = total;
  let done = APP.schedule.filter(s=>s.type!=='break'&&s.done).length;
  document.getElementById('stat-done').textContent = done;
  let pct = total>0 ? (done/total*100) : 0;
  document.getElementById('master-bar').style.width = pct+'%';
}

function sessionDone() {
  playAlarm(false);
  let item = APP.schedule[APP.currentIdx];
  item.done = true;

  // Update sidebar
  let si = document.getElementById(`si-${APP.currentIdx}`);
  if (si) { si.classList.add('done-item'); si.classList.remove('active-item'); }
  let ck = document.getElementById(`ck-${APP.currentIdx}`);
  if (ck) ck.textContent = '✓';

  updateTopBar();

  // Show motivation for non-break sessions
  if (item.type !== 'break') {
    let doneCount = APP.schedule.filter(s=>s.type!=='break'&&s.done).length;
    let totalCount= APP.schedule.filter(s=>s.type!=='break').length;
    showMotivation(item, doneCount, totalCount);
  }

  APP.currentIdx++;
  setTimeout(() => {
    // Highlight next in sidebar
    let next = document.getElementById(`si-${APP.currentIdx}`);
    if (next) next.classList.add('active-item');
    startSession();
  }, 1500);
}

function togglePause() {
  APP.paused = !APP.paused;
  let btn = document.getElementById('btn-pause');
  if (APP.paused) {
    btn.innerHTML = '▶ Resume';
    stopMusic();
    toast('⏸','Session paused — take a breath!','amber');
  } else {
    btn.innerHTML = '⏸ Pause';
    let item = APP.schedule[APP.currentIdx];
    if (item) startMusicForSession(item.type);
    toast('▶','Resumed! Let\'s keep going 💪','cyan');
  }
}

function skipSession() {
  clearInterval(APP.timerInterval);
  sessionDone();
  toast('⏭','Session skipped','amber');
}

function markCurrentDone() {
  if (APP.schedule[APP.currentIdx]) skipSession();
}

/* ══════════════════════════════════════════════════════════
   MOTIVATION SYSTEM
══════════════════════════════════════════════════════════ */
let MOTIV = [
  ['🔥','You\'re on absolute fire! Keep that energy!'],
  ['⚡','Unstoppable! That\'s the StudyFlow spirit!'],
  ['🎯','Nailed it! One step closer to your goal!'],
  ['💡','Brilliant work! Knowledge is building up!'],
  ['🚀','To the stars! You\'re dominating today!'],
  ['🏆','Champion behaviour! Stay in the zone!'],
  ['💪','Pure strength and focus — impressive!'],
  ['🧠','Big brain energy! You\'re crushing it!'],
  ['🌟','Star student! Your effort is showing!'],
  ['🎉','That\'s what dedication looks like! Yes!'],
];

function showMotivation(item, done, total) {
  let m = MOTIV[(done-1) % MOTIV.length];
  toast(m[0], m[1], 'violet');

  if (done === total) {
    setTimeout(finishAll, 800);
  }
}

/* ══════════════════════════════════════════════════════════
   FINISH / CELEBRATION
══════════════════════════════════════════════════════════ */
function finishAll() {
  stopMusic();
  playAlarm(true);
  saveStreakToday();
  spawnConfetti();

  let studiedMins = APP.schedule.filter(s=>s.type!=='break').reduce((t,s)=>t+s.durationSec,0)/60;
  let h=Math.floor(studiedMins/60), m=Math.round(studiedMins%60);
  let timeStr = h>0?`${h}h ${m}m`:`${m}m`;

  document.getElementById('cel-emoji').textContent = '🏆';
  document.getElementById('cel-title').innerHTML = `<span class="grad-text">You Crushed It, ${APP.user.name}!</span>`;
  document.getElementById('cel-msg').textContent = `Every subject. Every minute. Every effort counts. That's what champions do. You should be incredibly proud of yourself today! 🌟`;
  document.getElementById('cs-subjects').textContent = APP.subjects.length;
  document.getElementById('cs-time').textContent = timeStr;
  document.getElementById('cs-streak').textContent = APP.streak + '🔥';
  document.getElementById('cel-overlay').classList.add('show');

  document.getElementById('master-bar').style.width = '100%';
  toast('🏆',`All done! Amazing work, ${APP.user.name}! 🎉`,'violet');
}

function closeCelebration() {
  document.getElementById('cel-overlay').classList.remove('show');
}

/* ══════════════════════════════════════════════════════════
   RESET
══════════════════════════════════════════════════════════ */
function confirmReset() {
  clearInterval(APP.timerInterval);
  stopMusic();
  APP.subjects = [];
  APP.schedule = [];
  APP.currentIdx = 0;
  renderSubjectList();
  goTo('screen-welcome');
}

/* ══════════════════════════════════════════════════════════
   AUDIO ENGINE
══════════════════════════════════════════════════════════ */
function unlockAudio() {
  if (!APP.audioCtx) {
    try { APP.audioCtx = new (window.AudioContext||window.webkitAudioContext)(); } catch(e){}
  }
  if (APP.audioCtx?.state==='suspended') APP.audioCtx.resume();
}

function stopMusic() {
  APP.activeNodes.forEach(n => { try { n.stop(); n.disconnect(); } catch(e){} });
  APP.activeNodes = [];
  if (APP.gainNode) { try { APP.gainNode.disconnect(); } catch(e){} APP.gainNode = null; }
}

function getVol() { return (document.getElementById('vol-range')?.value||35)/300; }

function updateVolume(v) {
  if (APP.gainNode) APP.gainNode.gain.value = v/300;
}

function startMusicForSession(type) {
  stopMusic();
  if (!APP.musicOn) return;
  unlockAudio();
  let ctx = APP.audioCtx;
  if (!ctx) return;

  let gain = ctx.createGain();
  gain.gain.value = getVol();
  gain.connect(ctx.destination);
  APP.gainNode = gain;

  switch(APP.musicType) {
    case 'binaural': playBinaural(ctx, gain, type==='break'?6:40, 220); break;
    case 'lofi':     playLofi(ctx, gain, type==='break'); break;
    case 'deep':     playDeep(ctx, gain, type==='break'); break;
    case 'nature':   playNature(ctx, gain); break;
    case 'rain':     playRain(ctx, gain); break;
    case 'silence':  break;
  }
}

function playBinaural(ctx, gain, beatFreq, base) {
  let merger = ctx.createChannelMerger(2);
  merger.connect(gain);
  [0,1].forEach(ch => {
    let osc = ctx.createOscillator();
    let g = ctx.createGain();
    g.gain.value = 0.12;
    osc.frequency.value = ch===0 ? base : base+beatFreq;
    osc.type = 'sine';
    osc.connect(g);
    g.connect(merger, 0, ch);
    osc.start();
    APP.activeNodes.push(osc);
  });
}

function playLofi(ctx, gain, isBreak) {
  let freqs = isBreak ? [220,277,330] : [220,277,330,440,554];
  freqs.forEach((f,i) => {
    let osc = ctx.createOscillator();
    let g = ctx.createGain();
    let lfo = ctx.createOscillator();
    let lfoGain = ctx.createGain();
    lfo.frequency.value = 0.3+i*0.1;
    lfoGain.gain.value = f * 0.002;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.type = 'triangle';
    osc.frequency.value = f;
    g.gain.value = 0.06 / (i+1);
    osc.connect(g); g.connect(gain);
    osc.start(); lfo.start();
    APP.activeNodes.push(osc, lfo);
  });
}

function playDeep(ctx, gain, isBreak) {
  [60,90,120,180].forEach((f,i) => {
    let osc = ctx.createOscillator();
    let g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = isBreak ? f*0.75 : f;
    g.gain.value = 0.08/(i+1);
    osc.connect(g); g.connect(gain);
    osc.start();
    APP.activeNodes.push(osc);
  });
  // Sub bass pulse
  let sub = ctx.createOscillator();
  let sg = ctx.createGain();
  sub.type = 'sine'; sub.frequency.value = 40;
  sg.gain.value = 0.04;
  sub.connect(sg); sg.connect(gain); sub.start();
  APP.activeNodes.push(sub);
}

function playNature(ctx, gain) {
  // Pink noise (nature sound)
  let buf = ctx.createBuffer(1, ctx.sampleRate*3, ctx.sampleRate);
  let data = buf.getChannelData(0);
  let b0=0,b1=0,b2=0;
  for (let i=0;i<data.length;i++) {
    let wn = Math.random()*2-1;
    b0=0.99886*b0+wn*0.0555179; b1=0.99332*b1+wn*0.0750759; b2=0.96900*b2+wn*0.1538520;
    data[i]=(b0+b1+b2+wn*0.0)-data[i]*0.003;
  }
  let src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  let filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = 600; filter.Q.value = 0.5;
  src.connect(filter); filter.connect(gain); src.start();
  APP.activeNodes.push(src);
}

function playRain(ctx, gain) {
  // Rain: white noise with heavy filter
  let buf = ctx.createBuffer(1, ctx.sampleRate*2, ctx.sampleRate);
  let data = buf.getChannelData(0);
  for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
  let src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  let f1 = ctx.createBiquadFilter();
  f1.type='lowpass'; f1.frequency.value=800;
  let f2 = ctx.createBiquadFilter();
  f2.type='highpass'; f2.frequency.value=200;
  src.connect(f1); f1.connect(f2); f2.connect(gain); src.start();
  APP.activeNodes.push(src);
  // Occasional thunder rumble
  setInterval(() => {
    if (!APP.musicOn||!APP.gainNode) return;
    if (Math.random()<0.15) {
      let osc = ctx.createOscillator();
      let g = ctx.createGain();
      osc.type='sine'; osc.frequency.value=60+Math.random()*30;
      g.gain.setValueAtTime(0,ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.15,ctx.currentTime+0.3);
      g.gain.linearRampToValueAtTime(0,ctx.currentTime+2);
      osc.connect(g); g.connect(APP.gainNode);
      osc.start(); osc.stop(ctx.currentTime+2.5);
    }
  }, 8000);
}

function playAlarm(isFinal) {
  unlockAudio();
  let ctx = APP.audioCtx; if (!ctx) return;
  let now = ctx.currentTime;
  let tones = isFinal ? [523,659,784,1047,1319] : [880,1047,880,1175];
  tones.forEach((freq,i) => {
    let osc = ctx.createOscillator();
    let g = ctx.createGain();
    osc.type = isFinal?'sine':'square';
    osc.frequency.value = freq;
    osc.connect(g); g.connect(ctx.destination);
    let t = now + i*0.2;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.25, t+0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t+0.45);
    osc.start(t); osc.stop(t+0.5);
  });
}

function toggleMusic() {
  APP.musicOn = !APP.musicOn;
  if (APP.musicOn) { musicOnOff(true); } else { musicOnOff(false); }
}
function musicOnOff(on) {
  APP.musicOn = on;
  document.getElementById('music-on-btn').className = 'toggle-pill-btn'+(on?' active':'');
  document.getElementById('music-off-btn').className = 'toggle-pill-btn'+(on?'':' active');
  if (on) {
    unlockAudio();
    let item = APP.schedule[APP.currentIdx];
    if (item) startMusicForSession(item.type);
    toast('🎵','Music on — focus mode activated!','cyan');
  } else {
    stopMusic();
    toast('🤫','Music off — pure silence','amber');
  }
}

/* ══════════════════════════════════════════════════════════
   TOAST SYSTEM
══════════════════════════════════════════════════════════ */
let colorMap = { violet:'toast-left-v', cyan:'toast-left-c', emerald:'toast-left-e', amber:'toast-left-a' };
function toast(icon, msg, color='violet') {
  let wrap = document.getElementById('toast-wrap');
  let el = document.createElement('div');
  el.className = 'toast-item';
  el.innerHTML = `<div class="toast-left ${colorMap[color]||'toast-left-v'}"></div><span class="toast-icon">${icon}</span><span>${msg}</span>`;
  wrap.appendChild(el);
  setTimeout(() => {
    el.classList.add('removing');
    setTimeout(() => el.remove(), 350);
  }, 3500);
  // Max 3 toasts
  while (wrap.children.length > 3) wrap.firstChild.remove();
}

/* ══════════════════════════════════════════════════════════
   CONFETTI
══════════════════════════════════════════════════════════ */
function spawnConfetti() {
  let colors = ['#8B5CF6','#EC4899','#06B6D4','#10B981','#F59E0B','#f472b6','#a78bfa'];
  let wrap = document.getElementById('confetti-wrap');
  for (let i=0;i<90;i++) {
    setTimeout(() => {
      let el = document.createElement('div');
      el.className = 'c-piece';
      el.style.cssText = `
        left:${Math.random()*100}vw;
        width:${5+Math.random()*8}px;
        height:${10+Math.random()*14}px;
        background:${colors[Math.floor(Math.random()*colors.length)]};
        animation-duration:${2+Math.random()*2.5}s;
        animation-delay:${Math.random()*0.8}s;
        border-radius:${Math.random()>0.5?'50%':'3px'};
      `;
      wrap.appendChild(el);
      setTimeout(()=>el.remove(), 4000);
    }, i*25);
  }
}

/* ══════════════════════════════════════════════════════════
   STREAK & PERSISTENCE
══════════════════════════════════════════════════════════ */
function loadStreak() {
  let today = new Date().toDateString();
  let last  = localStorage.getItem('sf_last');
  let yest  = new Date(Date.now()-86400000).toDateString();
  let s = parseInt(localStorage.getItem('sf_streak')||'0');
  if (last===yest) s++;
  else if (last!==today) s=1;
  APP.streak = s;
}

function saveStreakToday() {
  localStorage.setItem('sf_last', new Date().toDateString());
  localStorage.setItem('sf_streak', APP.streak);
}

function saveLocal() {
  try { localStorage.setItem('sf_user', JSON.stringify(APP.user)); } catch(e){}
}

function loadLocal() {
  try {
    let u = localStorage.getItem('sf_user');
    if (u) {
      let p = JSON.parse(u);
      APP.user = p;
      document.getElementById('inp-name').value = p.name||'';
      document.getElementById('inp-age').value  = p.age||'';
      document.getElementById('inp-class').value= p.class||'';
      document.getElementById('inp-goal').value = p.goal||'';
    }
  } catch(e){}
}

/* ══════════════════════════════════════════════════════════
   HELPERS
══════════════════════════════════════════════════════════ */
function shakeEl(id) {
  let el = document.getElementById(id);
  el.classList.add('shake','error');
  setTimeout(()=>el.classList.remove('shake','error'), 700);
}

/* ══════════════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  loadLocal();
  ['inp-break','inp-revision','inp-start'].forEach(id => {
    let el = document.getElementById(id);
    if (el) el.addEventListener('input', updateSummary);
  });
  // Keyboard shortcut
  document.addEventListener('keydown', e => {
    if (e.code==='Space' && document.getElementById('screen-timetable').classList.contains('active')) {
      e.preventDefault();
      togglePause();
    }
  });
});