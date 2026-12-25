"use strict";

window.flashcards = (() => {
  const storageKey = "lamplight-missed-vocab-v1";
  const repeatAfterCards = 4;
  const repeatAfterMs = 15_000;
  const travelMs = 850;
  const cardKey = (word) => "word:" + word.normalize("NFKC").trim().toLowerCase();
  const hasAnswer = (sense) => typeof sense?.meaning === "string" && sense.meaning.trim() &&
    typeof sense?.example === "string" && sense.example.trim();
  const deck = new Map();
  for (const card of Array.isArray(window.missedVocabDeck) ? window.missedVocabDeck : []) {
    if (typeof card?.word !== "string" || !card.word.trim()) continue;
    const senses = Array.isArray(card.senses) ? card.senses.filter(hasAnswer) : [];
    if (!senses.length && !hasAnswer(card)) continue;
    deck.set(cardKey(card.word), { ...card, senses: senses.length ? senses : [card] });
  }
  const order = [...deck.keys()];
  let taskId = "3";
  let root = readStorage();
  let review = restore(root);
  let cardArea;
  let finish;
  let paint;
  let revealed = false;
  let tucked = false;
  let retryTimer = 0;
  let storageFailed = false;
  let showMilestones = false;
  let trip = { from: ratio(), to: ratio(), started: 0 };

  function newPass(mode, levels, everMissed = []) {
    const pastMisses = new Set(everMissed);
    const revision = () => ["red", "yellow"].flatMap((level) => order.filter((key) => levels[key] === level));
    return {
      version: 2, mode, levels, startingLevels: { ...levels }, known: order, everMissed,
      targets: mode === "all" ? order : mode === "past-misses" ? order.filter((key) => pastMisses.has(key)) : revision(),
      mastered: [], missed: [], deferred: {}, turn: 0, active: null, finished: false
    };
  }

  function readStorage() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey));
      return data?.version === 2 ? data : null;
    } catch {
      return null;
    }
  }

  function restore(raw, shared = raw) {
    const levels = Object.fromEntries(order.map((key) => [
      key, ["yellow", "green"].includes(shared?.levels?.[key]) ? shared.levels[key] : "red"
    ]));
    const everMissed = [...new Set((Array.isArray(shared?.everMissed) ? shared.everMissed :
      Array.isArray(shared?.missed) ? shared.missed : []).filter((key) => deck.has(key)))];
    try {
      if (raw?.version === 2 && Number.isSafeInteger(raw.turn) && raw.turn >= 0 && Array.isArray(raw.targets)) {
        const mode = ["all", "past-misses"].includes(raw.mode) ? raw.mode : "revision";
        const fresh = newPass(mode, levels, everMissed);
        const known = new Set(Array.isArray(raw.known) ? raw.known : raw.targets);
        const targets = [...new Set(raw.targets.filter((key) => deck.has(key)))];
        if (!raw.finished) targets.push(...fresh.targets.filter((key) => !known.has(key) && !targets.includes(key)));
        const targetSet = new Set(targets);
        const mastered = [...new Set((Array.isArray(raw.mastered) ? raw.mastered : []).filter((key) => targetSet.has(key)))];
        const missed = [...new Set((Array.isArray(raw.missed) ? raw.missed : []).filter((key) => targetSet.has(key)))];
        const deferred = Object.fromEntries(Object.entries(raw.deferred || {}).filter(([key, retry]) =>
          targetSet.has(key) && !mastered.includes(key) && Number.isFinite(retry?.at) && Number.isSafeInteger(retry?.turn)));
        const active = targetSet.has(raw.active) && !mastered.includes(raw.active) ? raw.active : null;
        return { ...fresh, startingLevels: raw.startingLevels ?? { ...levels },
          targets, mastered, missed, deferred, turn: raw.turn, active, finished: raw.finished === true };
      }
    } catch {
      // A missing or unreadable save starts a fresh review.
    }
    return newPass("revision", levels, everMissed);
  }

  function correctPriorRatings() {
    if (root?.correctedLacerateWeary) return;
    const keys = ["word:lacerate", "word:weary"].filter((key) => deck.has(key));
    function correct(pass) {
      if (!Array.isArray(pass?.targets) || pass.finished) return pass;
      const targets = [...new Set([...pass.targets, ...keys])];
      const missed = keys;
      return { ...pass, targets, mastered: (pass.mastered || []).filter((key) => !missed.includes(key)),
        missed: [...new Set([...(pass.missed || []), ...missed])] };
    }
    const base = root ?? review;
    const levels = { ...base.levels };
    keys.forEach((key) => { levels[key] = "red"; });
    const sessions = Object.fromEntries(Object.entries(base.sessions || {}).map(([id, pass]) => [id, correct(pass)]));
    root = { ...correct(base), levels, sessions, correctedLacerateWeary: true,
      everMissed: [...new Set([...(base.everMissed || base.missed || []), ...keys])] };
    review = restore(root);
    save();
  }

  function save() {
    const sessions = root?.sessions || {};
    root = taskId === "3" ? { ...root, ...review, sessions } : {
      ...root, levels: review.levels, everMissed: review.everMissed,
      sessions: { ...sessions, [taskId]: review }
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(root));
      storageFailed = false;
    } catch {
      storageFailed = true;
    }
  }

  correctPriorRatings();

  function counts(id) {
    const pass = id === taskId ? review : restore(id === "3" ? root : root.sessions?.[id], root);
    return { progress: pass.mastered.length, total: pass.targets.length };
  }

  function ratio() {
    return review.targets.length ? review.mastered.length / review.targets.length : 0;
  }

  function allMastered() {
    return review.targets.length > 0 && review.mastered.length === review.targets.length;
  }

  function nextCard() {
    const done = new Set(review.mastered);
    let nextUnseen = null;
    for (const key of review.targets) {
      if (done.has(key)) continue;
      const retry = review.deferred[key];
      if (retry && (review.turn >= retry.turn || Date.now() >= retry.at)) return key;
      if (!retry && !nextUnseen) nextUnseen = key;
    }
    return nextUnseen;
  }

  function journey(now, animate) {
    const portion = animate ? Math.min(1, Math.max(0, (now - trip.started) / travelMs)) : 1;
    return {
      fraction: trip.from + (trip.to - trip.from) * portion,
      moving: portion < 1 && trip.from < trip.to
    };
  }

  function appendText(parent, tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  }

  function addButton(parent, action, text, className = "outline") {
    const button = appendText(parent, "button", className, text);
    button.type = "button";
    button.dataset.cardAction = action;
    return button;
  }

  function appendSources(answer, entry) {
    const values = [...(Array.isArray(entry.sources) ? entry.sources : []), ...entry.senses.map((sense) => sense.source)];
    const links = new Map();
    for (const value of values) {
      try {
        const url = new URL(typeof value === "string" ? value : value?.url);
        if (url.protocol === "https:") links.set(url.href, url.hostname.replace(/^www\./, ""));
      } catch { /* Screenshot-only senses need no external link. */ }
    }
    if (!links.size) return;
    const sources = appendText(answer, "p", "recall-sources", "Dictionary sources ");
    for (const [url, host] of links) {
      const link = appendText(sources, "a", "", host);
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
  }

  function render(focus) {
    if (!cardArea?.isConnected) return;
    clearTimeout(retryTimer);
    cardArea.replaceChildren();
    cardArea.classList.toggle("cards-tucked", tucked);
    if (tucked) {
      addButton(cardArea, "restore", "Show flashcard");
    } else {
      const card = appendText(cardArea, "div", "recall-card", "");
      if (revealed) card.classList.add("recall-card-revealed");
      const heading = appendText(card, "div", "recall-card-top", "");
      appendText(heading, "span", "recall-card-progress",
        review.mastered.length + " / " + review.targets.length + " recalled");
      const tuck = addButton(heading, "tuck", "Tuck away");
      tuck.classList.add("recall-card-tuck");
      const body = appendText(card, "div", "recall-card-body", "");
      const actions = appendText(card, "div", "recall-card-actions", "");
      if (!order.length) {
        appendText(body, "h2", "recall-word", "No flashcards loaded");
        appendText(body, "p", "recall-example", "The missed-vocabulary deck is needed to start this review.");
      } else if (review.finished || !review.targets.length) {
        const hasRevision = order.some((key) => review.levels[key] !== "green");
        appendText(body, "h2", "recall-word", review.finished ? "Crown Station" : "Revision complete");
        appendText(body, "p", "recall-example", hasRevision ? "Ready for another pass?" : "Your revision list is clear.");
        if (hasRevision) addButton(actions, "revision", "Start revision pass", "gold");
        if (review.everMissed.length) addButton(actions, "past-misses", "Review past misses");
        addButton(actions, "all", "Review all words");
      } else if (allMastered()) {
        appendText(body, "h2", "recall-word", "Crown Station");
        appendText(body, "p", "recall-example", "Every word recalled.");
        addButton(actions, "finish", "Finish review", "gold");
      } else if (review.active) {
        const entry = deck.get(review.active);
        appendText(body, "h2", "recall-word", entry.word);
        if (revealed) {
          const answer = appendText(body, "div", "recall-answer", "");
          answer.setAttribute("aria-live", "polite");
          for (const sense of entry.senses) {
            const pair = appendText(answer, "div", "recall-sense", "");
            appendText(pair, "p", "recall-meaning", sense.meaning);
            appendText(pair, "p", "recall-example", sense.example);
          }
          appendSources(answer, entry);
          addButton(actions, "again", "Again · 1");
          addButton(actions, "got", "Got it · 2", "gold");
        } else {
          addButton(actions, "flip", "Flip card · Space", "gold");
        }
      } else {
        appendText(body, "h2", "recall-word", "Last cards coming back");
        appendText(body, "p", "recall-example", "Give your memory a short break before the retry.");
        const earliest = Math.min(...Object.values(review.deferred).map(({ at }) => at));
        retryTimer = setTimeout(() => {
          review.active = nextCard();
          save();
          render("flip");
        }, Math.max(50, earliest - Date.now()));
      }
      if (storageFailed) {
        const warning = appendText(card, "p", "recall-example", "Your browser couldn’t save this review.");
        warning.setAttribute("role", "alert");
      }
      if (review.targets.length) {
        const milestones = document.createElement("details");
        milestones.className = "recall-milestones";
        milestones.open = showMilestones;
        appendText(milestones, "summary", "", review.targets.length + " word milestones");
        function fillMilestones() {
          if (!milestones.open || milestones.querySelector("ol")) return;
          const marks = new Set(review.mastered);
          const list = appendText(milestones, "ol", "", "");
          for (const [index, target] of review.targets.entries()) {
            const complete = marks.has(target);
            const item = appendText(list, "li", complete ? "milestone-reached" : "", complete ? "✓" : String(index + 1));
            item.setAttribute("aria-label", "Word " + (index + 1) + (complete ? ", recalled" : ", pending"));
          }
        }
        fillMilestones();
        milestones.addEventListener("toggle", () => {
          if (!milestones.isConnected) return;
          showMilestones = milestones.open;
          fillMilestones();
        });
        card.append(milestones);
      }
    }
    if (focus) cardArea.querySelector('[data-card-action="' + focus + '"]')?.focus({ preventScroll: true });
  }

  function rate(correct) {
    const key = review.active;
    if (!key || !revealed) return;
    const now = performance.now();
    const prior = journey(now, true).fraction;
    review.turn += 1;
    if (correct) {
      review.mastered.push(key);
      delete review.deferred[key];
      trip = { from: prior, to: ratio(), started: now };
    } else {
      if (!review.missed.includes(key)) review.missed.push(key);
      if (!review.everMissed.includes(key)) review.everMissed.push(key);
      review.levels[key] = "red";
      review.deferred[key] = { turn: review.turn + repeatAfterCards, at: Date.now() + repeatAfterMs };
    }
    revealed = false;
    review.active = nextCard();
    save();
    render(allMastered() ? "finish" : "flip");
    paint?.();
    if (correct && !storageFailed) document.dispatchEvent(new Event("recall-word-mastered"));
  }

  function startPass(mode) {
    review = newPass(mode, review.levels, review.everMissed);
    review.active = nextCard();
    trip = { from: 0, to: 0, started: 0 };
    showMilestones = false;
    save();
    render("flip");
    paint?.();
  }

  function finishPass() {
    if (!finish?.()) return;
    const missed = new Set(review.missed);
    const levels = { ...review.levels };
    for (const key of review.mastered) {
      if (missed.has(key)) levels[key] = "red";
      else {
        const initial = review.startingLevels[key] ?? "red";
        if (levels[key] === initial) levels[key] = initial === "red" ? "yellow" : "green";
      }
    }
    review = { ...review, levels, finished: true };
    save();
    render("revision");
    paint?.();
  }

  function handle(action) {
    if (action === "tuck" || action === "restore") {
      tucked = action === "tuck";
      render(tucked ? "restore" : revealed ? "again" : "flip");
    } else if (action === "flip" && review.active && !revealed) {
      revealed = true;
      render("again");
    } else if (action === "again" || action === "got") {
      rate(action === "got");
    } else if (action === "finish" && allMastered() && !review.finished) {
      finishPass();
    } else if (["all", "revision", "past-misses"].includes(action) && (review.finished || !review.targets.length)) {
      startPass(action);
    }
  }

  document.addEventListener("keydown", (event) => {
    if (!cardArea?.isConnected || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
        document.body.hasAttribute("data-menu-open") || document.querySelector("dialog:modal") ||
        event.target.closest?.("input,select,textarea,[contenteditable]")) return;
    let action;
    if (event.code === "KeyH") action = tucked ? "restore" : "tuck";
    if (!tucked && revealed && event.key === "1") action = "again";
    if (!tucked && revealed && event.key === "2") action = "got";
    if (!tucked && !revealed && event.code === "Space" && !event.target.closest?.("button")) action = "flip";
    if (!action) return;
    event.preventDefault();
    handle(action);
  });

  function mount(area, onFinish, onChange, id = "3") {
    if (id !== taskId) {
      taskId = id;
      review = restore(id === "3" ? root : root.sessions?.[id], root);
      trip = { from: ratio(), to: ratio(), started: 0 };
      showMilestones = false;
    }
    cardArea = area;
    finish = onFinish;
    paint = onChange;
    revealed = false;
    tucked = false;
    review.active ||= nextCard();
    render();
    if (review.active && !review.finished) save();
    cardArea.addEventListener("click", (event) => {
      const button = event.target.closest("[data-card-action]");
      if (button) handle(button.dataset.cardAction);
    });
  }

  return { mount, journey, allMastered, counts,
    revisionSize: () => order.filter((key) => root.levels?.[key] !== "green").length,
    finished: () => review.finished, size: order.length };
})();
