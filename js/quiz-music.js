/* 실시간 퀴즈 배경음악 — 교수자 진행 화면에서 문항이 제시되는 동안 재생
   음원 파일 없이 Web Audio API 로 경쾌한 루프(128 BPM, C–G–Am–F)를 만들어 냅니다.
   QuizMusic.play() · stop() · setMuted(bool) · unlock() · muted */
window.QuizMusic = (() => {
  const KEY = "cjh-quiz-music-muted";
  const BPM = 128;
  const STEP = 60 / BPM / 4;            // 16분음표 길이(초)
  const VOLUME = 0.5;
  const f = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // 4마디 진행: C – G – Am – F
  const BASS = [36, 43, 45, 41];
  const CHORD = [[60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65]];
  const _ = null;
  const MEL = [
    [76, _, 79, _, 84, _, 79, _, 76, _, 79, _, 81, 79, 76, _],
    [74, _, 79, _, 83, _, 79, _, 74, _, 79, _, 81, 79, 74, _],
    [72, _, 76, _, 81, _, 76, _, 72, _, 76, _, 79, 76, 72, _],
    [72, _, 77, _, 81, _, 77, _, 79, _, 77, _, 76, _, 74, _]
  ];

  let ctx = null, master = null, noise = null, timer = null, step = 0, nextTime = 0, playing = false;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === "1"; } catch (e) { /* 저장소 없음 */ }

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.1), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function tone(type, freq, t, dur, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function kick(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.8, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.27);
  }

  function hat(t, vol) {
    const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    hp.type = "highpass"; hp.frequency.value = 7000;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(hp); hp.connect(g); g.connect(master);
    s.start(t); s.stop(t + 0.06);
  }

  function schedule(s, t) {
    const bar = Math.floor(s / 16) % 4, i = s % 16;
    if (i % 4 === 0) kick(t);
    if (i % 4 === 2) hat(t, 0.22); else if (i % 2 === 1) hat(t, 0.07);
    if (i % 2 === 0) tone("triangle", f(BASS[bar] + (i % 4 === 2 ? 12 : 0)), t, STEP * 1.6, 0.35);
    if (i % 4 === 2) CHORD[bar].forEach((n) => tone("square", f(n), t, STEP * 0.9, 0.04));
    const m = MEL[bar][i];
    if (m) tone("square", f(m), t, STEP * 1.8, 0.06);
  }

  function loop() {
    while (nextTime < ctx.currentTime + 0.12) {
      schedule(step, nextTime);
      step++;
      nextTime += STEP;
    }
  }

  function fadeTo(v, sec) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(v, t + sec);
  }

  /** 클릭 같은 사용자 동작 안에서 불러 두면 브라우저 자동재생 제한에 걸리지 않습니다. */
  function unlock() {
    if (ensure() && ctx.state === "suspended") ctx.resume().catch(() => {});
  }

  function play() {
    if (playing || !ensure()) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    playing = true;
    step = 0;
    nextTime = ctx.currentTime + 0.06;
    fadeTo(muted ? 0 : VOLUME, 0.3);
    timer = setInterval(loop, 25);
  }

  function stop() {
    if (!playing) return;
    playing = false;
    clearInterval(timer); timer = null;
    fadeTo(0, 0.25);
  }

  function setMuted(v) {
    muted = !!v;
    try { localStorage.setItem(KEY, muted ? "1" : "0"); } catch (e) { /* 저장소 없음 */ }
    if (ctx && playing) fadeTo(muted ? 0 : VOLUME, 0.2);
  }

  return { play, stop, unlock, setMuted, get muted() { return muted; }, get playing() { return playing; } };
})();
