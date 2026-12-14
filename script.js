// Firebase 설정 (logos-efabd 프로젝트)
const firebaseConfig = {
  apiKey: "AIzaSyC9O7K3P1w38GQkvOpxI3QU0CYRd2ww-xw",
  authDomain: "logos-efabd.firebaseapp.com",
  projectId: "logos-efabd",
  storageBucket: "logos-efabd.firebasestorage.app",
  messagingSenderId: "989843618923",
  appId: "1:989843618923:web:4a45d847a6edc96b3dc52e"
};
// 관리자(본인) Google 이메일. 보안 규칙(firestore-rules.txt)에도 같은 이메일을 적어야 해요.
// 비워 두면 관리자 기능(모든 글 지우기)만 꺼지고 나머지는 그대로 작동해요.
const ADMIN_EMAIL = "";

const FB = "https://www.gstatic.com/firebasejs/10.12.2/";
const STG = ['op', 're', 'cl'], SDS = ['pro', 'con'], BASE = { pro: 5, con: 5 };
let fs = null, auth = null, api = null, me = null, isAdmin = false, posts = [], fresh = false, busy = false, locked = true, cur = { p: 5, c: 5 }, geo = null;
const editing = {};
const sv = document.getElementById('sv');
const forms = [...document.querySelectorAll('form.add')];
const formOf = st => forms.find(f => f.dataset.stage === st);
const $ = id => document.getElementById(id);

