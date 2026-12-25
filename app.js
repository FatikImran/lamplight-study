"use strict";

const exams = [
  { id: "hci", name: "HCI", date: "2026-12-28" },
  { id: "gre", name: "GRE", date: "2026-12-30" }
];

const goals = [
  ["Revise all GRE vocabulary", "Revise the 25 lists of 50 words, then the final list of 250. Flag every missed word for the second pass. Count the final list as unit 26.", "gre", "Hard", 26, "lists", "The Hilltop Archive", true],
  ["Study for the HCI exam", "Review all 24 lecture slides. After each slide, recall its main idea in your own words and mark it complete.", "hci", "Hard", 24, "slides", "The Lecture Hall"],
  ["Revisit missed vocabulary", "Recall each missed word, then flip its flashcard to check the meaning and example. Missed cards come back for another try.", "gre", "Standard", 1, "review pass", "Crown Station", false, ["1"]],
  ["Review the GRE guide", "Revise all 84 pages of your general GRE guide. Note any strategies you want to practice.", "gre", "Standard", 84, "pages", "The Sunken Chart"],
  ["Review the GRE error log", "Revisit all 85 entries and try to explain the correction before reading your notes.", "gre", "Hard", 85, "entries", "The Bridge Workshop"],
  ["Take a GRE diagnostic mock", "Finish your diagnostic mock and record what you want to address next.", "gre", "Hard", 1, "mock", "The Tram Power Station", true],
  ["Complete Princeton 1014 Questions", "Work through all 630 pages, including the tests in the book. Count only pages you have worked through.", "gre", "Hard", 630, "pages", "The Mountain Observatory", false, ["6"]],
  ["Take a final GRE mock", "Finish a fresh GRE mock and record your last review priorities.", "gre", "Hard", 1, "mock", "The Summit Terminal", true, ["7"]]
];

const rewards = {
  Light: ["The Corner Bookstall", "The Clockmaker's Window", "The Riverside Steps", "The Street Lantern"],
  Standard: ["The Old Tram Bridge", "The Rooftop Garden", "The Hillside Cinema", "The Covered Market"],
  Hard: ["The Foundry", "The Grand Library", "The Glass Conservatory", "The North Station"]
};

const storageKey = "lamplight-expedition-v1";
const hciRevisionId = "hci-revision";
const questStorageKey = "lamplight-current-quest";
const $ = (selector, root = document) => root.querySelector(selector);
const today = () => {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
};
const formatDate = (value) => new Intl.DateTimeFormat("en", { month: "short", day: "numeric", ...(value.slice(0, 4) === today().slice(0, 4) ? {} : { year: "numeric" }) }).format(new Date(value + "T12:00:00"));
const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const newId = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

function initialState() {
  return {
    exams: exams.map((exam) => ({ ...exam })),
    tasks: goals.map(([title, detail, exam, difficulty, total, unit, reward, tram = false, after = []], index) => ({
      id: String(index + 1), title, detail, exam, difficulty, total, unit, reward, tram, after,
      day: "", priority: "normal", progress: 0, note: ""
    })),
    journal: []
  };
}

function load() {
  try {
    const raw = localStorage.getItem(storageKey);
    const saved = raw ? JSON.parse(raw) : initialState();
    if (!Array.isArray(saved.exams) || !Array.isArray(saved.tasks) || !Array.isArray(saved.journal) ||
        !saved.exams.every((exam) => typeof exam?.id === "string" && typeof exam.name === "string" && validDate(exam.date)) ||
        !saved.tasks.every((task) => typeof task?.id === "string" && typeof task.title === "string" &&
          typeof task.reward === "string" && typeof task.unit === "string" && Array.isArray(task.after) &&
          Object.hasOwn(rewards, task.difficulty) && Number.isInteger(task.total) && task.total > 0 &&
          Number.isInteger(task.progress) && task.progress >= 0 && task.progress <= task.total) ||
        !saved.journal.every((entry) => typeof entry?.title === "string" && validDate(entry.date))) {
      throw new Error("Invalid saved campaign");
    }
    const legacyHci = saved.tasks.find((task) => task.id === "2" && task.total === 1 && task.unit === "milestone");
    const hciTasks = legacyHci ? saved.tasks.map((task) => task === legacyHci
      ? { ...task, total: 24, unit: "slides", progress: task.progress * 24,
          detail: task.detail === "Work through your HCI syllabus and test recall on the topics you plan to cover. Adjust the total units if you want to track topics separately."
            ? goals[1][1] : task.detail }
      : task) : saved.tasks;
    const addRevision = !saved.hciRevisionAdded && !hciTasks.some((task) => task.id === hciRevisionId);
    const tasks = hciTasks.map((task) => {
      if (task.id === "3") {
        const reward = ["The Lantern Garden", "The Crown of Recall"].includes(task.reward) ? goals[2][6] : task.reward;
        const detail = [
          "Review your single list of roughly 500 missed GRE words. Mark the review complete after you finish the list.",
          "Review the words flagged in the first pass and test recall again. Set the total to the number of flagged words or batches once you know it."
        ].includes(task.detail) ? goals[2][1] : task.detail;
        if (reward !== task.reward || detail !== task.detail) return { ...task, reward, detail };
      }
      if (task.id === "4" && ["The Map Room", "The Map Room Gardens"].includes(task.reward)) {
        return { ...task, reward: goals[3][6] };
      }
      return task;
    });
    if (addRevision) tasks.push({
      id: hciRevisionId, title: "Revise the HCI course",
      detail: "Revisit the 24 lecture slides and explain each main idea from memory.",
      exam: "hci", difficulty: "Hard", total: 24, unit: "slides", reward: "The Star Atlas",
      tram: false, after: [], day: "", priority: "normal", progress: 0, note: ""
    });
    const atlasIndex = tasks.findIndex((task) => task.id === hciRevisionId);
    const guideIndex = tasks.findIndex((task) => task.id === "4");
    if (!saved.atlasRouteOrdered && guideIndex >= 0 && atlasIndex > guideIndex) {
      const [atlas] = tasks.splice(atlasIndex, 1);
      tasks.splice(guideIndex, 0, atlas);
    }
    const openGuide = Boolean(raw && !saved.guideDiveIntroduced && tasks.some((task) => isGuidePages(task) && task.progress < task.total));
    const city = window.cityLife.restore(saved.city, tasks, Date.now());
    if (saved.guideDiveIntroduced && saved.atlasRouteOrdered && !addRevision && city === saved.city &&
        tasks.every((task, index) => task === saved.tasks[index])) return saved;
    const migrated = { ...saved, tasks, city, hciRevisionAdded: true, guideDiveIntroduced: true, atlasRouteOrdered: true };
    try {
      localStorage.setItem(storageKey, JSON.stringify(migrated));
      const currentQuest = localStorage.getItem(questStorageKey);
      if (openGuide) {
        localStorage.setItem(questStorageKey, "4");
      } else if (addRevision) {
        localStorage.setItem(questStorageKey, hciRevisionId);
      } else if (legacyHci?.progress === 0 && (!currentQuest || currentQuest === "1")) {
        localStorage.setItem(questStorageKey, "2");
      }
    } catch {
      queueMicrotask(() => notify("Campaign updates could not be saved in this browser."));
    }
    return migrated;
  } catch {
    queueMicrotask(() => notify("The saved campaign could not be read. A fresh campaign is open."));
    return { ...initialState(), city: window.cityLife.create([], Date.now()) };
  }
}

