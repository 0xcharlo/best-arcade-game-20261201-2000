// Synthesised sound for EMBER CORE (WebAudio, no audio files): every effect
// is a small oscillator/noise burst, and the music is a quiet bass loop the
// game schedules itself. Nothing here loads over the network, and the whole
// bank stays silent until the player first interacts (AudioContext starts
// on a user gesture), so a fresh page load makes no sound.
const MUSIC_NOTES = [55, 55, 65.41, 82.41, 49, 55, 82.41, 73.42]; // A1 A1 C2 E2 G1 A1 E2 D2
const STEP_SECONDS = 0.24;

export function createSoundBank() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = null;
  let step = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.14;
      musicGain.connect(master);
      return true;
    } catch {
      return false;
    }
  }

  function tone({ freq, freqEnd, type = 'sine', dur = 0.12, vol = 0.2, when = 0, dest = null }) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (freqEnd !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(dest ?? master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise({ dur = 0.2, vol = 0.25, freq = 1200, when = 0 }) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  function startMusic() {
    if (!ensure() || musicTimer !== null) return;
    musicTimer = setInterval(() => {
      if (muted) return;
      const freq = MUSIC_NOTES[step % MUSIC_NOTES.length];
      step += 1;
      tone({ freq, type: 'triangle', dur: STEP_SECONDS * 0.95, vol: 0.5, dest: musicGain });
      // A soft sparkle on every fourth step.
      if (step % 4 === 1) tone({ freq: freq * 4, type: 'sine', dur: 0.5, vol: 0.12, dest: musicGain });
    }, STEP_SECONDS * 1000);
  }

  return {
    // Call on the first click / keypress: unlocks audio and starts the loop.
    unlock() {
      if (ensure()) startMusic();
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    shoot() {
      tone({ freq: 720, freqEnd: 190, type: 'square', dur: 0.07, vol: 0.08 });
    },
    enemyDie() {
      noise({ dur: 0.18, vol: 0.22, freq: 900 });
      tone({ freq: 160, freqEnd: 45, type: 'sine', dur: 0.18, vol: 0.22 });
    },
    // A splitter cracking open: a sharp snap, then two rising pings
    // as the splinters hatch - one ping per splinter.
    split() {
      noise({ dur: 0.1, vol: 0.2, freq: 1800 });
      tone({ freq: 520, freqEnd: 780, type: 'sine', dur: 0.1, vol: 0.14, when: 0.05 });
      tone({ freq: 660, freqEnd: 990, type: 'sine', dur: 0.1, vol: 0.14, when: 0.12 });
    },
    // A chain milestone: a bright two-note chime, higher than a pickup.
    chainMilestone() {
      tone({ freq: 1047, type: 'sine', dur: 0.12, vol: 0.16 });
      tone({ freq: 1568, type: 'sine', dur: 0.16, vol: 0.16, when: 0.08 });
    },
    shard() {
      tone({ freq: 880, freqEnd: 1320, type: 'sine', dur: 0.09, vol: 0.14 });
    },
    coreHit() {
      tone({ freq: 220, freqEnd: 110, type: 'sawtooth', dur: 0.35, vol: 0.3 });
      tone({ freq: 233, freqEnd: 116, type: 'sawtooth', dur: 0.35, vol: 0.3, when: 0.12 });
      noise({ dur: 0.3, vol: 0.2, freq: 500 });
    },
    playerBump() {
      tone({ freq: 140, freqEnd: 70, type: 'triangle', dur: 0.15, vol: 0.2 });
    },
    waveClear() {
      [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.16, vol: 0.16, when: i * 0.09 }));
    },
    waveStart() {
      tone({ freq: 330, freqEnd: 660, type: 'triangle', dur: 0.2, vol: 0.16 });
    },
    powerup() {
      [392, 523, 659, 784].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.12, vol: 0.15, when: i * 0.06 }));
    },
    nova() {
      noise({ dur: 0.5, vol: 0.3, freq: 2400 });
      tone({ freq: 120, freqEnd: 30, type: 'sine', dur: 0.5, vol: 0.3 });
    },
    gameOver() {
      [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.35, vol: 0.2, when: i * 0.22 }));
    },
    start() {
      [262, 392, 523].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.14, vol: 0.16, when: i * 0.07 }));
    },
  };
}

// A silent stand-in with the same methods, for the screenshot scenes.
export function createSilentSoundBank() {
  const noop = () => {};
  return {
    unlock: noop, toggleMute: () => false, shoot: noop, enemyDie: noop,
    shard: noop, coreHit: noop, playerBump: noop, waveClear: noop,
    waveStart: noop, powerup: noop, nova: noop, gameOver: noop, start: noop,
    split: noop, chainMilestone: noop,
    get muted() { return true; },
  };
}
