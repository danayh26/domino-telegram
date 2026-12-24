// ===== PEGA AQUÍ TUS DATOS DE SUPABASE =====
const SUPABASE_URL = "https://dnamgruvifhbwpbzgrfk.supabase.co";
const SUPABASE_KEY = "sb_publishable_OvXD9lLEmHASBpBtOC1HLw_J6aLYIhK"; // clave pública
// Enlace de tu Mini App según BotFather
const APP_LINK = "https://t.me/qvadomino_bot";
const CAPICUA_BONUS = 0;

const tg = window.Telegram.WebApp;
tg.ready(); tg.expand();
try { tg.setHeaderColor('#082f25'); tg.disableVerticalSwipes(); } catch (e) {}
try {
  tg.onEvent('viewportChanged', () => {
    if (g?.chain) drawChainCanvas(g.chain);
  });
} catch (e) {}
window.addEventListener('resize', () => {
  if (g?.chain) drawChainCanvas(g.chain);
});

const $ = id => document.getElementById(id);
const user = tg.initDataUnsafe?.user;
const myName = (user?.first_name || 'Jugador').slice(0, 20);
const ALL = [];
for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) ALL.push(`${a}${b}`);

const svgDrink = (label, body, fill, cap = '#d9b44a', extra = '') =>
  'data:image/svg+xml;utf8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-label="${label}">` +
    `<ellipse cx="32" cy="56" rx="16" ry="4" fill="#00000055"/>` +
    `${body}` +
    `<rect x="20" y="18" width="24" height="34" rx="6" fill="${fill}" stroke="#191c1f" stroke-width="2.5"/>` +
    `<rect x="24" y="11" width="16" height="8" rx="3" fill="${cap}" stroke="#191c1f" stroke-width="2"/>` +
    `${extra}</svg>`
  );

const DRINKS = {
  pru: svgDrink('Pru en pomo', '', '#7c3f1d', '#d97706',
    '<rect x="22" y="28" width="20" height="14" rx="2" fill="#f4efe2" opacity=".9"/>'),
  guarapo: svgDrink('Guarapo en vaso', '', '#94b83d', '#dce8b5',
    '<path d="M22 24h20v24a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4z" fill="#a3c644" stroke="#191c1f" stroke-width="2"/>'),
  cerveza: svgDrink('Cerveza en lata', '', '#d49b27', '#e5e7eb',
    '<rect x="20" y="20" width="24" height="7" fill="#fff8e7"/>'),
  pina: svgDrink('Piña colada', '', '#f7d147', '#4ade80',
    '<circle cx="42" cy="20" r="6" fill="#f59e0b" stroke="#191c1f" stroke-width="1.8"/><path d="M36 12l-6 14" stroke="#ef4444" stroke-width="3"/>'),
  cafe: svgDrink('Café', '', '#3b2316', '#5c3824',
    '<path d="M44 26h6a6 6 0 0 1 0 12h-6" fill="none" stroke="#3b2316" stroke-width="4"/>'),
  biberon: svgDrink('Leche en biberón', '', '#f8fafc', '#60a5fa',
    '<path d="M26 11l6-8 6 8z" fill="#fde68a" stroke="#191c1f" stroke-width="2"/>')
};

const pref = JSON.parse(localStorage.qv_pref || 'null') || {
  nick: myName, frame: 'classic', drink: 'pru', music: 'off',
  coins: 250, gems: 10, streak: 1, plays: 0, effectUnlocked: false, mute: false
};

let sess, uid, room, me = -1, host, seats = {}, g, hand = [], hands = {}, version = -1, seen = '', sel = null, busy = false, settling = false;
let audioCtx, musicTimer, turnTimerId, turnLeft = 100, lastTurnKey = '', countedHand = false, toastedMatch = false;

const key = t => [...t].sort().join('');
const pts = h => h.reduce((s, t) => s + +t[0] + +t[1], 0);
const ends = c => c.length ? [c[0][0], c[c.length - 1][1]] : null;
function sides(t, c) {
  const e = ends(c);
  if (!e) return { L: false, R: !g.must66 || t === '66' };
  return { L: t.includes(e[0]), R: t.includes(e[1]) };
}
const playable = t => { const s = sides(t, g.chain || []); return s.L || s.R; };
function blocked(c) {
  const e = ends(c), used = new Set(c.map(key));
  return ALL.every(t => used.has(t) || (!t.includes(e[0]) && !t.includes(e[1])));
}
const say = text => { if ($('msg')) $('msg').textContent = text; if ($('hello')) $('hello').textContent = text; };
const fail = e => say('Error: ' + e.message);

