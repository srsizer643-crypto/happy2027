// create.js | إنشاء رسالة جديدة ومشاركتها
(() => {
  let design = 1, owner = null, sent = null, busy = false;
  const val = id => $(id).value.trim();
  const siteUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');

  function fill(card, sender, to, body) {
    card.className = 'card d' + design;
    const line = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };
    card.replaceChildren(line('strong', 'إلى ' + to), line('p', body), line('small', 'من ' + sender));
  }
  function preview() {
    const chars = [...$('msg').value]; // الإيموجي يتعد زي قاعدة البيانات
    if (chars.length > 600) $('msg').value = chars.slice(0, 600).join('');
    $('count').textContent = Math.min(chars.length, 600) + ' / 600';
    fill($('preview'), val('sender'), val('to'), $('msg').value || 'رسالتك هتظهر هنا ✨');
  }
  function go(id) {
    if (id === 'cWrite') preview();
    show(id);
  }

  function makeCode() {
    const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // من غير 0 O 1 I L
    const max = 256 - 256 % abc.length, byte = new Uint8Array(1);
    let c;
    do {
      c = '';
      while (c.length < 8) {
        crypto.getRandomValues(byte);
        if (byte[0] < max) c += abc[byte[0] % abc.length];
      }
    } while (!/\d/.test(c) || !/[A-Z]/.test(c));
    return c.slice(0, 4) + '-' + c.slice(4);
  }
  // فحص مبدئي بس، القرار النهائي لقاعدة البيانات
  function checkInfo() {
    const key = val('newCode').normalize('NFKC').replace(/[\s_-]/g, '').toUpperCase();
    if (!val('sender') || !val('to')) return 'اكتب اسمك واسم المستلم';
    if (key.length < 8 || key.length > 40) return 'الكود لازم يكون من 8 لـ 40 حرف أو رقم (من غير المسافات والشرطات)';
    if (/^\p{Nd}+$/u.test(key) || /^(.)\1+$/u.test(key)) return 'الكود ضعيف. متخليهوش أرقام بس أو حرف متكرر';
    return '';
  }

  const RESULTS = {
    bad_ticket: 'تصريح الإنشاء انتهى. افتح رسالتك تاني بالاسم والكود، وكلامك هيفضل محفوظ طول ما الصفحة مفتوحة',
    limit_reached: 'وصلت للحد: 10 محاولات إنشاء كل 24 ساعة من رسالتك',
    busy: 'في زحمة هدايا النهارده. جرب تاني بعدين',
    weak_code: 'الكود ضعيف. دوس «توليد كود عشوائي» أو متحطش فيه اسم المستلم',
    code_taken: 'الكود ده مستخدم قبل كده للاسم ده. اختار كود تاني',
    invalid_input: 'راجع الأسماء والرسالة (الرسالة من 1 لـ 600 حرف)'
  };
  async function save() {
    if (busy) return;
    const problem = checkInfo() || (val('msg') ? '' : 'اكتب الرسالة الأول');
    $('saveErr').textContent = problem; $('relog').hidden = true;
    if (problem) return;
    const item = { sender: val('sender'), to: val('to'), code: val('newCode').toUpperCase(), body: val('msg') };
    busy = true; $('save').disabled = true; $('save').textContent = 'بنحفظ هديتك...';
    try {
      const c = window.APP_CONFIG;
      const res = await fetch(c.SUPABASE_URL + '/rest/v1/rpc/create_message', {
        method: 'POST',
        headers: { apikey: c.SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_ticket: session.ticket, p_recipient: item.to, p_code: item.code,
          p_sender: item.sender, p_body: item.body, p_design: design })
      });
      const data = await res.json();
      if (typeof data.remaining === 'number') session.remaining = data.remaining;
      if (!res.ok || data.ok !== true) {
        $('saveErr').textContent = RESULTS[data.error] || 'الحفظ منجحش. جرب تاني';
        $('relog').hidden = data.error !== 'bad_ticket';
        return;
      }
      sent = item;
      $('okTo').textContent = item.to; $('okCode').textContent = item.code;
      $('okLink').textContent = $('okLink').href = siteUrl();
      fill($('okCard'), item.sender, item.to, item.body);
      $('copied').textContent = '';
      $('to').value = $('newCode').value = $('msg').value = '';
      show('done'); burst(); ding(1040);
    } catch (e) {
      $('saveErr').textContent = 'الاتصال قطع ومش متأكدين إن الهدية اتحفظت. راجع النت وجرب تاني، ولو قالك الكود مستخدم يبقى غالبًا اتحفظت';
    } finally {
      busy = false; $('save').disabled = false; $('save').textContent = 'احفظ الهدية 🎁';
    }
  }

  async function copy(text) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const t = document.createElement('textarea');
      t.value = text; document.body.append(t); t.select();
      ok = document.execCommand('copy'); t.remove();
    }
    $('copied').textContent = ok ? 'اتنسخ ✅' : 'النسخ منجحش، علّم على الكلام وانسخه بإيدك';
  }
  async function share() {
    const text = `عندك مفاجأة مستنياك! 🎁\n\nادخل هنا:\n${siteUrl()}\n\nالاسم: ${sent.to}\nالكود: ${sent.code}\n\nواستعد للمفاجأة 😂❤️`;
    if (!navigator.share) return copy(text);
    try { await navigator.share({ text }); }
    catch (e) { if (e.name !== 'AbortError') copy(text); }
  }

  ['Purple Gold 👑', 'Pink Love 💖', 'Winter Blue ❄️', 'Black Luxury 🖤', 'Fireworks 🎆'].forEach((name, i) => {
    const b = document.createElement('button'), label = document.createElement('span');
    b.className = 'card pick d' + (i + 1); label.textContent = name; b.append(label);
    b.setAttribute('aria-pressed', i === 0);
    b.onclick = () => {
      design = i + 1; ding(600);
      [...$('picks').children].forEach(x => x.setAttribute('aria-pressed', x === b));
    };
    $('picks').append(b);
  });

  function start() {
    if (owner !== session.recipient) { // مستلم مختلف = مسودة جديدة
      owner = session.recipient; $('sender').value = owner;
      $('to').value = $('newCode').value = $('msg').value = '';
    }
    $('infoErr').textContent = $('saveErr').textContent = ''; $('relog').hidden = true;
    $('left').textContent = session.remaining > 0 ? 'متاح لك ' + session.remaining + ' محاولات إنشاء النهارده' : RESULTS.limit_reached;
    go('cInfo'); ding(880);
  }
  $('make').onclick = $('again').onclick = start;
  $('gen').onclick = () => { $('newCode').value = makeCode(); $('infoErr').textContent = ''; };
  $('toDesign').onclick = () => { const p = checkInfo(); $('infoErr').textContent = p; if (!p) go('cDesign'); };
  $('toWrite').onclick = () => go('cWrite');
  $('msg').oninput = preview;
  $('save').onclick = save;
  $('relog').onclick = () => show('login');
  $('share').onclick = share;
  $('copyLink').onclick = () => copy(siteUrl());
  $('copyCode').onclick = () => copy('الاسم: ' + sent.to + '\nالكود: ' + sent.code);
  document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
})();