let state = load();
let view = "play";
let filter = "open";
let reordering = false;
let editingId = null;
let activeId = null;
let toastTimer;
let undoProgress = null;
let freshCheckpoint = null;
let paintedMood = null;
let displayedTreasury = null;
let selectedUpgrade = null;
let menuOpen = false;
let questId = null;
const slideSelections = new Map();
try { questId = localStorage.getItem(questStorageKey); } catch { /* Use the recommended quest. */ }

function notify(message, undo = null) {
  const toast = $("#toast");
  undoProgress = undo;
  toast.hidden = false;
  $("#toast span").textContent = message;
  $("#undo-progress").hidden = !undo;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
    $("#toast span").textContent = "";
    if ($("#session-undo")) $("#session-undo").hidden = true;
    undoProgress = null;
  }, undo ? 10000 : 5500);
}

function save(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    notify("Your browser could not save this change. Check that local storage is available and try again.");
    return false;
  }
  state = next;
  render();
  return true;
}

const done = (task) => task.progress === task.total;
const examFor = (task) => state.exams.find((exam) => exam.id === task.exam);
const taskFor = (id) => state.tasks.find((task) => task.id === id);
const blockers = (task) => task.after.map(taskFor).filter((item) => item && !done(item));
const tramTasks = () => state.tasks.filter((task) => task.tram);
const tramReady = () => tramTasks().length > 0 && tramTasks().every(done);

function recommend() {
  const date = today();
  const open = state.tasks.filter((task) => !done(task) && (!task.day || task.day <= date) && !blockers(task).length);
  function urgency(task) {
    const exam = examFor(task);
    if (!exam || exam.date < date) return 0;
    const days = Math.round((Date.parse(exam.date) - Date.parse(date)) / 86400000);
    return days <= 2 ? 36 : days <= 4 ? 12 : 0;
  }
  const score = (task) => (task.day ? 28 : 0) + (task.priority === "high" ? 40 : 0) +
    (task.progress > 0 || task.note ? 18 : 0) + urgency(task);
  return open.sort((a, b) => score(b) - score(a))[0];
}

function reason(task) {
  const exam = examFor(task);
  const why = [];
  if (task.day) why.push(task.day === today() ? "Planned for today" : "Carried over from " + formatDate(task.day));
  if (task.priority === "high") why.push("High priority");
  if (task.progress || task.note) why.push("Checkpoint saved");
  if (exam && exam.date >= today()) why.push(exam.name + " on " + formatDate(exam.date));
  return why.join(" · ") || "First available task on your route";
}

function routeTasks() {
  return state.tasks.filter((task) => filter === "all" ||
    (filter === "done" ? done(task) : !done(task) && (filter !== "today" || !task.day || task.day <= today())));
}

function moveQuest(id, direction) {
  if (view !== "route" || !reordering || ![-1, 1].includes(direction)) return;
  const visible = routeTasks();
  const index = visible.findIndex((task) => task.id === id);
  const neighbor = visible[index + direction];
  if (index < 0 || !neighbor) return;
  const task = visible[index];
  const tasks = [...state.tasks];
  tasks[tasks.indexOf(task)] = neighbor;
  tasks[state.tasks.indexOf(neighbor)] = task;
  if (!save({ ...state, tasks })) return;
  const controls = $("#content").querySelectorAll("[data-move-quest]");
  const buttons = Array.from(controls).filter((button) => button.dataset.moveQuest === id && !button.disabled);
  (buttons.find((button) => Number(button.dataset.direction) === direction) ?? buttons[0])?.focus({ preventScroll: true });
}

function taskRow(task, index, visibleIndex, visibleCount) {
  const review = isRecallReview(task) ? window.flashcards.counts(task.id) : null;
  const unitStatus = review ? review.progress + "/" + review.total + " word milestones" : task.progress + "/" + task.total + " " + task.unit;
  const status = [examFor(task)?.name, task.day && formatDate(task.day), task.difficulty, unitStatus];
  if (done(task)) status.push(task.reward);
  if (!done(task) && blockers(task).length) status.push("Suggested after " + blockers(task).map((item) => item.title).join(", "));
  const actions = reordering ? '<div class="route-move">' + [-1, 1].map((direction) => {
    const up = direction === -1;
    const disabled = up ? visibleIndex === 0 : visibleIndex === visibleCount - 1;
    const label = "Move " + task.title + (up ? " up" : " down");
    return '<button type="button" class="outline" data-move-quest="' + escapeHtml(task.id) + '" data-direction="' +
      direction + '" aria-label="' + escapeHtml(label) + '"' + (disabled ? " disabled" : "") + '>' +
      (up ? "↑" : "↓") + '</button>';
  }).join("") + '</div>' : quickButton(task, true) + '<button class="edit outline" data-edit="' +
    escapeHtml(task.id) + '" aria-label="Edit ' + escapeHtml(task.title) + '">Edit</button>';
  return '<article class="task ' + (done(task) ? "done" : "") + '"><span class="number">' + (done(task) ? "✓" : String(index + 1).padStart(2, "0")) + '</span><button class="task-main" data-start="' + escapeHtml(task.id) + '"><strong>' + escapeHtml(task.title) + '</strong><small>' + escapeHtml(status.filter(Boolean).join(" · ")) + '</small>' + taskMeter(task) + '</button>' + actions + '</article>';
}