function parseStartParam(raw) {
  if (!raw) return null;
  const m = String(raw).trim().toUpperCase().match(/^([A-Z0-9]{5})(?:-([0-3]))?$/);
  return m ? { code: m[1], seat: m[2] !== undefined ? +m[2] : null } : null;
}

// ----- Perfil, recompensas y audio -----
function savePref() { localStorage.qv_pref = JSON.stringify(pref); paintHud(); }
function setDrinkSlot(el, drinkKey) {
  if (!el) return;
  const src = DRINKS[drinkKey] || DRINKS.cafe;
  let img = el.querySelector('img');
  if (!img) {
    img = document.createElement('img');
    img.alt = '';
    el.replaceChildren(img);
  }
  img.src = src;
}
function paintHud() {
  if ($('coinsPill')) $('coinsPill').textContent = '🪙 ' + pref.coins;
  if ($('gemsPill')) $('gemsPill').textContent = '💎 ' + pref.gems;
  if ($('streakBadge')) $('streakBadge').textContent = '🔥 Racha ' + pref.streak;
  if ($('profileName')) $('profileName').textContent = pref.nick || myName;
  if ($('featuredStatus')) $('featuredStatus').textContent = pref.effectUnlocked ? 'Desbloqueado en inventario' : 'Efecto visual al cerrar';
  if ($('buyEffect')) $('buyEffect').textContent = pref.effectUnlocked ? 'Listo' : '🪙 500';
  if ($('soundToggle')) $('soundToggle').textContent = pref.mute ? '🔇' : '🔊';
  const lvl = Math.floor(pref.plays / 5) + 1;
  const league = lvl >= 10 ? 'Oro' : lvl >= 4 ? 'Plata' : 'Bronce';
  if ($('statsLine')) $('statsLine').textContent = `Nivel ${lvl} · Liga ${league} · ${pref.plays} partidas`;
  ['drink0', 'drink1', 'drink2', 'drink3'].forEach((id, idx) => {
    const seatIdx = me >= 0 ? (me + idx) % 4 : idx;
    const s = seats?.[seatIdx];
    setDrinkSlot($(id), idx === 0 ? pref.drink : (s?.drink || 'cafe'));
  });
}

function playSfx(type) {
  if (pref.mute) return;
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), gain = audioCtx.createGain();
    o.type = type === 'shuffle' ? 'triangle' : type === 'toast' ? 'sine' : 'square';
    o.frequency.value = type === 'shuffle' ? 190 : type === 'toast' ? 760 : 310;
    gain.gain.value = type === 'toast' ? 0.08 : 0.04;
    o.connect(gain); gain.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + (type === 'shuffle' ? 0.18 : 0.07));
  } catch (e) {}
}

function syncMusic() {
  clearInterval(musicTimer);
  if (pref.mute || pref.music === 'off') return;
  const notes = pref.music === 'pulse' ? [220, 277, 330, 277] : [196, 247, 294, 247];
  let step = 0;
  musicTimer = setInterval(() => {
    if (pref.mute || pref.music === 'off' || document.hidden) return;
    try {
      audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator(), gain = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = notes[step++ % notes.length];
      gain.gain.value = 0.015;
      o.connect(gain); gain.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + 0.16);
    } catch (e) {}
  }, pref.music === 'pulse' ? 650 : 1200);
}

function toastDrinks() {
  playSfx('toast');
  for (const id of ['drink0', 'drink2']) {
    const el = $(id);
    if (!el) continue;
    el.classList.remove('toast');
    void el.offsetWidth;
    el.classList.add('toast');
  }
}

function pushChat(text, sys = false) {
  const log = $('chatLog');
  if (!log) return;
  const d = document.createElement('div');
  d.className = 'chat-msg' + (sys ? ' sys' : '');
  d.textContent = text;
  log.append(d);
  log.scrollTop = log.scrollHeight;
}

