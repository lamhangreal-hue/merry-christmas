// Âm thanh thật, giấy phép CC0 từ Freesound (freesound.org), xem sfx/CREDITS.txt.
// Mỗi file chỉ phát đoạn cần dùng: [bắt đầu, độ dài] tính bằng giây.
window.SFX = (() => {
  const FILES = ['lever', 'ratchet', 'spring', 'printer', 'rip', 'beep', 'scan', 'box_tap', 'plastic', 'belt', 'flaps', 'tape', 'paper_pick', 'paper_drop', 'whoosh', 'truck', 'bells'];
  const A = window.AudioContext || window.webkitAudioContext;
  const ctx = A ? new A() : null;
  const buf = {}, norm = {};
  let loads = [];   // một promise cho mỗi file âm thanh, để màn hình chờ đợi tải xong
  let out = null;
  if (ctx) {
    out = ctx.createGain(); out.gain.value = 0.42;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.5;
    const warm = ctx.createBiquadFilter(); warm.type = 'lowshelf'; warm.frequency.value = 220; warm.gain.value = 5;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 4;
    out.connect(lp).connect(warm).connect(comp).connect(ctx.destination);
    loads = FILES.map(loadOne);
  }
  // Tải + giải mã một file, thử lại tối đa 3 lần. Trả về true khi đã sẵn sàng phát.
  function decode(ab) {   // hỗ trợ cả kiểu callback của Safari cũ
    return new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
  }
  async function loadOne(n) {
    if (buf[n]) return true;
    for (let k = 0; k < 3; k++) {
      try {
        const r = await fetch('sfx/' + n + '.mp3', k ? { cache: 'reload' } : undefined);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const b = await decode(await r.arrayBuffer());
        let pk = 0; const d = b.getChannelData(0); for (let i = 0; i < d.length; i += 7) pk = Math.max(pk, Math.abs(d[i]));
        buf[n] = b; norm[n] = pk > 0 ? Math.min(4, 0.8 / pk) : 1;
        return true;
      } catch (e) { console.warn('sfx', n, 'lần', k + 1, e); await new Promise(r => setTimeout(r, 700 * (k + 1))); }
    }
    return false;
  }
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // iOS Safari chỉ mở tiếng trong một thao tác chạm-nhấc / bấm. Thử mở ở mọi lần chạm,
  // kèm phát một mẫu im lặng (cách mở khoá chắc chắn nhất trên iPhone/iPad).
  function unlock() {
    if (!ctx) return;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } catch (e) {}
  }
  ['pointerdown', 'touchstart', 'touchend', 'pointerup', 'click', 'keydown'].forEach(ev =>
    addEventListener(ev, () => { if (ctx && ctx.state !== 'running') unlock(); }, { capture: true, passive: true }));

  function play(n, start = 0, dur, { v = 1, rate = 1, fade = 0.05, delay = 0, lp = 0 } = {}) {
    if (!ctx || !buf[n]) return;
    // Tiếng chưa mở thì bỏ qua, không xếp hàng: tránh cả loạt tiếng cũ phát dồn ở bước sau.
    if (ctx.state !== 'running') { unlock(); return; }
    const b = buf[n], len = Math.min(dur ?? b.duration, b.duration - start);
    const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + delay;
    s.buffer = b; s.playbackRate.value = rate * 0.88;
    const lvl = v * norm[n], real = len / (rate * 0.88);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + 0.008);
    g.gain.setValueAtTime(lvl, t + Math.max(0.01, real - fade)); g.gain.linearRampToValueAtTime(0, t + real);
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.4; s.connect(f).connect(g); }
    else s.connect(g);
    g.connect(out); s.start(t, start, len + 0.02);
    return s;
  }

  // Nhạc nền Giáng sinh nhỏ: "We Wish You a Merry Christmas" (dân ca, phạm vi công cộng),
  // tự chơi bằng tiếng hộp nhạc + bè trầm, không dùng file ghi âm. Lặp đến khi gọi stop().
  function music({ v = 0.11, bpm = 112 } = {}) {
    if (!ctx || ctx.state !== 'running') { unlock(); return { stop() {} }; }
    const hz = n => 440 * Math.pow(2, (n - 69) / 12);
    const N = { D3: 50, E3: 52, Fs3: 54, G3: 55, A3: 57, B3: 59, C4: 60, Cs4: 61, D4: 62, Ds4: 63, E4: 64, Fs4: 66, G4: 67, A4: 69, B4: 71, C5: 72, G2: 43, A2: 45, B2: 47, C3: 48 };
    // [nốt, số phách] — nhịp 3/4, có phách lấy đà D4 ở đầu
    const MEL = [['D4',1],
      ['G4',1],['G4',.5],['A4',.5],['G4',.5],['Fs4',.5], ['E4',1],['E4',1],['E4',1],
      ['A4',1],['A4',.5],['B4',.5],['A4',.5],['G4',.5], ['Fs4',1],['D4',1],['D4',1],
      ['B4',1],['B4',.5],['C5',.5],['B4',.5],['A4',.5], ['G4',1],['E4',1],['D4',.5],['D4',.5],
      ['E4',1],['A4',1],['Fs4',1], ['G4',2]];
    // mỗi ô nhịp: [bè trầm, hai nốt hợp âm]
    const BAR = [['G2',['B3','D4']],['C3',['C4','E4']],['A2',['Cs4','E4']],['D3',['Fs3','A3']],
                 ['B2',['A3','Ds4']],['E3',['G3','B3']],['C3',['A3','C4']],['G2',['B3','D4']]];
    const beat = 60 / bpm, LOOP = 24 * beat;   // 8 ô x 3 phách; phách đà của vòng sau rơi đúng phách 3 ô cuối
    const bus = ctx.createGain(); bus.gain.value = 0; bus.connect(ctx.destination);
    const t0 = ctx.currentTime + 0.15;
    bus.gain.setValueAtTime(0, t0); bus.gain.linearRampToValueAtTime(v, t0 + 2.5);
    const box = (f, t, len, g) => {           // tiếng hộp nhạc: sin + bội âm, tắt dần
      [[1, 1], [2, 0.32], [3.01, 0.12]].forEach(([m, a]) => {
        const o = ctx.createOscillator(), e = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f * m;
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * a, t + 0.006);
        e.gain.exponentialRampToValueAtTime(0.0001, t + len / m);
        o.connect(e).connect(bus); o.start(t); o.stop(t + len / m + 0.05);
      });
    };
    const bass = (f, t, len, g) => {
      const o = ctx.createOscillator(), e = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.02);
      e.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(e).connect(bus); o.start(t); o.stop(t + len + 0.05);
    };
    const sched = []; // [thời điểm trong vòng, hàm phát(t)]
    MEL.reduce((acc, [n, d]) => { sched.push([acc * beat, t => box(hz(N[n]), t, 1.6, 0.5)]); return acc + d; }, 0);
    BAR.forEach(([bn, ch], i) => {
      const s0 = (1 + i * 3) * beat;
      sched.push([s0, t => bass(hz(N[bn]), t, beat * 2.6, 0.55)]);
      [1, 2].forEach(k => sched.push([s0 + k * beat, t => ch.forEach(c => box(hz(N[c]), t, 0.7, 0.13))]));
    });
    sched.sort((x, y) => x[0] - y[0]);
    let loop = 0, i = 0, stopped = false;
    const tick = () => {
      if (stopped) return;
      const horizon = ctx.currentTime + 0.35;
      while (true) {
        const at = t0 + loop * LOOP + sched[i][0];
        if (at > horizon) break;
        if (at >= ctx.currentTime - 0.02) sched[i][1](at);
        if (++i >= sched.length) { i = 0; loop++; }
      }
    };
    tick(); const id = setInterval(tick, 120);
    return {
      stop(fade = 1.2) {
        if (stopped) return; stopped = true; clearInterval(id);
        const n = ctx.currentTime; bus.gain.cancelScheduledValues(n); bus.gain.setValueAtTime(bus.gain.value, n);
        bus.gain.linearRampToValueAtTime(0, n + fade); setTimeout(() => bus.disconnect(), fade * 1000 + 200);
      }
    };
  }

  return {
    loads: () => loads,
    running: () => !!ctx && ctx.state === 'running',
    // tiếng bấm nhẹ khi đặt ngón tay lên vân tay
    press() { play('beep', 0, 0.18, { v: 0.16, rate: 0.6, fade: 0.06 }); },
    total: FILES.length,
    ready: () => FILES.filter(n => buf[n]).length,
    retry() { loads = ctx ? FILES.map(loadOne) : []; return loads; },
    unlock,
    music,
    // cần gạt
    ratchet() { play('ratchet', pick([0.08, 0.48, 0.88]), 0.16, { v: 0.35, rate: 0.8 + Math.random() * 0.12, fade: 0.05 }); },
    clunk() { play('lever', 0.05, 0.9, { v: 1 }); },
    spring() { play('spring', 0, 0.6, { v: 0.6 }); },
    // máy in
    beepOk() { play('beep', 0, 0.3, { v: 0.25, rate: 0.75 }); },
    printRun(sec = 2.3) { play('printer', 0.7, sec, { v: 0.9, fade: 0.25 }); },
    printStep() {},
    rip() { play('rip', 0.1, 1.0, { v: 0.6, rate: 0.85, fade: 0.25 }); },
    // cầm lên / thả vào
    pick(kind) {
      if (kind === 'bag') play('plastic', pick([0.1, 2.5, 3.8, 5.9]), 0.5, { v: 0.45, fade: 0.2 });
      else if (kind === 'paper') play('paper_pick', 0.45, 0.6, { v: 0.4, fade: 0.25 });
      else play('box_tap', pick([0.28, 0.83, 1.68]), 0.25, { v: 0.4, rate: 0.8, lp: 1200 });
    },
    // thả vào thùng: chỉ một tiếng thịch trầm, nhẹ (tiếng gõ thùng carton hạ tông, lọc hết âm cao)
    drop(kind) {
      if (kind === 'bag') { play('box_tap', 0.28, 0.3, { v: 0.35, rate: 0.5, lp: 320, fade: 0.15 }); play('plastic', pick([1.0, 4.6, 7.5]), 0.6, { v: 0.25, lp: 1800, fade: 0.3 }); }
      else if (kind === 'paper') play('paper_drop', 0.25, 0.7, { v: 0.8, fade: 0.2 });
      else play('box_tap', 0.28, 0.32, { v: 0.6, rate: 0.55, lp: 380, fade: 0.15 });
    },
    // xé bill: phát từng đoạn tiếng xé theo tiến độ kéo
    ripPart(i) { play('rip', 0.1 + i * 0.09, 0.14, { v: 0.5, rate: 0.85, fade: 0.05 }); },
    back() { play('whoosh', 0, 0.43, { v: 0.35, rate: 1.2 }); },
    belt(sec = 1.1) { play('belt', 0.6, sec, { v: 0.45, fade: 0.3 }); },
    flap() { play('flaps', pick([0.1, 1.1, 2.1]), 0.5, { v: 0.9, fade: 0.15 }); },
    // băng keo: phát vòng đoạn kéo băng keo, to nhỏ và nhanh chậm theo tốc độ vuốt
    tape() {
      if (!ctx || !buf.tape || ctx.state !== 'running') { unlock(); return { speed() {}, stop() {} }; }
      const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
      s.buffer = buf.tape; s.loop = true; s.loopStart = 0.3; s.loopEnd = 4.2;
      g.gain.value = 0; s.connect(g).connect(out); s.start(t, 0.3);
      return {
        speed(v) { const k = Math.max(0, Math.min(1.4, v)), n = ctx.currentTime; g.gain.setTargetAtTime((0.1 + k * 0.45) * norm.tape, n, 0.05); s.playbackRate.setTargetAtTime(0.7 + k * 0.2, n, 0.08); },
        stop() { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, 0.04); s.stop(n + 0.3); }
      };
    },
    seal() { play('box_tap', 1.68, 0.25, { v: 0.8, rate: 0.85 }); },
    // thùng rơi xuống sàn: một tiếng bịch trầm. Sóng sine tụt từ 120 xuống 40 Hz cho phần "ụp" dưới đáy,
    // thêm tiếng gõ carton hạ tông và một chút tiếng ồn lọc thấp cho phần "bịch".
    thud() {
      play('box_tap', 0.28, 0.4, { v: 0.9, rate: 0.42, lp: 420, fade: 0.2 });
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.32);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.5);
      const n = ctx.createBufferSource(), nb = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate), d = nb.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
      const f = ctx.createBiquadFilter(), ng = ctx.createGain(); f.type = 'lowpass'; f.frequency.value = 260; ng.gain.value = 0.9;
      n.buffer = nb; n.connect(f).connect(ng).connect(out); n.start(t);
    },
    // dán tem: một tiếng "bộp" giòn, vui tai. Tiếng vỗ giấy ngắn, kèm một nốt tụt nhanh nghe như miếng dán bám chặt.
    sticker() {
      play('paper_drop', 0.25, 0.22, { v: 0.55, rate: 1.25, fade: 0.08 });
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const n = ctx.createBufferSource(), nb = ctx.createBuffer(1, ctx.sampleRate * 0.06, ctx.sampleRate), d = nb.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
      const bp = ctx.createBiquadFilter(), ng = ctx.createGain(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.8; ng.gain.value = 1.1;
      n.buffer = nb; n.connect(bp).connect(ng).connect(out); n.start(t);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.11);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.2);
    },
    scan() { play('scan', 0, 1.0, { v: 0.3, rate: 0.8, fade: 0.3 }); },
    chime() { play('bells', 0.9, 2.6, { v: 0.4, rate: 0.85, fade: 1 }); },
    door(delay = 0) { play('spring', 0, 0.45, { v: 0.35, lp: 1400, delay }); play('box_tap', 0.83, 0.3, { v: 0.7, rate: 0.45, lp: 380, delay: delay + 0.55 }); },
    truck() { play('truck', 0, 5, { v: 0.6, fade: 1.5 }); },
    // Rồ máy khi ấn giữ xe: lặp tiếng xe thật, nhanh và to dần theo k (0..1),
    // cộng một lớp máy trầm (sawtooth qua lọc thấp) rít lên cao theo ga.
    engine() {
      if (!ctx || ctx.state !== 'running') { unlock(); return { set() {}, stop() {} }; }
      const t = ctx.currentTime, g = ctx.createGain(); g.gain.value = 0; g.connect(out);
      let src = null;
      if (buf.truck) {
        src = ctx.createBufferSource(); src.buffer = buf.truck; src.loop = true;
        src.loopStart = 0.6; src.loopEnd = Math.min(4, buf.truck.duration - 0.1);
        const sg = ctx.createGain(); sg.gain.value = 0.9 * (norm.truck || 1);
        const slp = ctx.createBiquadFilter(); slp.type = 'lowpass'; slp.frequency.value = 900;
        src.connect(slp).connect(sg).connect(g); src.start(t, 0.6);
      }
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), og = ctx.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = 38; o2.frequency.value = 19;
      lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 3; og.gain.value = 0.22;
      o.connect(lp); o2.connect(lp); lp.connect(og).connect(g); o.start(t); o2.start(t);
      g.gain.setTargetAtTime(0.75, t, 0.08);
      return {
        set(k) {
          const n = ctx.currentTime, r = 0.68 + k * 0.42;
          if (src) src.playbackRate.setTargetAtTime(r, n, 0.06);
          o.frequency.setTargetAtTime(38 + k * 42, n, 0.1); o2.frequency.setTargetAtTime(19 + k * 21, n, 0.1);
          lp.frequency.setTargetAtTime(240 + k * 520, n, 0.1);
          g.gain.setTargetAtTime(0.55 + k * 0.45, n, 0.08);
        },
        stop() {
          const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, 0.18);
          o.frequency.setTargetAtTime(30, n, 0.2); if (src) src.playbackRate.setTargetAtTime(0.55, n, 0.2);
          const end = n + 0.9; o.stop(end); o2.stop(end); if (src) src.stop(end);
          setTimeout(() => g.disconnect(), 1000);
        }
      };
    }
  };
})();
