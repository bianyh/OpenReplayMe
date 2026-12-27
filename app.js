const journal = new Journal();
const mobile = matchMedia("(max-width: 1020px)");
const clockLabel = new Intl.DateTimeFormat(t("en-US", "zh-CN"), {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const fullLabel = new Intl.DateTimeFormat(t("en-US", "zh-CN"), {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const monthLabel = new Intl.DateTimeFormat(t("en-US", "zh-CN"), {
  month: "long",
  year: "numeric",
});
const weekLabel = new Intl.DateTimeFormat(t("en-US", "zh-CN"), {
  weekday: "long",
  month: "short",
  day: "numeric",
});
const types = {
  all: ["grid", t("All memories", "全部记忆")],
  pinned: ["pin", t("Pinned", "收藏")],
  note: ["edit", t("Notes", "笔记")],
  file: ["file", t("Files", "文件")],
  clip: ["link", t("Clips", "剪藏")],
  screen: ["camera", t("Captures", "截图摘录")],
  trash: ["x", t("Trash", "回收站")],
};
const labels = {
  note: t("Note", "笔记"),
  file: t("File", "文件"),
  clip: t("Clip", "剪藏"),
  screen: t("Capture", "截图摘录"),
};
let docs = [],
  group = "all",
  tag = "",
  day = "",
  month = new Date(),
  selected = "",
  results = null,
  count = 25,
  asking = false,
  timeout;
const current = () => journal.list.find((e) => e.id === selected);
function renderMode() {
  const locked = journal.state === "locked";
  $("locked").hidden = !locked;
  $("journal").hidden = locked;
  $("lock").hidden = !journal.active;
  $("mode").textContent = journal.active
    ? t("Private journal", "私人日记")
    : t("Example archive", "示例档案");
  $("status").textContent = journal.active
    ? t("Encrypted · saved locally", "加密 · 已保存到本机")
    : t("Fictional entries", "虚构内容");
  $("vault").innerHTML =
    icon("lock") +
    (journal.active
      ? t("Vault", "档案设置")
      : journal.record
        ? t("Unlock", "解锁")
        : t("Create vault", "创建日记"));
  $("conflict").hidden = !journal.dirty;
  say(
    journal.active
      ? t(
          "Local storage · Lock with Alt + L · Keep an encrypted backup.",
          "本地保存 · Alt + L 锁定 · 请定期下载加密备份。",
        )
      : t(
          "Encrypted storage for your own journal · No account or tracking.",
          "个人日记使用加密存储 · 无需账号，无追踪。",
        ),
  );
  if (journal.startError)
    say(
      t(
        "Storage unavailable. Use localhost and enable site storage.",
        "存储不可用。请使用 localhost 并允许站点存储。",
      ),
    );
}
function clearFilter() {
  group = "all";
  tag = "";
  day = "";
  month = new Date();
  asking = false;
  count = 25;
  $("q").value = "";
  $("sort").value = "best";
  selected = "";
}
function selectGroup(value) {
  group = value;
  tag = "";
  day = "";
  count = 25;
  selected = "";
  asking = false;
  $("q").value = "";
  render();
}
function chooseTag(s) {
  if (group === "trash") group = "all";
  tag = tag === s ? "" : s;
  day = "";
  count = 25;
  selected = "";
  if ($("mobile").open) $("mobile").close();
  render();
}
function prepare() {
  docs = Recall.make(journal.list);
  familyIndex = Changes.families(journal.list);
  renderMode();
  render();
}
function collections() {
  const usable = journal.list.filter((e) => !e.deleted);
  const counts = {
    all: usable.length,
    trash: journal.list.length - usable.length,
    pinned: usable.filter((e) => e.pin).length,
  };
  for (const type in labels)
    counts[type] = usable.filter((e) => e.type === type).length;
  $("groups").innerHTML = Object.entries(types)
    .filter(([id]) => id !== "screen" || counts.screen)
    .map(
      ([id, [svg, title]]) =>
        `<button class="bare" data-group="${id}" aria-pressed="${id === group}">${icon(svg)}<span class="grow">${title}</span><small>${fmt(counts[id])}</small></button>`,
    )
    .join("");
  const tagCounts = new Map();
  for (const e of usable)
    for (const key of e.tags) tagCounts.set(key, (tagCounts.get(key) || 0) + 1);
  $("tags").innerHTML = [...tagCounts.keys()]
    .sort((a, b) => tagCounts.get(b) - tagCounts.get(a))
    .slice(0, 10)
    .map(tagButton)
    .join("");
  $("tags").parentElement.hidden = !tagCounts.size;
  renderCalendar();
}
function tagButton(s) {
  return `<button data-tag="${esc(s)}" aria-pressed="${s === tag}" class="mini label">#${esc(s)}</button>`;
}
function renderCalendar() {
  const start = new Date(month.getFullYear(), month.getMonth(), 1, 12);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0, 12);
  const counts = new Map();
  for (const doc of docs)
    if ((group === "trash") === !!doc.entry.deleted)
      counts.set(doc.date, (counts.get(doc.date) || 0) + 1);
  let html = t(
    ["M", "T", "W", "T", "F", "S", "S"],
    ["一", "二", "三", "四", "五", "六", "日"],
  )
    .map((s) => "<span>" + s + "</span>")
    .join("");
  $("month").textContent = monthLabel.format(start);
  for (let i = 0; i < (start.getDay() + 6) % 7; i++) html += "<span></span>";
  for (let i = 1; i <= last.getDate(); i++) {
    const key = Recall.day(start),
      freq = counts.get(key) || 0;
    html += `<button data-day="${key}" class="bare ${freq ? "has" : ""} ${day === key ? "chosen" : ""}" aria-label="${key} · ${freq}" ${freq ? "" : "disabled"}>${i}</button>`;
    start.setDate(i + 1);
  }
  $("calendar").innerHTML = html;
  $("anyDay").hidden = !day;
}
function highlight(str, terms) {
  if (!terms.length) return esc(str);
  const tokens = terms
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!tokens.length) return esc(str);
  return str
    .split(new RegExp("(" + tokens.join("|") + ")", "giu"))
    .map((s, i) => (i % 2 ? "<mark>" + esc(s) + "</mark>" : esc(s)))
    .join("");
}
function excerpt(body, slice, terms) {
  return (
    (slice.start ? "…" : "") +
    highlight(slice.text, terms) +
    (slice.end < body.length ? "…" : "")
  );
}
function prompts() {
  const notes = journal.state === "example";
  const list = notes
    ? t(
        ["Paper Kite launch", "ferry", '"cream paper"'],
        ["纸鸢计划何时开幕？", "渡轮", '"米色纸"'],
      )
    : [
        "is:pinned",
        "type:file",
        "after:" + Recall.day(Date.now() - 7 * 86400e3),
      ];
  $("prompts").innerHTML =
    `<small>${t("Try", "试试")}</small>` +
    list
      .map(
        (text) =>
          `<button class="bare mini" data-query="${esc(text)}">${esc(text)}</button>`,
      )
      .join("") +
    `<button class="bare mini syntax" data-help>${icon("help", 14)}${t("Tips", "技巧")}</button>`;
}
function answer() {
  const active = asking && !!results.q.terms.length;
  $("answers").hidden = !active;
  if (!active) {
    $("answers").replaceChildren();
    return;
  }
  const quotes = Recall.answers(results);
  $("answers").innerHTML =
    `<div class="row"><div class="eyebrow grow">${t("Matching passages", "相关原文")} · ${quotes.length}</div><button class="bare" id="dismiss" aria-label="Dismiss">${icon("x")}</button></div>` +
    (quotes
      .map(
        ({ entry: e, passage: hit }, idx) =>
          `<button class="quote" data-select="${e.id}"><span>${excerpt(e.body, hit, results.q.terms)}</span><small>${idx + 1}　${esc(e.name)} · ${fullLabel.format(e.date)} ↗</small></button>`,
      )
      .join("") ||
      `<p>${t("No matching passage. Try a shorter query or remove a filter.", "没有找到相关原文，请缩短问题或清除筛选条件。")}</p>`);
  $("dismiss").onclick = () => {
    asking = false;
    answer();
  };
}
function renderItems() {
  const { matches, q } = results,
    total = matches.length;
  $("total").textContent =
    fmt(total) + " " + t(total === 1 ? "memory" : "memories", "条记忆");
  $("more").hidden = count >= total;
  $("compare").hidden = group === "trash" || total < 2;
  const today = Recall.day(Date.now()),
    yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  let prior = "",
    html = "";
  for (const { entry: e } of matches.slice(0, count)) {
    const date = Recall.day(e.date);
    if (prior !== date) {
      const title =
        date === today
          ? t("Today", "今天")
          : date === Recall.day(yesterday)
            ? t("Yesterday", "昨天")
            : weekLabel.format(e.date);
      html += `<div class="day"><span>${title}</span></div>`;
    }
    prior = date;
    const hit = Recall.passage(e.body, q.terms, 118);
    html += `<button class="memory ${e.type} ${e.id === selected ? "current" : ""}" data-select="${e.id}" aria-pressed="${e.id === selected}">
     <span class="tile">${icon(types[e.type][0], 18)}</span>
     <span class="memo"><span class="row title"><strong class="clamp grow">${highlight(e.name, q.terms)}</strong>${e.pin ? icon("pin", 14) : ""}<small>${clockLabel.format(e.date)}</small></span>
     <span class="snippet">${excerpt(e.body, hit, q.terms)}</span>
     <span class="row meta">${labels[e.type]}${e.tags
       .slice(0, 3)
       .map((s) => " <span>#" + esc(s) + "</span>")
       .join("")}</span></span></button>`;
  }
  if (!html) {
    const empty = journal.active && !journal.list.length;
    html = `<div class="empty stack"><div>${icon(empty ? "edit" : "search", 32)}</div><h3>${empty ? t("Your first page", "从第一页开始") : t("No matches here", "没有匹配记忆")}</h3><p>${empty ? t("Write a note, paste an excerpt or bring in text files.", "写一段笔记、粘贴摘录，或导入文本。") : t("Try fewer words or clear your filters.", "试着缩短关键词或者移除筛选。")}</p><button class="mini" data-empty="${empty ? "new" : "clear"}">${empty ? t("Write a note", "写笔记") : t("Show all", "查看全部")}</button></div>`;
  }
  $("items").innerHTML = html;
}
function openItem(id) {
  if (!journal.list.some((e) => e.id === id)) return;
  selected = id;
  for (const b of $("items").querySelectorAll("[data-select]")) {
    b.classList.toggle("current", b.dataset.select === id);
    b.setAttribute("aria-pressed", b.dataset.select === id);
  }
  reading(true);
}
let artKey = "",
  art = "";
function reading(openMobile = false) {
  const entry = current(),
    small = mobile.matches,
    panel = small ? $("mobilePage") : $("page");
  if (!small && $("mobile").open) $("mobile").close();
  $("page").replaceChildren();
  $("mobilePage").replaceChildren();
  if (!entry) {
    if ($("mobile").open) $("mobile").close();
    $("page").innerHTML =
      `<div class="blank">${icon("bookmark", 32)}<p>${t("Select a memory to read it here.", "选择一条记忆，在这里阅读。")}</p></div>`;
    return;
  }
  if (small && !openMobile && !$("mobile").open) return;
  const e = entry;
  const button = (id, svg, text, cls = "") =>
    `<button class="mini ${cls}" data-act="${id}" title="${text}" aria-label="${text}">${icon(svg, 15)}<span>${text}</span></button>`;
  const links = e.deleted ? [] : Recall.related(docs, e);
  const versions = familyIndex.get(e.id)?.length || 0;
  const actions = e.deleted
    ? button("restore", "reset", t("Restore", "还原")) +
      button("destroy", "x", t("Delete forever", "永久删除"), "danger")
    : button("pin", "pin", e.pin ? t("Unpin", "取消收藏") : t("Pin", "收藏")) +
      button("edit", "edit", t("Edit", "编辑")) +
      button("copy", "copy", t("Copy", "复制")) +
      button("trash", "x", t("Trash", "回收站"), "danger");
  const key = e.type + Recall.day(e.date);
  if (artKey !== key) {
    art = engraving(e);
    artKey = key;
  }
  const hit = Recall.passage(e.body, results.q.terms, 260);
  panel.innerHTML = `<article class="leaf ${e.type}">
   <div class="row leafhead"><span class="eyebrow grow">${t("Reading desk", "阅读台")}</span><small>${labels[e.type]}</small>${small ? `<button class="bare" aria-label="Close" data-close>${icon("x")}</button>` : ""}</div>
   ${art}
   <div class="paper">
   <small>${fullLabel.format(e.date)}　·　${clockLabel.format(e.date)}</small>
   <h2>${highlight(e.name, results.q.terms)}</h2>
   ${e.origin ? `<div class="byline">${icon("link", 13)} ${esc(e.origin)}</div>` : ""}
   <div class="entryText scroll" tabindex="0" role="region" aria-label="Memory text" spellcheck="false"></div>
   <div class="row labels">${e.tags.map(tagButton).join("")}</div>
   ${versions > 1 ? `<button class="mini compareLaunch" data-act="versions">${icon("clock", 15)} ${t("Compare versions", "对比版本")} · ${versions} ${icon("right", 14)}</button>` : ""}
   <div class="row editbar">${actions}</div>
   ${links.length ? `<div class="linked"><div class="eyebrow">${t("Related memories", "相关记忆")}</div>${links.map(({ entry: n }) => `<button class="bare" data-select="${n.id}">${icon(types[n.type][0], 14)}<span class="grow clamp">${esc(n.name)}</span>${icon("right", 13)}</button>`).join("")}</div>` : ""}
   </div>
 </article>`;
  const content = panel.querySelector(".entryText");
  // Avoid building thousands of marks for a one-letter query in a large document.
  const start = e.body.length > 12000 ? Math.max(0, hit.start - 3000) : 0,
    end =
      e.body.length > 12000
        ? Math.min(e.body.length, hit.end + 3000)
        : e.body.length;
  content.append(document.createTextNode(e.body.slice(0, start)));
  const fragment = document.createElement("span");
  fragment.innerHTML = highlight(e.body.slice(start, end), results.q.terms);
  content.append(fragment, document.createTextNode(e.body.slice(end)));
  if (small && !$("mobile").open) $("mobile").showModal();
  if (small) $("mobile").scrollTop = 0;
  const mark = fragment.querySelector("mark");
  if (mark)
    content.scrollTop = Math.max(
      0,
      mark.getBoundingClientRect().top -
        content.getBoundingClientRect().top -
        55,
    );
}
function render() {
  clearTimeout(timeout);
  if (journal.state === "locked") return;
  results = Recall.search(docs, $("q").value, {
    group,
    tag,
    day,
    sort: $("sort").value,
  });
  if (!results.matches.some((m) => m.entry.id === selected))
    selected = results.matches[0]?.entry.id || "";
  $("filters").innerHTML = [tag ? "#" + tag : "", day]
    .filter(Boolean)
    .map(
      (v) =>
        `<button class="mini" data-unset="${v.startsWith("#") ? "tag" : "day"}">${esc(v)} ×</button>`,
    )
    .join("");
  collections();
  prompts();
  answer();
  renderItems();
  reading();
}
$("q").oninput = () => {
  clearTimeout(timeout);
  asking = false;
  selected = "";
  count = 25;
  if (docs.length > 500 || journal.record?.payload.length > 1e6)
    timeout = setTimeout(render, 145);
  else render();
};
$("sort").onchange = () => {
  selected = "";
  count = 25;
  render();
};
$("ask").onsubmit = (e) => {
  e.preventDefault();
  asking = true;
  selected = "";
  render();
};
$("more").onclick = () => {
  count += 25;
  renderItems();
};
$("prevMonth").onclick = () => {
  month = new Date(month.getFullYear(), month.getMonth() - 1, 1);
  renderCalendar();
};
$("nextMonth").onclick = () => {
  month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  renderCalendar();
};
$("anyDay").onclick = () => {
  day = "";
  month = new Date();
  render();
};
$("calendar").onclick = (e) => {
  const key = e.target.closest("[data-day]")?.dataset.day;
  if (!key) return;
  day = day === key ? "" : key;
  selected = "";
  count = 25;
  render();
};
function arrange() {
  $("months").open = !mobile.matches;
  if (results) reading();
}
mobile.addEventListener("change", arrange);
arrange();
$("main").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.group) selectGroup(d.group);
  if (d.tag) chooseTag(d.tag);
  if (d.unset) {
    if (d.unset === "tag") tag = "";
    else day = "";
    render();
  }
  if (d.select) openItem(d.select);
  if (d.query) {
    $("q").value = d.query;
    asking = true;
    count = 25;
    selected = "";
    render();
  }
  if (d.help !== undefined) $("help").click();
  if (d.empty === "clear") {
    clearFilter();
    render();
  }
  if (d.empty === "new") $("add").click();
  if (d.act) memoryAction(d.act);
});
guide(
  [
    t("Start with a question", "从问题开始"),
    t(
      "Enter a few words and choose Recall. Read the matching passages and open their sources. The text is quoted directly from your archive.",
      "输入关键词或问题，点击「找原文」。摘录来自日记原文，点击即可打开出处。",
    ),
  ],
  [
    t("Narrow the search", "缩小搜索范围"),
    t(
      'Use "exact phrase", -exclude, #tag, is:pinned, type:file, type:note, type:clip, after:2025-01-01 (inclusive) and before:2026-01-01 (exclusive).',
      '支持 "精确短语"、-排除词、#标签、is:pinned、type:file、type:note、type:clip、after:2025-01-01（含）和 before:2026-01-01（不含）。',
    ),
  ],
  [
    t("Compare two moments", "对比两个时刻"),
    t(
      "Choose Compare above the results, or Compare versions on an entry. The slider moves by date. To preserve a note before editing, check Keep the previous version before saving.",
      "在搜索结果上方点击「对比」，或在阅读台中选择「对比版本」。滑块按日期移动。编辑笔记时勾选保留旧版本，可分别保存修改前后的记忆。",
    ),
  ],
  [
    t("Keep a backup", "保留备份"),
    t(
      "Create a separate encrypted journal. Download a backup under Vault. This browser stores one journal per origin. A forgotten passphrase cannot be recovered.",
      "新建一份独立加密的日记。在档案设置中下载备份。每个浏览器站点保存一份日记，口令遗失无法找回。",
    ),
  ],
  [
    t("Keyboard", "快捷键"),
    t(
      "/ searches, N writes a note, Alt + L locks and Ctrl / ⌘ + Enter saves a note. Idle lock discards unsaved drafts.",
      "/ 搜索，N 创建笔记，Alt + L 上锁，Ctrl / ⌘ + Enter 保存笔记。闲置锁定会清空未保存草稿。",
    ),
  ],
);