function startTurnBar() {
  clearInterval(turnTimerId);
  turnLeft = 100;
  if ($('turnBar')) $('turnBar').style.width = '100%';
  turnTimerId = setInterval(() => {
    if (g?.status !== 'play') return;
    turnLeft = Math.max(0, turnLeft - 2.5);
    if ($('turnBar')) $('turnBar').style.width = turnLeft + '%';
  }, 500);
}

// ----- Conexión (sin librerías) -----
async function api(path, body, token) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(SUPABASE_URL + path, { method: 'POST', headers, body: JSON.stringify(body), signal: ctl.signal });
    const text = await res.text(), data = text ? JSON.parse(text) : null;
    if (!res.ok) throw Object.assign(new Error(data?.message || data?.msg || res.status), { code: res.status });
    return data;
  } finally { clearTimeout(timer); }
}
let renewing;
async function session() {
  if (sess && sess.expires_at > Date.now() / 1000 + 60) return;
  renewing ||= (async () => {
    sess = sess ? await api('/auth/v1/token?grant_type=refresh_token', { refresh_token: sess.refresh_token })
                : await api('/auth/v1/signup', {});
    localStorage.sb = JSON.stringify(sess);
  })().finally(() => { renewing = null; });
  await renewing;
}
const rpc = async (fn, args) => { await session(); return api('/rest/v1/rpc/' + fn, args, sess.access_token); };

async function sync() {
  const d = await rpc('get_room', { p_code: room });
  if (busy || d.version < version) return;
  const sig = JSON.stringify([d.version, d.seats]);
  if (sig !== seen) {
    if (d.version !== version) sel = null;
    seen = sig; version = d.version; me = d.me; host = d.host; seats = d.seats; g = d.game;
    hands = d.hands; hand = hands[me] || [];
    render();
  }
  await settle();
  botTurn();
}
async function poll() {
  try { if (!document.hidden) await sync(); }
  catch (e) { say('Sin conexión, reintentando…'); seen = ''; }
  setTimeout(poll, 1200);
}

// ----- Inicio -----
async function init() {
  paintHud();
  syncMusic();
  if (!SUPABASE_URL || !SUPABASE_KEY) return say('Faltan los datos de Supabase en app.js');
  sess = JSON.parse(localStorage.sb || 'null');
  await session();
  uid = sess.user.id;
  say('Hola, ' + (pref.nick || myName));
  $('create').disabled = $('join').disabled = false;
  const saved = sessionStorage.left ? null : (tg.initDataUnsafe?.start_param || localStorage.room);
  if (saved) join(saved).catch(fail);
}

async function create() {
  const code = await rpc('create_room', { p_game: { status: 'wait', target: +$('target').value, mode: $('mode').value, scores: [0, 0] } });
  await join(code);
}

// ----- Entrar o reconectar (soporta asiento de pareja) -----
async function join(code, preferredSeat = null) {
  const parsed = parseStartParam(code);
  const cleanCode = (parsed?.code || code).trim().toUpperCase();
  const seat = preferredSeat ?? parsed?.seat ?? null;
  if (!/^[A-Z0-9]{5}$/.test(cleanCode)) return say('El código tiene 5 caracteres');
  const args = { p_code: cleanCode, p_name: pref.nick || myName };
  if (seat !== null) args.p_seat = seat;
  await rpc('join_room', args);
  room = cleanCode; localStorage.room = cleanCode; delete sessionStorage.left;
  $('lobby').hidden = true; $('table').hidden = false;
  pushChat(seat !== null ? `Entraste a la sala ${room} (pareja)` : `Entraste a la sala ${room}`, true);
  poll();
}

