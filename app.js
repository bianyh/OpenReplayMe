const $ = (id) => document.getElementById(id),
  say = (s) => ($("notice").textContent = s),
  esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (x) => "&#" + x.charCodeAt(0) + ";");

const key = "openreplayme-v1",
  samples = [
    [
      "Note",
      "The quiet hours",
      "Try a two-hour focus block before opening the inbox. Keep a notebook nearby.",
    ],
    [
      "File",
      "garden.md",
      "Balcony planting list — rosemary, thyme and lemon balm. Water before the morning sun.",
    ],
    [
      "Note",
      "Sketchbook / 04",
      "For the next prototype, explore a warm paper texture and forest green typography.",
    ],
    [
      "File",
      "reading-list.txt",
      "Designing for calm technology · The history of personal computing",
    ],
  ].map(([type, name, body], i) => ({
    type,
    name,
    body,
    date: Date.now() - i * 38000000,
  }));
let data = null,
  filter = "All",
  available = true;
try {
  data = JSON.parse(localStorage.getItem(key));
} catch {
  available = false;
}
function commit(next) {
  try {
    localStorage.setItem(key, JSON.stringify(next));
    data = next;
    say("Saved in this browser.");
    draw();
    return true;
  } catch {
    say("Unable to save. Check browser storage permissions or free up space.");
    return false;
  }
}
function draw() {
  let all = data ?? samples,
    q = $("q").value.trim().toLowerCase();
  $("mode").textContent = data === null ? "Sample archive" : "My archive";
  $("filters").innerHTML = ["All", "Note", "File"]
    .map(
      (f) =>
        `<button data-f="${f}" class="row ${filter === f ? "active" : ""}"><span class=grow>${f === "All" ? "All memories" : f + "s"}</span>${all.filter((a) => f === "All" || a.type === f).length}</button>`,
    )
    .join("");
  let matches = all
    .map((a, i) => ({ ...a, i }))
    .filter(
      (a) =>
        (filter === "All" || filter === a.type) &&
        (a.name + " " + a.body).toLowerCase().includes(q),
    )
    .sort((a, b) => (b.date - a.date) * ($("sort").selectedIndex ? -1 : 1));
  $("total").textContent =
    matches.length + " " + (matches.length === 1 ? "memory" : "memories");
  $("items").innerHTML =
    matches
      .map(
        (a) =>
          `<article class="box pad"><div class=row><span class=tag>${a.type}</span><small class=grow>${new Date(a.date).toLocaleString()}</small>${data ? `<button data-i="${a.i}">Delete</button>` : ""}</div><h2>${esc(a.name)}</h2><details><summary>${esc(a.body.slice(Math.max(0, a.body.toLowerCase().indexOf(q) - 35)).slice(0, 120))}…</summary><pre>${esc(a.body)}</pre></details></article>`,
      )
      .join("") || '<p style="margin-top:24px">No matching memories.</p>';
}
function add(records) {
  filter = "All";
  $("q").value = "";
  return commit([...records, ...(data || [])]);
}
$("q").oninput = $("sort").onchange = draw;
$("filters").onclick = (e) => {
  let b = e.target.closest("button");
  if (b) {
    filter = b.dataset.f;
    draw();
  }
};
$("new").onclick = () => {
  $("editor").hidden = false;
  $("name").focus();
};
$("cancel").onclick = () => {
  $("editor").hidden = true;
  $("form").reset();
};
$("form").onsubmit = (e) => {
  e.preventDefault();
  if (
    add([
      {
        type: "Note",
        name: $("name").value,
        body: $("body").value,
        date: Date.now(),
      },
    ])
  )
    $("cancel").click();
};
$("files").onchange = async (e) => {
  let files = [...e.target.files];
  e.target.value = "";
  if (
    files.some((f) => !/\.(md|txt|csv|log)$/i.test(f.name)) ||
    files.reduce((s, f) => s + f.size, 0) > 1000000
  )
    return say(
      "Choose up to 1 MB of .md, .txt, .csv or .log files per import.",
    );
  if (files.length)
    add(
      await Promise.all(
        files.map(async (f) => ({
          name: f.name,
          type: "File",
          date: f.lastModified,
          body: await f.text(),
        })),
      ),
    );
};
$("items").onclick = (e) => {
  let i = e.target.dataset.i;
  if (i != null && confirm("Delete this memory?"))
    commit(data.filter((a, j) => j !== +i));
};
$("clear").onclick = () => {
  if (confirm("Permanently erase all saved entries from this browser?")) {
    if (commit([])) {
      $("cancel").click();
      $("q").value = "";
      draw();
      say("Archive cleared.");
    }
  }
};
draw();
say(
  available
    ? "Text is stored unencrypted · Import only what you intend to keep."
    : "Storage unavailable. Try localhost.",
);
