const assert = require("assert");
const { srsNewState, srsApply, srsIsDue, srsAddDays } = require("./src/srs.js");

// New word learned + correct on day 1 -> box1, due +1d, not mastered
let s = srsNewState();
let r = srsApply(s, true, "2026-12-21"); s = r.state;
assert.strictEqual(s.box, 1); assert.strictEqual(s.due, "2026-12-22");
assert.strictEqual(s.mastered, false);
assert.strictEqual(srsIsDue(s, "2026-12-21"), false);
assert.strictEqual(srsIsDue(s, "2026-12-22"), true);

// Same-day repeat correct must NOT advance interval/mastery
r = srsApply(s, true, "2026-12-21"); s = r.state;
assert.strictEqual(r.changed, false); assert.strictEqual(s.box, 1);

// Correct on separate due days: 3d, 7d, 14d -> mastered only then
s = srsApply(s, true, "2026-12-22").state;
assert.strictEqual(s.box, 2); assert.strictEqual(s.due, "2026-12-25"); assert.strictEqual(s.mastered, false);
s = srsApply(s, true, "2026-12-25").state;
assert.strictEqual(s.box, 3); assert.strictEqual(s.due, "2027-01-01"); assert.strictEqual(s.mastered, false);
s = srsApply(s, true, "2027-01-01").state;
assert.strictEqual(s.box, 4); assert.strictEqual(s.due, "2027-01-15"); assert.strictEqual(s.mastered, true);
assert.strictEqual(s.correctDays.length, 4);

// Failure resets to box1 / due tomorrow, lapses+1, mastery lost
s = srsApply(s, false, "2027-01-15").state;
assert.strictEqual(s.box, 1); assert.strictEqual(s.due, "2027-01-16");
assert.strictEqual(s.lapses, 1); assert.strictEqual(s.mastered, false); assert.strictEqual(s.streak, 0);

// New word wrong on first test -> due tomorrow, not mastered
let w = srsApply(srsNewState(), false, "2026-12-21").state;
assert.strictEqual(w.box, 1); assert.strictEqual(w.due, "2026-12-22"); assert.strictEqual(w.lapses, 1);

// Date math across month/year
assert.strictEqual(srsAddDays("2026-12-31", 1), "2027-01-01");
assert.strictEqual(srsAddDays("2027-01-01", 30), "2027-01-31");

console.log("SRS TESTS PASSED: intervals 1/3/7/14d, same-day no-advance, mastery needs separate days, failure resets to 1d");