function render() {
  const completed = state.tasks.filter(done).length;
  refreshCity();
  renderPlay();
  $(".hero").hidden = view !== "city";
  $("#city-shop").hidden = view !== "city";
  $("#dates").hidden = view !== "route";
  $(".study-quote").hidden = view !== "play";
  document.body.dataset.screen = view;
  $("#dates").innerHTML = [...state.exams].sort((a, b) => a.date.localeCompare(b.date)).map((exam) => '<div class="exam-chip"><strong>' + escapeHtml(exam.name) + '</strong><span>' + escapeHtml(formatDate(exam.date)) + '</span></div>').join("");
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("selected", button.dataset.view === view);
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  });
  if (view === "play" || view === "city") {
    $("#content").innerHTML = view === "city" ? cityMap() : "";
    return;
  }
  const tasks = routeTasks();
  const next = recommend();
  const milestones = tramTasks();
  const tramCount = milestones.filter(done).length;
  const tabs = [["open", "Open"], ["today", "Available today"], ["done", "Completed"], ["all", "All tasks"]];
  $("#content").innerHTML = cityMap() + '<div class="columns"><section><div class="section-head"><div><h2>Your route</h2><p class="muted">' + completed + ' of ' + state.tasks.length + ' tasks completed</p></div><div class="route-actions"><button class="outline" id="reorder-route" aria-pressed="' + reordering + '">Reorder</button><button class="gold" id="add-task">+ Add task</button></div></div><div class="view-filters" aria-label="Task filters">' + tabs.map(([id, label]) => '<button aria-pressed="' + (filter === id) + '" class="' + (filter === id ? "selected" : "") + '" data-filter="' + id + '">' + label + '</button>').join("") + '</div>' + (tasks.length ? tasks.map((task, index) => taskRow(task, state.tasks.indexOf(task), index, tasks.length)).join("") : '<p class="empty card">No tasks in this view.</p>') +
    '</section><aside class="sidebar"><section class="card featured"><div class="eyebrow">RECOMMENDED NEXT</div>' + (next ? '<h2>' + escapeHtml(next.title) + '</h2><small>' + escapeHtml(reason(next)) + '</small><p>' + escapeHtml(next.note || next.detail || "Choose a concrete finish line and begin.") + '</p><div class="reward">✦ &nbsp; ' + escapeHtml(next.reward) + '</div><button class="outline" data-start="' + escapeHtml(next.id) + '">' + (next.progress || next.note ? "Resume expedition" : "Start expedition") + '</button>' + quickButton(next, true) : '<h2>Your route is clear</h2><p class="muted">Add a task or choose one from your route.</p>') +
    '</section><section class="card tram"><div class="eyebrow">CAMPAIGN MILESTONE</div><h2>' + (tramReady() ? "The tram is running" : "Restore the hillside tram") + '</h2><div class="bar" role="progressbar" aria-label="Tram restoration" aria-valuemin="0" aria-valuemax="' + (milestones.length || 1) + '" aria-valuenow="' + tramCount + '"><span style="--progress:' + (milestones.length ? tramCount / milestones.length * 100 : 0) + '%"></span></div><p class="muted">' + (milestones.length ? tramCount + " of " + milestones.length + " milestones complete" : "Choose tram milestones in the task editor.") + '</p><ul class="tram-list">' + milestones.map((task) => '<li><b>' + (done(task) ? "✓" : "◇") + '</b>' + escapeHtml(task.title) + '</li>').join("") + '</ul></section></aside></div>';
}

function renderPlay() {
  const task = view === "play" ? taskFor(questId) || recommend() || state.tasks.find((item) => !done(item)) : null;
  if (task && task.id !== questId) rememberQuest(task.id);
  window.ambience.setScene(view === "city" ? "city" : window.vocabQuest.soundscape(task));
  const vocabulary = listsAreOriginal(task);
  const lecture = isTimedReading(task);
  const recall = isRecallReview(task);
  const timed = vocabulary || lecture || recall;
  const slides = lecture ? completedSlides(task) : [];
  const slide = lecture && !done(task) ? nextSlide(task, slides) : null;
  window.vocabQuest.mount(recall ? 1 : vocabulary && !done(task) ? task.progress + 1 : slide, (number) => {
    const current = taskFor(questId);
    if (isTimedReading(current) && !done(current) && !completedSlides(current).includes(number)) {
      return recordProgress(current, current.progress + 1, current.note, true, number);
    }
    if (isRecallReview(current)) {
      return window.flashcards.allMastered() && (done(current) ||
        recordProgress(current, current.total, current.note));
    }
    return listsAreOriginal(current) && !done(current) &&
      recordProgress(current, current.progress + 1, current.note, true);
  }, (vocabulary || lecture) && done(task), lecture ? {
    id: task.id, atlas: task.id === hciRevisionId, dive: isGuidePages(task), total: task.total,
    unit: isGuidePages(task) ? "page" : "slide", completed: slides,
    onSelect: (number) => selectSlide(task, number)
  } : null, recall ? task.id : false);

  const dialog = $("#session-dialog");
  const mounted = dialog.classList.contains("game-session");
  if (task && !timed) {
    if (!mounted || activeId !== task.id || !dialog.open) {
      if (dialog.open) dialog.close();
      dialog.classList.add("game-session");
      activeId = task.id;
      $(".manual-progress").open = false;
      fillSession(task);
      dialog.show();
    }
  } else if (mounted) {
    dialog.close();
    dialog.classList.remove("game-session");
    window.vocabQuest.showStudyScene(null);
  }

  const actions = $("#quest-actions");
  actions.hidden = view !== "play" || (!timed && task && !done(task));
  if (view !== "play") return;
  const next = !task || done(task) ? recommend() : null;
  actions.innerHTML = (vocabulary ? '<button class="outline" data-log-vocab>Review trail &amp; edit progress</button>' : "") +
    (next ? '<button class="gold" data-start="' + escapeHtml(next.id) + '">Next quest · ' + escapeHtml(next.title) + '</button>' : "") +
    '<button class="outline" data-view="route">Open route</button>';
}

function isGuidePages(task) {
  return task?.id === "4" && task.unit === "pages" && task.total === 84;
}

function isTimedReading(task) {
  if (isGuidePages(task)) return true;
  return (task?.id === "2" || task?.id === hciRevisionId) && task.unit === "slides" && task.total === 24;
}

function isRecallReview(task) {
  return task?.id === "3" && task.total === 1 || task?.kind === "vocab-revision";
}

function completedSlides(task) {
  const stored = isGuidePages(task) ? task.completedPages : task.completedSlides;
  if (Array.isArray(stored) && stored.length === task.progress && new Set(stored).size === stored.length &&
      stored.every((slide) => Number.isInteger(slide) && slide >= 1 && slide <= task.total)) return stored;
  return Array.from({ length: task.progress }, (_, index) => index + 1);
}

function slideSelectionKey(task) {
  if (isGuidePages(task)) return "lamplight-current-guide-page";
  return task.id === "2" ? "lamplight-current-hci-slide" : "lamplight-current-hci-slide-" + task.id;
}

function nextSlide(task, completed) {
  let selectedSlide = slideSelections.get(task.id) ?? 0;
  if (!selectedSlide) {
    try { selectedSlide = Number(localStorage.getItem(slideSelectionKey(task))); } catch { /* Use the first unfinished slide. */ }
  }
  if (Number.isInteger(selectedSlide) && selectedSlide >= 1 && selectedSlide <= task.total && !completed.includes(selectedSlide)) return selectedSlide;
  const remaining = Array.from({ length: task.total }, (_, index) => index + 1).filter((number) => !completed.includes(number));
  return remaining.find((number) => number > selectedSlide) ?? remaining[0];
}

