// script.js | الدخول، الاختراق الهزار، الظرف
const $ = id => document.getElementById(id);
let muted = false, audio, session = null, skipTimer;
const show = id => {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id));
  scrollTo(0, 0);
};
function ding(freq = 660) {
  if (muted) return;
  try {
    audio = audio || new AudioContext(); audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.frequency.value = freq;
    g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .25);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .25);
  } catch (e) {}
}
function burst() {
  for (let i = 0; i < 60; i++) {
    const s = document.createElement('span');
    s.className = 'bit';
    s.style.background = ['#F6C453','#FF5C9A','#46C7F2','#FFF7EA'][i % 4];
    s.style.setProperty('--x', (Math.random() - .5) * 360 + 'px');
    s.style.setProperty('--y', (Math.random() - .6) * 600 + 'px');
    document.body.append(s); setTimeout(() => s.remove(), 1300);
  }
}
const ERRORS = {
  not_found: 'الاسم أو الكود غلط، راجعهم وجرب تاني',
  too_many_attempts: 'محاولات كتير. استنى 15 دقيقة وجرب',
  invalid_input: 'اكتب الاسم والكود صح'
};
async function login() {
  const name = $('name').value.trim(), code = $('code').value.trim();
  if (!name || !code) { $('err').textContent = 'اكتب الاسم والكود الأول'; return; }
  if ($('go').disabled) return;
  $('go').disabled = true; $('go').textContent = 'بندوّر على ظرفك...'; $('err').textContent = '';
  try {
    const c = window.APP_CONFIG;
    const res = await fetch(c.SUPABASE_URL + '/rest/v1/rpc/open_message', {
      method: 'POST',
      headers: { apikey: c.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_name: name, p_code: code })
    });
    const data = await res.json();
    if (!data.ok) { $('err').textContent = ERRORS[data.error] || 'حصلت مشكلة، جرب تاني'; return; }
    session = data; ding(880); mission();
  } catch (e) {
    $('err').textContent = 'مفيش اتصال. راجع النت وجرب تاني';
  } finally {
    $('go').disabled = false; $('go').textContent = 'افتح مفاجأتك';
  }
}
function mission() {
  show('mission'); $('skip').hidden = true;
  $('skip').onclick = runMission($('mArea'), $('mTitle'), hack, ding);
  skipTimer = setTimeout(() => $('skip').hidden = false, 20000);
}
function hack() {
  clearTimeout(skipTimer); show('hack');
  $('hackText').textContent = 'SYSTEM BREACHED!'; ding(150);
  setTimeout(() => { $('hackText').textContent = 'JUST KIDDING 😂'; ding(900); }, 1800);
  setTimeout(() => show('gift'), 3600);
}
$('env').onclick = () => {
  $('env').disabled = true; $('env').classList.add('open'); ding(520);
  setTimeout(() => {
    $('from').textContent = session.sender;
    $('body').textContent = session.body;
    $('card').className = 'd' + session.design;
    show('letter'); burst(); ding(1040);
  }, 900);
};
$('make').onclick = () => $('soon').textContent = 'صفحة الإنشاء جاية في الدفعة التالتة ⏳';
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? '🔇' : '🔊'; };
$('go').onclick = login;
$('code').onkeydown = e => { if (e.key === 'Enter') login(); };
const net = () => $('net').hidden = navigator.onLine;
addEventListener('online', net); addEventListener('offline', net); net();
setTimeout(() => show('login'), 900);