function note(t) { $('note').textContent = t; $('notebar').hidden = !t; }
function say(f, t) { f.querySelector('.msg').textContent = t; }
function fmt(t) { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${p(d.getHours())}:${p(d.getMinutes())}`; }
function valid(e) { return e && STG.includes(e.stage) && SDS.includes(e.side) && typeof e.text === 'string' && e.text.trim() !== '' && typeof e.uid === 'string'; }
function mkBtn(t, fn) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => fn(b)); return b; }
function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
function errText(err) {
  const c = err && err.code || '';
  if (c === 'permission-denied') return '저장하지 못했어요. 관리자라면 Firestore 보안 규칙을 확인해 주세요.';
  if (c === 'unavailable') return '인터넷 연결을 확인하고 다시 시도해 주세요.';
  return '저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
}

// ---------- 저울 ----------
function drawScale() {
  const W = sv.clientWidth, H = sv.clientHeight; if (!W || !H) return;
  const cx = W / 2, py = 50, L = Math.min(W * .72, 640), pan = Math.max(52, Math.min(W * .16, 120));
  geo = { L };
  const side = (s, i) => {
    const x = cx + (i ? 1 : -1) * L / 2, col = i ? '#ff8f78' : '#8aabff';
    return `<g id="pan-${s}" style="transition:transform .9s cubic-bezier(.3,1.3,.5,1)">
      <path d="M${x} ${py} L${x - pan / 2} ${py + 80} M${x} ${py} L${x + pan / 2} ${py + 80}" stroke="#8a919b" stroke-width="1.5" fill="none"/>
      <path d="M${x - pan / 2 - 8} ${py + 80} h${pan + 16} q-6 34 -${pan / 2 + 8} 34 q-${pan / 2 + 2} 0 -${pan / 2 + 8} -34z" fill="${col}"/>
      <path d="M${x - pan / 2 - 8} ${py + 80} h${pan + 16}" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>
      <text x="${x}" y="${py + 150}" text-anchor="middle"><tspan fill="#c3c8cf" font-size="15">${i ? '반대' : '찬성'} </tspan><tspan id="n-${s}" fill="${col}" font-size="30" font-weight="700">0</tspan></text></g>`;
  };
  sv.innerHTML = `<ellipse cx="${cx}" cy="${H - 6}" rx="110" ry="6" fill="#000" opacity=".35"/>
    <path d="M${cx - 72} ${H - 6}h144l-24 -22h-96z" fill="#3b4048"/>
    <rect x="${cx - 6}" y="${py}" width="12" height="${H - 28 - py}" fill="#4a5059"/>
    <rect x="${cx - 6}" y="${py}" width="4" height="${H - 28 - py}" fill="#6b727c"/>
    <g id="beam" style="transform-origin:${cx}px ${py}px;transition:transform .9s cubic-bezier(.3,1.3,.5,1)">
      <rect x="${cx - L / 2}" y="${py - 5}" width="${L}" height="10" rx="5" fill="#e9ebee"/>
      <circle cx="${cx - L / 2}" cy="${py}" r="6" fill="#e9ebee"/><circle cx="${cx + L / 2}" cy="${py}" r="6" fill="#e9ebee"/>
    </g>
    <circle cx="${cx}" cy="${py}" r="12" fill="#ffdf4d"/><circle cx="${cx}" cy="${py}" r="4" fill="#16181c"/>
    ${SDS.map(side).join('')}`;
  setTilt();
}
function setTilt() {
  if (!geo) return;
  const a = Math.max(-8, Math.min(8, (cur.c - cur.p) * 2)), dy = geo.L / 2 * Math.sin(a * Math.PI / 180);
  sv.querySelector('#beam').style.transform = `rotate(${a}deg)`;
  sv.querySelector('#pan-pro').style.transform = `translateY(${-dy}px)`;
  sv.querySelector('#pan-con').style.transform = `translateY(${dy}px)`;
  sv.querySelector('#n-pro').textContent = cur.p; sv.querySelector('#n-con').textContent = cur.c;
}

// ---------- 덧붙인 의견 ----------
function item(e) {
  const li = document.createElement('li');
  const p = document.createElement('div'); p.className = 'txt'; p.textContent = e.text;
  const m = document.createElement('div'); m.className = 'meta';
  const tg = document.createElement('span'); tg.className = 'tag'; tg.textContent = '덧붙인 의견';
  const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = (typeof e.name === 'string' && e.name) || '참여자';
  m.append(tg, nm);
  if (e.admin === true) { const a = document.createElement('span'); a.className = 'tag adm'; a.textContent = '관리자'; m.append(a); }
  const tm = document.createElement('span'); tm.textContent = fmt(e.atMs) + (e.edited ? ' (수정됨)' : ''); m.append(tm);
  const mine = !!(me && e.uid === me.uid);
  if (!locked && mine) m.append(mkBtn('수정', () => startEdit(e)));
  if (!locked && (mine || isAdmin)) m.append(mkBtn('삭제', b => {
    if (b.dataset.arm) { remove(e, b); return; }
    b.dataset.arm = '1'; b.textContent = '정말 지울까요?';
    setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.textContent = '삭제'; } }, 4000);
  }));
  li.append(p, m); return li;
}
function renderEntries() {
  for (const st of STG) for (const sd of SDS) {
    const items = posts.filter(e => e.stage === st && e.side === sd);
    $(`a-${st}-${sd}`).replaceChildren(...items.map(item));
    $(`e-${st}-${sd}`).hidden = items.length > 0;
  }
  const p = posts.filter(e => e.side === 'pro').length, c = posts.filter(e => e.side === 'con').length;
  cur = { p: BASE.pro + p, c: BASE.con + c }; setTilt();
  $('tally').textContent = (p || c)
    ? `원문 찬성 5개, 반대 5개에 덧붙인 의견 찬성 ${p}개, 반대 ${c}개`
    : '원문 찬성 5개, 반대 5개. 덧붙인 의견이 늘면 저울이 그쪽으로 기울어요.';
}
function setForms(on, msg) {
  locked = !on;
  for (const f of forms) {
    f.querySelector('textarea').disabled = !on; f.querySelector('.send').disabled = !on;
    for (const r of f.querySelectorAll('input')) r.disabled = !on;
    say(f, msg);
  }
}
function startEdit(e) {
  const f = formOf(e.stage); editing[e.stage] = e.id;
  f.querySelector('textarea').value = e.text;
  f.querySelector(`#side-${e.stage}-${e.side}`).checked = true;
  f.querySelector('.send').textContent = '수정 저장'; f.querySelector('.cancel').hidden = false;
  say(f, '내 글을 고치는 중이에요.');
  f.scrollIntoView({ block: 'center' }); f.querySelector('textarea').focus({ preventScroll: true });
}
function endEdit(f) { delete editing[f.dataset.stage]; f.querySelector('.send').textContent = '덧붙이기'; f.querySelector('.cancel').hidden = true; }

async function remove(e, b) {
  if (busy) return; busy = true; b.disabled = true;
  try { await api.deleteDoc(api.doc(fs, 'posts', e.id)); }
  catch (err) { note(err && err.code === 'permission-denied' ? '이 글을 지울 권한이 없어요.' : '글을 지우지 못했어요. 잠시 후 다시 시도해 주세요.'); b.disabled = false; }
  finally { busy = false; }
}