function selectSlide(task, number) {
  slideSelections.set(task.id, number);
  try { localStorage.setItem(slideSelectionKey(task), String(number)); } catch { /* Keep the selection in memory. */ }
  renderPlay();
}

function rememberQuest(id) {
  questId = id;
  try { localStorage.setItem(questStorageKey, id); } catch { /* Keep the active session in memory. */ }
}

function navigate(screen) {
  setMenu(false);
  if (screen === view) return;
  if ($("#session-dialog").open) $("#session-dialog").close();
  view = screen;
  if (screen === "city") $("#city-shop").open = true;
  render();
  window.scrollTo(0, 0);
}

function setMenu(open) {
  menuOpen = open;
  document.body.toggleAttribute("data-menu-open", open);
  if (open) $(".game-menu [data-view].selected")?.focus({ preventScroll: true });
  else if (document.activeElement?.closest(".game-menu, .quest-controls, #quest-actions, .game-session")) {
    document.activeElement.blur();
  }
}

document.addEventListener("train-look-released", () => { if (view === "play") setMenu(true); });

document.addEventListener("recall-word-mastered", () => {
  if (view === "play" && isRecallReview(taskFor(questId))) {
    save({ ...state, city: { ...state.city, lastProgress: Date.now() } });
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.repeat || $("dialog:modal")) return;
  event.preventDefault();
  if (document.pointerLockElement) {
    document.exitPointerLock();
    return;
  }
  setMenu(!menuOpen);
});

function openEditor(task) {
  editingId = task?.id ?? null;
  const form = $("#task-form");
  form.reset();
  const preset = $("#vocab-revision-preset");
  preset.hidden = Boolean(task);
  preset.setAttribute("aria-pressed", "false");
  form.elements.total.readOnly = isRecallReview(task);
  form.elements.unit.readOnly = isRecallReview(task);
  form.elements.exam.replaceChildren(new Option("No exam", ""), ...state.exams.map((exam) => new Option(exam.name, exam.id)));
  for (const key of ["title", "detail", "exam", "difficulty", "day", "priority", "total", "unit"]) {
    if (task) form.elements[key].value = task[key];
  }
  if (!task) form.elements.day.value = today();
  form.elements.tram.checked = Boolean(task?.tram);
  form.elements.total.min = String(Math.max(1, task?.progress ?? 0));
  $("#editor-title").textContent = task ? "Edit task" : "Add a task";
  $("#delete-task").hidden = !task;
  $("#editor").showModal();
}

$("#vocab-revision-preset").addEventListener("click", (event) => {
  const form = $("#task-form");
  const total = window.flashcards.revisionSize();
  if (!total) {
    notify("No words are currently on the revision list.");
    return;
  }
  event.currentTarget.setAttribute("aria-pressed", "true");
  form.elements.title.value = "Vocabulary revision";
  form.elements.detail.value = "Recall the words on your active revision list aboard the Crown Express.";
  form.elements.exam.value = state.exams.some((exam) => exam.id === "gre") ? "gre" : "";
  form.elements.difficulty.value = "Standard";
  form.elements.unit.value = "words";
  form.elements.total.value = total;
  form.elements.total.readOnly = true;
  form.elements.unit.readOnly = true;
});

function assignReward(difficulty, excludedId) {
  const used = new Set(state.tasks.filter((task) => task.id !== excludedId).map((task) => task.reward));
  const pool = rewards[difficulty];
  const available = pool.find((reward) => !used.has(reward));
  if (available) return available;
  const site = { Light: "Street Lantern", Standard: "Trade Post", Hard: "Expedition Outpost" }[difficulty];
  let index = 2;
  while (used.has(site + " " + index)) index += 1;
  return site + " " + index;
}

function report(input, message) {
  input.setCustomValidity(message);
  input.reportValidity();
}

$("#task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  const previous = taskFor(editingId);
  const revision = previous?.kind === "vocab-revision" || $("#vocab-revision-preset").getAttribute("aria-pressed") === "true";
  const title = data.title.trim();
  const unit = data.unit.trim();
  const total = Number(data.total);
  if (!title) return report(form.elements.title, "Enter a task name.");
  if (!unit) return report(form.elements.unit, "Enter a unit label.");
  if (data.day && !validDate(data.day)) return report(form.elements.day, "Enter a valid date.");
  if (!Number.isInteger(total) || total < Math.max(1, previous?.progress ?? 0) || total > 100000) return report(form.elements.total, "Enter a total between completed progress and 100,000.");
  const difficulty = data.difficulty;
  const progress = previous && done(previous) ? total : previous?.progress ?? 0;
  const task = {
    ...(revision ? { kind: "vocab-revision" } : {}),
    ...(previous?.completedSlides ? { completedSlides: previous.completedSlides } : {}),
    ...(previous?.completedPages ? { completedPages: previous.completedPages } : {}),
    id: previous?.id ?? newId(), title, detail: data.detail.trim(), exam: data.exam, difficulty, day: data.day,
    priority: data.priority, total, unit, tram: form.elements.tram.checked, progress,
    after: previous?.after ?? [], note: previous?.note ?? "",
    reward: revision ? "Crown Station" :
      previous && (previous.difficulty === difficulty || done(previous)) ? previous.reward : assignReward(difficulty, previous?.id)
  };
  const newlyDone = done(task) && previous && !done(previous);
  const journal = newlyDone ? [...state.journal, journalEntry(task, task.reward)] : state.journal;
  const tasks = previous ? state.tasks.map((item) => item.id === task.id ? task : item) : [...state.tasks, task];
  if (save({ ...state, tasks, journal })) {
    $("#editor").close();
    notify(newlyDone ? task.reward + " restored." : "Route updated.");
  }
});

$("#delete-task").addEventListener("click", () => {
  const task = taskFor(editingId);
  if (!task || !window.confirm('Delete "' + task.title + '" from your route? Its journal entries will stay.')) return;
  if (save({ ...state, tasks: state.tasks.filter((item) => item.id !== task.id) })) {
    $("#editor").close();
    notify("Task removed from the route.");
  }
});

function addExamFields(exam) {
  const row = document.createElement("div");
  row.className = "fields";
  row.dataset.examId = exam.id;
  row.innerHTML = '<label>Exam name<input required maxlength="40" name="exam-name"></label><label>Exam date<input required type="date" name="exam-date"></label>';
  $('[name="exam-name"]', row).value = exam.name;
  $('[name="exam-date"]', row).value = exam.date;
  $("#exam-fields").append(row);
  return row;
}

