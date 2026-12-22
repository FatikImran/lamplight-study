"use strict";

(() => {
  const quotes = [
    ["King Fate, hold court with the next five words. The rest of the kingdom can wait.", "A royal reminder"],
    ["That future Porsche is still around the bend. Keep putting good miles on the road that gets you there.", "The road ahead"],
    ["The reward of a thing well done is to have done it.", "Michel de Montaigne", "https://www.gutenberg.org/files/7551/7551-h/7551-h.htm"],
    ["Give the hard word one more encounter. You’re teaching tomorrow’s brain to recognize it.", "Lamplight"],
    ["Your Majesty, there’s a bridge to build and a list to finish. Lay the next plank.", "A royal reminder"],
    ["Picture the Porsche keys in your palm. Then give the next page the attention that future deserves.", "The road ahead"],
    ["Yonder palace was raised by single stones, yet you see its height and spaciousness.", "Samuel Johnson · Rasselas", "https://www.gutenberg.org/cache/epub/10835/pg10835.html"],
    ["When your mind asks for the exit, try the next word from memory. Decide after that.", "Lamplight"],
    ["King Fate, make the next word your business. Even a kingdom is run one decision at a time.", "A royal reminder"],
    ["The Porsche can wait in your imagination. Take this corner well: one word, one honest attempt.", "The road ahead"],
    ["There is no effort without error and shortcoming.", "Theodore Roosevelt · Citizenship in a Republic", "https://www.nps.gov/media/video/view.htm?id=094EDE55-3531-47D3-8124-A8563BA0D0B6"],
    ["A word you get wrong twice is worth a third meeting. Make it memorable this time.", "Lamplight"],
    ["Sire, the crown can rest on the desk. You have five good words left in you.", "A royal reminder"],
    ["Imagine a quiet morning drive in your Porsche. For now, all you owe that future is the next honest rep.", "The road ahead"],
    ["Close the book for a moment. See what your mind can carry on its own.", "Lamplight"],
    ["You’ve already crossed the hardest stretch of this word: the moment you decided to try it again.", "Lamplight"]
  ];
  const line = document.querySelector("#study-quote");
  const credit = document.querySelector("#quote-credit");
  const next = document.querySelector("#next-quote");
  const intervalMs = 75_000;
  let index = 0;
  let timer;

  function showQuote() {
    const [text, attribution, source] = quotes[index];
    line.textContent = "“" + text + "”";
    if (source) {
      const link = document.createElement("a");
      link.href = source;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = attribution;
      credit.replaceChildren(link);
    } else {
      credit.textContent = attribution;
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(() => advance(false), intervalMs);
  }

  function advance(manual) {
    line.setAttribute("aria-live", manual ? "polite" : "off");
    index = (index + 1) % quotes.length;
    showQuote();
    schedule();
  }

  next.addEventListener("click", () => advance(true));
  document.addEventListener("visibilitychange", schedule);
  showQuote();
  schedule();
})();
