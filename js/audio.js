// Procedural sound effects + a light adaptive soundtrack via Web Audio. No audio files.
export function createAudio() {
  let ac = null, master = null, sfxBus = null, musicBus = null;
  let muted = (typeof localStorage !== 'undefined' && localStorage.getItem('dtr-muted')) === '1';
  const last = {};
  let musicTimer = null, step = 0, nextAt = 0, intensity = 0;

  function ensure() {
    if (!ac) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      ac = new Ctx();
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
      sfxBus = ac.createGain(); sfxBus.gain.value = 0.7; sfxBus.connect(master);
      musicBus = ac.createGain(); musicBus.gain.value = 0.35; musicBus.connect(master);
    }
    if (ac.state === 'suspended') ac.resume();
    return true;
  }

  function tone({ type = 'sine', f = 440, f2, dur = 0.1, vol = 0.2, delay = 0, bus = sfxBus, at }) {
    const t0 = (at ?? ac.currentTime) + delay;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(bus);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  let noiseBuf = null;
  function noise({ dur = 0.2, vol = 0.2, freq = 1200, q = 0.8, delay = 0, type = 'bandpass', bus = sfxBus, at }) {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t0 = (at ?? ac.currentTime) + delay;
    const src = ac.createBufferSource(), flt = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf; flt.type = type; flt.frequency.value = freq; flt.Q.value = q;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt).connect(g).connect(bus);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  const arp = (notes, gap, opts) => notes.forEach((f, i) => tone({ f, delay: i * gap, ...opts }));

  const SFX = {
    hitscan: () => tone({ type: 'square', f: 1800, f2: 900, dur: 0.05, vol: 0.03 }),
    projectile: () => tone({ type: 'triangle', f: 260, f2: 520, dur: 0.12, vol: 0.08 }),
    beam: () => { tone({ type: 'sawtooth', f: 160, f2: 60, dur: 0.4, vol: 0.07 }); tone({ f: 1400, f2: 2800, dur: 0.25, vol: 0.04 }); },
    aura: () => tone({ f: 330, f2: 110, dur: 0.45, vol: 0.1 }),
    support: () => arp([523, 659, 784, 1047], 0.06, { dur: 0.18, vol: 0.05 }),
    impact: () => noise({ dur: 0.08, vol: 0.06, freq: 600 }),
    kill: () => { noise({ dur: 0.14, vol: 0.08, freq: 2400 }); tone({ type: 'square', f: 880, f2: 220, dur: 0.08, vol: 0.025 }); },
    bossDown: () => { noise({ dur: 1.6, vol: 0.35, freq: 300, type: 'lowpass' }); arp([262, 330, 392, 523, 659, 784], 0.09, { type: 'triangle', dur: 0.5, vol: 0.09 }); },
    baseHit: () => { tone({ type: 'sawtooth', f: 120, f2: 40, dur: 0.45, vol: 0.18 }); noise({ dur: 0.3, vol: 0.15, freq: 200, type: 'lowpass' }); },
    blink: () => tone({ type: 'sine', f: 600, f2: 2400, dur: 0.1, vol: 0.05 }),
    emp: () => { tone({ type: 'sawtooth', f: 900, f2: 40, dur: 0.6, vol: 0.12 }); noise({ dur: 0.5, vol: 0.12, freq: 3000 }); },
    place: () => arp([660, 990], 0.05, { type: 'triangle', dur: 0.12, vol: 0.08 }),
    upgrade: () => arp([523, 784, 1047, 1568], 0.05, { type: 'triangle', dur: 0.15, vol: 0.08 }),
    sell: () => arp([880, 660, 440], 0.05, { type: 'triangle', dur: 0.1, vol: 0.06 }),
    error: () => tone({ type: 'square', f: 140, dur: 0.15, vol: 0.06 }),
    click: () => tone({ type: 'triangle', f: 1200, dur: 0.04, vol: 0.04 }),
    waveStart: () => { tone({ type: 'sawtooth', f: 110, f2: 440, dur: 0.6, vol: 0.06 }); noise({ dur: 0.6, vol: 0.05, freq: 800 }); },
    waveCleared: () => arp([392, 523, 659, 784], 0.08, { type: 'triangle', dur: 0.3, vol: 0.08 }),
    bossAlarm: () => { for (let i = 0; i < 4; i++) tone({ type: 'square', f: 440, f2: 220, dur: 0.3, vol: 0.06, delay: i * 0.35 }); },
    win: () => arp([392, 523, 659, 784, 1047, 1319], 0.12, { type: 'triangle', dur: 0.6, vol: 0.1 }),
    lose: () => arp([392, 330, 262, 196, 131], 0.18, { type: 'sawtooth', dur: 0.6, vol: 0.07 }),
  };

  function play(name) {
    if (muted || !ensure() || !SFX[name]) return;
    const now = ac.currentTime;
    if (now - (last[name] || 0) < 0.045) return; // throttle rapid-fire sounds
    last[name] = now;
    SFX[name]();
  }

  // Simple step sequencer: bass pulse + hats; intensity rises during waves / boss.
  const BASS = [55, 55, 65.4, 55, 49, 49, 58.3, 49];
  function schedule() {
    if (!ac) return;
    while (nextAt < ac.currentTime + 0.2) {
      const s = step % 16;
      if (s % 2 === 0) tone({ type: 'sawtooth', f: BASS[(step >> 1) % 8], dur: 0.22, vol: 0.05 + intensity * 0.04, bus: musicBus, at: nextAt });
      if (intensity > 0 && s % 4 === 0) { tone({ f: 120, f2: 40, dur: 0.18, vol: 0.12 * intensity, bus: musicBus, at: nextAt }); }
      if (intensity > 0 && s % 2 === 1) noise({ dur: 0.04, vol: 0.02 * intensity, freq: 8000, type: 'highpass', bus: musicBus, at: nextAt });
      if (intensity > 1 && s % 8 === 4) tone({ type: 'square', f: 880, f2: 440, dur: 0.12, vol: 0.02, bus: musicBus, at: nextAt });
      nextAt += 0.13;
      step++;
    }
  }

  return {
    play,
    unlock: () => {
      if (!ensure()) return;
      if (!musicTimer) { nextAt = ac.currentTime + 0.05; musicTimer = setInterval(schedule, 60); }
    },
    setIntensity: (v) => { intensity = v; },
    isMuted: () => muted,
    toggleMute() {
      muted = !muted;
      try { localStorage.setItem('dtr-muted', muted ? '1' : '0'); } catch { /* ignore */ }
      if (ac) master.gain.setTargetAtTime(muted ? 0 : 0.5, ac.currentTime, 0.05);
      return muted;
    },
  };
}