$("#exams").addEventListener("click", () => {
  $("#exam-fields").replaceChildren();
  state.exams.forEach(addExamFields);
  $("#exam-dialog").showModal();
});

$("#add-exam").addEventListener("click", () => {
  $("input", addExamFields({ id: newId(), name: "", date: "" })).focus();
});

$("#exam-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const updated = [];
  for (const row of $("#exam-fields").children) {
    const name = $('[name="exam-name"]', row);
    const date = $('[name="exam-date"]', row);
    if (!name.value.trim()) return report(name, "Enter an exam name.");
    if (!validDate(date.value)) return report(date, "Enter a valid exam date.");
    updated.push({ id: row.dataset.examId, name: name.value.trim(), date: date.value });
  }
  if (save({ ...state, exams: updated })) {
    $("#exam-dialog").close();
    notify("Exam dates saved.");
  }
});

function fillSession(task, previous) {
  $("#session-title").textContent = task.title;
  $("#session-detail").textContent = task.detail;
  $("#session-reward").textContent = "✦  " + task.reward + (done(task) ? " · Restored" : "");
  window.vocabQuest.showStudyScene(listsAreOriginal(task) ? null : task, previous);
  const form = $("#session-form");
  form.elements.progress.value = task.progress;
  form.elements.progress.min = 0;
  form.elements.progress.max = task.total;
  $("#progress-label").firstChild.textContent = "Total completed so far (" + task.unit + ", up to " + task.total + ")";
  form.elements.note.value = task.note;
  $("#session-trail").innerHTML = routeTiles(task) + quickButton(task) +
    (undoProgress?.updated === task ? '<button type="button" class="outline" id="session-undo">Undo last step</button>' : "");
  $("#step").hidden = true;
  $("#one-more").hidden = done(task);
  $('[value="done"]', form).hidden = done(task);
  $('[value="checkpoint"]', form).textContent = done(task) ? "Save update" : "Save checkpoint";
}

function openSession(task) {
  activeId = task.id;
  $(".manual-progress").open = false;
  fillSession(task);
  $("#session-dialog").showModal();
}

$("#one-more").addEventListener("click", () => {
  const task = taskFor(activeId);
  if (!task) return;
  const form = $("#session-form");
  const completed = form.elements.progress.valueAsNumber;
  if (!form.elements.progress.reportValidity()) return;
  const verbs = { pages: "Work through page ", entries: "Revisit entry ", slides: "Review slide " };
  const nextUnit = task.id === "1" && task.unit === "lists" && completed < 26
    ? completed === 25 ? "Sample the first few words in the final 250-word list and flag any misses." : "Start vocabulary list " + (completed + 1) + " and flag any words you miss."
    : "";
  const suggestion = Object.hasOwn(verbs, task.unit)
    ? verbs[task.unit] + (completed + 1) + " and check your understanding." : nextUnit;
  $("#step").textContent = completed >= task.total ? "You've reached the finish line. Mark the task complete when ready." :
    form.elements.note.value.trim() || suggestion || (task.total > 1 ? "Work through the next item, then check your understanding before deciding whether to pause." : "Pick one small action within this task. Write it above so you know exactly where to begin.");
  $("#step").hidden = false;
});

function journalEntry(task, reward) {
  return { date: today(), title: task.title, reward, note: task.note, progress: task.progress + "/" + task.total + " " + task.unit };
}

$("#session-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const task = taskFor(activeId);
  if (!task) return;
  const form = event.currentTarget;
  const progress = event.submitter?.value === "done" ? task.total : form.elements.progress.valueAsNumber;
  if (!Number.isInteger(progress) || progress < 0 || progress > task.total) return report(form.elements.progress, "Enter a whole number within the task total.");
  const note = form.elements.note.value.trim();
  const modal = !$("#session-dialog").classList.contains("game-session");
  if (progress === task.progress && note === task.note) {
    if (modal) $("#session-dialog").close();
    return;
  }
  if (recordProgress(task, progress, note)) {
    if (modal) $("#session-dialog").close();
    else {
      fillSession(taskFor(task.id), task.progress);
      if (done(taskFor(task.id))) $("#quest-actions button")?.focus({ preventScroll: true });
    }
  }
});

document.addEventListener("input", (event) => event.target.setCustomValidity?.(""));
document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.classList.contains("close")) button.closest("dialog").close();
  else if (button.id === "undo-progress" || button.id === "session-undo") undoLastCheckpoint();
  else if (button.dataset.advance) advanceTask(button);
  else if (button.id === "add-task") openEditor();
  else if (button.id === "reorder-route") {
    reordering = !reordering;
    render();
    $("#reorder-route")?.focus({ preventScroll: true });
  }
  else if (button.dataset.moveQuest) moveQuest(button.dataset.moveQuest, Number(button.dataset.direction));
  else if (button.dataset.edit) openEditor(taskFor(button.dataset.edit));
  else if (button.hasAttribute("data-log-vocab")) openSession(taskFor(questId));
  else if (button.dataset.start) {
    setMenu(false);
    rememberQuest(button.dataset.start);
    if (view === "play") render();
    else navigate("play");
    window.scrollTo(0, 0);
  } else if (button.dataset.view) navigate(button.dataset.view);
  else if (button.dataset.filter) {
    filter = button.dataset.filter;
    render();
  }
});

const chapterNames = ["Lower Market", "Ember Steps", "Old Viaduct", "Orchard Terrace", "Archive Road", "Grand Archive"];
const siteIcons = ["▤", "⌂", "❋", "✥", "⚒", "ϟ", "✦", "◆"];

function listsAreOriginal(task) {
  return task?.id === "1" && task.unit === "lists" && task.total === 26;
}

function checkpointLabel(task, target) {
  if (listsAreOriginal(task)) return target === 26 ? "Final 250-word list" : "List " + target;
  const labels = { pages: "Page", entries: "Entry", lists: "List", words: "Word", topics: "Topic", questions: "Question", slides: "Slide" };
  const unit = Object.hasOwn(labels, task.unit) ? labels[task.unit] : "Unit";
  return unit + " " + target;
}

function quickButton(task, compact = false) {
  if (done(task) || isRecallReview(task)) return "";
  const unit = task.unit;
  const singular = { lists: "list", pages: "page", entries: "entry", topics: "topic", words: "word", questions: "question", slides: "slide" };
  const label = Object.hasOwn(singular, unit) ? singular[unit] : "unit";
  const text = listsAreOriginal(task) && task.progress === 25 ? "Finish final list" :
    task.total === 1 ? "Complete task" : compact ? "+1 " + label : "Finish next " + label;
  return '<button type="button" class="' + (compact ? "outline quick compact" : "gold quick") +
    '" data-advance="' + escapeHtml(task.id) + '" aria-label="' + escapeHtml(text + " · " + task.title) + '">' + escapeHtml(text) + '</button>';
}

