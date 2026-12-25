"use strict";

window.vocabQuest = (() => {
  const chapters = [
    { title: "Harvest the lower terraces", zone: "Lower Market", mode: "grain", job: "Harvest", sky: "#dfaa83", ridge: "#9e7582", far: "#776982", ground: "#6f7547", plot: "#535837", light: "#fbd282" },
    { title: "Plant the hillside orchard", zone: "Ember Steps", mode: "tree", job: "Plant", sky: "#c897a5", ridge: "#9d7f96", far: "#706b88", ground: "#606d54", plot: "#485842", light: "#efac9b" },
    { title: "Rebuild the old footbridge", zone: "Old Viaduct", mode: "bridge", job: "Build", sky: "#99aac6", ridge: "#7c92b2", far: "#676d8f", ground: "#5f7971", plot: "#506963", light: "#f8cf9b" },
    { title: "Deliver supplies across town", zone: "Orchard Terrace", mode: "cart", job: "Deliver", sky: "#d79d8f", ridge: "#9a738b", far: "#74617a", ground: "#897262", plot: "#624b52", light: "#ffe092" },
    { title: "Light the archive road", zone: "Archive Road", mode: "lamp", job: "Light", sky: "#60587d", ridge: "#535172", far: "#474769", ground: "#4a5264", plot: "#363d53", light: "#ffd286" },
    { title: "Restore the Grand Archive", zone: "Grand Archive", mode: "archive", job: "Restore", sky: "#514972", ridge: "#635579", far: "#4a486b", ground: "#535068", plot: "#3d3a51", light: "#fff09a" }
  ];
  const projects = [
    ["Riverbank barley", "Golden rye", "Red millet", "Sunset wheat", "Hilltop oats"],
    ["Cherry grove", "Pear terrace", "Apricot walk", "Plum garden", "Apple orchard"],
    ["Timber footbridge", "Stone arch bridge", "Rope suspension bridge", "Iron truss bridge", "Five-arch viaduct"],
    ["Market provisions", "Workshop timber", "Garden seedlings", "Tram fittings", "Archive crates"],
    ["Copper lanterns", "Rose lanterns", "Jade lanterns", "Blue lanterns", "Summit beacons"],
    ["The Grand Archive"]
  ];
  const projectColors = [
    ["#fbd282", "#efd086", "#f0a373", "#ffe09b", "#e3c9a5"],
    ["#f3a4bb", "#dbeaaa", "#ffc080", "#c3a9e3", "#f08a87"],
    ["#e7b886", "#d0c8c2", "#f0d596", "#a9d4de", "#e7b6ad"],
    ["#ffe092", "#d9ae80", "#a9d5aa", "#9fcbdd", "#e7b2ba"],
    ["#ffd286", "#ffb4c9", "#a4e0ba", "#b1d6ff", "#fff3c5"],
    ["#fff09a"]
  ];
  const storageKey = "lamplight-vocab-pace-v1";
  const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  const section = document.querySelector("#live-quest");
  const width = 420;
  const height = 178;
  const checkpoints = 36;
  const clamp = (number, min, max) => Math.min(max, Math.max(min, number));
  const lookup = (selector) => section.querySelector(selector);
  function chapterFor(list) {
    const area = Math.floor((list - 1) / 5);
    const stage = (list - 1) % 5;
    return { ...chapters[area], stage, area, project: projects[area][stage], light: projectColors[area][stage] };
  }
  const defaults = { minutes: 10, elapsed: 0, started: null };
  let saved = readStorage();
  let list = null;
  let finishCallback;
  let pace = { ...defaults };
  let canvas;
  let ctx;
  let frame = 0;
  let lastPaint = 0;
  let celebration = null;
  let visible = true;
  let lastScrub = 0;
  let scrubTimer;
  let finale = false;
  let lecture = null;
  let recall = false;
  let slideQueue = [];
  let slideAlarm;

  const paceKey = (number) => lecture ? (lecture.id === "2" ? "slide:" : lecture.id + ":") + number : number;

  function readStorage() {
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey));
      return parsed && typeof parsed.lists === "object" && parsed.lists ? parsed : { lists: {} };
    } catch {
      return { lists: {} };
    }
  }

  function restorePace(number) {
    const value = saved.lists[paceKey(number)];
    if (!value || !Number.isInteger(value.minutes) || value.minutes < 1 || value.minutes > 120 ||
        !Number.isFinite(value.elapsed) || value.elapsed < 0) {
      return { ...defaults, minutes: lecture?.dive ? 2 : lecture ? 5 : number === 26 ? 25 : 10 };
    }
    return { minutes: value.minutes, elapsed: clamp(value.elapsed, 0, value.minutes * 60),
      started: Number.isFinite(value.started) && value.started <= Date.now() ? value.started : null };
  }

  function persist() {
    if (list && !recall) saved.lists[paceKey(list)] = { ...pace };
    clearTimeout(slideAlarm);
    if (slideQueue.length && (lecture?.atlas || lecture?.dive) && list && pace.started !== null) {
      slideAlarm = setTimeout(() => repaint(performance.now()), Math.ceil(pace.minutes * 60000 - seconds() * 1000));
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(saved));
      if (lookup(".quest-storage")) lookup(".quest-storage").hidden = true;
    } catch {
      if (lookup(".quest-storage")) lookup(".quest-storage").hidden = false;
    }
  }

  function seconds() {
    const running = pace.started === null ? 0 : Math.max(0, (Date.now() - pace.started) / 1000);
    return clamp(pace.elapsed + running, 0, pace.minutes * 60);
  }

  function setProgress(elapsed, running) {
    pace.elapsed = clamp(elapsed, 0, pace.minutes * 60);
    pace.started = running && pace.elapsed < pace.minutes * 60 ? Date.now() : null;
    persist();
    repaint(performance.now());
    requestFrame();
  }

  const motion = () => typeof saved.motion === "boolean" ? saved.motion : !motionQuery.matches;
  const clock = (secondsLeft) => {
    const total = Math.max(0, Math.ceil(secondsLeft));
    return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
  };

  function mount(next, onFinish, allComplete, slideTrack = null, recallReview = false) {
    finishCallback = onFinish;
    if (slideTrack?.id !== lecture?.id || !(slideTrack?.atlas || slideTrack?.dive) || allComplete) slideQueue = [];
    else if (slideQueue.length) {
      slideQueue = slideQueue.filter((number) => !slideTrack.completed.includes(number));
      next = slideQueue[0] ?? next;
    }
    const startQueuedSlide = slideQueue.length && next !== list;
    if (next === list && allComplete === finale && recallReview === recall && slideTrack?.id === lecture?.id &&
        (!slideTrack || slideTrack.completed.join(",") === lecture.completed.join(","))) {
      lecture = slideTrack;
      return;
    }
    clearTimeout(scrubTimer);
    if (lecture && list && slideTrack && (next !== list || slideTrack.id !== lecture.id) && pace.started !== null) {
      pace = { ...pace, elapsed: seconds(), started: null };
    }
    if (list) persist();
    if (celebration && (celebration.lecture ? celebration.lecture !== slideTrack?.id || !slideTrack.completed.includes(celebration.list) :
        recallReview || slideTrack || (next !== celebration.list + 1 && !(allComplete && celebration.list === 26)))) {
      celebration = null;
    }
    lecture = slideTrack;
    recall = recallReview;
    list = next;
    finale = allComplete;
    section.hidden = !next && !allComplete;
    canvas = null;
    ctx = null;
    if (!next) {
      cancelAnimationFrame(frame);
      frame = 0;
      section.innerHTML = allComplete ? '<div class="quest-finale"><p class="eyebrow">' +
        (recall ? 'QUEST 3 COMPLETE</p><h2>Arrived at Crown Station</h2><p class="muted">Missed-word review complete.' :
          lecture?.dive ? 'GRE GUIDE COMPLETE</p><h2>The Sunken Chart is mapped</h2><p class="muted">All 84 beacons are lit.' :
          lecture?.atlas ? 'HCI REVISION COMPLETE</p><h2>The Star Atlas is restored</h2><p class="muted">All 24 stars are lit.' :
          lecture ? 'HCI QUEST COMPLETE</p><h2>The Lecture Hall is lit</h2><p class="muted">All 24 slides reviewed.' :
          'VOCABULARY EXPEDITION COMPLETE</p><h2>The Grand Archive is open</h2><p class="muted">All 25 lists and the final 250-word review are recorded on your trail.') +
        '</p></div><div class="quest-screen"><canvas width="' + width + '" height="' + height + '" aria-label="Restored location"></canvas></div>' : "";
      if (allComplete) {
        canvas = lookup("canvas");
        canvas.classList.toggle("train-canvas", recall);
        configureReadingCanvas();
        ctx = recall ? { canvas } : canvas.getContext("2d");
        if (recall) window.trainScene.attach(canvas, () => repaint(performance.now()));
        repaint(performance.now());
        requestFrame();
      }
      return;
    }
    if (recall) {
      mountRecall();
      return;
    }
    pace = restorePace(next);
    if (startQueuedSlide) {
      pace = { ...pace, elapsed: 0, started: Date.now() };
      persist();
    }
    const chapter = lecture?.dive ? { title: "Map the Sunken Chart", project: "The Sunken Chart" } :
      lecture?.atlas ? { title: "Restore the Star Atlas", project: "The Star Atlas" } :
      lecture ? { title: "Light the Lecture Hall", project: "The Lecture Hall", zone: "HCI" } : chapterFor(next);
    const words = next === 26 ? "250 words · Final list" : "50 words";
    const routeStatus = next === 26 ? "Final area" :
      "Project " + (chapter.stage + 1) + " of 5" +
      (chapter.stage ? " · " + chapter.stage + (chapter.stage === 1 ? " project finished here" : " projects finished here") : "");
    const nextArea = chapters[chapter.area + 1];
    const label = lecture?.unit === "page" ? "Page" : "Slide";
    const progressLabel = lecture ? (lecture.dive ? "GRE GUIDE" : lecture.atlas ? "HCI REVISION" : "HCI") +
      " · " + label.toUpperCase() + " " + next + " OF " + lecture.total : "VOCABULARY · LIST " + next + " OF 26 · " + chapter.zone.toUpperCase();
    const detail = lecture ? lecture.completed.length + " of " + lecture.total + " " + lecture.unit + "s complete" : words + " · " + routeStatus;
    const picker = lecture ? '<label>Study <select id="reading-step" aria-label="Choose ' + lecture.unit + '">' +
      Array.from({ length: lecture.total }, (_, index) => {
        const number = index + 1;
        const done = lecture.completed.includes(number);
        return '<option value="' + number + '"' + (number === next ? ' selected' : '') +
          (done ? ' disabled' : '') + '>' + label + ' ' + number + (done ? " · Done" : "") + '</option>';
      }).join("") + '</select></label>' : "";
    section.innerHTML = '<header class="quest-header"><div><p class="eyebrow">' + progressLabel +
      '</p><h2>' + chapter.project + '</h2><p>' + detail +
      '</p></div><div class="quest-config">' + picker + '<label>Plan <input class="quest-minutes" type="number" min="1" max="120" step="1" required aria-label="Planned minutes for this step"> min</label>' +
      '<button class="outline quest-motion" type="button"></button></div></header>' +
      '<div class="quest-screen"><canvas width="' + width + '" height="' + height + '" aria-label="' + chapter.title + ' game scene"></canvas><div class="quest-hud"></div><div class="quest-banner" role="status" hidden></div></div>' +
      (lecture ? '' : '<div class="quest-route"><ol aria-label="Projects in ' + chapter.zone + '">' + projects[chapter.area].map((project, index) =>
        '<li' + (index === chapter.stage ? ' aria-current="step"' : '') + '><span aria-hidden="true">' +
        (index < chapter.stage ? '✓' : index === chapter.stage ? '◆' : '◇') + '</span> ' + project + '</li>').join("") + '</ol>' +
      (nextArea ? '<small>Next area · ' + nextArea.zone + ' · List ' + ((chapter.area + 1) * 5 + 1) + '</small>' : '') + '</div>') +
      '<div class="quest-controls"><div class="quest-buttons"><button class="outline quest-play" type="button">Start</button>' +
      ((lecture?.atlas || lecture?.dive) ? '<button class="outline quest-sequence" type="button">Start all</button>' : '') +
      '<button class="outline quest-reset" type="button">Reset pace</button></div>' +
      '<div class="quest-scrub"><label for="quest-seek">Adjust pace <span class="quest-clock"></span></label>' +
      '<input type="range" min="0" max="1000" value="0" id="quest-seek"></div><button class="gold quest-finish" type="button">Finish ' +
      (lecture?.unit ?? 'list') + ' ' + next + '</button>' +
      '<small class="quest-storage" hidden>Your browser could not save the pace settings.</small></div>';
    canvas = lookup("canvas");
    configureReadingCanvas();
    ctx = canvas.getContext("2d");
    lookup(".quest-minutes").value = pace.minutes;
    refreshMotionButton();
    repaint(performance.now());
    requestFrame();
  }

  function configureReadingCanvas() {
    if (!lecture?.atlas && !lecture?.dive) return;
    canvas.classList.add("atlas-canvas");
    canvas.width = 840;
    canvas.height = 356;
  }

  function mountRecall() {
    section.innerHTML = '<header class="quest-header"><div><p class="eyebrow">' +
      (recall === "3" ? "QUEST 3 · MISSED VOCABULARY" : "VOCABULARY REVISION") + '</p>' +
      '<h2>The Crown Express</h2></div><div class="quest-config"><button class="outline train-center" type="button">Center view</button>' +
      '<button class="outline quest-motion" type="button"></button></div></header>' +
      '<div class="quest-screen"><canvas class="train-canvas" aria-label="First-person Crown Express carriage"></canvas></div>' +
      '<section class="recall-cards" aria-label="Missed vocabulary flashcards"></section>';
    canvas = lookup("canvas");
    ctx = { canvas };
    const refresh = () => {
      repaint(performance.now());
      requestFrame();
    };
    window.trainScene.attach(canvas, refresh);
    window.flashcards.mount(lookup(".recall-cards"), () => finishCallback(list), refresh, recall);
    refreshMotionButton();
    refresh();
  }

  function refreshMotionButton() {
    const button = lookup(".quest-motion");
    if (!button) return;
    button.textContent = motion() ? "Motion on" : "Motion off";
    button.setAttribute("aria-pressed", String(motion()));
  }

  function repaint(now) {
    if (!ctx) return;
    if (finale) {
      const fireworks = celebration && now - celebration.started < 1200 ? (now - celebration.started) / 1200 : null;
      if (fireworks === null) celebration = null;
      if (recall) window.trainScene.draw(ctx, 1, now, motion(), true);
      else if (lecture) drawSlideScene(null, 1, now, fireworks);
      else draw(chapterFor(26), 1, now, fireworks);
      return;
    }
    if (recall) {
      const { fraction } = window.flashcards.journey(now, motion());
      window.trainScene.draw(ctx, fraction, now, motion(), window.flashcards.finished());
      return;
    }
    const elapsed = seconds();
    const fraction = elapsed / (pace.minutes * 60);
    if (fraction >= 1 && pace.started !== null) {
      pace.elapsed = pace.minutes * 60;
      pace.started = null;
      persist();
      if (lecture) void window.ambience.reward("slide-timer");
      if (slideQueue.length) {
        slideQueue.shift();
        if (slideQueue.length) {
          lecture.onSelect(slideQueue[0]);
          return;
        }
      }
    }
    const active = pace.started !== null;
    const chapter = lecture ? { zone: lecture.dive ? "Sunken Chart" : lecture.atlas ? "Star Atlas" : "Lecture Hall" } : chapterFor(list);
    const celebrating = celebration && now - celebration.started < 1200;
    if (!celebrating) celebration = null;
    const seek = lookup("#quest-seek");
    if (Date.now() - lastScrub > 110) seek.value = Math.round(fraction * 1000);
    const percent = Math.round(fraction * 100);
    const valueText = percent + "% of planned pace";
    if (seek.getAttribute("aria-valuetext") !== valueText) seek.setAttribute("aria-valuetext", valueText);
    const time = clock(pace.minutes * 60 - elapsed) + " left";
    const readout = lookup(".quest-clock");
    if (readout.textContent !== time) readout.textContent = time;
    const play = lookup(".quest-play");
    const playText = active ? "Pause" : elapsed > 0 ? "Resume" : "Start";
    if (play.textContent !== playText) play.textContent = playText;
    play.disabled = fraction >= 1;
    const sequence = lookup(".quest-sequence");
    if (sequence) {
      const label = slideQueue.length ? "Stop auto-start" : "Start all";
      if (sequence.textContent !== label) sequence.textContent = label;
    }
    const hud = lookup(".quest-hud");
    const status = fraction >= 1 ? "Pace reached · finish when ready" :
      active ? chapter.zone + " · In motion" : elapsed ? "Paused" : "Ready to set out";
    if (hud.textContent !== status) hud.textContent = status;
    const banner = lookup(".quest-banner");
    banner.hidden = !celebrating;
    lookup(".quest-finish").disabled = Boolean(celebrating);
    if (lecture) {
      if (celebrating) banner.textContent = (lecture.dive ? "Page " : "Slide ") + celebration.list + " complete!";
      drawSlideScene(celebrating ? celebration.list : list, fraction, now, celebrating ? (now - celebration.started) / 1200 : null);
    } else if (celebrating) {
      const finished = chapterFor(celebration.list);
      banner.textContent = finished.project + " complete!";
      draw(finished, 1, now, (now - celebration.started) / 1200);
    } else {
      draw(chapter, fraction, now, null);
    }
  }

  function requestFrame() {
    if (frame || !ctx || !visible || section.hidden || document.hidden) return;
    frame = requestAnimationFrame(tick);
  }

  window.addEventListener("resize", () => {
    if (recall && !section.hidden) repaint(performance.now());
  });

  function tick(now) {
    frame = 0;
    if (!ctx || !visible || section.hidden || document.hidden) return;
    const animate = motion();
    const travelling = recall && !finale && animate && window.flashcards.journey(now, animate).fraction < 1;
    if ((recall && !travelling) || now - lastPaint >= (animate ? 28 : 200)) {
      repaint(now);
      lastPaint = now;
    }
    if (recall ? travelling : animate || pace.started !== null || celebration) requestFrame();
  }

  section.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || !list) return;
    if (button.matches(".train-center")) {
      window.trainScene.center();
      repaint(performance.now());
    }
    if (button.matches(".quest-play")) setProgress(seconds(), pace.started === null);
    if (button.matches(".quest-sequence")) {
      if (slideQueue.length) {
        slideQueue = [];
        setProgress(seconds(), false);
      } else {
        slideQueue = Array.from({ length: lecture.total }, (_, index) => index + 1)
          .filter((number) => !lecture.completed.includes(number));
        if (slideQueue[0] === list) setProgress(0, true);
        else lecture.onSelect(slideQueue[0]);
        lookup(".quest-sequence")?.focus({ preventScroll: true });
      }
    }
    if (button.matches(".quest-reset")) setProgress(0, false);
    if (button.matches(".quest-motion")) {
      saved.motion = !motion();
      if (!saved.motion) celebration = null;
      persist();
      refreshMotionButton();
      repaint(performance.now());
      requestFrame();
    }
    if (button.matches(".quest-finish")) {
      const finished = list;
      const previous = { ...pace };
      pace = { ...pace, elapsed: seconds(), started: null };
      celebration = motion() ? { list: finished, lecture: lecture?.id, started: performance.now() } : null;
      if (!finishCallback(finished)) {
        pace = previous;
        celebration = null;
        return;
      }
      lookup(".quest-play")?.focus({ preventScroll: true });
    }
  });

  section.addEventListener("change", (event) => {
    if (event.target.matches("#reading-step")) {
      const number = Number(event.target.value);
      if (Number.isInteger(number) && number >= 1 && number <= lecture.total && !lecture.completed.includes(number)) {
        slideQueue = [];
        clearTimeout(slideAlarm);
        lecture.onSelect(number);
        repaint(performance.now());
        lookup("#reading-step")?.focus({ preventScroll: true });
      }
      return;
    }
    if (!event.target.matches(".quest-minutes")) return;
    if (!event.target.reportValidity()) {
      event.target.value = pace.minutes;
      return;
    }
    const previous = seconds() / (pace.minutes * 60);
    const running = pace.started !== null;
    pace.minutes = event.target.valueAsNumber;
    setProgress(previous * pace.minutes * 60, running);
  });

  document.addEventListener("keydown", (event) => {
    if (!recall || section.hidden || !["ArrowLeft", "ArrowRight"].includes(event.key) ||
        event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.("input,select,textarea,button,dialog,[contenteditable]")) return;
    event.preventDefault();
    window.trainScene.turn(event.key === "ArrowRight" ? .12 : -.12);
    repaint(performance.now());
  });

  section.addEventListener("input", (event) => {
    if (!event.target.matches("#quest-seek")) return;
    lastScrub = Date.now();
    pace.elapsed = event.target.valueAsNumber / 1000 * pace.minutes * 60;
    pace.started = pace.started !== null && (slideQueue.length || pace.elapsed < pace.minutes * 60) ? Date.now() : null;
    repaint(performance.now());
    clearTimeout(scrubTimer);
    scrubTimer = setTimeout(persist, 125);
    requestFrame();
  });

  section.addEventListener("change", (event) => {
    if (event.target.matches("#quest-seek")) persist();
  });

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) {
      repaint(performance.now());
      requestFrame();
    }
  });
  observer.observe(section);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) persist();
    else {
      repaint(performance.now());
      requestFrame();
    }
  });
  motionQuery.addEventListener("change", () => {
    refreshMotionButton();
    repaint(performance.now());
    requestFrame();
  });

  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function polygon(points, color) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(Math.round(x), Math.round(y));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function trailPoint(step, mode) {
    if (mode === "bridge") return [24 + step / checkpoints * 364, 123 + Math.sin(step / checkpoints * Math.PI) * 12];
    const strip = Math.min(3, Math.floor(step / 9));
    const along = (step - strip * 9) / 9;
    const ends = [35 - strip * 3, 365 + strip * 6];
    return [ends[0] + (strip % 2 ? 1 - along : along) * (ends[1] - ends[0]), 89 + strip * 21];
  }

  function avatarPoint(step, mode) {
    if (mode === "bridge") return trailPoint(step, mode);
    const left = Math.floor(step);
    const from = trailPoint(left, mode);
    const next = trailPoint(Math.min(checkpoints, left + 1), mode);
    const fraction = step - left;
    return [from[0] + (next[0] - from[0]) * fraction, from[1] + (next[1] - from[1]) * fraction];
  }

  function building(x, y, chapter, large = false) {
    const w = large ? 47 : 29;
    const h = large ? 29 : 18;
    rect(x, y - h, w, h, "#756379");
    rect(x + w - 6, y - h, 7, h, "#53475d");
    polygon([[x - 4, y - h], [x + w / 2, y - h - (large ? 15 : 9)], [x + w + 4, y - h], [x + w, y - h + 3], [x, y - h + 3]], "#4b364f");
    rect(x + 4, y - h + 6, 4, 5, chapter.light);
    rect(x + w - 12, y - h + 6, 4, 5, chapter.light);
    rect(x + w / 2 - 3, y - 9, 6, 9, "#3c3146");
  }

  function landscape(chapter, t) {
    rect(0, 0, width, height, chapter.sky);
    const moonX = chapter.mode === "bridge" ? 57 : 336;
    rect(moonX - 6, 13, 26, 26, "#f5cca33b");
    rect(moonX - 3, 16, 20, 20, "#f5cca34e");
    rect(moonX, 19, 14, 14, chapter.light);
    if (chapter.mode === "lamp" || chapter.mode === "archive") {
      for (let index = 0; index < 29; index += 1) {
        rect((index * 47 + 9) % width, (index * 17) % 53, 1, 1, Math.sin(t * 2 + index) > 0 ? "#f4dcb5" : "#9a84a4");
      }
    }
    for (let index = 0; index < 5; index += 1) {
      const x = ((index * 103 + t * (1 + index * .15)) % (width + 60)) - 45;
      const y = 9 + (index * 13) % 34;
      rect(x, y + 3, 29, 4, "#ffe5cf50");
      rect(x + 7, y, 15, 4, "#ffe5cf64");
    }
    polygon([[0, 69], [33, 40], [74, 53], [114, 28], [151, 47], [190, 35], [227, 59], [280, 37], [321, 55], [364, 37], [420, 67], [420, 113], [0, 113]], chapter.ridge);
    polygon([[0, 73], [57, 64], [91, 51], [126, 65], [176, 54], [231, 71], [289, 53], [331, 64], [388, 52], [420, 64], [420, 108], [0, 108]], chapter.far);
    polygon([[0, 72], [75, 76], [155, 69], [232, 81], [299, 70], [420, 75], [420, 178], [0, 178]], chapter.ground);
    building(15, 83, chapter);
    building(379, 84, chapter, chapter.mode === "archive");
    for (let index = 0; index < 5; index += 1) {
      const x = ((index * 71 + t * (7 + index)) % (width + 18)) - 9;
      const y = 29 + index * 5 + Math.sin(t * 2 + index) * 2;
      const wing = Math.floor(t * 7 + index) % 2 ? 2 : -1;
      rect(x - 2, y + wing, 2, 1, "#422f50");
      rect(x, y, 2, 1, "#422f50");
      rect(x + 2, y + wing, 2, 1, "#422f50");
    }

    if (chapter.mode === "bridge") {
      polygon([[70, 82], [152, 82], [224, 92], [330, 81], [369, 94], [391, 178], [48, 178]], "#436887");
      polygon([[90, 91], [194, 104], [302, 90], [352, 96], [373, 178], [67, 178]], "#527d9b");
      for (let index = 0; index < 29; index += 1) {
        const x = 78 + (index * 51 + t * 9) % 273;
        const y = 100 + (index * 13) % 75;
        rect(x, y, 5 + index % 7, 1, "#91c2cc77");
      }
    } else {
      for (let row = 0; row < 4; row += 1) {
        const y = 89 + row * 21;
        polygon([[23 - row * 3, y - 5], [376 + row * 5, y - 5], [389 + row * 5, y + 6], [13 - row * 3, y + 6]], chapter.plot);
        rect(30 - row * 3, y + 5, 351 + row * 8, 1, "#ccb99366");
      }
    }
    for (let index = 0; index < 65; index += 1) {
      const x = (index * 73 + 11) % width;
      const y = 81 + (index * 17) % 97;
      if (chapter.mode === "bridge" && x > 70 && x < 363) continue;
      if (chapter.mode !== "bridge" && (y - 89 + 105) % 21 < 7) continue;
      rect(x, y, 2, 1, index % 4 ? "#dcb99637" : chapter.light);
    }
    for (let index = 0; index < chapter.stage; index += 1) {
      drawFinishedProject(chapter, index);
    }
  }

  function drawFinishedProject(chapter, index) {
    const color = projectColors[chapter.area][index];
    if (chapter.mode === "bridge") {
      // Stack completed crossings upstream, with both ends on the widening banks.
      const y = 99 + index * 6;
      const leftBank = 70 - (y - 82) * 22 / 96;
      const rightBank = 369 + (y - 94) * 22 / 84;
      const x = leftBank - 9;
      const span = rightBank - x + 9;
      rect(x, y + 1, span, 3, "#344e65");
      if (index === 0) {
        for (let pier = 12; pier < span - 7; pier += 25) rect(x + pier, y, 3, 8, "#76594f");
      } else if (index === 1) {
        const arch = span / 6;
        for (let bay = 0; bay < 6; bay += 1) {
          const start = x + bay * arch;
          polygon([[start, y + 8], [start, y], [start + arch, y], [start + arch, y + 8],
            [start + arch - 4, y + 8], [start + arch - 11, y + 3], [start + 11, y + 3],
            [start + 4, y + 8]], "#8e9299");
        }
      } else {
        const bayWidth = span / 4;
        for (let bay = 0; bay < 4; bay += 1) {
          const start = x + bay * bayWidth;
          const middle = start + bayWidth / 2;
          const end = start + bayWidth;
          polygon(index === 2 ?
            [[start, y - 9], [middle, y - 3], [end, y - 9], [middle, y - 1]] :
            [[start, y - 1], [middle, y - 10], [end, y - 1], [middle, y - 7]], color);
          rect(start, y - 9, 2, 15, "#4a4b61");
        }
        rect(x + span - 2, y - 9, 2, 15, "#4a4b61");
      }
      rect(x, y - 2, span, 3, color);
    } else {
      const x = 89 + index * 66;
      const y = 76;
      for (let unit = 0; unit < 4; unit += 1) {
        const left = x + unit * 9;
        if (chapter.mode === "tree") {
          rect(left, y - 7, 2, 8, "#5f5250");
          rect(left - 3, y - 12, 8, 5, "#4b604d");
          rect(left - 1, y - 11, 3, 2, color);
        } else if (chapter.mode === "lamp") {
          rect(left, y - 7, 1, 8, "#30283e");
          rect(left - 2, y - 9, 5, 4, color + "70");
          rect(left - 1, y - 8, 3, 2, color);
        } else {
          rect(left - 2, y - 3, 7, 4, "#765348");
          rect(left - 1, y - 4, 5, 2, color);
        }
      }
    }
  }

  function prop(chapter, index, done, t) {
    const [x, y] = trailPoint(index + .12, chapter.mode);
    if (chapter.study) {
      studyProp(chapter, x, y, index, done);
    } else if (chapter.mode === "grain") {
      if (done) {
        rect(x - 3, y - 3, 7, 3, "#b68961");
        rect(x - 1, y - 4, 4, 1, "#e7ae69");
        return;
      }
      for (let strand = -1; strand <= 1; strand += 1) {
        const wind = Math.sin(t * 3 + index + strand) > .1 ? 1 : 0;
        rect(x + strand * 3, y - 8 + strand * strand, 1, 8, "#b69049");
        rect(x + strand * 3 + wind, y - 11 + strand * strand, 2, 4, chapter.light);
      }
    } else if (chapter.mode === "tree") {
      if (!done) {
        rect(x - 3, y - 1, 6, 2, "#2c3333");
        return;
      }
      rect(x, y - 7, 2, 8, "#805d49");
      rect(x - 3, y - 11, 8, 6, "#62875c");
      rect(x - 1, y - 13, 4, 4, "#96ab6a");
      rect(x + 3, y - 8, 2, 2, chapter.light);
    } else if (chapter.mode === "bridge") {
      const style = chapter.stage;
      const base = ["#8d614f", "#90909b", "#9d7556", "#607f94", "#ae7976"][style];
      const pier = style === 4 ? index % 7 === 0 : style === 1 ? index % 5 === 0 : index % 4 === 0;
      if (pier) rect(x - 1, y + 1, done ? 3 : 2, style === 4 ? 15 : 9, done ? base : "#75979d");
      if (done) {
        rect(x - 1, y - 4, 11, 5, base);
        rect(x, y - 5, 9, 2, chapter.light);
        if (style === 1 || style === 4) {
          const span = style === 4 ? 7 : 5;
          const masonry = 2 + Math.abs(index % span - Math.floor(span / 2)) * 2;
          rect(x, y, 10, masonry, base);
        } else if (style === 2 || style === 3) {
          const railY = y - 9 - (style === 2 ? Math.abs(index % 8 - 4) : index % 4);
          rect(x, railY, 10, 1, chapter.light);
          rect(x + 3, railY, 1, y - railY - 3, base);
        }
      }
    } else if (chapter.mode === "cart") {
      rect(x - 3, y - 5, 7, 6, done ? "#d2a073" : "#846660");
      rect(x - 2, y - 4, 5, 1, done ? chapter.light : "#ac8779");
      if (done) rect(x, y - 6, 2, 3, "#63454e");
    } else {
      const archive = chapter.mode === "archive";
      rect(x - 1, y - 8, 2, 9, "#302a47");
      rect(x - 3, y - 12, 6, 6, "#3b304d");
      if (done) {
        rect(x - 7, y - 16, 14, 15, "#ffbd6e20");
        rect(x - 5, y - 14, 10, 11, "#ffbd6e38");
      }
      rect(x - 2, y - 11, 4, 4, done ? chapter.light : "#74617d");
      if (archive) rect(x - 4, y - 2, 8, 3, "#8c685d");
    }
  }

  function sprite(x, y, chapter, t, walking, direction) {
    const step = walking ? Math.floor(t * 10) % 3 - 1 : 0;
    const bob = step === 0 ? 0 : -1;
    rect(x - 7, y + 2, 15, 3, "#25233b5e");
    if (chapter.mode === "cart") {
      rect(x - direction * 10 - 6, y - 6, 12, 7, "#ad6b55");
      rect(x - direction * 10 - 5, y - 9, 10, 4, "#c38d61");
      rect(x - direction * 10 - 4, y - 1, 3, 4, "#3d3046");
      rect(x - direction * 10 + 2, y - 1, 3, 4, "#3d3046");
      rect(x - direction * 7, y - 4, 6, 1, "#513647");
    }
    rect(x - 3 + step, y - 4, 2, 6, "#342b47");
    rect(x + 2 - step, y - 4, 2, 6, "#342b47");
    rect(x - 4, y - 11 + bob, 9, 8, "#8e4f63");
    rect(x - 3, y - 16 + bob, 7, 6, "#ffc295");
    rect(x - 5, y - 17 + bob, 11, 2, "#3e2e4f");
    rect(x - 3, y - 20 + bob, 7, 4, "#604561");
    rect(x + 3 * direction, y - 14 + bob, 1, 2, "#3d3143");
    rect(x - 4, y - 11 + bob, 8, 2, chapter.light);
    rect(x + direction * 6, y - 9 + step, 2, 6, "#6d4d55");
    rect(x + direction * 7, y - 11 + step, 3, 2, chapter.light);
  }

  function particles(x, y, chapter, t, celebrationPhase) {
    const count = celebrationPhase === null ? 6 : 48;
    for (let index = 0; index < count; index += 1) {
      const phase = celebrationPhase ?? (t * .9 + index / count) % 1;
      const angle = index * 2.4;
      const radius = phase * (celebrationPhase === null ? 20 : 80 + index % 11 * 5);
      const px = x + Math.cos(angle) * radius;
      const py = y - 9 + Math.sin(angle) * radius * .53 - phase * 15;
      rect(px, py, index % 5 ? 2 : 3, 2, index % 2 ? chapter.light : "#ffb293");
    }
  }

  function draw(chapter, fraction, now, celebrationPhase, working = false) {
    const t = motion() ? now / 1000 : 0;
    landscape(chapter, t);
    const step = fraction * checkpoints;
    const slots = chapter.slots ?? checkpoints;
    for (let index = 0; index < slots; index += 1) {
      const position = index * checkpoints / slots;
      const built = clamp(fraction * slots - index, 0, 1);
      prop(chapter, position, chapter.study ? built === 1 : position + .85 <= step, t);
      if (chapter.study && built > 0 && built < 1) {
        // Reveal the next object a pixel at a time, including single pages in long books.
        const [x, y] = trailPoint(position + .12, chapter.mode);
        const amount = Math.ceil(18 * built);
        ctx.save();
        ctx.beginPath();
        ctx.rect(Math.round(x) - 8, Math.round(y) - 15, amount, 17);
        ctx.clip();
        prop(chapter, position, true, t);
        ctx.restore();
        rect(x - 8, y + 2, amount, 1, chapter.light);
      }
    }
    const [x, y] = avatarPoint(step, chapter.mode);
    ctx.canvas.style.setProperty("--camera-x", (x / width * 100).toFixed(2) + "%");
    const direction = chapter.mode === "bridge" || Math.min(3, Math.floor(step / 9)) % 2 === 0 ? 1 : -1;
    const active = motion() && (chapter.study ? working :
      pace.started !== null || Date.now() - lastScrub < 450 || celebrationPhase !== null);
    sprite(x, y, chapter, t, active, direction);
    if (active) particles(x, y, chapter, t, celebrationPhase);
  }

  const studyScenes = {
    2: { base: 4, mode: "lecture", name: "Light the lecture hall" },
    3: { base: 5, mode: "cart", name: "Ride the Crown Express" },
    4: { base: 1, mode: "replant", name: "Grow the Map Room Gardens" },
    5: { base: 0, mode: "repair", name: "Repair the bridge workshop" },
    6: { base: 4, mode: "power", name: "Start the tram generators" },
    7: { base: 5, mode: "observatory", name: "Assemble the observatory" },
    8: { base: 3, mode: "beacon", name: "Raise the summit flags" }
  };
  const customScene = { base: 3, mode: "cart", name: "Stock the expedition outpost" };
  let studyFrame = 0;

  function studyProp(chapter, x, y, index, finished) {
    const gold = chapter.light;
    const muted = "#383746";
    if (chapter.mode === "chart") {
      rect(x - 6, y - 8, 13, 8, finished ? "#e6caa0" : muted);
      if (finished) {
        polygon([[x - 5, y - 2], [x - 1, y - 6], [x + 2, y - 4], [x + 5, y - 6], [x + 5, y - 2]], "#74677e");
        rect(x - 5, y - 2, 11, 1, "#6da8b2");
      }
    } else if (chapter.mode === "repair") {
      const metal = finished ? gold : muted;
      rect(x - 4, y - 7, 9, 6, metal);
      rect(x - 2, y - 9, 5, 10, metal);
      rect(x - 5, y - 5, 11, 2, metal);
      rect(x - 1, y - 5, 3, 3, chapter.plot);
    } else if (chapter.mode === "observatory") {
      rect(x - 6, y - 3, 13, 4, finished ? "#867899" : muted);
      if (finished) {
        rect(x - 4, y - 8, 9, 5, "#b6acca");
        rect(x - 2, y - 10, 5, 3, "#d6c8dd");
        rect(x, y - 8, 2, 4, gold);
        polygon([[x + 1, y - 10], [x + 6, y - 14], [x + 7, y - 12], [x + 3, y - 9]], "#eed4bb");
      }
    } else if (chapter.mode === "lecture") {
      rect(x - 6, y - 12, 13, 12, "#554860");
      rect(x - 3, y - 9, 7, 7, finished ? gold : muted);
      rect(x, y - 9, 1, 7, "#6a5566");
      rect(x - 3, y - 6, 7, 1, "#6a5566");
    } else if (chapter.mode === "power") {
      rect(x - 6, y - 8, 13, 9, "#4f5a6e");
      rect(x - 2, y - 11, 5, 3, "#8694a5");
      rect(x - 3, y - 5, 7, 3, finished ? "#a8ffd5" : muted);
    } else if (chapter.mode === "beacon") {
      rect(x, y - 11, 1, 12, "#433c50");
      if (finished) polygon([[x, y - 12], [x + 8, y - 9], [x, y - 6]], gold);
    } else if (chapter.mode === "replant") {
      rect(x - 3, y - 3, 7, 4, "#7a554c");
      if (finished) {
        rect(x, y - 9, 2, 7, "#8bc485");
        rect(x - 2, y - 10, 6, 3, index % 2 ? gold : "#fad293");
      }
    } else {
      rect(x - 5, y - 6, 11, 7, finished ? gold : muted);
      rect(x - 1, y - 6, 2, 7, "#88684f");
    }
  }

  function drawSlideScene(selected, fraction, now, fireworks) {
    if (lecture.dive) {
      window.guideDive.draw(ctx, selected, lecture.completed, fraction, motion() ? now / 1000 : 0, fireworks);
    } else if (lecture.atlas) {
      window.hciAtlas.draw(ctx, selected, lecture.completed, fraction, motion() ? now / 1000 : 0, fireworks);
    } else {
      drawLecture(selected, fraction, now, fireworks);
    }
  }

  function drawLecture(selected, fraction, now, fireworks) {
    const chapter = chapters[4];
    const time = motion() ? now / 1000 : 0;
    landscape(chapter, time);
    polygon([[68, 56], [210, 24], [352, 56], [340, 64], [80, 64]], "#281f39");
    rect(83, 59, 254, 108, "#524461");
    rect(91, 64, 238, 100, "#675574");
    rect(78, 165, 264, 8, "#352c49");
    rect(87, 161, 245, 4, "#847091");
    rect(192, 42, 36, 13, "#765c78");
    rect(205, 43, 10, 9, "#d5ac91");
    for (let column = 0; column <= 6; column += 1) {
      rect(96 + column * 37, 64, 3, 96, "#85708d");
    }
    for (let row = 0; row <= 4; row += 1) {
      rect(94, 64 + row * 24, 232, 2, "#483b58");
    }
    let focusX = 210;
    let focusY = 138;
    for (let index = 0; index < 24; index += 1) {
      const number = index + 1;
      const x = 105 + index % 6 * 37;
      const y = 69 + Math.floor(index / 6) * 24;
      const finished = lecture.completed.includes(number);
      const active = selected === number;
      if (active) {
        focusX = x + 10;
        focusY = y + 18;
        rect(x - 3, y - 3, 27, 23, "#c99a766c");
      }
      rect(x, y, 21, 17, "#342841");
      rect(x + 2, y + 2, 17, 13, "#493951");
      if (finished || active) {
        const glow = finished ? 1 : fraction;
        const litHeight = Math.round(13 * glow);
        if (glow > 0) {
          const halo = (.28 + Math.sin(time * 2 + number) * .05) * glow;
          rect(x - 2, y - 2, 25, 21, "rgba(255,198,114," + halo + ")");
        }
        rect(x + 2, y + 15 - litHeight, 17, litHeight, "#edb875");
        rect(x + 10, y + 2, 1, 13, "#7e5c62");
        rect(x + 2, y + 8, 17, 1, "#7e5c62");
      }
    }
    ctx.canvas.style.setProperty("--camera-x", (focusX / width * 100).toFixed(2) + "%");
    if (selected) {
      sprite(focusX, 171, chapter, time, motion() && pace.started !== null, 1);
      if (motion() && (pace.started !== null || fireworks !== null)) {
        particles(focusX, focusY, chapter, time, fireworks);
      }
    }
  }

  const crownStars = [[150, 77], [182, 96], [210, 58], [238, 96], [270, 77],
    [254, 119], [232, 122], [210, 124], [188, 122], [166, 119]];

  function drawRecall(fraction, now, fireworks, finished) {
    const time = motion() ? now / 1000 : 0;
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#090d25");
    sky.addColorStop(.61, "#1d2046");
    sky.addColorStop(1, "#482955");
    rect(0, 0, width, height, sky);
    const aura = ctx.createRadialGradient(210, 96, 4, 210, 96, 115);
    aura.addColorStop(0, finished ? "#7c58b36d" : "#7261bd42");
    aura.addColorStop(1, "#51447f00");
    rect(65, 16, 290, 155, aura);
    for (let index = 0; index < 110; index += 1) {
      const x = (11 + index * 97) % width;
      const y = (9 + index * 43) % 164;
      const pulse = .2 + .48 * (1 + Math.sin(time * .9 + index)) / 2;
      rect(x, y, index % 9 ? 1 : 2, 1, "rgba(202,207,255," + pulse + ")");
    }
    polygon([[0, 159], [60, 144], [107, 156], [154, 149], [210, 165],
      [255, 151], [309, 156], [366, 144], [420, 157], [420, 178], [0, 178]], "#10162d");
    if (finished) polygon(crownStars, "#aa70bc45");

    function line(x1, y1, x2, y2, color, weight = 1) {
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    function star(x, y, size, color) {
      rect(x - size, y, size * 2 + 1, 1, color);
      rect(x, y - size, 1, size * 2 + 1, color);
    }

    const progress = fraction * crownStars.length;
    for (const [index, [x, y]] of crownStars.entries()) {
      const next = crownStars[(index + 1) % crownStars.length];
      line(x, y, ...next, "#8e80b529");
      const charge = clamp(progress - index, 0, 1);
      if (charge) {
        line(x, y, x + (next[0] - x) * charge, y + (next[1] - y) * charge, "#c49ce7");
      }
      rect(x, y, 1, 1, "#a3a2d5");
      if (charge >= 1) {
        rect(x - 3, y - 3, 7, 7, "#ffcb9044");
        star(x, y, index === 2 ? 4 : 2, "#ffe3a0");
        rect(x, y, 1, 1, "#fffbea");
      } else {
        const angle = time * (.37 + index * .016) + index * 2.4;
        const distance = 25 * (1 - charge) + 1;
        const fx = x + Math.cos(angle) * distance;
        const fy = y + Math.sin(angle) * distance * .56;
        line(fx, fy, fx - Math.sin(angle) * 6, fy + Math.cos(angle) * 4, "#a6a5f05b");
        star(fx, fy, 1 + Math.floor(charge * 2), "#c0c7ff");
      }
    }
    if (finished) {
      star(210, 107, 6, "#fff1bd");
      if (fireworks !== null) particles(210, 98, chapters[5], time, fireworks);
    }
    ctx.canvas.style.setProperty("--camera-x", "50%");
  }

  function drawGarden(fraction, now, fireworks, finished, tending) {
    const chapter = {
      ...chapters[1], sky: "#575179", ridge: "#6e6388", far: "#4b526e",
      ground: "#3b6058", plot: "#293f4e", light: "#ffe3a1"
    };
    const time = motion() ? now / 1000 : 0;
    landscape(chapter, time);
    const palette = ["#f3a4bb", "#ffd28c", "#bcb6fa", "#8fe5c4", "#f7b886", "#b7d5ff"];
    const step = fraction * checkpoints;
    for (let index = 0; index < checkpoints; index += 1) {
      const [x, y] = trailPoint(index + .25, "tree");
      const bloom = clamp(step - index, 0, 1);
      const sway = motion() ? Math.sin(time * 2.3 + index) : 0;
      const petal = palette[index % palette.length];
      rect(x - 7, y + 1, 15, 4, "#202e3b");
      rect(x - 5, y, 11, 3, "#5b4556");
      for (let stem = -1; stem <= 1; stem += 1) {
        const px = x + stem * 4;
        const tall = 2 + Math.round(bloom * (stem ? 6 : 10));
        rect(px, y - tall, 1, tall, bloom ? "#83c19a" : "#77928a");
        if (bloom >= .42 + Math.abs(stem) * .18) {
          const top = y - tall + Math.round(sway);
          rect(px - 2, top, 5, 2, petal);
          rect(px - 1, top - 1, 3, 4, petal);
          rect(px, top, 1, 1, "#fff3bd");
        }
      }
      if (index % 6 === 5) {
        rect(x + 9, y - 14, 1, 15, "#261d33");
        if (bloom === 1) {
          rect(x + 5, y - 19, 10, 10, "#ffcb782d");
          rect(x + 8, y - 16, 4, 5, "#ffda88");
        } else {
          rect(x + 8, y - 16, 4, 5, "#494559");
        }
      }
    }
    const [x, y] = avatarPoint(step, "tree");
    const row = Math.min(3, Math.floor(step / 9));
    ctx.canvas.style.setProperty("--camera-x", (finished ? 50 : x / width * 100).toFixed(2) + "%");
    sprite(x, y, chapter, time, motion() && tending, row % 2 ? -1 : 1);
    const fireflies = 8 + Math.floor(fraction * 32);
    for (let index = 0; index < fireflies; index += 1) {
      const flutter = (Math.sin(time * 2.4 + index * 1.9) + 1) / 2;
      const fx = (29 + index * 59) % width + Math.sin(time * .7 + index) * 12;
      const fy = 56 + (index * 13) % 108 + Math.cos(time + index) * 5;
      rect(fx - 1, fy - 1, 4, 4, "rgba(255,216,137," + flutter * .28 + ")");
      rect(fx, fy, 2, 2, "rgba(255,224,158," + (.3 + flutter * .65) + ")");
    }
    if (fireworks !== null) particles(210, 102, chapter, time, fireworks);
  }

  function showStudyScene(task, previous = task?.progress) {
    cancelAnimationFrame(studyFrame);
    const world = document.querySelector(".session-world");
    world.hidden = !task;
    if (!task) return;
    const recipe = studyScenes[task.id] || customScene;
    const chapter = { ...chapters[recipe.base], ...recipe, study: true, stage: 0,
      slots: recipe.mode === "lecture" && task.total === 24 && task.unit === "slides" ? 24 : checkpoints };
    const canvas = world.querySelector("canvas");
    const surface = canvas.getContext("2d");
    canvas.setAttribute("aria-label", recipe.name);
    world.querySelector("strong").textContent = recipe.name;
    world.querySelector("[role=status]").textContent = previous < task.progress ?
      "+" + (task.progress - previous) + " saved · " + task.progress + " of " + task.total + " " + task.unit :
      task.progress + " of " + task.total + " " + task.unit;
    if (!surface) return;
    const target = task.progress / task.total;
    const from = previous / task.total;
    const started = performance.now();
    const advancing = target > from && motion();
    const dialog = document.querySelector("#session-dialog");

    function paint(now) {
      const elapsed = Math.max(0, now - started);
      const phase = advancing ? Math.min(elapsed / 850, 1) : 1;
      const fraction = from + (target - from) * (1 - (1 - phase) ** 3);
      const currentContext = ctx;
      ctx = surface;
      if (task.id === "4") drawGarden(fraction, now, phase < 1 ? phase : null, fraction >= 1, phase < 1);
      else if (task.id === "6" && fraction >= 1) drawRecall(1, now, null, true);
      else draw(chapter, fraction, now, phase < 1 ? phase : null, phase < 1);
      ctx = currentContext;
      if (motion() && dialog.open && !document.hidden) studyFrame = requestAnimationFrame(paint);
    }

    paint(started);
    if (!dialog.open && motion()) {
      studyFrame = requestAnimationFrame((now) => { if (dialog.open) paint(now); });
    }
  }

  function soundscape(task) {
    if (!task) return null;
    if (task.kind === "vocab-revision") return studyScenes[3].mode;
    if (task.id === "hci-revision") return "lecture";
    if (task.id === "4" && task.unit === "pages" && task.total === 84) return "dive";
    if (task.id === "1" && task.unit === "lists" && task.total === 26) {
      return chapterFor(Math.min(26, task.progress + 1)).mode;
    }
    return (studyScenes[task.id] || customScene).mode;
  }

  return { mount, showStudyScene, soundscape };
})();
