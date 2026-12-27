const { test } = require("node:test"),
  assert = require("node:assert/strict");
const R = require("../recall.js"),
  C = require("../collect.js");
const monday = new Date(2025, 6, 14, 16).getTime(),
  sunday = new Date(2025, 6, 13, 8).getTime();
const a = C.make({
  name: "Paper Kite launch",
  body: "The courtyard is booked. Paper Kite launches on August 7. Bring the paper samples.",
  date: monday,
  labels: "studio launch",
  pin: true,
});
const b = C.make({
  name: "Notes",
  body: "Paper Kite moves outdoors if it rains. Compare the samples.",
  type: "file",
  date: sunday,
  labels: "studio",
});
const c = C.make({
  name: "纸鸢计划",
  body: "出发时带上纸鸢。会议安排在下周三的下午两点，记得通知小组成员。",
  date: monday,
});
const d = {
  ...C.make({ name: "Old notes", body: "Paper Kite notes" }),
  deleted: 100,
};
const docs = R.make([a, b, c, d]);
const find = (str, options) =>
  R.search(docs, str, options).matches.map((m) => m.entry.id);
test("combines quoted phrases, excluded terms and tags", () => {
  assert.deepEqual(find('"paper kite" #studio -outdoors'), [a.id]);
  assert.deepEqual(find('"paper kite" type:file'), [b.id]);
  assert.deepEqual(find("is:pinned"), [a.id]);
  assert.deepEqual(find("paper", { group: "trash" }), [d.id]);
  assert.deepEqual(find("paper", { sort: "old" }), [b.id, a.id]);
});
test("date boundaries use local days, inclusive after and exclusive before", () => {
  assert.deepEqual(find("after:2025-07-14 before:2025-07-15 #launch"), [a.id]);
  assert.deepEqual(find("before:2025-07-14"), [b.id]);
  assert.deepEqual(find("after:2025-07-15"), []);
  assert.equal(R.day(sunday), "2025-07-13");
});
test("ranks and quotes actual passages including Chinese", () => {
  const r = R.search(docs, "When is the Paper Kite launch?");
  assert.equal(r.matches[0].entry.id, a.id);
  assert.match(R.answers(r)[0].passage.text, /August 7/);
  const hit = R.answers(R.search(docs, "会议安排在什么时候？"))[0];
  assert.equal(hit.entry.id, c.id);
  assert.match(hit.passage.text, /下周三/);
  assert.equal(
    hit.entry.body.slice(hit.passage.start, hit.passage.end),
    hit.passage.text,
  );
  assert.deepEqual(R.answers(R.search(docs, "not-found-unrelated")), []);
});
test("finds relevant snippets beyond the first screen and related notes", () => {
  const body =
    "Coastal walk. ".repeat(500) +
    "Find a silver pebble under the pier. " +
    "Beach. ".repeat(60);
  const hit = R.passage(body, ["silver", "pebble"]);
  assert.match(hit.text, /silver pebble/);
  assert.equal(body.slice(hit.start, hit.end), hit.text);
  assert.equal(R.related(docs, a)[0].entry.id, b.id);
});
