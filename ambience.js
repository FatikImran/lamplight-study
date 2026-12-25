"use strict";

window.ambience = (() => {
  const storageKey = "lamplight-ambience";
  const volumeInput = document.querySelector("#ambient-volume");
  const level = document.querySelector("#ambient-level");
  const muteButton = document.querySelector("#ambient-mute");
  const effectsInput = document.querySelector("#effects-volume");
  const effectsLevel = document.querySelector("#effects-level");
  const Engine = window.AudioContext || window.webkitAudioContext;
  const fadeTime = 1.4;
  const profiles = {
    grain:  { beds: [["wind", .46], ["leaves", .30]], accent: "birds", gap: [7, 17] },
    tree:   { beds: [["wind", .30], ["leaves", .42]], accent: "birds", gap: [5, 14] },
    bridge: { beds: [["river", .58], ["ripples", .35], ["wind", .15]], accent: "water", gap: [7, 15] },
    cart:   { beds: [["wind", .26], ["leaves", .18], ["hearth", .15]], accent: "chimes", gap: [14, 28] },
    lamp:   { beds: [["wind", .21], ["leaves", .17]], accent: "night", gap: [6, 14] },
    archive:{ beds: [["room", .31], ["hearth", .23]], accent: "chimes", gap: [16, 30] },
    lecture:{ beds: [["room", .30], ["leaves", .14]], accent: "chimes", gap: [14, 25] },
    replant:{ beds: [["wind", .25], ["leaves", .29], ["ripples", .18]], accent: "birds", gap: [7, 17] },
    chart:  { beds: [["wind", .43], ["river", .21]], accent: "birds", gap: [10, 20] },
    dive:   { beds: [["room", .28], ["current", .37]], accent: "water", gap: [16, 30] },
    repair: { beds: [["hearth", .46], ["room", .21]], accent: "chimes", gap: [15, 28] },
    power:  { beds: [["room", .35], ["hearth", .29]], accent: "chimes", gap: [12, 24] },
    observatory: { beds: [["wind", .32], ["room", .12]], accent: "night", gap: [10, 21] },
    beacon: { beds: [["wind", .54], ["leaves", .15]], accent: "chimes", gap: [14, 26] },
    city:   { beds: [["wind", .22], ["hearth", .22]], accent: "chimes", gap: [12, 24] }
  };
  const filters = {
    wind:    { high: 47, low: 720, presence: 210, wobble: .095, depth: .38 },
    leaves:  { high: 480, low: 2400, presence: 1200, wobble: .18, depth: .52 },
    river:   { high: 105, low: 1250, presence: 380, wobble: .11, depth: .17 },
    current: { high: 47, low: 290, presence: 125, wobble: .09, depth: .24 },
    ripples: { high: 580, low: 2850, presence: 1510, wobble: .28, depth: .38 },
    room:    { high: 44, low: 380, presence: 140, wobble: .07, depth: .12 },
    hearth:  { high: 100, low: 1450, presence: 560, wobble: .19, depth: .32 }
  };
  const random = (low, high) => low + Math.random() * (high - low);

  function readSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (Number.isInteger(saved?.volume) && saved.volume >= 0 && saved.volume <= 100 && typeof saved.muted === "boolean") {
        const effects = Number.isInteger(saved.effects) && saved.effects >= 0 && saved.effects <= 100 ? saved.effects : 44;
        return { volume: saved.volume, muted: saved.muted, effects };
      }
    } catch { /* Sound can still run for this session. */ }
    return { volume: 38, muted: false, effects: 44 };
  }

  let settings = readSettings();
  let scene = null;
  let context;
  let master;
  let effectsBus;
  let lastCoinAt = -Infinity;
  let noise;
  let track;
  let audioBlocked = false;

  function updateControls() {
    volumeInput.value = settings.volume;
    level.value = settings.volume + "%";
    muteButton.disabled = !Engine;
    volumeInput.disabled = !Engine;
    effectsInput.disabled = !Engine;
    effectsInput.value = settings.effects;
    effectsLevel.value = settings.effects + "%";
    muteButton.setAttribute("aria-pressed", String(settings.muted));
    const needsGesture = audioBlocked || context?.state !== "running";
    muteButton.textContent = !Engine ? "Unavailable" : settings.muted ? "Unmute" : needsGesture ? "Enable sound" : "Mute";
    muteButton.setAttribute("aria-label", muteButton.textContent === "Mute" ? "Mute ambience" : muteButton.textContent);
  }

  function storeSettings() {
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* Keep the setting in memory. */ }
  }

  function updateVolume() {
    if (!master) return;
    const gain = settings.muted ? 0 : .67 * (settings.volume / 100) ** 1.2;
    master.gain.setTargetAtTime(gain, context.currentTime, .065);
    effectsBus.gain.setTargetAtTime(.75 * (settings.effects / 100) ** 1.2, context.currentTime, .045);
  }

  function buildNoise() {
    const frames = context.sampleRate * 12;
    const seam = Math.round(context.sampleRate * .15);
    const buffer = context.createBuffer(2, frames, context.sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const samples = buffer.getChannelData(channel);
      let slow = 0;
      let body = 0;
      for (let index = 0; index < frames + seam; index += 1) {
        const white = random(-1, 1);
        slow = .997 * slow + white * .032;
        body = .95 * body + white * .083;
        const colored = white * .43 + slow * .28 + body * .29;
        if (index < frames) {
          samples[index] = colored;
        } else {
          const offset = index - frames;
          const blend = offset / seam;
          samples[offset] = colored * (1 - blend) + samples[offset] * blend;
        }
      }
    }
    return buffer;
  }

  function filter(type, frequency, q) {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    return node;
  }

  function addBed(mix, name, amount) {
    const spec = filters[name];
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = random(.93, 1.07);
    const high = filter("highpass", spec.high, .54);
    const low = filter("lowpass", spec.low, .65);
    const color = filter("peaking", spec.presence, .6);
    color.gain.value = 3.5;
    const swell = context.createGain();
    swell.gain.value = amount * (1 - spec.depth / 2);
    const oscillator = context.createOscillator();
    oscillator.frequency.value = spec.wobble * random(.78, 1.22);
    const depth = context.createGain();
    depth.gain.value = amount * spec.depth / 2;
    oscillator.connect(depth).connect(swell.gain);
    source.connect(high).connect(low).connect(color).connect(swell).connect(mix.bus);
    source.start(0, random(0, noise.duration));
    oscillator.start();
    mix.sources.push(source, oscillator);
    mix.nodes.push(source, high, low, color, swell, oscillator, depth);
  }

  function note(mix, start, length, points, amount, pan, type = "sine") {
    const voice = context.createOscillator();
    voice.type = type;
    points.forEach(([portion, hz], index) => {
      const when = start + portion * length;
      if (index) voice.frequency.exponentialRampToValueAtTime(hz, when);
      else voice.frequency.setValueAtTime(hz, when);
    });
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(amount, start + length * .19);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + length);
    voice.connect(envelope);
    const stereo = context.createStereoPanner?.();
    if (stereo) {
      stereo.pan.value = pan;
      envelope.connect(stereo).connect(mix.bus);
    } else {
      envelope.connect(mix.bus);
    }
    voice.onended = () => {
      voice.disconnect();
      envelope.disconnect();
      stereo?.disconnect();
    };
    voice.start(start);
    voice.stop(start + length + .01);
  }

  function playAccent(mix, name) {
    const start = context.currentTime + .07;
    const pan = random(-.70, .70);
    if (name === "birds") {
      const pitch = random(1420, 2080);
      const repeats = Math.random() < .55 ? 2 : 3;
      for (let count = 0; count < repeats; count += 1) {
        const peak = pitch * random(1.18, 1.47);
        const at = start + count * random(.18, .23);
        note(mix, at, random(.14, .22), [[0, pitch], [.32, peak], [.7, peak * .90], [1, pitch * .83]], .042, pan);
        note(mix, at + .02, .11, [[0, pitch * 2], [.45, peak * 2], [1, peak * 1.65]], .004, pan);
      }
    } else if (name === "water") {
      for (let drop = 0; drop < 3; drop += 1) {
        const pitch = random(700, 1300);
        note(mix, start + drop * random(.08, .16), .16, [[0, pitch], [.23, pitch * 1.36], [1, pitch * .67]], .015, pan * .6);
      }
    } else if (name === "night") {
      const pitch = random(1700, 2150);
      for (let call = 0; call < 4; call += 1) {
        note(mix, start + call * .09, .062, [[0, pitch * .95], [.45, pitch * 1.05], [1, pitch]], .009, pan);
      }
    } else {
      const pitch = [349.23, 392, 440, 523.25, 587.33][Math.floor(random(0, 5))];
      note(mix, start, 1.8, [[0, pitch]], .031, pan);
      note(mix, start + .013, .67, [[0, pitch * 2.01]], .011, pan);
      note(mix, start + .018, .34, [[0, pitch * 2.76]], .005, pan);
    }
  }

  function scheduleAccent(mix, profile, delay) {
    mix.timer = setTimeout(() => {
      if (mix !== track) return;
      if (!settings.muted && settings.volume && context.state === "running") playAccent(mix, profile.accent);
      scheduleAccent(mix, profile, random(...profile.gap));
    }, delay * 1000);
  }

  function fadeOut(mix) {
    clearTimeout(mix.timer);
    mix.bus.gain.setTargetAtTime(0, context.currentTime, fadeTime / 4);
    const stop = context.currentTime + fadeTime + .1;
    mix.sources.forEach((source) => source.stop(stop));
    setTimeout(() => {
      mix.nodes.forEach((node) => node.disconnect());
      mix.bus.disconnect();
    }, (fadeTime + .2) * 1000);
  }

  function applyScene() {
    if (!context || context.state !== "running" || track?.scene === scene) return;
    if (track) fadeOut(track);
    track = null;
    if (!scene) return;
    const profile = profiles[scene];
    const mix = { scene, bus: context.createGain(), sources: [], nodes: [], timer: null };
    mix.bus.gain.value = 0;
    mix.bus.connect(master);
    for (const [name, amount] of profile.beds) addBed(mix, name, amount);
    mix.bus.gain.setTargetAtTime(1, context.currentTime, fadeTime / 4);
    track = mix;
    scheduleAccent(mix, profile, random(1.7, 3.8));
  }

  async function unlock() {
    if (!Engine || navigator.userActivation?.hasBeenActive === false ||
        (!settings.effects && (settings.muted || !settings.volume))) return false;
    if (context?.state === "running") return true;
    try {
      if (!context || context.state === "closed") {
        context = new Engine();
        master = context.createGain();
        master.gain.value = 0;
        master.connect(context.destination);
        effectsBus = context.createGain();
        effectsBus.gain.value = 0;
        effectsBus.connect(context.destination);
        noise = buildNoise();
      }
      await context.resume();
      audioBlocked = false;
      updateVolume();
      applyScene();
      return context.state === "running";
    } catch {
      audioBlocked = true;
      return false;
    } finally {
      updateControls();
    }
  }

  async function reward(kind, coins = 0) {
    if (!settings.effects || !(await unlock()) || !settings.effects) return;
    const mix = { bus: effectsBus };
    const at = context.currentTime + .015;
    if (kind === "slide-timer") {
      note(mix, at, .68, [[0, 587.33]], .075, -.10);
      note(mix, at + .18, .85, [[0, 783.99]], .060, .10);
    } else if (kind === "coins") {
      if (at - lastCoinAt < .16) return;
      lastCoinAt = at;
      note(mix, at, .26, [[0, 1046.5]], .085, -.16);
      note(mix, at + .054, .32, [[0, 1568]], .061, .15);
      if (coins >= 4) note(mix, at + .12, .34, [[0, 2093]], .032, .23);
    } else if (kind === "finish") {
      const notes = [392, 493.88, 587.33, 783.99];
      for (const [index, pitch] of notes.entries()) {
        const start = at + index * .073;
        note(mix, start, .55 + index * .06, [[0, pitch]], .098 - index * .01, (index - 1.5) * .14);
        note(mix, start + .006, .23, [[0, pitch * 2]], .025, .08);
      }
      if (coins) note(mix, at + .34, .33, [[0, 1568]], .041, .22);
    } else if (kind === "upgrade") {
      note(mix, at, .24, [[0, 170], [.45, 113], [1, 72]], .19, 0, "triangle");
      note(mix, at + .072, .58, [[0, 261.63]], .10, -.16);
      note(mix, at + .13, .73, [[0, 392]], .085, .06);
      note(mix, at + .19, .88, [[0, 523.25]], .088, .19);
      note(mix, at + .24, .76, [[0, 659.25]], .056, .25);
      note(mix, at + .28, .40, [[0, 1046.5]], .031, -.10);
    }
  }

  function useGesture(event) {
    if (!event.isTrusted || event.repeat || event.key === "Escape" || event.target === muteButton) return;
    if (scene) void unlock();
  }

  volumeInput.addEventListener("input", () => {
    settings.volume = volumeInput.valueAsNumber;
    storeSettings();
    updateVolume();
    updateControls();
    void unlock();
  });
  effectsInput.addEventListener("input", () => {
    settings.effects = effectsInput.valueAsNumber;
    storeSettings();
    updateVolume();
    updateControls();
  });
  muteButton.addEventListener("click", () => {
    if (settings.muted) settings.muted = false;
    else if (context?.state === "running") settings.muted = true;
    storeSettings();
    updateVolume();
    updateControls();
    if (!settings.muted) void unlock();
  });
  document.addEventListener("click", useGesture);
  document.addEventListener("keydown", useGesture);
  updateControls();

  return {
    reward,
    setScene(name) {
      scene = Object.hasOwn(profiles, name) ? name : null;
      applyScene();
    }
  };
})();
