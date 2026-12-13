// 토론 전후 투표. script.js가 연결해 둔 Firebase 앱과 로그인을 그대로 함께 써요.
// script.js와 같은 버전 주소를 써야 같은 Firebase 앱을 찾을 수 있어요.
window.voteReady = true;
const FB = "https://www.gstatic.com/firebasejs/10.12.2/";
const SIDES = ['pro', 'con'];
const LABEL = { pro: '찬성', con: '반대' };
const secs = { pre: document.getElementById('vote-pre'), post: document.getElementById('vote-post') };

let S = null, fs = null, me = null, all = [], mine = null;
let state = 'loading';          // loading | ready | off
let offText = '';
let loaded = false, busy = false;
const err = { pre: '', post: '' };

function count(list) {
  const p = list.filter(v => v === 'pro').length, c = list.filter(v => v === 'con').length, n = p + c;
  return { p, c, n, pp: n ? Math.round(p / n * 100) : 0, cp: n ? 100 - Math.round(p / n * 100) : 0 };
}

function row(title, list) {
  const k = count(list);
  const d = document.createElement('div');
  d.className = 'vrow';
  d.innerHTML = `<div class="lb"><b>${title}</b><span>${k.n}명 투표</span></div>
    <div class="vbar" role="img" aria-label="${title}: 찬성 ${k.p}명, 반대 ${k.c}명">
      <i class="p" style="width:${k.n ? k.pp : 0}%"></i><i class="c" style="width:${k.n ? k.cp : 0}%"></i>
    </div>
    <div class="vnum"><span class="p">찬성 ${k.p}명 (${k.pp}%)</span><span class="c">반대 ${k.c}명 (${k.cp}%)</span></div>`;
  return d;
}

function render() {
  for (const r of ['pre', 'post']) {
    const sec = secs[r]; if (!sec) continue;
    const btns = [...sec.querySelectorAll('.vbtn')];
    const msg = sec.querySelector('.vmsg'), lg = sec.querySelector('.vlogin'), res = sec.querySelector('.vres');
    const my = mine && SIDES.includes(mine[r]) ? mine[r] : null;
    btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === my)));

    let can = false, t = '', link = false;
    if (state === 'loading') t = '불러오는 중이에요…';
    else if (state === 'off') t = offText;
    else if (!me) t = '투표하려면 Google 계정으로 로그인해 주세요.';
    else if (!loaded) t = '투표 결과를 불러오는 중이에요…';
    else if (r === 'pre') {
      if (mine && mine.post) t = `${LABEL[my]}에 투표했어요. 토론 후 투표를 마쳐서 이제는 바꿀 수 없어요.`;
      else { can = true; t = my ? `${LABEL[my]}에 투표했어요. 토론 후 투표 전까지는 바꿀 수 있어요.` : '찬성이나 반대를 눌러 주세요. 투표하면 지금까지의 결과가 보여요.'; }
    } else {
      if (!mine || !mine.pre) { t = '토론 전 투표를 먼저 해 주세요.'; link = true; }
      else { can = true; t = my ? `${LABEL[my]}에 투표했어요. 생각이 바뀌면 다시 고를 수 있어요.` : '토론을 다 읽은 지금, 내 생각을 골라 주세요.'; }
    }
    if (err[r]) t = err[r];
    msg.textContent = t;
    if (link) {
      const a = document.createElement('a'); a.href = '#vote-pre'; a.textContent = '토론 전 투표로 가기';
      msg.append(' ', a);
    }
    btns.forEach(b => { b.disabled = !can || busy; });
    lg.hidden = !(state === 'ready' && !me);

    const show = loaded && !!my;
    res.hidden = !show;
    if (!show) { res.replaceChildren(); continue; }
    const pre = all.map(v => v.pre);
    if (r === 'pre') res.replaceChildren(row('토론 전', pre));
    else {
      const both = all.filter(v => SIDES.includes(v.post));
      const a = both.filter(v => v.pre === 'pro' && v.post === 'con').length;
      const b = both.filter(v => v.pre === 'con' && v.post === 'pro').length;
      const chg = document.createElement('p');
      chg.className = 'vchg';
      chg.textContent = `두 번 모두 투표한 ${both.length}명 중 ${a + b}명이 생각을 바꿨어요. (찬성 → 반대 ${a}명, 반대 → 찬성 ${b}명)`;
      res.replaceChildren(row('토론 전', pre), row('토론 후', both.map(v => v.post)), chg);
    }
  }
}

async function cast(r, side) {
  if (busy || !me || !SIDES.includes(side)) return;
  if (r === 'post' && !(mine && mine.pre)) return;
  const data = r === 'pre'
    ? { pre: side, at: S.serverTimestamp() }
    : { pre: mine.pre, post: side, at: S.serverTimestamp() };
  busy = true; err[r] = ''; render();
  try { await S.setDoc(S.doc(fs, 'votes', me.uid), data); }
  catch (e) {
    err[r] = e && e.code === 'permission-denied'
      ? '저장하지 못했어요. 관리자라면 Firestore 보안 규칙에 투표 규칙을 추가했는지 확인해 주세요.'
      : '저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
  finally { busy = false; render(); }
}

for (const r of ['pre', 'post']) {
  const sec = secs[r]; if (!sec) continue;
  sec.querySelectorAll('.vbtn').forEach(b => b.addEventListener('click', () => cast(r, b.dataset.side)));
  sec.querySelector('.vlogin').addEventListener('click', () => { const l = document.getElementById('login'); if (l) l.click(); });
}

function off(t) { state = 'off'; offText = t; render(); }

// script.js가 Firebase 앱을 만들 때까지 기다려요.
function waitApp(getApps) {
  return new Promise(res => {
    const t0 = Date.now();
    (function tick() {
      const a = getApps();
      if (a.length) return res(a[0]);
      if (Date.now() - t0 > 12000) return res(null);
      setTimeout(tick, 200);
    })();
  });
}

async function start() {
  render();
  let A, U;
  try {
    [A, U, S] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
  } catch (e) { off('투표 기능을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'); return; }
  const app = await waitApp(A.getApps);
  if (!app) { off('Firebase에 연결되지 않아 투표를 할 수 없어요. 페이지 위쪽 노란 안내를 확인하거나, script.js에 Firebase 설정이 들어 있는지 확인해 주세요.'); return; }
  fs = S.getFirestore(app);
  const auth = U.getAuth(app);
  state = 'ready';
  U.onAuthStateChanged(auth, u => {
    me = u; err.pre = err.post = '';
    mine = me ? (all.find(v => v.id === me.uid) || null) : null;
    render();
  });
  S.onSnapshot(S.collection(fs, 'votes'), s => {
    loaded = true;
    all = s.docs.map(d => ({ id: d.id, ...d.data() })).filter(v => SIDES.includes(v.pre));
    mine = me ? (all.find(v => v.id === me.uid) || null) : null;
    render();
  }, () => off('투표 결과를 불러오지 못했어요. 관리자라면 Firestore 보안 규칙에 투표 규칙을 추가했는지 확인해 주세요.'));
  render();
}
start();
