const { test } = require("node:test"),
  assert = require("node:assert/strict");
const V = require("../vault.js"),
  C = require("../collect.js");
const make = (changes = {}) =>
  C.make({
    name: "Map of the coast",
    body: "Follow the old lighthouse · 海岸",
    labels: "notes coast",
    ...changes,
  });
const pass = "fictional passphrase for a test";
test("browser vault and portable backups share an authenticated format", async () => {
  const list = [make()],
    session = await V.derive(pass);
  assert.equal(session.key.extractable, false);
  const a = await V.seal(session, list),
    b = await V.seal(session, list);
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.payload, b.payload);
  const json = JSON.stringify(a);
  for (const value of [list[0].name, list[0].body, list[0].id, pass])
    assert.equal(json.includes(value), false);
  assert.deepEqual((await V.open(V.parse(json), pass)).list, list);
  await assert.rejects(V.open(a, "wrong phrase"), { code: "unlock" });
  const other = await V.derive(pass);
  assert.notEqual(other.salt, session.salt);
  await assert.rejects(V.open({ ...a, payload: b.payload }, pass), {
    code: "unlock",
  });
});
test("reject malformed backups before writing to storage", async () => {
  for (const raw of ["", "bad JSON", "[]", "null", '{"format":"old"}'])
    assert.throws(() => V.parse(raw), { code: "format" });
  const m = make();
  for (const item of [
    { ...m, id: "a b" },
    { ...m, body: [] },
    { ...m, lineage: ["invalid"] },
    { ...m, lineage: "bad id" },
    { ...m, deleted: "yes" },
    { ...m, tags: [""] },
    { ...m, origin: 12 },
    { ...m, date: NaN },
    { ...m, type: "bad" },
  ])
    assert.throws(() => V.entries([item]), { code: "format" });
  assert.throws(() => V.entries([m, m]), { code: "format" });
  assert.throws(() => V.entries(Array(3001).fill(m)), { code: "full" });
});
test("merge keeps both edits and repeated restores are idempotent", () => {
  const a = make(),
    b = { ...a, body: "Revised text." };
  const merged = V.merge([a], [b]);
  assert.equal(merged.length, 2);
  assert.notEqual(merged[0].id, merged[1].id);
  assert.deepEqual(V.merge(merged, [b]), merged);
});
test("v1 migration preserves titles, dates and text and deduplicates", () => {
  const sample = JSON.stringify([
    { name: "Trip", body: "walk", date: 1700000000000, type: "Note" },
  ]);
  const m = C.legacy(sample);
  assert.equal(m[0].date, 1700000000000);
  assert.equal(m[0].name, "Trip");
  assert.equal(C.dedupe(m, C.legacy(sample)).length, 0);
  assert.throws(() => C.legacy("[42]"), { code: "format" });
});
test("file selection enforces UTF-8, byte limits, optional screening and watch rules", async () => {
  const f = (body, name) =>
    new File([body], name, { lastModified: 1730000000000 });
  const files = [
    f("a@example.com\napi_key = placeholder", "day.md"),
    f("hidden", ".notes.txt"),
    f("temp", "private.txt"),
    f("raw", "day.log"),
    f("a\0b", "data.txt"),
    f(new Uint8Array([255]), "broken.txt"),
  ];
  const result = await C.read(files, {
    mask: true,
    watch: true,
    scope: "Journal",
  });
  assert.equal(result.skipped, 5);
  assert.equal(result.items[0].body, "[email]\napi_key = [hidden]");
  assert.equal(result.items[0].origin, "Journal");
  assert.equal(C.dedupe(result.items, result.items).length, 0);
  assert.equal(
    C.dedupe(result.items, [{ ...result.items[0], body: "updated" }]).length,
    1,
  );
  await assert.rejects(C.read(Array(101).fill(files[0])), { code: "folder" });
  assert.equal((await C.read(files, { skip: () => true })).items.length, 0);
});