// ----- Repartir (solo anfitrión) -----
function deal() {
  playSfx('shuffle');
  countedHand = false;
  toastedMatch = false;
  const deck = [...ALL];
  for (let i = 27; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const up = {};
  for (let i = 0; i < 4; i++) up[i] = deck.slice(i * 7, i * 7 + 7);
  const fresh = g.status === 'wait' || g.status === 'match';
  const starter = fresh ? [0, 1, 2, 3].find(i => up[i].includes('66')) : g.starter;
  send({
    status: 'play', target: g.target, mode: g.mode, scores: fresh ? [0, 0] : g.scores,
    starter, turn: starter, turnUid: seats[starter].uid, must66: fresh,
    counts: [7, 7, 7, 7], chain: [], msg: fresh ? 'Sale el doble 6' : 'Nueva mano'
  }, up);
}

// ----- Jugadas -----
async function send(game, newHands = {}) {
  if (busy) return;
  busy = true;
  const at = version;
  g = game; hands = { ...hands, ...newHands }; hand = hands[me] || [];
  render();
  try {
    await rpc('save_room', { p_code: room, p_version: at, p_game: game, p_hands: newHands });
    version = at + 1;
  } catch (e) { fail(e); version = -1; }
  busy = false; seen = '';
  if (g.status === 'count' || version < 0) await sync().catch(fail);
  else { render(); botTurn(); }
}
const advance = (n, from) => { n.turn = (from + 1) % 4; n.turnUid = seats[n.turn].uid; };

function play(t, side, who = me) {
  playSfx('clack');
  const c = [...(g.chain || [])], e = ends(c), fit = sides(t, c);
  let [a, b] = t;
  if (e && side === 'L') c.unshift(b === e[0] ? a + b : b + a);
  else if (e) c.push(a === e[1] ? a + b : b + a);
  else c.push(t);
  const rest = (hands[who] || []).filter(x => x !== t);
  const n = { ...g, first: g.chain?.length ? g.first : t, chain: c, counts: [...g.counts], must66: false, msg: '' };
  n.counts[who] = rest.length;
  if (!rest.length || blocked(c)) {
    Object.assign(n, { status: 'count', turnUid: '', out: rest.length ? -1 : who, last: who,
      capi: !rest.length && a !== b && !!e && e[0] !== e[1] && fit.L && fit.R });
  } else advance(n, who);
  sel = null;
  send(n, { [who]: rest });
}

function pass(who = me) {
  const n = { ...g, msg: (seats[who]?.name || 'Jugador') + ' pasó' };
  advance(n, who);
  send(n);
}

// ----- Bots (los mueve el teléfono del anfitrión) -----
let botWaiting = false;
function botTurn() {
  if (botWaiting || picking || !host || g?.status !== 'play' || !seats[g.turn]?.bot) return;
  botWaiting = true;
  setTimeout(() => {
    botWaiting = false;
    if (busy || picking || g.status !== 'play' || !seats[g.turn]?.bot) return;
    const who = g.turn, c = g.chain || [];
    const value = t => pts([t]) + (t[0] === t[1] ? 20 : 0);
    const best = (hands[who] || []).filter(playable).sort((a, b) => value(b) - value(a))[0];
    if (best) play(best, sides(best, c).R ? 'R' : 'L', who);
    else pass(who);
  }, 800);
}

// ----- Conteo (solo anfitrión) -----
async function settle() {
  if (!host || g?.status !== 'count' || settling) return;
  settling = true;
  try {
    const p = [0, 1, 2, 3].map(i => pts(hands[i] || []));
    const team = [p[0] + p[2], p[1] + p[3]];
    let w, starter = g.starter;
    if (g.out >= 0) { w = g.out % 2; starter = g.out; }
    else {
      w = team[0] === team[1] ? -1 : team[0] < team[1] ? 0 : 1;
      if (w >= 0) starter = g.last % 2 === w ? g.last : (g.last + 1) % 4;
    }
    const scores = [...g.scores];
    let won = 0;
    if (w >= 0) {
      won = (g.mode === 'todos' ? team[0] + team[1] : team[1 - w]) + (g.capi ? CAPICUA_BONUS : 0);
      scores[w] += won;
    }
    await rpc('save_room', { p_code: room, p_version: version, p_hands: {}, p_game: { ...g, scores, starter, winner: w, won, team,
      rest: [0, 1, 2, 3].map(i => (hands[i] || []).join(' ')), status: w >= 0 && scores[w] >= g.target ? 'match' : 'end' } });
  } catch (e) { fail(e); }
  settling = false;
}

// ----- Animaciones -----
let before = null;
const seatEl = i => document.querySelector(`[data-seat="${i}"]`);
function animate(c) {
  if (before && before.turn !== g.turn && g.msg?.endsWith('pasó')) {
    seatEl(before.turn)?.classList.add('passed');
  }
  before = { chain: c.map(key), counts: g.counts || [], turn: g.turn };
}

// ----- Revolver, escoger y conteo final -----
let shuffled = '', counted = '', picking = false, picked = 0, took = [], others;
function showEffects(c) {
  if (picking && g.status !== 'play') endPick();
  if (g.status === 'play' && !c.length && hand.length === 7 && shuffled !== hand.join()) {
    shuffled = hand.join(); startPick();
  }
}
function endPick() { picking = false; clearInterval(others); document.querySelector('.pick')?.remove(); }
function startPick() {
  endPick(); picking = true; picked = 0; took = [0, 0, 0, 0];
  const r = $('board').getBoundingClientRect(), box = document.createElement('div');
  box.className = 'pick';
  Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  const W = r.width - 24, H = r.height - 42;
  const tiles = Array.from({ length: 28 }, (_, i) => {
    const el = document.createElement('div');
    el.className = 'loose'; box.append(el);
    return { el, x: (i % 4) * W / 3, y: Math.floor(i / 4) * H / 6, a: 0, vx: 0, vy: 0, va: 0 };
  });
  document.body.append(box);
  // Revolver: dos manos dan vueltas y empujan las fichas, que chocan entre sí
  const start = performance.now();
  let stirred = false;
  const frame = now => {
    const t = (now - start) / 1000;
    if (!box.isConnected) return;
    const palms = t < 2.6 ? [0, Math.PI].map(p => [W / 2 + Math.cos(t * 5 + p) * W * .28, H / 2 + Math.sin(t * 5 + p) * H * .28, p]) : [];
    for (const q of tiles) {
      for (const [px, py] of palms) {
        const dx = q.x - px, dy = q.y - py, d = Math.hypot(dx, dy) || 1;
        if (d < 80) { const f = (80 - d) / 80; q.vx += (dx / d * .5 - dy / d * 2) * f; q.vy += (dy / d * .5 + dx / d * 2) * f; q.va += (Math.random() - .5) * 9 * f; }
      }
      for (const o of tiles) {
        const dx = q.x - o.x, dy = q.y - o.y, d = Math.hypot(dx, dy);
        const gap = t < 2.6 ? 32 : 48;
        if (o !== q && d < gap) { const f = (gap - d) / gap * (t < 2.6 ? .7 : 1.1); q.vx += dx / (d || 1) * f; q.vy += dy / (d || 1) * f; }
      }
      // La mano las recoge hacia el centro para que no se peguen a la orilla
      if (t < 2.6) { q.vx += (W / 2 - q.x) * .007; q.vy += (H / 2 - q.y) * .005; }
      q.vx *= .86; q.vy *= .86; q.va *= .86;
      q.x = Math.min(W - 9, Math.max(9, q.x + q.vx)); q.y = Math.min(H - 6, Math.max(6, q.y + q.vy)); q.a += q.va;
      q.el.style.transform = `translate(${q.x}px,${q.y}px) rotate(${q.a}deg)`;
    }
    if (t < 3.8) return requestAnimationFrame(frame);
    stirred = true; deal4();
  };
  requestAnimationFrame(frame);
  setTimeout(render); // soportes vacíos mientras se escoge
  const fly = (el, to) => {
    const a = el.getBoundingClientRect(), b = to.getBoundingClientRect();
    el.classList.remove('loose'); el.classList.add('gone');
    el.animate?.([{ transform: el.style.transform }, { transform: `translate(${b.x + b.width / 2 - a.x + new DOMMatrix(el.style.transform).e}px,${b.y + b.height / 2 - a.y + new DOMMatrix(el.style.transform).f}px)` }], { duration: 350 }).finished.then(() => el.remove());
  };
  // Los demás cogen al mismo tiempo que tú
  const deal4 = () => {
    others = setInterval(() => {
      for (const k of [1, 2, 3]) {
        const i = (me + k) % 4, free = box.querySelectorAll('.loose');
        if (took[i] < 7 && free.length > 7 - picked) { took[i]++; fly(free[Math.floor(Math.random() * free.length)], seatEl(i)); render(); }
      }
      if (picked === 7 && [1, 2, 3].every(k => took[(me + k) % 4] === 7)) { endPick(); render(); botTurn(); }
    }, 650);
  };
  const take = e => {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!stirred || picked >= 7 || !el?.classList.contains('loose') || el.parentNode !== box) return;
    picked++; navigator.vibrate?.(15); fly(el, $('hand')); render();
  };
  box.onpointerdown = box.onpointermove = take;
}
// Cuenta escrita de las fichas viradas que suman
function tally() {
  const v = g.rest.flatMap((list, i) => list && (g.mode === 'todos' || i % 2 !== g.winner) ? list.split(' ').map(t => pts([t])) : []);
  return g.winner < 0 ? '' : ` ${v.join(' + ') || 0} = ${v.reduce((a, b) => a + b, 0)}`;
}

