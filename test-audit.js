/* 2026-12-21 audit regression tests: spelling keyboard coverage for all 652
   headwords, unambiguous distractors, cloze validity, letter diff. */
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
  document: { getElementById(id) { return els[id] || (els[id] = el()); },
    querySelectorAll() { return []; }, querySelector() { return null; },
    body: el(), createElement() { return el(); } },
  window: { scrollTo() {} },
  Audio: class { play() { return Promise.resolve(); } }
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(__dirname + "/src/srs.js", "utf8"), sandbox);
vm.runInContext(fs.readFileSync(__dirname + "/src/app.js", "utf8"), sandbox);

const KB = "qwertzuiopüasdfghjklöäyxcvbnmß -";
for (const w of words) {
  const primary = sandbox.spellPrimary(w);
  assert(sandbox.spellCorrect(w, primary), "primary accepted: " + w.w + " -> " + primary);
  if (sandbox.baseWord(w) !== "Sie")
    assert(sandbox.spellCorrect(w, w.w), "full form accepted: " + w.w);
  for (const ch of primary.toLowerCase())
    assert(KB.includes(ch) || ch === "é", "typeable " + w.w + " char " + ch);
}
const byWord = x => words.find(w => w.w === x);
assert(sandbox.spellCorrect(byWord("wir"), "wir"));
assert(sandbox.spellCorrect(byWord("Sie"), "Sie"));
assert(!sandbox.spellCorrect(byWord("Sie"), "sie"), "Sie needs capital");
assert(sandbox.spellCorrect(byWord("heißen"), "heißen"));
assert(sandbox.spellCorrect(byWord("heißen"), "heissen"), "ss accepted");
assert(sandbox.spellCorrect(byWord("das Wasser"), "Wasser"), "noun without article");
assert(sandbox.spellCorrect(byWord("das Wasser"), "das Wasser"), "noun with article");
assert(sandbox.spellCorrect(byWord("schön"), "schoen"), "oe accepted");

let cloze = 0;
for (const w of words) {
  for (const f of ["zh", "w"])
    for (const d of sandbox.distractors(w, f))
      assert(!sandbox.ambiguousWith(w, d), "ambiguous distractor " + w.w + " vs " + d.w);
  const c = sandbox.clozeText(w);
  if (c) { cloze++; assert(c.includes("＿＿＿＿")); }
}
assert(cloze >= 400, "cloze coverage " + cloze);
const diff = sandbox.letterDiffHTML("heisen", "heißen");
assert(diff.includes("diff-add"), "letter diff marks wrong letter");
assert(sandbox.spellDiffNote("heisen", "heißen").includes("ß"), "diff note names ß");
// sie -> sein: transposition + missing n, NOT "多写了 i"
const note1 = sandbox.spellDiffNote("sie", "sein");
assert(note1.includes("顺序写反") && note1.includes("少了「n」"), "sie->sein note: " + note1);
assert(!note1.includes("多写"), "sie->sein must not claim extra letter: " + note1);
assert.strictEqual(sandbox.spellDiffNote("wir", "wir"), "", "correct spelling: no diff note");
assert(sandbox.spellCorrect(byWord("wir"), "wir"));
assert(sandbox.spellCorrect(byWord("das Wasser"), "wasser"), "case-insensitive noun accepted");
assert.strictEqual(sandbox.spellDiffNote("wasser", "Wasser"), "", "case-only diff accepted, no note");

// --- example form/highlight audit (2026-12-21 例句 fix) ---
let noted = 0, conj = 0;
for (const w of words) {
  assert(Array.isArray(w.form) && w.form.length, "form present: " + w.w);
  assert(w.ex && w.exZh, "example+translation present: " + w.w);
  const toks = w.ex.match(/[A-Za-zÄÖÜäöüßé]+(?:-[A-Za-zÄÖÜäöüßé]+)*/g) || [];
  for (const f of w.form) assert(toks.includes(f), `form token ${f} in example of ${w.w}: ${w.ex}`);
  const html = sandbox.exampleHTML(w);
  assert((html.match(/ex-form/g) || []).length === w.form.length,
    "all form tokens highlighted: " + w.w + " " + html);
  const base = sandbox.baseWord(w).replace(/^\(sich\)\s*/, "").replace(/^sich\s+/, "");
  const differs = !(w.form.length === 1 && w.form[0].toLowerCase() === base.toLowerCase())
    && !(w.form.length === 2 && w.form[1].toLowerCase() === base.toLowerCase());
  if (differs) assert(w.formNote, "form-differing entry needs formNote: " + w.w);
  if (w.formNote) noted++;
  if (w.conj) conj++;
}
// sein / anrufen / können / ander- spot checks
const sein = byWord("sein");
assert.deepStrictEqual(sein.form, ["bin"]);
assert(sein.formNote.includes("ich bin") && sein.conj.includes("du bist"), "sein note+conj");
assert(sandbox.exampleHTML(sein).includes('<mark class="ex-form">bin</mark>'), "bin highlighted");
assert.deepStrictEqual(byWord("anrufen").form, ["rufe", "an"]);
assert(byWord("anrufen").formNote.includes("可分动词"), "anrufen separable note");
assert.deepStrictEqual(byWord("können").form, ["kann"]);
assert(byWord("können").conj.includes("ich kann"), "können conj table");
assert.deepStrictEqual(byWord("ander-").form, ["andere"]);
// cloze blanks the actual form; options are forms, never infinitives for a conjugated slot
let clozeVerbs = 0;
for (const w of words) {
  const f = sandbox.clozeForm(w);
  if (!f) { assert.strictEqual(sandbox.clozeText(w), null); continue; }
  const c = sandbox.clozeText(w);
  assert(c.includes("＿＿＿＿") && !c.split(/[^A-Za-zÄÖÜäöüßé]+/).includes(f),
    "cloze blanks form " + f + " of " + w.w);
  const ds = sandbox.clozeDistractors(w);
  assert.strictEqual(ds.length, 3, "3 cloze distractors for " + w.w);
  for (const d of ds) {
    assert(sandbox.clozeForm(d), "distractor has form: " + d.w);
    assert(sandbox.clozeForm(d).toLowerCase() !== f.toLowerCase(), "distractor form differs");
    assert(!sandbox.ambiguousWith(w, d), "cloze distractor unambiguous " + w.w + " vs " + d.w);
  }
  if (w.pos === "动词" && f.toLowerCase() !== sandbox.baseWord(w).toLowerCase()) clozeVerbs++;
}
assert(clozeVerbs >= 50, "conjugated-verb cloze coverage " + clozeVerbs);
console.log(`AUDIT TESTS PASSED: 652 headwords typeable+accepted, 0 ambiguous distractors, cloze for ${cloze} words (${clozeVerbs} conjugated verbs, form options), Sie/sie + ß/ss + article variants ok, 652/652 examples highlighted (${noted} form notes, ${conj} conj tables), diff notes correct`);
