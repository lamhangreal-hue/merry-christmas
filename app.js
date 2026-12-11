{
  const C = window.GIFT_CONFIG || {};
  const $ = id => document.getElementById(id);
  const stage = $('stage'), say = $('say'), act = $('act'), boxWrap = $('boxWrap'), box = $('box');
  const tray = $('tray'), scanner = $('scanner'), sheet = $('sheet');
  const truckRear = $('truckRear'), road = $('road'), belt = stage.querySelector('.belt');
  const plop = el => { el.classList.remove('plop', 'sealed'); void el.offsetWidth; el.classList.add('plop'); };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, reduce ? Math.min(ms, 120) : ms));

  const STEPS = ['Nhận đơn', 'In phiếu', 'Xếp hàng', 'Dán băng keo', 'Lên băng chuyền', 'Dán phiếu', 'Dán tem', 'Quét mã', 'Lên xe', 'Giao hàng'];
  const N = STEPS.length;
  let onAct = null;
  const code = C.orderCode || '';
  const short = '#' + (code.split(' ')[1] || code);

  $('mCode').textContent = 'Mã ' + code;

  /* ---------- shipping bill (thermal label) ---------- */
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const billId = 'SVX' + code.replace(/\s/g, '').slice(-10);
  function rng(seed) { let x = 0; for (const ch of seed) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function barsSVG(txt) {
    const r = rng(txt); let x = 4, d = '';
    for (let i = 0; i < 46; i++) { const w = 1 + Math.floor(r() * 3), gap = 1 + Math.floor(r() * 2.4); d += `M${x} 0h${w}v40h-${w}z`; x += w + gap; }
    return `<svg viewBox="0 0 ${x + 4} 40" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`;
  }
  function qrSVG(txt) {
    const N = 25, r = rng(txt + 'qr'); let d = '';
    const fin = (x, y) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;
    const inFinder = (x, y) => (x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!inFinder(x, y) && r() > 0.52) d += `M${x} ${y}h1v1h-1z`;
    return `<svg viewBox="-1 -1 ${N + 2} ${N + 2}" shape-rendering="crispEdges" aria-hidden="true"><path fill-rule="evenodd" d="${fin(0, 0)}${fin(N - 7, 0)}${fin(0, N - 7)}${d}"/></svg>`;
  }
  const billHTML = `<div class="bill">
    <span class="b-side l">${billId}</span><span class="b-side r">${billId}</span>
    <div class="b-in">
      <div class="b-head"><b>Seyval <span>Express</span></b><i>Tiêu chuẩn</i></div>
      <div class="b-bar">${barsSVG(billId)}<div class="b-id">${billId}</div></div>
      <div class="b-from"><small>Người gửi:</small> <b>${esc(C.sender)}</b></div>
      <div class="b-mid">
        <div class="b-to"><small>Người nhận:</small><strong>${esc(C.recipient)}</strong><p>${esc(C.address || '')}</p></div>
        <div class="b-qr">${qrSVG(billId)}<small>Người nhận ký:</small></div>
      </div>
      <div class="b-tags"><span class="b-blk">QUÀ TẶNG</span><span><small>Khối lượng:</small> 0.500 KG<br><small>Ngày gửi:</small> ${esc(C.date)}</span></div>
      <div class="b-oid"><small>Mã đơn:</small> ${esc(code)}</div>
      <div class="b-cut"><span>✂</span></div>
      <div class="b-list"><span>Tên sản phẩm</span><span>SL</span><span>Hộp carton nhỏ</span><span>2</span><span>Túi niêm phong</span><span>2</span><span></span><span>Tổng: 4</span></div>
    </div></div>`;
  $('paper').innerHTML = billHTML;
  $('dLabel').innerHTML = billHTML;
  $('trackCode').textContent = 'Mã đơn ' + code;
  $('eta').textContent = C.eta ? 'Dự kiến tới: ' + C.eta : '';

  function setStep(n, line, button, handler) {
    $('station').textContent = n ? STEPS[n - 1] : 'Ca đóng gói';
    $('count').textContent = n ? `Bước ${n}/${N}` : '';
    [...$('steps').children].forEach((s, i) => { s.className = i < n - 1 ? 'done' : i === n - 1 ? 'on' : ''; });
    tell(line, button, handler);
  }
  function tell(line, button, handler) {
    say.innerHTML = line;
    act.hidden = !button; if (button) act.textContent = button;
    onAct = handler || null;
  }
  act.addEventListener('click', () => onAct && onAct());

  const S = window.SFX || new Proxy({}, { get: () => () => ({ speed() {}, stop() {} }) });
  const buzz = ms => { if (navigator.vibrate) try { navigator.vibrate(ms); } catch {} };

  /* ---------- drag helper ---------- */
  function draggable(el, { axis, onMove, onDrop, kind }) {
    let sx, sy, ox = 0, oy = 0, held = false;
    el.addEventListener('pointerdown', e => {
      if (el.classList.contains('gone') || el.dataset.lock) return;
      held = true; sx = e.clientX; sy = e.clientY;
      const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el.style.transform || '');
      ox = m ? +m[1] : 0; oy = m ? +m[2] : 0;
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.classList.add('held'); el._tr = el.style.transition; el.style.transition = 'none';
      if (kind) { S.pick(kind); buzz(6); }
    });
    el.addEventListener('pointermove', e => {
      if (!held || el.dataset.lock) return;
      const x = ox + (axis === 'y' ? 0 : e.clientX - sx), y = oy + (axis === 'x' ? 0 : e.clientY - sy);
      const p = onMove ? onMove(x, y) : null;
      el.style.transform = `translate(${p ? p[0] : x}px, ${p ? p[1] : y}px)`;
    });
    const up = e => {
      if (!held) return; held = false; el.classList.remove('held'); const rect = el.getBoundingClientRect(); el.style.transition = el._tr || '';
      if (!onDrop(rect, el, [e.clientX, e.clientY])) { el.style.transform = axis === 'x' ? el.style.transform : ''; if (kind) S.back(); }
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  const centre = r => [r.left + r.width / 2, r.top + r.height / 2];
  const inside = (r, t, pad = 0) => { const [x, y] = centre(r); return x > t.left - pad && x < t.right + pad && y > t.top - pad && y < t.bottom + pad; };

  function trayItems(list) {
    tray.innerHTML = ''; tray.classList.remove('hide');
    return list.map(([src, cls, alt]) => {
      const d = document.createElement('div'); d.className = 'drag ' + cls;
      d.innerHTML = `<img src="${src}" alt="${alt}">`; tray.append(d); return d;
    });
  }
  function hint(decal, on) {
    let h = decal._hint;
    if (!h) { h = decal._hint = document.createElement('div'); h.className = 'd-hint'; box.append(h); }
    const b = box.getBoundingClientRect(), r = decal.getBoundingClientRect();
    Object.assign(h.style, { left: (r.left - b.left) + 'px', top: (r.top - b.top) + 'px', width: r.width + 'px', height: (r.height || r.width * .6) + 'px' });
    h.classList.toggle('show', on);
  }

  /* ---------- conveyor travel between stations ---------- */
  async function travel() {
    stage.classList.add('moving'); S.belt();
    if (reduce) { boxWrap.classList.add('fade'); await wait(200); boxWrap.classList.remove('fade'); stage.classList.remove('moving'); return; }
    boxWrap.style.transform = 'translateX(calc(var(--vw)*130))'; await wait(560);
    boxWrap.style.transition = 'none'; boxWrap.style.transform = 'translateX(calc(var(--vw)*-130))';
    boxWrap.offsetWidth; boxWrap.style.transition = ''; boxWrap.style.transform = '';
    await wait(560); stage.classList.remove('moving'); plop(box);
  }

  /* ---------- 1. lever: confirm the order ---------- */
  const machine = $('machine'), printer = $('printer'), lv = $('lever'), arm = $('arm'), knob = $('knob'), paper = $('paper'), led = $('led');
  const L = 78, PIV = 100, NOTCH = Math.PI / 9;
  function renderLever(th) {
    const y = -L * Math.cos(th), sn = Math.sin(th);
    knob.style.top = (PIV + y) + 'px'; knob.style.transform = `scale(${1 + 0.45 * sn})`;
    knob.style.boxShadow = `0 ${6 + 10 * Math.max(0, sn)}px 0 #0004`;
    arm.style.top = Math.min(PIV, PIV + y) + 'px'; arm.style.height = Math.max(8, Math.abs(y)) + 'px';
    arm.style.width = (14 + 8 * Math.max(0, sn)) + 'px';
    lv.setAttribute('aria-valuenow', Math.max(0, Math.round(th / Math.PI * 100)));
  }
  let raf = 0;
  function springTo(target, from, done) {
    cancelAnimationFrame(raf);
    if (reduce) { renderLever(target); done && done(); return; }
    let th = from, v = 0, last = performance.now();
    const step = t => {
      const dt = Math.min(0.032, (t - last) / 1000); last = t;
      v += (-260 * (th - target) - 16 * v) * dt; th += v * dt;
      renderLever(Math.max(-0.35, Math.min(Math.PI, th)));
      if (Math.abs(th - target) < 0.003 && Math.abs(v) < 0.02) { renderLever(target); done && done(); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function lever() {
    setStep(1, 'Có đơn mới. Nắm <b>cần gạt</b> bên phải máy, kéo mạnh từ trên xuống để xác nhận.');
    renderLever(0);
    let on = false, done = false, th = 0, notch = 0, pivY = 0;
    lv.tabIndex = 0;
    lv.onpointerdown = e => {
      if (done) return; S.unlock(); on = true; cancelAnimationFrame(raf);
      lv.setPointerCapture(e.pointerId); lv.classList.add('held');
      pivY = lv.getBoundingClientRect().top + PIV;
    };
    lv.onpointermove = e => {
      if (!on || done) return;
      th = Math.acos(Math.max(-1, Math.min(1, (pivY - e.clientY) / L)));
      const n = Math.floor(th / NOTCH);
      if (n !== notch) { notch = n; S.ratchet(); buzz(4); }
      renderLever(th);
      if (th >= Math.PI * 0.96) { done = true; on = false; lv.classList.remove('held'); renderLever(Math.PI); confirmOrder(); }
    };
    lv.onpointerup = lv.onpointercancel = () => {
      if (!on) return; on = false; lv.classList.remove('held');
      if (th > 0.15) { S.spring(); tell('Kéo <b>hết cỡ</b> xuống dưới thì máy mới nhận đơn.'); }
      springTo(0, th); th = 0; notch = 0;
    };
    lv.onkeydown = e => {
      if (done || !['Enter', ' ', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault(); done = true; S.unlock(); S.ratchet(); springTo(Math.PI, 0, confirmOrder);
    };
  }
  async function confirmOrder() {
    lv.classList.add('done'); lv.onpointerdown = lv.onkeydown = null;
    S.clunk(); buzz([30, 20, 15]);
    printer.classList.add('jolt'); setTimeout(() => printer.classList.remove('jolt'), 340);
    led.classList.add('on');
    $('mScreen').classList.add('ok'); $('mTitle').textContent = 'Đã nhận đơn'; S.beepOk();
    tell('Đơn đã xác nhận. Máy đang in phiếu…');
    await wait(550);
    S.spring(); springTo(0, Math.PI);
    await wait(350);
    printSlip();
  }

  /* ---------- 2. print + tear ---------- */
  async function printSlip() {
    setStep(2, 'Máy đang in phiếu…');
    $('mScreen').classList.add('busy'); $('mTitle').textContent = 'Đang in';
    led.classList.add('blink'); printer.classList.add('printing');
    paper.classList.add('printing'); paper.offsetWidth; paper.style.transform = 'translate(0px, 0px)';
    S.printRun(2.3); await wait(2100);
    await wait(150);
    printer.classList.remove('printing'); led.classList.remove('blink');
    paper.classList.remove('printing'); paper.classList.add('ready'); $('stub').classList.add('on');
    $('mScreen').classList.remove('busy'); $('mTitle').textContent = 'In xong'; S.beepOk();
    tell('Bill in xong. Nắm tờ bill <b>vuốt sang trái hoặc phải</b> để xé theo răng cưa.');
    tearBill();
  }

  // Xé bill từ hai phía: tL là đoạn đã rách tính từ mép trái, tR từ mép phải (0..1, không liền lại).
  // Vuốt sang phải thì vết rách bên trái chạy tiếp, vuốt sang trái thì vết rách bên phải chạy tiếp;
  // đổi hướng lúc nào cũng được. Hai vết rách gặp nhau thì phiếu đứt hẳn.
  function tearBill() {
    let on = false, sx = 0, sy = 0, side = 1, tL = 0, tR = 0, baseL = 0, baseR = 0, chunk = -1, pull = 0,
      free = false, fx = 0, fy = 0, vx = 0, vy = 0, lt = 0;
    const zig = () => {
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const x = i * 5, cut = x / 100 <= tL + 0.001 || (100 - x) / 100 <= tR + 0.001;
        pts.push(`${x}% ${cut && i % 2 === 0 ? 7 : 0}px`);
      }
      paper.style.clipPath = tL + tR > 0 ? `polygon(${pts.join(',')},100% 100%,0 100%)` : '';
    };
    const render = (held = true) => {
      // xoay quanh đầu còn dính của đoạn giấy chưa rách, phía đối diện chiều đang kéo
      const t = side > 0 ? tL : tR, k = held ? 14 : 8;
      const ang = -side * (free ? 10 : t * k);
      paper.style.transformOrigin = side > 0 ? `${(1 - tR) * 100}% 0` : `${tL * 100}% 0`;
      paper.style.transform = free ? `translate(${fx}px, ${fy}px) rotate(${ang}deg)` : `translate(0px, ${held ? pull * 8 : 0}px) rotate(${ang}deg)`;
    };
    paper.onpointerdown = e => {
      if (free) return;
      on = true; sx = e.clientX; sy = e.clientY; baseL = tL; baseR = tR; S.unlock(); S.pick('paper');
      try { paper.setPointerCapture(e.pointerId); } catch {}
      paper.classList.add('held'); paper.style.transition = 'none';
    };
    paper.onpointermove = e => {
      if (!on) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (free) {
        const now = performance.now(), dt = Math.max(8, now - lt), nx = dx, ny = dy + 20;
        vx = vx * 0.4 + (nx - fx) / dt * 0.6; vy = vy * 0.4 + (ny - fy) / dt * 0.6; lt = now;
        fx = nx; fy = ny; render(); return;
      }
      if (dx > 6) side = 1; else if (dx < -6) side = -1;
      const bw = paper.offsetWidth || 180;
      pull = Math.min(1, (Math.abs(dx) + Math.max(0, dy) * 0.35) / (bw * 0.85));
      if (side > 0) tL = Math.max(tL, Math.min(1 - tR, baseL + pull));
      else tR = Math.max(tR, Math.min(1 - tL, baseR + pull));
      const c = Math.floor((tL + tR) * 10);
      if (c > chunk) { chunk = c; S.ripPart(Math.min(9, c)); buzz(6); }
      zig(); render();
      if (tL + tR >= 0.98) {
        $('stub').style.animation = 'none'; free = true; tL = 1 - tR; zig();
        fx = dx; fy = dy; lt = performance.now(); $('feed').classList.add('free'); render();
        buzz([10, 30, 10]); printer.classList.add('jolt');
      }
    };
    paper.onpointerup = paper.onpointercancel = () => {
      if (!on) return; on = false; paper.classList.remove('held');
      if (free) { paper.onpointerdown = paper.onpointermove = paper.onpointerup = paper.onpointercancel = null; tear(fx, fy, vx, vy); return; }
      paper.style.transition = 'transform .4s var(--pop)'; pull = 0; render(false);
      if (tL + tR > 0.1) tell('Rách được một đoạn rồi. <b>Kéo tiếp</b> sang trái hay phải đều được, cho tới khi đứt hẳn.');
    };
  }
  // Quăng bill: bay tiếp theo hướng vừa vuốt cho tới khi ra khỏi màn hình, vừa bay vừa xoay và mờ dần.
  async function tear(fx, fy, vx, vy) {
    let sp = Math.hypot(vx, vy);
    if (sp < 0.25) { vx = 0.35; vy = 0.9; sp = Math.hypot(vx, vy); }   // thả nhẹ tay: rơi chéo xuống
    const L = window.LOCKED_SIZE || { w: innerWidth, h: innerHeight };
    const dist = Math.max(L.w, L.h) * 1.1;
    const tx = fx + vx / sp * dist, ty = fy + vy / sp * dist, spin = (vx >= 0 ? 1 : -1) * (25 + Math.min(40, sp * 20));
    const dur = Math.max(0.8, Math.min(1.35, 1.7 / sp));   // bay chậm hơn để kịp nhìn tờ phiếu
    paper.classList.remove('ready');
    paper.style.transition = `transform ${dur}s cubic-bezier(0.25,0.8,0.35,1), opacity ${dur * 0.5}s linear ${dur * 0.5}s`;
    paper.style.transform = `translate(${tx}px, ${ty}px) rotate(${spin}deg)`;
    paper.style.opacity = '0';
    S.pick('paper');
    tell('Đã xé bill. Lát nữa dán lên thùng.');
    await wait(dur * 1000 + 250);
    machine.classList.add('gone');
    await wait(350);
    outsideView();
  }

  /* ---------- 3. pack: outside view, then look inside ---------- */
  const outside = $('outside'), tview = $('tview'), tbox = $('tbox'), floor = $('floor'), riders = $('riders');
  function outsideView() {
    setStep(3, 'Thùng carton đã mở sẵn. <b>Chạm vào thùng</b> để nhìn vào trong.');
    outside.classList.remove('fade'); outside.disabled = true;
    if (reduce) { outside.classList.add('in'); S.thud(); outside.disabled = false; }
    else {
      outside.classList.add('fall');
      setTimeout(() => { S.thud(); buzz(35); stage.classList.add('shake'); }, 430);   // chạm đất ở 430ms của cú rơi
      setTimeout(() => { stage.classList.remove('shake'); outside.classList.remove('fall'); outside.disabled = false; }, 900);
    }
    outside.addEventListener('click', async () => {
      outside.classList.add('zoom'); outside.disabled = true; S.flap();
      await wait(180);
      tview.classList.remove('fade');
      await wait(420);
      feed();
    }, { once: true });
  }
  const ITEMS = [
    ['img/mailer-box.svg', 'box', 'Hộp carton nhỏ'],
    ['img/mailer-white.svg', 'bag', 'Túi niêm phong trắng'],
    ['img/mailer-black.svg', 'bag dark', 'Túi niêm phong đen'],
    ['img/mailer-box.svg', 'box small', 'Hộp carton nhỏ thứ hai']
  ];
  const SLOTS = [[5, 6, -4], [58, 4, 4], [8, 48, 6], [54, 60, -3]];
  // Cả 4 món chạy vào băng chuyền cùng lúc và kéo được ngay khi chạm, kể cả lúc còn đang chạy.
  async function feed() {
    let n = 0;
    tell(`Hàng tới rồi. Kéo từng món <b>thả vào thùng</b>, món nào trước cũng được.`);
    $('count').textContent = `0/${ITEMS.length} món`;
    const body = tbox.querySelector('.tb-body');
    const hit = (rect, pt) => {
      const t = body.getBoundingClientRect();
      const fingerIn = pt[0] > t.left - 14 && pt[0] < t.right + 14 && pt[1] > t.top - 14 && pt[1] < t.bottom + 14;
      return fingerIn || inside(rect, t, 30);
    };
    tview.classList.add('rolling'); S.belt(0.9);
    const rs = ITEMS.map(([src, cls, alt], i) => {
      const kind = cls.includes('bag') ? 'bag' : 'box';
      const r = document.createElement('div'); r.className = 'rider';
      r.style.left = (12.5 + 25 * i) + '%';
      r.style.transitionDelay = reduce ? '0s' : (ITEMS.length - 1 - i) * 60 + 'ms';
      r.innerHTML = `<div class="item ${cls}"><img src="${src}" alt="${alt}" draggable="false"><span class="olabel">${short}</span></div>`;
      riders.append(r);
      const it = r.firstElementChild;
      // Chạm lúc món còn đang chạy: giữ nó lại đúng chỗ đang thấy, rồi kéo theo tay.
      it.addEventListener('pointerdown', () => {
        const m = getComputedStyle(r).transform;
        r.style.transition = 'none'; r.style.transform = m === 'none' ? 'none' : m;
      });
      draggable(it, { kind, onDrop: (rect, el, pt) => {
        if (!hit(rect, pt)) {
          r.style.transition = 'transform .35s var(--ease-out)'; r.style.transform = 'none';
          return false;
        }
        drop(it, rect, i, kind); r.remove(); n++;
        $('count').textContent = `${n}/${ITEMS.length} món`;
        if (n === ITEMS.length) wait(420).then(closeFlaps);
        return true;
      } });
      return r;
    });
    riders.offsetWidth;
    rs.forEach(r => r.classList.add('here'));
    wait(900).then(() => tview.classList.remove('rolling'));
  }
  function drop(it, from, i, kind) {
    const pl = it.cloneNode(true); pl.className = it.className.replace('held', '') + ' placed'; pl.style.transform = '';
    const [l, t, rot] = SLOTS[i];
    Object.assign(pl.style, { left: l + '%', top: t + '%' });
    floor.append(pl);
    const to = pl.getBoundingClientRect();
    const dx = from.left - to.left, dy = from.top - to.top, s = from.width / to.width;
    pl.style.transition = 'none';
    pl.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`; pl.style.transformOrigin = '0 0';
    pl.offsetWidth; pl.style.transition = '';
    pl.style.transform = `rotate(${rot}deg)`;
    setTimeout(() => { S.drop(kind); buzz(kind === 'box' ? 18 : 8); }, reduce ? 0 : 260);
  }

  /* ---------- 4. close flaps + tape ---------- */
  async function closeFlaps() {
    setStep(4, 'Đủ hàng rồi. Gập nắp thùng lại.');
    riders.innerHTML = '';
    await wait(300); tbox.classList.add('shut-1'); S.flap();
    await wait(650); tbox.classList.add('shut-2'); S.flap();
    await wait(700);
    tapeTop();
  }
  function tapeTop() {
    tell('Đặt ngón tay ở <b>đầu đường nối</b> rồi vuốt xuống để dán băng keo.');
    const tapeEl = $('tbTape'), roll = $('tbRoll');
    tbox.classList.add('can-tape');
    let p = 0, on = false, snd = null, lastP = 0, lastT = 0;
    const at = e => { const r = tapeEl.getBoundingClientRect(); return (e.clientY - r.top) / r.height; };
    const draw = () => {
      tbox.style.setProperty('--tp', (p * 100) + '%');
      roll.style.backgroundPosition = `0 0, ${p * 260}px 0`;
    };
    p = 0.06; draw();
    tbox.onpointerdown = e => {
      if (at(e) > p + 0.25) return;
      on = true; tbox.classList.add('taping'); try { tbox.setPointerCapture(e.pointerId); } catch {}
      snd = S.tape(); lastP = p; lastT = performance.now();
    };
    tbox.onpointermove = e => {
      if (!on) return;
      p = Math.max(p, Math.min(1, at(e))); draw();
      const t = performance.now(), dt = Math.max(8, t - lastT);
      snd && snd.speed((p - lastP) / dt / 0.003); lastP = p; lastT = t;
    };
    tbox.onpointerup = tbox.onpointercancel = async () => {
      if (!on) return; on = false; snd && snd.stop(); snd = null;
      if (p < 0.92) { tell('Chưa kín đường nối. Vuốt tiếp từ chỗ băng keo đang dừng.'); return; }
      p = 1; draw(); tbox.classList.add('sealed'); tbox.classList.remove('can-tape'); S.seal(); buzz(20);
      tbox.onpointerdown = tbox.onpointermove = tbox.onpointerup = tbox.onpointercancel = null;
      tell('Thùng đã kín.'); await wait(800);
      tview.classList.add('out');
      await wait(380);
      $('dTape').classList.add('on');
      toBelt();
    };
  }

  /* ---------- 5. đặt thùng lên băng chuyền ---------- */
  // Thùng hiện ở phía trên, người chơi nắm kéo xuống ô nét đứt trên băng chuyền.
  // Thả gần đúng chỗ thì thùng hít vào băng, kêu bịch, rồi băng chuyền chở sang phải tới bước dán phiếu.
  function toBelt() {
    setStep(5, 'Nắm thùng <b>đặt lên băng chuyền</b> ở bên dưới.');
    belt.classList.remove('hide');
    const zone = document.createElement('div'); zone.className = 'drop-zone'; stage.append(zone);
    // đo chỗ nghỉ của thùng trên băng (vị trí gốc) trước khi nhấc thùng lên
    boxWrap.style.transition = 'none'; boxWrap.style.transform = 'translate(0px, 0px)'; boxWrap.classList.remove('fade');
    const sr = stage.getBoundingClientRect(), rest = boxWrap.getBoundingClientRect();
    Object.assign(zone.style, { left: (rest.left - sr.left - 6) + 'px', top: (rest.top - sr.top - 6) + 'px', width: (rest.width + 12) + 'px', height: (rest.height + 12) + 'px' });
    const LIFT = -Math.min(rest.top - sr.top - 10, sr.height * 0.38);
    let x = 0, y = LIFT, sx = 0, sy = 0, ox = 0, oy = 0, on = false, done = false;
    const put = (tr) => { boxWrap.style.transition = tr || 'none'; boxWrap.style.transform = `translate(${x}px, ${y}px)`; };
    boxWrap.classList.add('lifted');
    // thùng hạ từ trên xuống chỗ chờ
    y = LIFT - 80; put(); boxWrap.style.opacity = '0'; boxWrap.offsetWidth;
    y = LIFT; boxWrap.style.opacity = ''; put('transform .45s cubic-bezier(0.23,1,0.32,1), opacity .2s');
    zone.offsetWidth; zone.classList.add('show');
    boxWrap.onpointerdown = e => {
      if (done) return; on = true; sx = e.clientX; sy = e.clientY; ox = x; oy = y;
      try { boxWrap.setPointerCapture(e.pointerId); } catch {}
      boxWrap.classList.add('held'); S.pick('box'); buzz(6); put();
    };
    boxWrap.onpointermove = e => {
      if (!on) return;
      x = ox + e.clientX - sx; y = Math.min(12, oy + e.clientY - sy); put();
      zone.classList.toggle('near', Math.abs(x) < 110 && y > LIFT * 0.45);
    };
    boxWrap.onpointerup = boxWrap.onpointercancel = async () => {
      if (!on) return; on = false; boxWrap.classList.remove('held');
      if (!(Math.abs(x) < 110 && y > LIFT * 0.45)) {   // chưa tới băng: thùng bay về chỗ chờ
        x = 0; y = LIFT; put('transform .4s cubic-bezier(0.23,1,0.32,1)'); S.back();
        tell('Kéo thùng xuống <b>ô vàng trên băng chuyền</b> rồi thả tay.');
        return;
      }
      done = true; boxWrap.onpointerdown = boxWrap.onpointermove = boxWrap.onpointerup = boxWrap.onpointercancel = null;
      x = 0; y = 0; put('transform .22s cubic-bezier(0.5,0,0.75,0)');   // hít xuống băng, nhanh dần như rơi
      zone.classList.remove('show', 'near');
      await wait(220);
      boxWrap.classList.remove('lifted'); boxWrap.style.transition = ''; boxWrap.style.transform = '';
      plop(box); S.thud(); buzz(25); stage.classList.add('shake');
      await wait(260); stage.classList.remove('shake'); zone.remove();
      tell('Thùng đã lên băng chuyền. Đang chuyển sang bàn dán phiếu…');
      await wait(350); await travel();
      label();
    };
  }

  /* ---------- 6. label ---------- */
  function label() {
    setStep(6, 'Kéo <b>tờ phiếu vừa xé</b> dán vào chỗ trống bên trái thùng.');
    trayItems([]);
    tray.innerHTML = `<div class="drag label" role="img" aria-label="Phiếu gửi vừa xé">${billHTML}</div>`;
    const lb = tray.firstElementChild;
    hint($('dLabel'), true);
    draggable(lb, { kind: 'paper', onDrop: r => {
      if (!inside(r, box.getBoundingClientRect(), 30)) return false;
      lb.classList.add('gone'); hint($('dLabel'), false); $('dLabel').classList.add('on'); plop(box); S.drop('paper');
      wait(450).then(stickers); return true;
    } });
  }

  /* ---------- 7. stickers ---------- */
  // Tem dán ở đâu cũng được, miễn là trên mặt thùng: tem nằm đúng chỗ ngón tay thả, xoay nhẹ cho tự nhiên.
  function stickers() {
    setStep(7, 'Dán <b>tem quà</b> và <b>tem hàng dễ vỡ</b> lên mặt thùng, chỗ nào cũng được.');
    const pairs = [['img/tag.png', 'tag', 'Tem quà', $('dTag')], ['img/fragile.png', 'fragile', 'Tem hàng dễ vỡ', $('dFragile')]];
    const els = trayItems(pairs.map(p => p.slice(0, 3)));
    box.classList.add('target');
    let left = 2;
    els.forEach((el, i) => {
      const d = pairs[i][3];
      draggable(el, { kind: 'paper', onDrop: (r, _, pt) => {
        const b = box.getBoundingClientRect();
        const [cx, cy] = centre(r);
        const onBox = (pt[0] > b.left && pt[0] < b.right && pt[1] > b.top && pt[1] < b.bottom) || (cx > b.left && cx < b.right && cy > b.top && cy < b.bottom);
        if (!onBox) return false;
        // đặt tem: tâm tem tại chỗ thả, giữ trọn trong mặt thùng
        d.style.left = '0'; d.style.top = '0';
        const w = d.offsetWidth || b.width * 0.3, h = d.offsetHeight || w * 0.7;
        const lx = Math.max(2, Math.min(b.width - w - 2, cx - b.left - w / 2)), ly = Math.max(2, Math.min(b.height - h - 2, cy - b.top - h / 2));
        d.style.left = (lx / b.width * 100) + '%'; d.style.top = (ly / b.height * 100) + '%';
        d.style.rotate = ((Math.random() * 14) - 7).toFixed(1) + 'deg';
        el.classList.add('gone'); d.classList.add('on'); plop(box); S.sticker(); buzz(14);
        if (--left === 0) (async () => {
          box.classList.remove('target');
          tray.classList.add('hide'); tell('Thùng đã sẵn sàng. Sang máy quét…');
          await wait(500); await travel(); scan();
        })();
        return true;
      } });
    });
  }

  /* ---------- 8. scan ---------- */
  function scan() {
    setStep(8, 'Kéo thùng <b>qua máy quét</b> sang phía bên phải.');
    boxWrap.classList.add('small'); scanner.classList.add('show');
    const sw = stage.getBoundingClientRect().width, bw = boxWrap.getBoundingClientRect().width * 0.62;
    const x0 = -(sw / 2 - bw / 2 - 6);
    boxWrap.style.transition = 'transform .4s cubic-bezier(0.23,1,0.32,1), width .4s cubic-bezier(0.23,1,0.32,1)';
    boxWrap.style.width = 'min(calc(var(--vw)*40),180px)'; boxWrap.style.transform = `translate(${x0}px, 0px)`;
    let done = false;
    draggable(boxWrap, {
      axis: 'x',
      onMove: x => {
        const cx = Math.max(x0, Math.min(-x0, x));
        if (!done && cx > -4) { done = true; scanned(); }
        return [cx, 0];
      },
      onDrop: () => true
    });
    async function scanned() {
      scanner.classList.add('hit'); S.scan(); buzz(30);
      await wait(250); scanner.classList.remove('hit');
      $('fSender').textContent = C.sender || ''; $('fRecipient').textContent = C.recipient || '';
      $('fDate').textContent = C.date || ''; $('fType').textContent = C.type || '';
      sheet.classList.add('show');
      [...sheet.querySelectorAll('dd span')].forEach((s, i) => { s.style.transitionDelay = (0.15 + i * 0.12) + 's'; });
      tell('Mã đã khớp. Xem lại phiếu rồi đưa thùng ra xe.', 'Chất lên xe', load);
    }
  }

  /* ---------- 9. truck ---------- */
  function load() {
    boxWrap.style.pointerEvents = 'none';
    sheet.classList.remove('show'); scanner.classList.remove('show'); belt.classList.add('hide');
    boxWrap.style.transition = 'none'; boxWrap.style.transform = 'translate(0px, 0px)'; boxWrap.style.width = 'min(calc(var(--vw)*34),150px)';
    truckRear.classList.add('show');
    setStep(9, 'Kéo thùng <b>vào trong khoang xe</b>.');
    const clone = boxWrap.cloneNode(true); boxWrap.replaceWith(clone);   // drop the scan drag handlers
    const bw = clone; bw.style.pointerEvents = ''; bw.style.transition = '';
    draggable(bw, { onDrop: r => {
      const t = truckRear.getBoundingClientRect();
      const zone = { left: t.left + t.width * 60 / 320, right: t.left + t.width * 260 / 320, top: t.top + t.height * 40 / 300, bottom: t.top + t.height * 240 / 300 };
      if (!inside(r, zone, 10)) return false;
      bw.classList.add('fade'); $('stack').classList.add('on'); S.drop('box');
      tell('Đã chất hàng lên xe.', 'Gửi hàng', send);
      return true;
    } });
  }

  /* ---------- 9. send + tracking ---------- */
  async function notifySent() {
    // Chưa nối email. Khi bật trong config.js, gửi qua EmailJS tại đây.
    const n = C.notify || {};
    if (!n.enabled || !window.emailjs) { console.info('notify: tắt (chưa cấu hình email)'); return; }
    try { await window.emailjs.send(n.serviceId, n.templateId, { order: C.orderCode, recipient: C.recipient, date: C.date }, n.publicKey); } catch (e) { console.warn('notify failed', e); }
  }
  async function send() {
    act.disabled = true; act.hidden = true; notifySent();
    setStep(10, 'Đóng cửa thùng xe…');
    truckRear.classList.add('shut'); S.door(0); S.door(0.18);
    try { const t = await (await fetch('img/truck.svg')).text(); if (t.includes('<svg')) $('truck').innerHTML = t; } catch {}
    await wait(1300);
    truckRear.classList.remove('show'); await wait(350);
    road.classList.add('show');
    tell('Xe đã rời kho.');
    drive();
  }

  // Xe chạy vào từ trái, tăng tốc dần tới giữa màn hình; đường và cột đèn trôi nhanh dần theo.
  // Khi xe đã chạy ổn định: ấn giữ xe để tăng tốc (gió, xe chúi, máy rồ), thả ra thì chậm lại.
  function drive() {
    const truck = $('truck'), puff = $('puff'), wheels = [...truck.querySelectorAll('#wheel-1, #wheel-2')];
    const blurs = [...truck.querySelectorAll('.wblur')];
    const VMAX = 420, t0 = performance.now();
    let off = 0, last = t0, arrived = false, x0 = null, boost = 0, holding = false, engine = null, boosted = false;
    S.truck();
    // Nhạc nền Giáng sinh nhỏ phía sau tiếng xe, vào nhẹ sau khi xe lăn bánh.
    setTimeout(() => { if (!window.__bgm) window.__bgm = S.music(); }, reduce ? 0 : 900);
    requestAnimationFrame(() => road.classList.add('go'));

    const press = () => {
      if (!arrived || holding) return;
      holding = true; road.classList.add('boosting'); S.unlock(); buzz(12);
      puff.classList.remove('go'); void puff.offsetWidth; puff.classList.add('go');
      engine = S.engine(); S.back();
    };
    const release = () => {
      if (!holding) return;
      holding = false; road.classList.remove('boosting');
      if (engine) { engine.stop(); engine = null; }
      if (!boosted) { boosted = true; road.classList.add('boosted'); }
    };
    truck.addEventListener('touchstart', e => { e.preventDefault(); press(); }, { passive: false });
    truck.addEventListener('touchend', e => { e.preventDefault(); release(); }, { passive: false });
    truck.addEventListener('touchcancel', release);
    truck.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') { try { truck.setPointerCapture(e.pointerId); } catch {} press(); } });
    truck.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') release(); });
    truck.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') release(); });
    truck.addEventListener('contextmenu', e => e.preventDefault());

    if (reduce) {
      road.classList.add('arrived'); arrived = true;
      tell('Xe đang trên đường tới bạn. <b>Ấn giữ xe</b> để chạy nhanh hơn.');
    }
    const step = t => {
      const dt = Math.min(0.05, (t - last) / 1000), el = (t - t0) / 1000; last = t;
      // tăng tốc nhanh khi giữ, hãm từ từ khi thả
      boost += ((holding ? 1 : 0) - boost) * Math.min(1, dt * (holding ? 2.6 : 1.6));
      if (boost < 0.002) boost = 0;
      road.style.setProperty('--boost', boost.toFixed(3));
      if (engine) engine.set(boost);
      const k = reduce ? 1 : Math.max(0, Math.min(1, (el - 1.4) / 3));
      off += VMAX * k * k * (1 + 2.2 * boost) * dt;
      road.style.setProperty('--off', off.toFixed(1));
      // Bánh lăn khớp mặt đường: góc = quãng đường / bán kính bánh trên màn hình.
      const tr = truck.getBoundingClientRect(); if (x0 === null) x0 = tr.left;
      const rpx = 21 * tr.width / 360, dist = tr.left - x0 + off;
      const deg = dist / rpx * 57.2958;
      const blur = boost * 0.6;   // bánh mờ dần thành vệt quay khi rồ ga
      wheels.forEach(w => { w.style.transform = `rotate(${deg}deg)`; });
      blurs.forEach(b => b.setAttribute('opacity', blur.toFixed(2)));
      if (!arrived && el > 3.2) {
        arrived = true; road.classList.add('arrived'); S.chime();
        tell('Xe đang trên đường tới bạn. <b>Ấn giữ xe</b> để chạy nhanh hơn.');
      }
      if (road.classList.contains('show')) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Bấm nút trước khi vào ca: đây là lần chạm-nhấc đầu tiên, đủ để iPhone/iPad mở tiếng
  // ngay từ bước nhận đơn (kéo cần gạt thôi thì Safari không cho mở tiếng).
  renderLever(0);
  preloadAll().then(startShift);

  // Màn hình chờ: tải trước mọi hình, font và BẮT BUỘC đủ âm thanh rồi mới cho vào ca.
  // Hình và font: tối đa 12 giây (mạng chậm vẫn vào được). Âm thanh: không giới hạn,
  // file nào hỏng thì tự thử lại; vẫn hỏng thì hiện nút "Thử lại".
  async function preloadAll() {
    window.__loaderAlive = true;
    const IMGS = ['carton-open.svg', 'fragile.png', 'mailer-black.svg', 'mailer-box.svg', 'mailer-white.svg', 'scanner.svg',
      'tag.png', 'truck-rear.svg', 'truck.svg', 'lamp.svg', 'tape-v2.jpg'].map(f => 'img/' + f);
    const img = src => new Promise(res => { const i = new Image(); i.onload = i.onerror = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(res); i.src = src; });
    const fonts = document.fonts
      ? [document.fonts.load('800 20px "Baloo 2"'), document.fonts.load('400 16px "Be Vietnam Pro"'),
         document.fonts.load('600 16px "Be Vietnam Pro"'), document.fonts.load('700 16px "Be Vietnam Pro"')]
      : [];
    const sleep = ms => new Promise(r => setTimeout(r, ms));   // wait() rút ngắn khi giảm chuyển động, ở đây cần thời gian thật
    const fill = $('ldFill'), text = $('ldText'), pct = $('ldPct'), loader = $('loader'), retry = $('ldRetry');
    const others = [...IMGS.map(img), ...fonts];
    const SND = S.total || 0;
    const total = others.length + SND;
    let otherDone = 0, othersOk = false, soundsOk = SND === 0, failed = false, shown = 0;
    others.forEach(t => Promise.resolve(t).catch(() => {}).then(() => { otherDone++; }));
    Promise.race([Promise.all(others.map(t => Promise.resolve(t).catch(() => {}))).then(() => document.fonts && document.fonts.ready), sleep(12000)])
      .then(() => { othersOk = true; });
    const waitSounds = async list => {
      const res = await Promise.all(list);
      if (res.every(Boolean)) { soundsOk = true; return; }
      failed = true; retry.hidden = false;
      text.textContent = `Chưa tải được ${SND - S.ready()} âm thanh. Kiểm tra mạng rồi bấm Thử lại.`;
    };
    retry.onclick = () => {
      retry.hidden = true; failed = false; S.unlock();
      waitSounds(S.retry());
    };
    if (SND) waitSounds(S.loads());

    // Số hiển thị đuổi theo tiến độ thật, không nhanh hơn 0→100% trong 1,6 giây.
    // Dùng setTimeout (không phải rAF) để trang bị ẩn vẫn chạy tiếp.
    const MAXRATE = reduce ? 4 : 1 / 1.6;
    await new Promise(res => {
      let last = performance.now();
      const step = () => {
        const t = performance.now(), dt = Math.min(0.5, (t - last) / 1000); last = t;
        const snd = S.ready ? S.ready() : 0;
        const real = othersOk && soundsOk ? 1 : Math.min(0.99, ((othersOk ? others.length : otherDone) + snd) / total);
        shown = Math.min(real, shown + MAXRATE * dt, 1);
        fill.style.setProperty('--p', shown.toFixed(4));
        pct.textContent = Math.floor(shown * 100) + '%';
        if (!failed) text.textContent = SND && snd < SND ? `Đang tải âm thanh… ${snd}/${SND}` : 'Đang chuẩn bị kho hàng…';
        if (shown >= 1) return res();
        setTimeout(step, 16);
      };
      step();
    });
    pct.textContent = '100%'; text.textContent = 'Sẵn sàng!'; loader.classList.add('done');
    await sleep(reduce ? 100 : 350);
    // iPhone/iPad chỉ cho bật tiếng sau một lần chạm-nhấc. Xin một chạm ở đây để mở khoá âm thanh,
    // nhờ vậy vào tới nơi thì bấm vân tay, gạt cần là có tiếng ngay.
    if (S.total) {
      text.textContent = 'Chạm vào màn hình để vào ca'; loader.classList.add('tap');
      await new Promise(res => {
        const go = () => { loader.removeEventListener('touchend', go); loader.removeEventListener('click', go); S.unlock(); res(); };
        loader.addEventListener('touchend', go, { passive: true }); loader.addEventListener('click', go);
      });
      for (let i = 0; i < 30 && !S.running(); i++) { S.unlock(); await sleep(25); }
      S.beepOk(); buzz(10);
      loader.classList.remove('tap'); text.textContent = 'Vào ca!';
      await sleep(reduce ? 80 : 220);
    }
    document.documentElement.classList.remove('boot');
  }

  // Ấn giữ vân tay để vào ca. Giữ đủ lâu thì vòng chuyển xanh; lúc thả tay
  // (touchend/pointerup) Safari mới cho mở tiếng, nên vào ca ngay khi thả.
  function startShift() {
    const hold = $('hold'), HOLD = reduce ? 400 : 900;
    let timer = 0, ok = false, down = false;
    tell('Ca đêm sắp bắt đầu. Bật tiếng điện thoại rồi <b>ấn giữ vân tay</b> để vào ca.');
    hold.hidden = false;
    const press = () => {
      if (ok || down) return;
      down = true; S.unlock(); S.press(); hold.classList.add('holding'); buzz(8);
      timer = setTimeout(() => {
        ok = true; hold.classList.remove('holding'); hold.classList.add('ok'); buzz([20, 40, 20]); S.beepOk();
        tell('Đã nhận vân tay. <b>Thả tay</b> để vào ca.');
      }, HOLD);
    };
    const release = async () => {
      if (!down) return;
      down = false; clearTimeout(timer);
      if (!ok) { hold.classList.remove('holding'); tell('Giữ <b>lâu hơn</b> một chút, tới khi vòng sáng chạy kín.'); return; }
      S.unlock(); hold.classList.add('gone');
      hold.onpointerdown = hold.onpointerup = hold.onpointercancel = hold.onkeydown = hold.onkeyup = null;
      S.spring();
      await wait(200); hold.hidden = true; lever();
    };
    // Cảm ứng: dùng thẳng touch events và chặn mặc định, để iOS không bật kính lúp / chọn chữ /
    // menu khi giữ lâu (những cử chỉ đó làm Safari huỷ lần chạm giữa chừng bằng pointercancel).
    hold.addEventListener('touchstart', e => { e.preventDefault(); press(); }, { passive: false });
    hold.addEventListener('touchend', e => { e.preventDefault(); release(); }, { passive: false });
    hold.addEventListener('touchcancel', () => release());
    hold.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    // Chuột / bút: pointer events. Bỏ qua pointer kiểu touch vì đã xử lý ở trên.
    hold.onpointerdown = e => { if (e.pointerType === 'touch') return; e.preventDefault(); try { hold.setPointerCapture(e.pointerId); } catch {} press(); };
    hold.onpointerup = e => { if (e.pointerType !== 'touch') release(); };
    hold.onpointercancel = e => { if (e.pointerType !== 'touch') release(); };
    hold.oncontextmenu = e => e.preventDefault();
    hold.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); press(); } };
    hold.onkeyup = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); release(); } };
  }
}