function taskMeter(task) {
  const progress = !done(task) && isRecallReview(task) ? window.flashcards.counts(task.id) : task;
  const amount = progress.total ? progress.progress / progress.total * 100 : 0;
  return '<span class="task-meter" aria-hidden="true"><i style="width:' + amount + '%"></i></span>';
}

function cityMap() {
  if (!state.tasks.length) return "";
  return '<section class="district-board" aria-labelledby="district-title">' +
    '<div class="district-header"><h2 id="district-title">City map</h2><span class="muted">Choose a location to visit its study goal</span></div>' +
    '<div class="district-track">' + state.tasks.map((task, index) => {
      const phase = done(task) ? "Restored" : task.progress ? "In progress" : "Unlit";
      return '<button class="district-stop ' + (done(task) ? "restored" : task.progress ? "started" : "") +
        '" data-start="' + escapeHtml(task.id) + '" title="' + escapeHtml(task.title + " · " + phase) + '">' +
        '<span class="district-icon" aria-hidden="true">' + siteIcons[index % siteIcons.length] + '</span><span class="district-name">' +
        escapeHtml(task.reward.replace(/^The /, "")) + '</span>' + taskMeter(task) + '<small>' + phase + '</small></button>';
    }).join("") + '</div></section>';
}

function routeTiles(task) {
  const vocabulary = listsAreOriginal(task);
  const markCount = isTimedReading(task) ? task.total : Math.min(task.total, 12);
  const milestones = vocabulary ? Array.from({ length: 26 }, (_, index) => index + 1) :
    Array.from({ length: markCount }, (_, index) => Math.ceil((index + 1) * task.total / markCount));
  const groups = vocabulary ? chapterNames.map((name, index) => ({
    name,
    targets: milestones.slice(index * 5, index * 5 + 5)
  })) : isGuidePages(task) ? Array.from({ length: 7 }, (_, index) => ({
    name: "Dive sector " + (index + 1), targets: milestones.slice(index * 12, (index + 1) * 12)
  })) : [{ name: task.reward, targets: milestones }];
  const slideMarks = isTimedReading(task) ? new Set(completedSlides(task)) : null;
  return '<div class="trail-map' + (vocabulary ? ' vocabulary-map' : '') + '">' + groups.map(({ name, targets }) => {
    const reached = slideMarks ? targets.every((target) => slideMarks.has(target)) : task.progress >= targets.at(-1);
    return '<div class="trail-chapter ' + (reached ? "chapter-complete" : "") + '"><span class="chapter-name">' +
      escapeHtml(name) + '</span><div class="trail-lamps">' + targets.map((target) => {
        const lit = slideMarks ? slideMarks.has(target) : target <= task.progress;
        const next = vocabulary && target === task.progress + 1;
        const flashed = freshCheckpoint?.id === task.id && target > freshCheckpoint.from && target <= task.progress;
        const title = checkpointLabel(task, target) + (lit ? " · Reached" : next ? " · Up next" : " · Ahead");
        return '<span class="trail-lamp ' + (lit ? "lit " : "") + (next ? "next " : "") + (flashed ? "just-lit" : "") +
          '" role="img" aria-label="' + escapeHtml(title) + '" title="' + escapeHtml(title) + '"><span aria-hidden="true">' +
          (lit ? "✓" : vocabulary && target === 26 ? "✦" : target) + '</span></span>';
      }).join("") + '</div></div>';
  }).join("") + '</div>';
}

function lightPosition() {
  return freshCheckpoint?.id === "1" ? (taskFor("1")?.progress ?? 0) - 1 : -1;
}

function recordProgress(task, progress, note, allowUndo = false, slideNumber) {
  const updated = { ...task, progress, note };
  if (isTimedReading(task)) {
    const slides = completedSlides(task);
    const remaining = Array.from({ length: task.total }, (_, index) => index + 1).filter((number) => !slides.includes(number));
    updated[isGuidePages(task) ? "completedPages" : "completedSlides"] = slideNumber ? [...slides, slideNumber] : [...slides, ...remaining].slice(0, progress);
  }
  const unlocked = done(updated) && !done(task);
  const wasReady = tramReady();
  const entry = journalEntry(updated, unlocked ? task.reward : "");
  if (slideNumber) entry.progress = checkpointLabel(task, slideNumber) + " · " + entry.progress;
  const tasks = state.tasks.map((item) => item.id === task.id ? updated : item);
  const beforeCity = state.city;
  const { city, coins } = window.cityLife.advance(beforeCity, task, updated, Date.now());
  const flashed = freshCheckpoint;
  freshCheckpoint = progress > task.progress ? { id: task.id, from: task.progress } : null;
  if (!save({ ...state, city, tasks, journal: [...state.journal, entry] })) {
    freshCheckpoint = flashed;
    return false;
  }
  const message = !wasReady && tramReady() ? "The hillside tram is running. Look for it on the hill." :
    unlocked ? task.reward + " restored." : slideNumber ? checkpointLabel(task, slideNumber) + " complete." : progress > task.progress && listsAreOriginal(task) ?
      (progress % 5 === 0 ? chapterNames[progress / 5 - 1] + " is fully lit." :
        checkpointLabel(task, progress) + " complete. A new lantern is lit.") : "Checkpoint saved.";
  notify(message + (coins ? " +" + coins + (coins === 1 ? " coin." : " coins.") : ""),
    allowUndo ? { task, updated, entry, beforeCity } : null);
  const finishedList = listsAreOriginal(updated) && progress > task.progress;
  if (finishedList || slideNumber || unlocked) void window.ambience.reward("finish", coins);
  else if (coins) void window.ambience.reward("coins", coins);
  freshCheckpoint = null;
  return true;
}

function advanceTask(button) {
  const task = taskFor(button.dataset.advance);
  if (!task || done(task)) return;
  const dialog = button.closest("#session-dialog");
  const zone = dialog ? "#session-trail" : button.closest(".trail-panel") ? ".trail-panel" :
    button.closest(".featured") ? ".featured" : ".task";
  const note = dialog ? $("#session-form").elements.note.value.trim() : task.note;
  if (recordProgress(task, task.progress + 1, note, true)) {
    if (dialog) {
      freshCheckpoint = { id: task.id, from: task.progress };
      fillSession(taskFor(task.id), task.progress);
      freshCheckpoint = null;
    }
    const replacement = [...document.querySelectorAll(zone + " [data-advance]")].find((item) => item.dataset.advance === task.id);
    const fallback = dialog ? $("#session-undo") : $("#undo-progress");
    (replacement || fallback)?.focus({ preventScroll: true });
    if (done(taskFor(task.id)) && dialog) {
      $("#session-reward").classList.add("restoration-flash");
    }
  }
}