// ----- Pantalla -----
const PIPS = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
function tileEl(t, horizontal, tag = 'div') {
  const el = document.createElement(tag);
  el.className = 'tile' + (horizontal ? ' h' : '');
  el.setAttribute('aria-label', t[0] + ' y ' + t[1]);
  el.innerHTML = [...t].map(v => '<span class="half">' +
    [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<i class="${PIPS[v].includes(i) ? 'on' : ''}"></i>`).join('') + '</span>').join('');
  return el;
}
function button(text, fn) {
  const b = document.createElement('button');
  b.textContent = text; b.onclick = fn;
  $('actions').append(b);
}
function status(us) {
  const n = Object.keys(seats).length;
  if (g.status === 'wait') return n < 4 ? `Sala ${room}: ${n}/4 jugadores` : 'Mesa completa';
  if (g.status === 'play') return (g.msg ? g.msg + '. ' : '') + (g.turn === me ? 'Te toca' : 'Juega ' + seats[g.turn]?.name);
  if (g.status === 'count') return 'Contando puntos…';
  const how = g.out >= 0 ? (g.capi ? '¡Capicúa! ' : 'Dominó. ') : 'Tranque. ';
  const tally = `(en mano: nosotros ${g.team[us]}, ellos ${g.team[1 - us]})`;
  if (g.winner < 0) return `${how}Empate, mano nula ${tally}`;
  let text = `${how}${g.winner === us ? 'Ganamos' : 'Ganan ellos'} +${g.won} ${tally}`;
  if (g.status === 'match') text += '. ¡Fin de la partida!' + (g.scores[1 - g.winner] === 0 ? ' ¡Pollona!' : '');
  return text;
}

function drawChainCanvas(c) {
  const board = $('board');
  let canvas = $('chainCanvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'chainCanvas';
    board.replaceChildren(canvas);
  }
  const wCanvas = Math.max(1, board.clientWidth);
  const hCanvas = Math.max(1, board.clientHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== wCanvas * dpr || canvas.height !== hCanvas * dpr) {
    canvas.width = wCanvas * dpr;
    canvas.height = hCanvas * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, wCanvas, hCanvas);

  ctx.save();
  if ($('arena')?.classList.contains('rotated')) {
    ctx.translate(wCanvas, hCanvas);
    ctx.rotate(Math.PI);
  }

  if (!c.length) { ctx.restore(); return; }

  const drawPips = (val, cx, cy, turned) => {
    const coords = {
      0: [], 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]],
      4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
      6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]
    }[+val] || [];
    ctx.fillStyle = '#1b2220';
    coords.forEach(([ox, oy]) => {
      ctx.beginPath();
      const [px, py] = turned ? [oy, -ox] : [ox, oy];
      ctx.arc(cx + px * 4, cy + py * 4, 1.45, 0, Math.PI * 2);
      ctx.fill();
    });
  };

  const drawTile = (t, x, y, horiz) => {
    const w = horiz ? 32 : 17;
    const h = horiz ? 17 : 32;

    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath();
    ctx.roundRect(x - w / 2 + .8, y - h / 2 + 1.2, w, h, 3.5);
    ctx.fill();

    ctx.fillStyle = '#f5f0e2';
    ctx.strokeStyle = '#3c4441';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 3.5);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    if (horiz) {
      ctx.moveTo(x, y - h / 2 + 2);
      ctx.lineTo(x, y + h / 2 - 2);
      ctx.stroke();
      drawPips(t[0], x - w * 0.25, y, true);
      drawPips(t[1], x + w * 0.25, y, true);
    } else {
      ctx.moveTo(x - w / 2 + 2, y);
      ctx.lineTo(x + w / 2 - 2, y);
      ctx.stroke();
      drawPips(t[0], x, y - h * 0.25);
      drawPips(t[1], x, y + h * 0.25);
    }
    return { w, h };
  };

  // Fila a lo largo de la mesa: corre arriba y abajo desde la salida y dobla en los extremos
  const K = Math.min(1.3, wCanvas / 200), W = wCanvas / K, H = hCanvas / K;
  ctx.scale(K, K);
  const S = 17, L = 32, G = 0, pad = 8;
  const found = c.findIndex(t => key(t) === key(g.first || '66'));
  const a = found < 0 ? Math.floor(c.length / 2) : found;
  const flip = t => t[1] + t[0];
  const first = c[a], cx = W / 2, cy = H / 2, dblFirst = first[0] === first[1];
  drawTile(flip(first), cx, cy, dblFirst);
  const walk = (list, start, side) => {
    let dir = start, x = cx, y = cy + start * (dblFirst ? S : L) / 2, half = (dblFirst ? L : S) / 2;
    for (const [n, t] of list.entries()) {
      const dbl = t[0] === t[1], h = dbl ? S : L;
      const room = dir > 0 ? H - pad - y : y - pad, next = list[n + 1];
      const early = room < 2 * L + S && !dbl && !(next && next[0] === next[1]);
      if (h > room || early) {
        const ty = y - dir * S / 2, tx = x + side * (half + G + L / 2);
        drawTile(t, tx, ty, true);
        x = tx + side * (L - S) / 2;
        y = ty - dir * S / 2;
        dir = -dir;
        half = S / 2;
      } else {
        drawTile(dir === start ? flip(t) : t, x, y + dir * (G + h / 2), dbl);
        y += dir * (G + h);
        half = (dbl ? L : S) / 2;
      }
    }
  };
  walk(c.slice(a + 1), -1, 1);
  walk(c.slice(0, a).reverse(), 1, -1);

  ctx.restore();
}

function render() {
  if (!g || me < 0) return;
  const us = me % 2, playing = g.status === 'play', mine = playing && g.turn === me && !busy;
  $('score').textContent = `Nos ${g.scores[us]} | Ellos ${g.scores[1 - us]} (a ${g.target})`;

  const turnKey = `${version}:${g.turn}:${g.status}`;
  if (turnKey !== lastTurnKey) { lastTurnKey = turnKey; startTurnBar(); }

  $('players').replaceChildren(...[0, 1, 2, 3].map(k => {
    const i = (me + k) % 4, s = seats[i], d = document.createElement('div');
    d.className = 'seat p' + k + (playing && g.turn === i ? ' turn' : '') + (s && !s.on ? ' off' : '');
    d.dataset.seat = i;
    d.dataset.frame = k === 0 ? pref.frame : (s?.frame || 'classic');
    const name = document.createElement('span');
    name.textContent = (k === 0 ? (pref.nick || s?.name || 'Tú') : (s ? s.name : '…')) + (k === 2 ? ' (pareja)' : '');
    d.append(name);
    if (k && g.counts) {
      const backs = document.createElement('div');
      backs.className = 'backs';
      const open = ['end', 'match'].includes(g.status) && g.rest;
      if (open) {
        backs.classList.add('open');
        if (counted !== g.rest.join('|')) backs.classList.add('flip');
        backs.append(...(g.rest[i] ? g.rest[i].split(' ') : []).map(t => tileEl(t, k !== 2)));
      } else backs.innerHTML = '<b></b>'.repeat(picking ? took[i] : g.counts[i]);
      d.append(backs);
    }
    return d;
  }));

  if (g.rest && ['end', 'match'].includes(g.status)) counted = g.rest.join('|');
  paintHud();

  const c = g.chain || [];
  drawChainCanvas(c);
  $('msg').textContent = status(us);
  animate(c);
  showEffects(c);
  if (g.rest && ['end', 'match'].includes(g.status)) $('msg').textContent += ' Cuenta:' + tally();
  if (picking) $('msg').textContent = `Pasa el dedo y coge tus fichas (${picked}/7)`;

  if (['end', 'match'].includes(g.status) && !countedHand) {
    countedHand = true;
    pref.plays += 1;
    if (g.winner === us) pref.coins += 35;
    savePref();
    if (g.status === 'match' && g.winner === us && !toastedMatch) {
      toastedMatch = true;
      toastDrinks();
    }
  }

  $('hand').replaceChildren(...(picking ? hand.slice(0, picked) : hand).map(t => {
    const el = tileEl(t, false, 'button');
    el.disabled = !picking && (!mine || !playable(t));
    if (sel === t) el.classList.add('sel');
    el.onclick = () => {
      if (picking) return;
      const s = sides(t, c), e = ends(c);
      if (s.L && s.R && e[0] !== e[1]) { sel = t; render(); }
      else play(t, s.R ? 'R' : 'L');
    };
    return el;
  }));

  $('actions').replaceChildren();
  if (mine && sel) {
    const e = ends(c);
    button('Izquierda (' + e[0] + ')', () => play(sel, 'L'));
    button('Derecha (' + e[1] + ')', () => play(sel, 'R'));
  }
  if (mine && !picking && hand.length && !hand.some(playable)) button('Paso', () => pass());
  if (host && g.status === 'wait' && Object.keys(seats).length < 4)
    button('Completar con bots', () => rpc('add_bots', { p_code: room }).then(sync).catch(fail));
  if (host && Object.keys(seats).length === 4 && ['wait', 'end', 'match'].includes(g.status))
    button({ wait: 'Empezar', end: 'Siguiente mano', match: 'Nueva partida' }[g.status], deal);
}

// ----- Eventos UI -----
$('create').onclick = () => create().catch(fail);
$('join').onclick = () => join($('code').value).catch(fail);
$('share').onclick = () => {
  const base = APP_LINK.trim();
  if (!base) return say('Pon el enlace de tu bot en APP_LINK');
  const partnerSeat = me >= 0 ? (me + 2) % 4 : 2;
  const link = `${base}${base.includes('?') ? '&' : '?'}startapp=${encodeURIComponent(`${room}-${partnerSeat}`)}`;
  tg.openTelegramLink(
    `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Únete como mi pareja en QvaDomino. Sala: ' + room)}`
  );
};
$('exit').onclick = async () => {
  try { await rpc('leave_room', { p_code: room }); } catch (e) {}
  delete localStorage.room;
  sessionStorage.left = 1;
  location.reload();
};

$('openProfile')?.addEventListener('click', () => {
  $('nickInput').value = pref.nick;
  $('frameSelect').value = pref.frame;
  $('drinkSelect').value = pref.drink;
  $('musicSelect').value = pref.music;
  $('profileModal').showModal();
});
$('saveProfile')?.addEventListener('click', () => {
  pref.nick = ($('nickInput').value || myName).slice(0, 20);
  pref.frame = $('frameSelect').value;
  pref.drink = $('drinkSelect').value;
  pref.music = $('musicSelect').value;
  savePref();
  syncMusic();
  render();
  $('profileModal').close();
});
$('dailyClaim')?.addEventListener('click', () => {
  const today = new Date().toDateString();
  if (pref.claimed === today) { $('featuredStatus').textContent = 'Ya cobraste hoy. Vuelve mañana.'; return; }
  pref.claimed = today; pref.coins += 100; pref.streak += 1; savePref();
  say('Recompensa diaria reclamada (+100 monedas)');
});
$('buyEffect')?.addEventListener('click', () => {
  if (pref.effectUnlocked) return;
  if (pref.coins < 500) return say('Te faltan monedas para Remate Cadena');
  pref.coins -= 500; pref.effectUnlocked = true; savePref();
});
$('rotateTable')?.addEventListener('click', () => {
  $('arena').classList.toggle('rotated');
  drawChainCanvas(g?.chain || []);
});
$('soundToggle')?.addEventListener('click', () => { pref.mute = !pref.mute; savePref(); syncMusic(); });
$('chatToggle')?.addEventListener('click', () => { $('chatDrawer').hidden = !$('chatDrawer').hidden; });
$('chatClose')?.addEventListener('click', () => { $('chatDrawer').hidden = true; });
$('chatForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const txt = $('chatInput').value.trim();
  if (!txt) return;
  pushChat(`${pref.nick}: ${txt}`);
  $('chatInput').value = '';
});
document.querySelectorAll('.quick-chips button').forEach(b => {
  b.addEventListener('click', () => pushChat(`${pref.nick}: ${b.dataset.say}`));
});
document.querySelectorAll('.bottom-nav button').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.bottom-nav button').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    if (b.dataset.tab === 'profile' || b.dataset.tab === 'audio') $('openProfile')?.click();
    if (b.dataset.tab === 'shop') $('buyEffect')?.click();
  });
});

init().catch(fail);
