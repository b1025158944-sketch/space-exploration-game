// Every sound in the game is synthesised here with WebAudio — a thrust
// hum, a scan ping, a discovery chime, a dock tone and an alarm — so the
// game ships no audio files at all. Nothing is created until the player
// first interacts, which is when browsers allow sound.
export function createAudio() {
  let context = null;
  let thrustNodes = null;
  let master = null;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  /** A short tone that slides from `from` to `to` Hz over `seconds`. */
  function tone(from, to, seconds, type, volume, delay = 0) {
    if (!ensure()) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    unlock,
    /** The engine hum while thrusting; call every frame, it starts/stops itself. */
    setThrust(on) {
      if (!ensure()) return;
      if (on && !thrustNodes) {
        const osc = context.createOscillator();
        const noise = context.createBufferSource();
        const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
        noise.buffer = buffer;
        noise.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 320;
        const gain = context.createGain();
        gain.gain.value = 0.0;
        gain.gain.linearRampToValueAtTime(0.12, context.currentTime + 0.15);
        osc.type = 'sawtooth';
        osc.frequency.value = 52;
        osc.connect(filter);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        osc.start();
        noise.start();
        thrustNodes = { osc, noise, gain };
      } else if (!on && thrustNodes) {
        const { osc, noise, gain } = thrustNodes;
        thrustNodes = null;
        gain.gain.linearRampToValueAtTime(0, context.currentTime + 0.12);
        window.setTimeout(() => {
          try { osc.stop(); noise.stop(); } catch { /* already stopped */ }
        }, 200);
      }
    },
    /** The scan's answering ping, rising as the channel locks on. */
    scanPing() {
      tone(620, 1180, 0.35, 'sine', 0.22);
    },
    /** A bright two-note chime when a scan reveals a site. */
    scanFound() {
      tone(880, 880, 0.18, 'sine', 0.2);
      tone(1318, 1318, 0.3, 'sine', 0.18, 0.12);
    },
    /** A warm little arpeggio when cargo comes aboard. */
    collect() {
      tone(523, 523, 0.12, 'triangle', 0.22);
      tone(659, 659, 0.12, 'triangle', 0.22, 0.09);
      tone(784, 784, 0.22, 'triangle', 0.22, 0.18);
    },
    /** A soft dock tone when the ship enters a station's ring. */
    dock() {
      tone(392, 392, 0.25, 'sine', 0.18);
      tone(587, 587, 0.35, 'sine', 0.16, 0.15);
    },
    /** A dull thud when a rock hits the hull. */
    hit() {
      tone(140, 55, 0.25, 'square', 0.2);
    },
    /** Two rising notes when the fuel gauge drops low. */
    lowFuel() {
      tone(440, 440, 0.14, 'square', 0.1);
      tone(440, 440, 0.14, 'square', 0.1, 0.2);
    },
    /** A short fanfare when the Helium-3 goal is reached. */
    win() {
      tone(523, 523, 0.16, 'triangle', 0.22);
      tone(659, 659, 0.16, 'triangle', 0.22, 0.14);
      tone(784, 784, 0.16, 'triangle', 0.22, 0.28);
      tone(1046, 1046, 0.45, 'triangle', 0.22, 0.42);
    },
  };
}