function undoLastCheckpoint() {
  const pending = undoProgress;
  if (!pending || taskFor(pending.task.id) !== pending.updated) return;
  const tasks = state.tasks.map((item) => item === pending.updated ? pending.task : item);
  if (!save({ ...state, city: pending.beforeCity, tasks, journal: state.journal.filter((entry) => entry !== pending.entry) })) return;
  notify("Last checkpoint undone.");
  if ($("#session-dialog").open) {
    fillSession(pending.task);
    $("#session-trail [data-advance]")?.focus({ preventScroll: true });
  } else {
    [...document.querySelectorAll("[data-advance]")].find((button) => button.dataset.advance === pending.task.id)?.focus({ preventScroll: true });
  }
}


function refreshCity() {
  const { city, tasks } = state;
  const mood = window.cityLife.mood(city, Date.now());
  const hero = $(".hero");
  const woke = paintedMood && paintedMood !== "awake" && mood.key === "awake";
  hero.dataset.mood = mood.key;
  hero.style.setProperty("--city-brightness", String(0.47 + mood.strength * 0.53));
  if (woke) {
    hero.classList.add("city-waking");
    $("#city-open").classList.add("city-waking");
    setTimeout(() => {
      hero.classList.remove("city-waking");
      $("#city-open").classList.remove("city-waking");
    }, 2400);
  }
  if (mood.key !== paintedMood) window.studyQuotes.setStrict(mood.key !== "awake");
  paintedMood = mood.key;
  const restored = tasks.filter(done).length;
  const tram = tramReady() && mood.key !== "dormant";
  const vocabulary = taskFor("1");
  const lamps = listsAreOriginal(vocabulary) ? vocabulary.progress + (vocabulary.progress === 1 ? " lantern · " : " lanterns · ") : "";
  $("#city-status").textContent = mood.label + " · " + lamps + restored + (restored === 1 ? " location" : " locations") +
    (tramReady() ? tram ? " · Tram running" : " · Tram parked" : "");
  $("#city-mood").textContent = mood.text;
  $(".city-tram").hidden = !tram;
  drawCity(restored, tram, tasks.reduce((sum, task) => sum + task.progress / task.total, 0), lightPosition(), mood, city.owned);
  const overview = $("#city-glance");
  const thumbnail = overview.getContext("2d");
  overview.style.setProperty("--city-brightness", String(0.47 + mood.strength * 0.53));
  if (thumbnail) {
    thumbnail.clearRect(0, 0, overview.width, overview.height);
    thumbnail.drawImage($("#city"), 430, 82, 770, 248, 0, 0, overview.width, overview.height);
  }
  if (displayedTreasury === city) return;
  displayedTreasury = city;
  $("#city-coins").textContent = city.coins + (city.coins === 1 ? " coin" : " coins");
  $("#city-open span").textContent = "City · " + city.coins;
  $("#city-upgrades").innerHTML = window.cityLife.upgrades.map(({ id, name, detail, price }, index) => {
    const owned = city.owned.includes(id);
    return '<article><strong><span class="upgrade-number">' + (index + 1) + '</span> ' + name + '</strong><p>' + detail +
      '</p><button class="outline" type="button" data-upgrade="' + id + '"' + (!owned && city.coins < price ? ' disabled' : '') +
      '>' + (owned ? "Show on skyline" : "Build · " + price + " coins") + '</button></article>';
  }).join("");
}

$("#city-upgrades").addEventListener("click", (event) => {
  const button = event.target.closest("[data-upgrade]");
  if (!button) return;
  const upgrade = window.cityLife.upgrades.find(({ id }) => id === button.dataset.upgrade);
  if (!upgrade) return;
  if (state.city.owned.includes(upgrade.id)) {
    selectedUpgrade = upgrade.id;
    refreshCity();
    $(".hero").scrollIntoView({ block: "start" });
    return;
  }
  const city = window.cityLife.buy(state.city, upgrade?.id);
  if (!city || !save({ ...state, city })) return;
  selectedUpgrade = upgrade.id;
  refreshCity();
  void window.ambience.reward("upgrade");
  notify(upgrade.name + " built and marked on the skyline.");
  $("#city-shop summary").focus({ preventScroll: true });
});

