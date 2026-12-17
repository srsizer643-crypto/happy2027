// missions.js | مهمة عشوائية من 3
window.runMission = (area, title, done, ding) => {
  area.innerHTML = '';
  let timer, finished = false;
  const finish = () => { if (finished) return; finished = true; clearInterval(timer); done(); };
  const rnd = n => Math.random() * n;
  const move = b => { b.style.left = rnd(75) + '%'; b.style.top = rnd(80) + '%'; };
  const toy = text => {
    const b = document.createElement('button');
    b.className = 'toy'; b.textContent = text; move(b); area.append(b); return b;
  };
  const kind = Math.floor(rnd(3));
  let n = 0;
  if (kind === 0) {
    title.textContent = 'فجّر 10 بالونات 🎈';
    for (let i = 0; i < 10; i++) {
      const b = toy('🎈');
      b.onclick = () => { b.remove(); ding(); if (++n === 10) finish(); };
    }
  } else if (kind === 1) {
    title.textContent = 'امسك النجمة 3 مرات ⭐';
    const b = toy('⭐');
    timer = setInterval(() => move(b), 1300);
    b.onclick = () => { ding(); move(b); if (++n === 3) finish(); };
  } else {
    title.textContent = 'دوس على الزرار الصح: «أنا جدع» 😎';
    const box = document.createElement('div');
    box.className = 'choices'; area.append(box);
    ['أنا جدعان','أنا جدي','أنا جدع','أنا جزر','أنا جرجير','أنا جدول']
      .sort(() => rnd(1) - .5)
      .forEach(t => {
        const b = document.createElement('button');
        b.className = 'btn'; b.textContent = t;
        b.onclick = () => { if (t === 'أنا جدع') finish(); else { b.textContent = '😂 غلط'; b.disabled = true; } };
        box.append(b);
      });
  }
  return finish;
};