for (const f of forms) {
  const st = f.dataset.stage, ta = f.querySelector('textarea');
  f.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (locked || !me) return;
    const text = ta.value.trim(), side = f.querySelector('input[type=radio]:checked').value;
    if (!text) { say(f, '내용을 적어 주세요.'); ta.focus(); return; }
    if (busy) return;
    const ed = editing[st];
    const name = ($('nick').value.trim() || me.displayName || '참여자').slice(0, 20);
    busy = true; f.querySelector('.send').disabled = true; say(f, '저장하는 중이에요…');
    try {
      if (ed) await api.updateDoc(api.doc(fs, 'posts', ed), { text, side, edited: api.serverTimestamp() });
      else await api.addDoc(api.collection(fs, 'posts'), { stage: st, side, text, uid: me.uid, name, admin: isAdmin, at: api.serverTimestamp() });
      ta.value = ''; endEdit(f); say(f, ed ? '수정했어요.' : '덧붙였어요.');
    } catch (err) { say(f, errText(err)); }
    finally { busy = false; if (!locked) f.querySelector('.send').disabled = false; }
  });
  f.querySelector('.cancel').addEventListener('click', () => { ta.value = ''; endEdit(f); say(f, ''); });
}

// ---------- 로그인 ----------
function updateAuth() {
  const signed = !!me;
  $('login').hidden = signed; $('logout').hidden = !signed; $('nickwrap').hidden = !signed;
  if (signed) {
    $('who').textContent = isAdmin ? '관리자로 로그인했어요.' : '로그인했어요. 글에 나올 이름을 정할 수 있어요.';
    if (!$('nick').value) $('nick').value = store('mer-nick') || me.displayName || '';
    setForms(true, '');
  } else {
    $('who').textContent = '의견을 쓰거나 투표하려면 Google 계정으로 로그인해 주세요.';
    setForms(false, '로그인하면 의견을 덧붙일 수 있어요.');
  }
  renderEntries();
}
$('nick').addEventListener('change', () => store('mer-nick', $('nick').value.trim()));

const ro = new ResizeObserver(drawScale); ro.observe(sv);
renderEntries();

async function start() {
  let A, U, S;
  try {
    [A, U, S] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
  } catch (err) {
    setForms(false, '의견 기능을 불러오지 못했어요.'); note('인터넷 연결을 확인하고 페이지를 다시 열어 주세요.'); return;
  }
  api = S;
  const app = A.initializeApp(firebaseConfig);
  auth = U.getAuth(app); fs = S.getFirestore(app);
  $('login').addEventListener('click', async () => {
    try { await U.signInWithPopup(auth, new U.GoogleAuthProvider()); note(''); }
    catch (err) {
      const c = err && err.code || '';
      if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return;
      if (c === 'auth/unauthorized-domain') note('관리자 안내: Firebase Authentication → 설정 → 승인된 도메인에 이 사이트 주소를 추가해 주세요.');
      else if (c === 'auth/popup-blocked') note('로그인 창이 막혔어요. 브라우저에서 팝업을 허용한 뒤 다시 눌러 주세요.');
      else if (c.includes('api-key')) note('관리자 안내: script.js의 apiKey가 Firebase 설정값과 다른 것 같아요. 다시 확인해 주세요.');
      else note('로그인하지 못했어요. 카카오톡 같은 앱 안에서 열었다면 Chrome이나 Safari로 열어 주세요.');
    }
  });
  $('logout').addEventListener('click', () => U.signOut(auth));
  U.onAuthStateChanged(auth, u => {
    me = u;
    isAdmin = !!(u && ADMIN_EMAIL && u.email && u.email.toLowerCase() === ADMIN_EMAIL.trim().toLowerCase());
    updateAuth();
  });
  const timer = setTimeout(() => { if (!fresh) note('덧붙인 의견을 아직 불러오지 못했어요. 연결 상태를 확인해 주세요.'); }, 10000);
  const q = S.query(S.collection(fs, 'posts'), S.orderBy('at'), S.limit(1000));
  S.onSnapshot(q, s => {
    if (!fresh) { fresh = true; clearTimeout(timer); note(''); }
    posts = s.docs.map(d => {
      const v = d.data({ serverTimestamps: 'estimate' });
      return { ...v, id: d.id, atMs: v.at && v.at.toMillis ? v.at.toMillis() : Date.now(), edited: !!v.edited };
    }).filter(valid);
    renderEntries();
  }, () => { clearTimeout(timer); note('덧붙인 의견을 불러오지 못했어요. 관리자라면 Firestore 보안 규칙을 확인해 주세요.'); });
}
start();
