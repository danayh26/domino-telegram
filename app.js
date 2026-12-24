// ===== PEGA AQUÍ TUS DATOS DE SUPABASE =====
const SUPABASE_URL = "https://dnamgruvifhbwpbzgrfk.supabase.co";
const SUPABASE_KEY = "sb_publishable_OvXD9lLEmHASBpBtOC1HLw_J6aLYIhK"; // clave pública
// Enlace de tu Mini App según BotFather
const APP_LINK = "";
const CAPICUA_BONUS = 0;

const tg = window.Telegram.WebApp;
tg.ready(); tg.expand();
try { tg.setHeaderColor('#082f25'); tg.disableVerticalSwipes(); } catch (e) {}

const $ = id => document.getElementById(id);
const user = tg.initDataUnsafe?.user;
const myName = (user?.first_name || 'Jugador').slice(0, 20);
const ALL = [];
for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) ALL.push(`${a}${b}`);

let sess, uid, room, me = -1, host, seats = {}, g, hand = [], hands = {}, version = -1, seen = '', sel = null, busy = false, settling = false;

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
const say = text => { $('msg').textContent = text; $('hello').textContent = text; };
const fail = e => say('Error: ' + e.message);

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
    // Si ya hay sesión, solo se renueva: así no se pierde el asiento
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
  if (!SUPABASE_URL || !SUPABASE_KEY) return say('Faltan los datos de Supabase en app.js');
  sess = JSON.parse(localStorage.sb || 'null');
  await session();
  uid = sess.user.id;
  say('Hola, ' + myName);
  $('create').disabled = $('join').disabled = false;
  const saved = sessionStorage.left ? null : (tg.initDataUnsafe?.start_param || localStorage.room);
  if (saved) join(saved).catch(fail);
}

async function create() {
  const code = await rpc('create_room', { p_game: { status: 'wait', target: +$('target').value, mode: $('mode').value, scores: [0, 0] } });
  await join(code);
}

// ----- Entrar o reconectar -----
async function join(code) {
  code = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{5}$/.test(code)) return say('El código tiene 5 caracteres');
  await rpc('join_room', { p_code: code, p_name: myName });
  room = code; localStorage.room = code; delete sessionStorage.left;
  $('lobby').hidden = true; $('table').hidden = false;
  poll();
}

// ----- Repartir (solo anfitrión) -----
function deal() {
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
  // Se pinta ya; el servidor confirma después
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
  const c = [...(g.chain || [])], e = ends(c), fit = sides(t, c);
  let [a, b] = t;
  if (e && side === 'L') c.unshift(b === e[0] ? a + b : b + a);
  else if (e) c.push(a === e[1] ? a + b : b + a);
  else c.push(t);
  const rest = (hands[who] || []).filter(x => x !== t);
  const n = { ...g, chain: c, counts: [...g.counts], must66: false, msg: '' };
  n.counts[who] = rest.length;
  if (!rest.length || blocked(c)) {
    Object.assign(n, { status: 'count', turnUid: '', out: rest.length ? -1 : who, last: who,
      capi: !rest.length && a !== b && !!e && e[0] !== e[1] && fit.L && fit.R });
  } else advance(n, who);
  sel = null;
  send(n, { [who]: rest });
}

function pass(who = me) {
  const n = { ...g, msg: seats[who].name + ' pasó' };
  advance(n, who);
  send(n);
}

// ----- Bots (los mueve el teléfono del anfitrión) -----
let botWaiting = false;
function botTurn() {
  if (botWaiting || !host || g?.status !== 'play' || !seats[g.turn]?.bot) return;
  botWaiting = true;
  setTimeout(() => {
    botWaiting = false;
    if (busy || g.status !== 'play' || !seats[g.turn]?.bot) return;
    const who = g.turn, c = g.chain || [];
    // Suelta primero los dobles y las fichas de más puntos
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
      status: w >= 0 && scores[w] >= g.target ? 'match' : 'end' } });
  } catch (e) { fail(e); }
  settling = false;
}

