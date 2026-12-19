import { useEffect, useRef, useState } from "react";

function createAtmosphere() {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  function oscillator(hz: number, level: number, target: AudioNode | AudioParam) {
    const source = ctx.createOscillator();
    const gain = ctx.createGain();
    source.frequency.value = hz;
    gain.gain.value = level;
    source.connect(gain);
    if (target instanceof AudioParam) gain.connect(target);
    else gain.connect(target);
    source.start();
    return source;
  }

  // Slowly crossfade the notes of a suspended D chord at independent rates.
  [73.42, 110, 146.83, 220.3, 293.66, 329.63, 440].forEach((hz, i) => {
    const voice = ctx.createGain();
    voice.gain.value = 0.09;
    voice.connect(master);
    oscillator(0.025 + i * 0.007, 0.08, voice.gain);
    oscillator(hz, 1, voice);
  });

  const echo = ctx.createDelay();
  const feedback = ctx.createGain();
  echo.delayTime.value = 0.72;
  feedback.gain.value = 0.44;
  echo.connect(feedback);
  feedback.connect(echo);
  feedback.connect(master);

  let timer = 0;
  let index = 0;
  function chime() {
    if (ctx.state !== "running") return;
    const hz = [587.33, 880, 659.26, 440, 493.88, 587.33, 440, 329.63][index++ % 8];
    const now = ctx.currentTime;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(0.19, now + 0.035);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 5);
    envelope.connect(master);
    envelope.connect(echo);
    oscillator(hz, 1, envelope).stop(now + 5);
    oscillator(hz * 2.002, 0.18, envelope).stop(now + 2.7);
    timer = window.setTimeout(chime, 3200 + Math.random() * 4600);
  }

  let active = false;
  function sync() {
    window.clearTimeout(timer);
    const playing = active && !document.hidden;
    master.gain.setTargetAtTime(playing ? 0.19 : 0, ctx.currentTime, playing ? 0.55 : 0.07);
    if (playing) {
      void ctx.resume().then(() => {
        if (active && !document.hidden && ctx.state === "running") {
          window.clearTimeout(timer);
          timer = window.setTimeout(chime, 1600);
        }
      });
    } else if (document.hidden) {
      void ctx.suspend();
    } else {
      timer = window.setTimeout(() => void ctx.suspend(), 480);
    }
  }

  document.addEventListener("visibilitychange", sync);
  return {
    toggle() {
      active = !active;
      sync();
      return active;
    },
    dispose() {
      active = false;
      document.removeEventListener("visibilitychange", sync);
      window.clearTimeout(timer);
      void ctx.close();
    },
  };
}

export function useAtmosphere() {
  const sound = useRef<ReturnType<typeof createAtmosphere> | null>(null);
  const [enabled, setEnabled] = useState(false);
  useEffect(() => () => {
    sound.current?.dispose();
    sound.current = null;
  }, []);

  function toggle() {
    if (typeof AudioContext === "undefined") return;
    sound.current ??= createAtmosphere();
    setEnabled(sound.current.toggle());
  }

  return { enabled, toggle };
}
