const fs = require("fs"), vm = require("vm"), assert = require("assert");
const words = JSON.parse(fs.readFileSync(__dirname + "/words.json", "utf8"));
function el() {
  return { innerHTML: "", textContent: "", value: "", disabled: false, dataset: {},
    classList: { add() {}, remove() {}, toggle() {} }, style: {},
    scrollIntoView() {}, focus() {}, setAttribute() {} };
}
const els = {};
const sandbox = {
  console, setTimeout, clearTimeout,
  WORDS: words, GROUPS: [], STORIES: JSON.parse(fs.readFileSync(__dirname + "/data/stories.json", "utf8")), META: { days: 33, total: words.length, must: 325 },
  localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = v; } },
  document: {
    getElementById(id) { return els[id] || (els[id] = el()); },
    querySelectorAll() { return []; },
    querySelector() { return null; }
  },
  window: { scrollTo() {} },
  Audio: class { play() { return Promise.resolve(); } }
};
sandbox.window.document = sandbox.document;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(__dirname + "/src/srs.js", "utf8"), sandbox);
vm.runInContext(fs.readFileSync(__dirname + "/src/app.js", "utf8"), sandbox);

// Start a session: expect 20 teach + >=20 questions, chunks of 5 teach first
sandbox.startSession();
let s = sandbox.state.session;
assert(s && s.queue.length >= 40, "queue built: " + (s && s.queue.length));
assert.strictEqual(s.newIds.length, 20);
assert.strictEqual(s.queue.slice(0, 5).every(i => i.kind === "teach"), true, "first chunk = 5 teach");
assert.strictEqual(s.queue.slice(5, 10).every(i => i.kind === "q"), true, "then 5 tests interleaved");

let wrongWordId = null, redoCorrect = 0, steps = 0;
while (sandbox.state.session && sandbox.state.session.pos < sandbox.state.session.queue.length && steps < 500) {
  s = sandbox.state.session;
  const item = s.queue[s.pos], w = words[item.id];
  steps++;
  if (item.kind === "teach") { sandbox.advancing = false; sandbox.nextItem(); continue; }
  const makeWrong = wrongWordId === null; // first tested word: answer wrong once
  if (makeWrong) wrongWordId = w.id;
  if (item.qtype === "spell") {
    sandbox.document.getElementById("spellIn").value = makeWrong ? "xxxx" : w.w.replace(/^(der|die|das)\s+/, "");
    sandbox.answerSpell();
  } else {
    const idx = sandbox.currentOpts.findIndex(o => makeWrong ? o.id !== w.id : o.id === w.id);
    assert(idx >= 0, "option found");
    sandbox.answerChoice(idx);
  }
  if (item.redo && w.id === wrongWordId) redoCorrect++;
  sandbox.advancing = false; // simulate time passing between taps
  sandbox.nextItem();
}
s = sandbox.state.session;
assert(steps < 500, "session terminates, steps=" + steps);
assert(s.finished, "session finished");
assert.strictEqual(s.wrongIds.length, 1);
assert(redoCorrect >= 3, "wrong word re-asked until 3 consecutive correct, redo answers=" + redoCorrect);
const today = sandbox.todayStr();
assert(sandbox.state.doneDays[today], "today marked done");
assert(sandbox.state.streakDays.includes(today), "streak recorded");
const wrongState = sandbox.state.words[wrongWordId];
assert.strictEqual(wrongState.box, 1);
assert.strictEqual(wrongState.due, sandbox.srsAddDays(today, 1), "wrong word due tomorrow");
assert.strictEqual(wrongState.lapses, 1);
const seenCount = Object.values(sandbox.state.words).filter(x => x.seen).length;
assert.strictEqual(seenCount, 20, "20 new words seen");
console.log(`SESSION TESTS PASSED: steps=${steps} queue=${s.queue.length} wrong-word redo correct x${redoCorrect}, due tomorrow, streak+done recorded, 20 seen`);
