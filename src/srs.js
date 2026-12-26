/* Spaced repetition core (pure functions, testable in Node and browser).
   Intervals: box1=1d, box2=3d, box3=7d, box4=14d, box5=30d, box6=60d.
   Mastered only at box>=4, which requires correct recalls on separate days
   (the app only applies one SRS update per word per day). */
var SRS_INTERVALS = [0, 1, 3, 7, 14, 30, 60];
function srsAddDays(dateStr, days) {
  var p = dateStr.split("-").map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + days));
  return d.toISOString().slice(0, 10);
}
function srsNewState() {
  return { box: 0, interval: 0, due: null, lapses: 0, streak: 0,
           correct: 0, total: 0, seen: false, mastered: false,
           known: false, lastSrsDay: null, correctDays: [] };
}
/* Apply one day's first recall result. Same-day repeats do not move the
   interval (returns changed=false), so mastery cannot be faked in one session. */
function srsApply(state, wasCorrect, today) {
  var s = Object.assign({}, state);
  s.correctDays = (state.correctDays || []).slice();
  s.seen = true;
  if (s.lastSrsDay === today) return { state: s, changed: false };
  s.lastSrsDay = today;
  if (wasCorrect) {
    s.box = Math.min(6, (s.box || 0) + 1);
    s.streak = (s.streak || 0) + 1;
    if (s.correctDays.indexOf(today) < 0) s.correctDays.push(today);
  } else {
    s.box = 1;
    s.streak = 0;
    s.lapses = (s.lapses || 0) + 1;
  }
  s.interval = SRS_INTERVALS[s.box];
  s.due = srsAddDays(today, s.interval);
  s.mastered = s.box >= 4 && s.correctDays.length >= 3;
  return { state: s, changed: true };
}
function srsIsDue(state, today) {
  return !!(state && state.seen && state.due && state.due <= today);
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = { SRS_INTERVALS: SRS_INTERVALS, srsAddDays: srsAddDays,
    srsNewState: srsNewState, srsApply: srsApply, srsIsDue: srsIsDue };
}
