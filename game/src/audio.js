// All sound is synthesized with WebAudio — no audio files, no network.
// Kick thump, referee whistle, UI click, crowd cheer (filtered noise) and
// the golden-ball chime. A mute toggle (M key / speaker button) silences
// everything; the AudioContext is created lazily on the first user gesture
// so browsers never block it.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  /** Short sine thump whose pitch falls as the kick lands. */
  function thump(power) {
    const ac = ensure();
    if (!ac || muted) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + power * 0.4, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  /** Two-tone referee whistle (start, goal, full time). */
  function whistle(blasts) {
    const ac = ensure();
    if (!ac || muted) return;
    for (let i = 0; i < blasts; i += 1) {
      const t = ac.currentTime + i * 0.28;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2350, t);
      osc.frequency.setValueAtTime(2150, t + 0.06);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      gain.gain.setValueAtTime(0.12, t + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    }
  }

  /** Tiny UI click for buttons and menu moves. */
  function click() {
    const ac = ensure();
    if (!ac || muted) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, t);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  /** Golden-ball chime: three rising notes when the golden ball goes live. */
  function chime() {
    const ac = ensure();
    if (!ac || muted) return;
    [660, 830, 990].forEach((freq, i) => {
      const t = ac.currentTime + i * 0.09;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  /** Crowd cheer: looped filtered noise that swells, then fades. */
  function cheer(seconds) {
    const ac = ensure();
    if (!ac || muted) return;
    stopCheer();
    const duration = seconds || 1.8;
    const bufferSize = Math.floor(ac.sampleRate * duration);
    const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      const env = Math.min(1, i / (ac.sampleRate * 0.15)) * (1 - i / bufferSize);
      data[i] = (Math.random() * 2 - 1) * env * 0.5;
    }
    const source = ac.createBufferSource();
    source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = ac.createGain();
    gain.gain.value = 0.9;
    source.connect(filter).connect(gain).connect(ac.destination);
    source.start();
    cheerNodes = { source, gain };
    source.onended = () => { cheerNodes = null; };
  }

  function stopCheer() {
    if (cheerNodes) {
      try { cheerNodes.source.stop(); } catch { /* already stopped */ }
      cheerNodes = null;
    }
  }

  return {
    /** Unlock audio on a user gesture (call from any click/key handler). */
    unlock() { ensure(); },
    kick(power) { thump(power); },
    whistle(blasts) { whistle(blasts || 1); },
    click() { click(); },
    chime() { chime(); },
    cheer(seconds) { cheer(seconds); },
    isMuted() { return muted; },
    /** Set mute explicitly (the speaker button and the M key both use it). */
    setMuted(value) {
      muted = !!value;
      if (muted) stopCheer();
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (muted) stopCheer();
      return muted;
    },
  };
}