// ----- Animaciones -----
let before = null, flying = '';
const seatEl = i => document.querySelector(`[data-seat="${i}"]`);
function animate(c) {
  const tiles = [...$('board').children];
  if (before && g.counts && c.length === before.chain.length + 1) {
    const at = c.findIndex(t => !before.chain.includes(key(t)));
    const who = [0, 1, 2, 3].find(i => g.counts[i] < before.counts[i]);
    if (at >= 0 && who !== undefined) fly(tiles[at], key(c[at]), who === me ? $('hand') : seatEl(who));
  } else if (before && before.turn !== g.turn && g.msg?.endsWith('pasó')) {
    seatEl(before.turn)?.classList.add('passed');
  }
  const i = c.findIndex(t => key(t) === flying);
  if (i >= 0) tiles[i].style.visibility = 'hidden';
  before = { chain: c.map(key), counts: g.counts || [], turn: g.turn };
}
function fly(tile, id, from) {
  if (!tile.animate || !from) return;
  tile.scrollIntoView({ block: 'nearest' });
  const a = from.getBoundingClientRect(), b = tile.getBoundingClientRect(), ghost = tile.cloneNode(true);
  Object.assign(ghost.style, { position: 'fixed', left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px', margin: 0, zIndex: 9 });
  document.body.append(ghost);
  flying = id;
  const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2;
  ghost.animate([{ transform: `translate(${dx}px,${dy}px) scale(1.8) rotate(25deg)` }, { transform: 'none' }],
    { duration: 500, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => {
      ghost.remove(); flying = '';
      for (const el of $('board').children) el.style.visibility = '';
    };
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

function render() {
  if (!g || me < 0) return;
  const us = me % 2, playing = g.status === 'play', mine = playing && g.turn === me && !busy;
  $('score').textContent = `Nos ${g.scores[us]} | Ellos ${g.scores[1 - us]} (a ${g.target})`;

  $('players').replaceChildren(...[0, 1, 2, 3].map(k => {
    const i = (me + k) % 4, s = seats[i], d = document.createElement('div');
    d.className = 'seat p' + k + (playing && g.turn === i ? ' turn' : '') + (s && !s.on ? ' off' : '');
    d.dataset.seat = i;
    const name = document.createElement('span');
    name.textContent = (s ? s.name : '…') + (k === 2 ? ' (pareja)' : '');
    d.append(name);
    if (k && g.counts) {
      const backs = document.createElement('div');
      backs.className = 'backs';
      backs.innerHTML = '<b></b>'.repeat(g.counts[i]);
      d.append(backs);
    }
    return d;
  }));

  const c = g.chain || [];
  $('board').replaceChildren(...c.map(t => tileEl(t, t[0] !== t[1])));
  $('msg').textContent = status(us);
  animate(c);

  $('hand').replaceChildren(...hand.map(t => {
    const el = tileEl(t, false, 'button');
    el.disabled = !mine || !playable(t);
    if (sel === t) el.classList.add('sel');
    el.onclick = () => {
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
  if (mine && hand.length && !hand.some(playable)) button('Paso', () => pass());
  if (host && g.status === 'wait' && Object.keys(seats).length < 4)
    button('Completar con bots', () => rpc('add_bots', { p_code: room }).then(sync).catch(fail));
  if (host && Object.keys(seats).length === 4 && ['wait', 'end', 'match'].includes(g.status))
    button({ wait: 'Empezar', end: 'Siguiente mano', match: 'Nueva partida' }[g.status], deal);
}

$('create').onclick = () => create().catch(fail);
$('join').onclick = () => join($('code').value).catch(fail);
$('share').onclick = () => {
  const link = APP_LINK ? `${APP_LINK}?startapp=${room}` : location.href.split('#')[0];
  tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Juega dominó conmigo. Sala: ' + room)}`);
};
$('exit').onclick = async () => {
  try { await rpc('leave_room', { p_code: room }); } catch (e) {}
  delete localStorage.room;
  sessionStorage.left = 1;
  location.reload();
};

init().catch(fail);