function drawCity(restored, tram, light, newestLamp, mood, owned) {
  const canvas = $("#city");
  const context = canvas.getContext("2d");
  if (!context) return;
  const width = 1200;
  const height = 350;
  canvas.width = width;
  canvas.height = height;
  let seed = 82;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const gradient = context.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "#242443");
  gradient.addColorStop(.48, light >= 4 ? "#875967" : "#66475e");
  gradient.addColorStop(.78, "#c17c76");
  gradient.addColorStop(1, "#4c3857");
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  for (let star = 0; star < 105; star += 1) {
    const x = random() * width;
    const y = random() * 160;
    const radius = random() * 1.2 + .1;
    context.fillStyle = "rgba(255,227,211," + (random() * .5 + .1) + ")";
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  const moon = context.createRadialGradient(909, 85, 3, 909, 85, 74);
  moon.addColorStop(0, "#ffc5936b");
  moon.addColorStop(1, "#ffc59300");
  context.fillStyle = moon;
  context.fillRect(834, 10, 150, 150);
  context.beginPath();
  context.arc(909, 85, 30, 0, Math.PI * 2);
  context.fillStyle = "#f9c6a0";
  context.fill();

  function area(points, color) {
    context.fillStyle = color;
    context.beginPath();
    points.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
    context.closePath();
    context.fill();
  }

  area([[0, 220], [112, 157], [173, 179], [296, 107], [367, 160], [463, 126], [531, 180], [666, 136], [713, 168], [822, 120], [912, 170], [1018, 135], [1101, 167], [1200, 118], [1200, 350], [0, 350]], "#594058");
  area([[0, 246], [111, 213], [231, 224], [352, 182], [418, 210], [529, 178], [649, 219], [765, 181], [878, 216], [995, 170], [1084, 185], [1200, 153], [1200, 350], [0, 350]], "#46374f");
  area([[0, 303], [199, 277], [356, 293], [480, 258], [574, 275], [680, 239], [804, 215], [918, 229], [1036, 180], [1135, 184], [1200, 176], [1200, 350], [0, 350]], "#34293f");

  function house(x, floor, w, h, lit, foreground) {
    const y = floor - h;
    const roof = 7 + random() * 15;
    const wall = foreground ? "#242239" : "#35304a";
    context.fillStyle = wall;
    context.fillRect(x, y, w, h);
    area([[x - 3, y], [x + w * .48, y - roof], [x + w + 3, y], [x + w - 2, y + 4], [x, y + 4]], foreground ? "#1e1c31" : "#2d263c");
    context.fillStyle = "#15162466";
    context.fillRect(x + w * .78, y + 4, w * .22, h - 4);
    if (w > 23) {
      context.fillStyle = wall;
      context.fillRect(x + w * .71, y - roof * .78, 4, roof * .78);
    }
    for (let wy = y + 10; wy < floor - 6; wy += 13) {
      for (let wx = x + 5; wx < x + w - 6; wx += 10) {
        const warmth = random();
        const bright = warmth < (lit ? .82 : .28) * mood.strength;
        context.fillStyle = bright ? (warmth < .12 ? "#ffd596" : "#c68770") : "#16182d";
        if (bright && lit) {
          context.shadowColor = "#ffb45b";
          context.shadowBlur = 7;
        }
        context.fillRect(wx, wy, 3, 5);
        context.shadowBlur = 0;
      }
    }
  }

  for (let row = 0; row < 3; row += 1) {
    let x = 440 - row * 75;
    while (x < 1200) {
      const w = 14 + random() * (20 + row * 5);
      const floor = 280 + row * 38 - (x - 450) * .125 + random() * 9;
      const h = 11 + random() * (24 + row * 11);
      const district = Math.floor((1200 - x) / 105) + row;
      house(x, floor, w, h, district < Math.min(light * 1.5, 12), row === 2);
      x += w + 4 + random() * 11;
    }
  }

  context.strokeStyle = "#e6ab896b";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(457, 333);
  context.bezierCurveTo(632, 296, 821, 299, 1094, 244);
  context.stroke();

  if (tram && matchMedia("(prefers-reduced-motion: reduce)").matches) {
    context.shadowColor = "#ffbd69";
    context.shadowBlur = 13;
    context.fillStyle = "#ffd395";
    context.fillRect(847, 272, 24, 9);
    context.shadowBlur = 0;
    context.fillStyle = "#61444d";
    for (let x = 851; x < 869; x += 6) context.fillRect(x, 274, 3, 4);
  }

  context.fillStyle = "#221d35";
  context.fillRect(1050, 122, 35, 59);
  context.fillRect(1042, 121, 51, 5);
  context.beginPath();
  context.arc(1067.5, 121, 24, Math.PI, 2 * Math.PI);
  context.fill();
  context.fillRect(1066, 88, 3, 14);
  context.fillStyle = restored >= 7 ? "#ffe0a6" : "#a6777c";
  context.fillRect(1064, 133, 7, 19);

  // Each lamp represents one vocabulary list, arranged along the railway.
  const lists = taskFor("1");
  if (listsAreOriginal(lists)) {
    for (let index = 0; index < lists.total; index += 1) {
      const portion = index / (lists.total - 1);
      const remaining = 1 - portion;
      const x = 457 * remaining ** 3 + 3 * 632 * remaining ** 2 * portion +
        3 * 821 * remaining * portion ** 2 + 1094 * portion ** 3;
      const y = 333 * remaining ** 3 + 3 * 296 * remaining ** 2 * portion +
        3 * 299 * remaining * portion ** 2 + 244 * portion ** 3;
      const lit = index < lists.progress;
      context.fillStyle = lit ? "#ffe3a6" : "#58445b";
      context.shadowBlur = lit ? (index === newestLamp ? 21 : 11) : 0;
      context.shadowColor = "#ffd18c";
      context.beginPath();
      context.arc(x, y, lit ? 2.8 : 1.7, 0, Math.PI * 2);
      context.fill();
    }
    context.shadowBlur = 0;
  }

  const haze = context.createLinearGradient(0, 310, 0, 350);
  haze.addColorStop(0, "#201c3000");
  haze.addColorStop(1, "#201c30");
  context.fillStyle = haze;
  context.fillRect(0, 310, width, 40);
  drawUpgrades(context, area, owned, mood.strength);
}

function drawUpgrades(context, area, owned, strength) {
  function rect(x, y, width, height, color) {
    context.fillStyle = color;
    context.fillRect(x, y, width, height);
  }
  if (owned.includes("fountain")) {
    area([[624, 320], [647, 307], [704, 307], [730, 319], [704, 334], [647, 334]], "#71677f");
    area([[636, 320], [653, 312], [696, 312], [716, 320], [697, 329], [653, 329]], "#4f929e");
    rect(672, 302, 7, 20, "#a3bfca");
    context.lineWidth = 2;
    context.strokeStyle = strength > .5 ? "#beeff1" : "#628d9d";
    context.beginPath();
    context.moveTo(653, 320);
    context.quadraticCurveTo(661, 289, 674, 301);
    context.quadraticCurveTo(686, 287, 698, 320);
    context.stroke();
  }
  if (owned.includes("market")) {
    for (let stall = 0; stall < 3; stall += 1) {
      const x = 779 + stall * 42;
      const y = 295 - stall * 6;
      rect(x + 3, y, 29, 20, "#4b3544");
      rect(x + 6, y + 3, 23, 9, strength > .5 ? "#ecbf7c" : "#5b495b");
      area([[x, y], [x + 7, y - 10], [x + 29, y - 10], [x + 36, y], [x + 36, y + 3], [x, y + 3]], stall % 2 ? "#b78186" : "#a65b69");
      for (let stripe = 5; stripe < 33; stripe += 8) rect(x + stripe, y - 3, 4, 6, "#edc5a0");
    }
  }
  if (owned.includes("balcony")) {
    rect(1046, 149, 45, 5, "#c18970");
    rect(1046, 140, 45, 2, "#e8b585");
    for (let post = 1047; post < 1090; post += 7) rect(post, 141, 2, 10, "#e8b585");
    area([[1069, 88], [1096, 92], [1088, 100], [1069, 100]], "#bd677c");
    rect(1081, 92, 3, 5, "#f5d195");
  }
  if (view !== "city") return;
  const markers = [[675, 277], [833, 254], [1084, 63]];
  window.cityLife.upgrades.forEach(({ id }, index) => {
    if (!owned.includes(id)) return;
    const [x, y] = markers[index];
    const selected = selectedUpgrade === id;
    context.lineWidth = selected ? 3 : 1;
    context.strokeStyle = selected ? "#ffe5ac" : "#b8916d";
    context.beginPath();
    context.moveTo(x, y + 10);
    context.lineTo(x, y + 20);
    context.stroke();
    context.beginPath();
    context.arc(x, y, selected ? 13 : 10, 0, Math.PI * 2);
    context.fillStyle = selected ? "#ffe5ac" : "#21182c";
    context.fill();
    context.stroke();
    context.fillStyle = selected ? "#34233a" : "#ffe5ac";
    context.font = "bold 13px system-ui";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(String(index + 1), x, y + 1);
  });
}

$("#play-session").append($(".session-world"), $("#session-dialog"));
render();
setInterval(() => { if (!document.hidden) refreshCity(); }, 5_000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshCity(); });
