// Read-only comparison. Keep the selected list stable during a folder update.
// Locking clears both the rendered text and all temporary references.
let familyIndex = new Map();
const comparison = (() => {
  let records = [],
    diff = null,
    hunk = 0,
    page = 0;
  const left = $("beforeVersion"),
    right = $("afterVersion"),
    dialog = $("compareDesk");
  const pageSize = 80;
  function clear() {
    records = [];
    diff = null;
    page = hunk = 0;
    for (const id of [
      "beforeTitle",
      "afterTitle",
      "beforeVersion",
      "afterVersion",
      "diffStats",
      "compareMode",
      "diffRows",
      "compareSource",
      "diffNote",
      "versionLabel",
      "hunkCount",
      "rowCount",
    ])
      $(id).replaceChildren();
    $("versionSlider").removeAttribute("aria-valuetext");
    $("versionSlider").removeAttribute("max");
    $("versionSlider").value = 1;
  }
  dialog.onclose = () => {
    if (!dialog.open) clear();
  };
  function makeRow(row, pieces) {
    const mark = row.kind === "del" ? "−" : row.kind === "ins" ? "+" : " ";
    const body = pieces
      ? esc(pieces[0]) +
        (pieces[1] ? "<b>" + esc(pieces[1]) + "</b>" : "") +
        esc(pieces[2])
      : esc(row.text);
    return `<div class="change ${row.kind}"><span>${row.left || ""}</span><span>${row.right || ""}</span><span>${mark}</span><code>${body || " "}</code></div>`;
  }
  function showRows() {
    const total = diff.hunks?.length || 0;
    $("hunkCount").textContent = total
      ? t("Change ", "变更 ") + (hunk + 1) + " / " + total
      : "";
    $("olderHunk").disabled = !total || !hunk;
    $("newerHunk").disabled = !total || hunk === total - 1;
    const block = diff.hunks?.[hunk];
    $("moreRows").hidden = !block || block.end - block.start <= pageSize;
    const view = $("diffRows");
    view.scrollTop = 0;
    if (!block) {
      view.textContent = diff.tooLong
        ? t(
            "One text exceeds 25,000 lines. Open the originals separately.",
            "其中一份正文超过 25,000 行，请分别打开原文。",
          )
        : t("No text changes.", "两份正文相同。");
      return;
    }
    const start = block.start + page * pageSize,
      end = Math.min(block.end, start + pageSize);
    $("backRows").disabled = !page;
    $("nextRows").disabled = end === block.end;
    $("rowCount").textContent =
      `${start - block.start + 1}–${end - block.start} / ${block.end - block.start}`;
    const rows = diff.rows;
    let markup = "";
    for (let i = start; i < end; i++) {
      const row = rows[i];
      let index = row.kind === "del" ? i : i - 1;
      const paired =
        row.kind !== "same" &&
        rows[index]?.kind === "del" &&
        rows[index + 1]?.kind === "ins" &&
        rows[index - 1]?.kind !== "del" &&
        rows[index + 2]?.kind !== "ins";
      const pieces = paired
        ? Changes.middle(rows[index].text, rows[index + 1].text)?.[i - index]
        : null;
      markup += makeRow(row, pieces);
    }
    view.innerHTML = markup;
  }
  function update() {
    if (!records.length) return;
    const l = left.selectedIndex,
      r = right.selectedIndex,
      a = records[l],
      b = records[r];
    if (!a || !b) return;
    for (const [node, entry] of [
      [$("beforeTitle"), a],
      [$("afterTitle"), b],
    ])
      node.textContent = [entry.name, entry.origin].filter(Boolean).join(" · ");
    $("olderPair").disabled = r <= 1;
    $("newerPair").disabled = r >= records.length - 1;
    $("versionSlider").value = Math.max(1, r);
    $("versionLabel").textContent = `${l + 1} → ${r + 1} / ${records.length}`;
    $("versionSlider").setAttribute(
      "aria-valuetext",
      $("versionLabel").textContent,
    );
    hunk = page = 0;
    diff = Changes.compare(a.body, b.body);
    $("diffStats").textContent = diff.tooLong
      ? t("Large text", "大文件")
      : `+${fmt(diff.added)}   −${fmt(diff.removed)}`;
    $("diffNote").textContent = diff.coarse
      ? t(
          "Large changes shown as block replacements. Counts reflect this alignment.",
          "大段变动按整段替换展示，计数也按此计算。",
        )
      : t(
          "Body text only. Two context lines on each side. Line endings normalized.",
          "仅比较正文。两侧各显示两行上下文，已统一换行格式。",
        );
    showRows();
  }
  function pair(i) {
    if (i < 1 || i >= records.length) return;
    left.selectedIndex = i - 1;
    right.selectedIndex = i;
    update();
  }
  function open(list, focus, versions) {
    if (list?.length < 2 || !list || journal.state === "locked") return;
    records = list.slice();
    $("compareMode").textContent =
      (versions
        ? t("Saved versions", "留存版本")
        : t("Search results", "搜索结果")) +
      " · " +
      fmt(records.length);
    $("compareSource").textContent =
      versions && records.some((e) => e.type === "file")
        ? t(
            "Files are grouped by displayed folder and name. Verify that the snapshots belong together.",
            "按所显示的文件夹名和文件名归组，请确认是同一文件。",
          )
        : versions
          ? t(
              "Includes separately saved versions. Deleted entries are excluded.",
              "包含单独留存的版本，不含回收站。",
            )
          : t(
              "Choose any two results. The slider moves through adjacent entries in date order.",
              "可任选两条结果，滑块按日期比较相邻记录。",
            );
    const menu = records
      .map(
        (e, i) =>
          `<option value="${i}">${i + 1} · ${fullLabel.format(e.date)} ${clockLabel.format(e.date)} · ${esc(e.name.slice(0, 90))}</option>`,
      )
      .join("");
    left.innerHTML = right.innerHTML = menu;
    $("versionWalk").hidden = records.length === 2;
    $("versionSlider").max = records.length - 1;
    $("duplicateBefore").hidden = !journal.active;
    pair(
      Math.max(
        1,
        records.findIndex((e) => e.id === focus),
      ),
    );
    if (!dialog.open) dialog.showModal();
  }
  $("olderHunk").onclick = () => {
    hunk--;
    page = 0;
    showRows();
  };
  $("newerHunk").onclick = () => {
    hunk++;
    page = 0;
    showRows();
  };
  $("backRows").onclick = () => {
    page--;
    showRows();
  };
  $("nextRows").onclick = () => {
    page++;
    showRows();
  };
  $("swapVersions").onclick = () => {
    const index = right.selectedIndex;
    right.selectedIndex = left.selectedIndex;
    left.selectedIndex = index;
    update();
  };
  $("versionSlider").oninput = (e) => pair(+e.target.value);
  $("olderPair").onclick = () => pair(right.selectedIndex - 1);
  $("newerPair").onclick = () => pair(right.selectedIndex + 1);
  left.onchange = right.onchange = update;
  function pick(select) {
    const item = records[select.selectedIndex];
    if (!item || journal.state === "locked") return;
    dialog.close();
    if ($("mobile").open) $("mobile").close();
    return item;
  }
  function follow(select) {
    const item = pick(select);
    if (!item) return;
    if (!results.matches.some((m) => m.entry.id === item.id)) {
      clearFilter();
      render();
    }
    openItem(item.id);
  }
  $("goLeft").onclick = () => follow(left);
  $("goRight").onclick = () => follow(right);
  $("duplicateBefore").onclick = () => {
    if (!journal.active) return;
    const item = pick(left);
    if (item)
      editor(null, {
        name: (t("Copy of ", "副本 · ") + item.name).slice(0, 500),
        body: item.body,
      });
  };
  $("compare").onclick = () =>
    open(
      Changes.ordered(
        results.matches.map((m) => m.entry).filter((e) => !e.deleted),
      ),
      selected,
      false,
    );
  return { open, clear };
})();
