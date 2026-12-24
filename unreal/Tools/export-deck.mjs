import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const source = new URL("../../vocab-deck.js", import.meta.url);
const output = new URL("../Content/Deck/missed-vocab.json", import.meta.url);
const text = await readFile(source, "utf8");
const declaration = /^\s*(?:\/\/[^\n]*\n\s*)*window\.missedVocabDeck\s*=\s*(\[[\s\S]*\])\s*;?\s*$/u.exec(text);
if (!declaration) throw new Error("The browser deck must contain a JSON array assigned to window.missedVocabDeck.");
const input = JSON.parse(declaration[1]);
const seen = new Set();
const requiredText = (value) => typeof value === "string" && value.trim().length > 0;
const cards = input.map((card, index) => {
  if (!card || !requiredText(card.word)) throw new Error("Missing word for card " + (index + 1));
  const id = card.word.normalize("NFKC").trim().toLowerCase();
  if (seen.has(id)) throw new Error("Duplicate headword: " + card.word + ". Merge its senses in the browser deck first.");
  seen.add(id);
  const senses = Array.isArray(card.senses) && card.senses.length ? card.senses : [card];
  if (!senses.every((sense) => sense && requiredText(sense.meaning) && requiredText(sense.example))) {
    throw new Error("Missing meaning or example for " + card.word);
  }
  return { id, word: card.word, senses: senses.map(({ meaning, example }) => ({ meaning, example })) };
});
if (!cards.length) throw new Error("The browser deck contains no cards.");
await mkdir(new URL(".", output), { recursive: true });
await writeFile(output, JSON.stringify({ schema: 1, cards }, null, 2) + "\n", "utf8");
console.log("Exported " + cards.length + " cards to " + fileURLToPath(output));
