const test = require("node:test");
const assert = require("node:assert/strict");
const Changes = require("../changes.js");
test("only explicit versions or same-name, same-folder files form families", () => {
  const notes = [
    ["new", 5, "file", "new.md", "Work", "old"],
    ["another", 4, "file", "list.md", "Personal"],
    ["dup", 3, "note", "list.md", "Work"],
    ["backup", 2, "file", "list.md", "Work"],
    ["old", 1, "file", "list.md", "Work"],
    ["hidden", 6, "file", "list.md", "Work", null, 1],
  ].map(([id, date, type, name, origin, lineage, deleted]) => ({
    id,
    date,
    type,
    name,
    origin,
    lineage,
    deleted,
  }));
  const byId = Changes.families(notes);
  assert.deepEqual(
    byId.get("old").map((e) => e.id),
    ["old", "backup", "new"],
  );
  assert.equal(byId.get("new"), byId.get("old"));
  assert.equal(byId.get("another").length, 1);
  assert.equal(byId.get("dup").length, 1);
  assert.equal(byId.has("hidden"), false);
});
function roundTrip(a, b) {
  const diff = Changes.compare(a, b);
  assert.ok(!diff.tooLong);
  for (const [key, text] of [
    ["left", a],
    ["right", b],
  ]) {
    const lines = diff.rows.filter((row) => row[key]);
    assert.equal(
      lines.map((e) => e.text).join("\n"),
      text.replace(/\r\n?/g, "\n"),
    );
    for (let i = 0; i < lines.length; i++) assert.equal(lines[i][key], i + 1);
  }
  let total = 0;
  for (const { start, end } of diff.hunks)
    total += diff.rows
      .slice(start, end)
      .filter((e) => e.kind !== "same").length;
  assert.equal(total, diff.added + diff.removed);
  return diff;
}
test("edits preserve original ranges, blank lines, terminal newline and emoji", () => {
  const d = roundTrip("\n新 2\r\nOk\n", "新 3\nOk");
  assert.equal(d.added, 1);
  assert.equal(d.removed, 3);
  assert.deepEqual(Changes.middle("🪁 x2 台", "🪁 x3 台"), [
    ["🪁 x", "2", " 台"],
    ["🪁 x", "3", " 台"],
  ]);
  assert.deepEqual(Changes.middle("do", "done"), [
    ["do", "", ""],
    ["do", "ne", ""],
  ]);
  assert.equal(roundTrip("line\r\n", "line\n").hunks.length, 0);
  assert.equal(roundTrip("", "").hunks.length, 0);
  assert.equal(
    roundTrip("x\n1\n2\n3\n4\n5\ny", "z\n1\n2\n3\n4\n5\nn").hunks.length,
    2,
  );
});
test("repeated and randomized lines recover both documents from the diff", () => {
  let seed = 72;
  const pick = (n) =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) % n;
  const doc = () =>
    Array.from(
      { length: pick(53) },
      () => ["🪁", "A", "", "B", "A", "长句", String(pick(5))][pick(7)],
    ).join("\n");
  for (let i = 0; i < 800; i++) roundTrip(doc(), doc());
});
test("large documents use unique anchors or an explicit coarse replacement", () => {
  const doc = Array.from({ length: 7000 }, (_, i) => "entry " + i);
  const edited = doc.map((e, i) => (i % 3 === 0 ? "changed " + i : e));
  const result = roundTrip(doc.join("\n"), edited.join("\n"));
  assert.equal(result.added, 2334);
  assert.equal(result.removed, 2334);
  assert.equal(result.coarse, false);
  assert.equal(roundTrip("a\n".repeat(8000), "b\n".repeat(8000)).coarse, true);
  assert.equal(Changes.compare("\n".repeat(25000), "x").tooLong, true);
});
