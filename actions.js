const legacyKey = "openreplayme-v1";
let busy = false,
  dialogMode = "",
  backupFile = null,
  intent = "",
  editing = "",
  editStamp = "",
  lastActive = Date.now(),
  idleMinutes = 5;
let draftType = null,
  pending = null,
  watcher = null,
  watchBusy = false;
function message(error) {
  const reasons = {
    conflict: t(
      "This journal changed in another tab. Keep any draft, lock and reopen.",
      "另一个标签页已修改日记。请保留草稿，上锁后重新解锁。",
    ),
    unlock: t(
      "Passphrase does not match or the backup is damaged.",
      "口令不匹配或备份损坏。",
    ),
    format: t(
      "This file is not a readable OpenReplayMe backup.",
      "这不是可读取的 OpenReplayMe 备份。",
    ),
    storage: t(
      "Storage is unavailable or full. Use localhost and check browser storage.",
      "存储不可用或已满。请使用本机服务并检查浏览器存储。",
    ),
    crypto: t(
      "Open over HTTPS or localhost to enable encryption.",
      "请使用 HTTPS 或 localhost 以启用加密。",
    ),
    pass: t(
      "Use a passphrase with at least 12 characters.",
      "请使用至少 12 个字符的口令。",
    ),
    mismatch: t(
      "The new passphrases do not match.",
      "两次输入的新口令不一致。",
    ),
    full: t(
      "The journal limit is 3,000 entries or 16 MB including trash.",
      "日记容量上限为 3,000 条或 16 MB，包含回收站。",
    ),
    folder: t(
      "Choose at most 100 files or a smaller notes folder.",
      "请选择最多 100 个文件或更小的笔记目录。",
    ),
    batch: t(
      "Choose a smaller import. Up to 5 MB of text at one time.",
      "请减少导入文件，每次最多 5 MB 文本。",
    ),
    blank: t("Enter a title and some text.", "请填写标题与正文。"),
    empty: t(
      "No new supported entries. Check the file types, size, encoding and duplicates.",
      "没有可新增的内容。请检查格式、文件大小、编码与重复项。",
    ),
    confirm: t("Type ERASE to proceed.", "请输入 ERASE 后再继续。"),
  };
  return (
    reasons[error?.code] ||
    t(
      "The operation failed. Check storage, file permissions and available space.",
      "操作失败，请检查存储、文件授权和可用空间。",
    )
  );
}
function fault(err) {
  if (err?.code === "expired" || err?.name === "AbortError") return;
  const text = message(err),
    where = document.querySelector("dialog[open] .error");
  if (where) where.textContent = text;
  else if (journal.state === "locked") $("lockError").textContent = text;
  else toast(text);
}
async function attempt(task) {
  if (busy) {
    toast(t("Another operation is finishing.", "上一个操作正在完成。"));
    return;
  }
  busy = true;
  document.body.classList.add("busy");
  for (const e of document.querySelectorAll(".error")) e.textContent = "";
  try {
    await task();
  } catch (error) {
    fault(error);
  } finally {
    busy = false;
    document.body.classList.remove("busy");
  }
}
function oldText() {
  try {
    return localStorage.getItem(legacyKey);
  } catch {
    return null;
  }
}
function hasLegacy() {
  const s = oldText();
  return !!s && s !== "[]";
}
function openDialog(id) {
  const dialog = $(id);
  const problem = dialog.querySelector(".error");
  if (problem) problem.textContent = "";
  if (!dialog.open) dialog.showModal();
}
function clearDraft() {
  $("note").reset();
  editing = "";
  editStamp = "";
  draftType = null;
}
function clearView() {
  clearTimeout(timeout);
  clearTimeout(toastTimer);
  stopWatch();
  Scan.clear();
  familyIndex.clear();
  comparison.clear();
  docs = [];
  results = null;
  artKey = "";
  art = "";
  clearFilter();
  clearDraft();
  intent = "";
  backupFile = null;
  pending = null;
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  for (const f of document.forms) f.reset();
  for (const el of document.querySelectorAll("input,textarea"))
    if (el.type !== "checkbox") el.value = "";
  for (const id of [
    "page",
    "mobilePage",
    "items",
    "groups",
    "answers",
    "total",
    "tags",
    "calendar",
    "filters",
    "watchStatus",
    "pending",
    "summary",
    "status",
    "toast",
    "usage",
    "month",
    "lockError",
    "accountError",
  ])
    $(id).replaceChildren();
  $("toast").hidden = true;
  $("watchbar").hidden = true;
}
journal.listener = (event) => {
  renderMode();
  if (event === "sync") {
    if (!journal.record && !journal.active && journal.state === "locked")
      journal.example();
    if (journal.dirty) stopWatch();
    return;
  }
  if (event === "lock") {
    clearView();
    renderMode();
    return;
  }
  if (event === "view") {
    lastActive = Date.now();
    clearFilter();
  }
  prepare();
};
function requireJournal(next = "") {
  if (journal.active) return true;
  if ($("mobile").open) $("mobile").close();
  if (!journal.db) {
    fault(journal.startError || new Vault.Problem("storage"));
    return false;
  }
  if (journal.record) {
    journal.lock();
    intent = next;
    $("unlockInput").focus();
  } else {
    intent = next;
    account("create");
  }
  return false;
}
function proceed() {
  const next = intent;
  intent = "";
  if (next === "new") editor();
  if (next === "import") sources();
}
function account(mode) {
  dialogMode = mode;
  const restore = mode === "restore",
    create = mode === "create",
    settings = mode === "settings";
  $("accountForm").reset();
  $("accountTitle").textContent = restore
    ? t("Open a backup", "打开备份")
    : create
      ? t("Create a private journal", "创建私人日记")
      : settings
        ? t("Your vault", "档案设置")
        : t("Change passphrase", "修改口令");
  $("accountForm").hidden = settings;
  $("settings").hidden = !settings;
  $("restore").hidden = !(settings || create);
  $("restoreLabel").textContent = settings
    ? t("Merge an encrypted backup", "合并加密备份")
    : t("Restore an encrypted backup", "恢复加密备份");
  $("legacy").hidden = !hasLegacy();
  $("oldPresent").hidden = !(create && hasLegacy());
  $("currentLabel").hidden = mode !== "rotate";
  $("current").required = mode === "rotate";
  $("repeatLabel").hidden = restore;
  $("repeat").required = !restore;
  $("passLabel").textContent = restore
    ? t("Backup passphrase", "备份口令")
    : t("New passphrase · 12+ characters", "新口令 · 至少 12 个字符");
  $("pass").autocomplete = restore ? "off" : "new-password";
  $("instructions").textContent = restore
    ? journal.active
      ? t(
          "Keep your current entries and add distinct versions from the backup.",
          "保留现有记忆，并添加备份中不同的版本。",
        )
      : t(
          "The restored journal will use the backup passphrase.",
          "恢复的日记将沿用备份的口令。",
        )
    : create
      ? t(
          "Start a blank journal on this device. Examples stay separate. Use a long, unique passphrase and keep it safe.",
          "在本机创建一份空日记。示例独立保存。请选择并妥善保管足够长且独有的口令。",
        )
      : t(
          "Download a fresh backup after changing the passphrase. Earlier backups keep their original passphrase.",
          "修改后请下载新备份。此前的备份仍使用原口令。",
        );
  $("confirmAccount").textContent = restore
    ? t("Restore backup", "恢复备份")
    : create
      ? t("Create journal", "创建日记")
      : t("Save new passphrase", "保存新口令");
  if (settings) {
    const bytes = Math.floor(journal.record.payload.length * 0.75);
    $("usage").textContent =
      `${journal.list.length} / 3,000 ${t("memories, including trash", "条记忆，含回收站")} · ${(bytes / 1e6).toFixed(2)} / 16 MB`;
  }
  openDialog("account");
  if (!settings) (mode === "rotate" ? $("current") : $("pass")).focus();
}
$("vault").onclick = () => {
  if (requireJournal()) account("settings");
};
$("account").onclose = () => {
  if ($("account").open) return;
  backupFile = null;
  $("accountForm").reset();
  $("archive").value = "";
  intent = "";
};
$("accountForm").onsubmit = (e) => {
  e.preventDefault();
  attempt(async () => {
    const pass = $("pass").value,
      mode = dialogMode;
    let note = "";
    if (mode === "restore") {
      const added = await journal.restore(backupFile, pass);
      note = t(
        "Imported " + added + " memories.",
        "已导入 " + added + " 条记忆。",
      );
    } else {
      if (pass.trim().length < 12) throw new Vault.Problem("pass");
      if (pass !== $("repeat").value) throw new Vault.Problem("mismatch");
      if (mode === "create") await journal.create(pass);
      else await journal.rotate($("current").value, pass);
      note =
        mode === "rotate"
          ? t(
              "Passphrase changed. Save a fresh backup.",
              "口令已更新，请下载新备份。",
            )
          : t("Your journal is ready.", "日记已就绪。");
    }
    $("accountForm").reset();
    $("account").close();
    toast(note);
    proceed();
  });
};
$("unlockForm").onsubmit = (e) => {
  e.preventDefault();
  attempt(async () => {
    const pass = $("unlockInput").value;
    $("unlockInput").value = "";
    await journal.unlock(pass);
    proceed();
  });
};
$("explore").onclick = () => {
  if (!busy) {
    clearView();
    journal.example();
  }
};
$("rotate").onclick = () => account("rotate");
$("idle").onchange = () => {
  idleMinutes = +$("idle").value;
};
$("lock").onclick = () => journal.lock();
$("restore").onclick = () => $("archive").click();
$("archive").onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  attempt(async () => {
    if (file.size > Vault.maxFileBytes) throw new Vault.Problem("format");
    const epoch = journal.epoch,
      raw = await file.text();
    journal.verify(epoch);
    backupFile = Vault.parse(raw);
    account("restore");
  });
};
async function backup() {
  const saved = await journal.db.read();
  if (!saved) throw new Vault.Problem("conflict");
  save(
    new Blob([JSON.stringify(saved)], { type: "application/octet-stream" }),
    "journal-" + Recall.day(Date.now()) + ".orm",
  );
}
$("backup").onclick = $("encryptedCopy").onclick = () => attempt(backup);
$("migrate").onclick = () =>
  attempt(async () => {
    const fresh = Collect.dedupe(journal.list, Collect.legacy(oldText()));
    if (!fresh.length) throw new Vault.Problem("empty");
    await journal.save([...journal.list, ...fresh]);
    $("account").close();
    clearFilter();
    render();
    toast(
      t(
        "Copied " + fresh.length + " entries. The older copy remains.",
        "已复制 " + fresh.length + " 条记忆。旧版副本仍然保留。",
      ),
    );
  });
let eraseMode = "",
  eraseID = "";
function erase(mode) {
  if ($("account").open) $("account").close();
  eraseMode = mode;
  eraseID = selected;
  $("eraseInput").value = "";
  $("eraseText").textContent =
    (mode === "legacy"
      ? t(
          "Permanently remove the older plaintext copy from this origin.",
          "永久删除本站点的旧版明文副本。",
        )
      : mode === "memory"
        ? t(
            "Permanently remove this memory from the journal.",
            "永久删除日记中的这条记忆。",
          )
        : t(
            "Erase the entire encrypted journal on this origin, including trash. Keep a backup before continuing.",
            "清空该站点的整本加密日记，包括回收站。请先保留备份。",
          )) + t(" Type ERASE to confirm.", " 输入 ERASE 以确认。");
  openDialog("eraseDialog");
}
$("erase").onclick = $("resetLocked").onclick = () => erase("vault");
$("removeLegacy").onclick = () => erase("legacy");
$("eraseForm").onsubmit = (e) => {
  e.preventDefault();
  attempt(async () => {
    if ($("eraseInput").value !== "ERASE") throw new Vault.Problem("confirm");
    if (eraseMode === "vault") {
      if (!journal.record) throw new Vault.Problem("conflict");
      await journal.erase();
    } else if (eraseMode === "memory") {
      await journal.save(
        journal.list.filter((e) => e.id !== eraseID || !e.deleted),
      );
    } else if (eraseMode === "legacy") {
      if (!journal.active) throw new Vault.Problem("expired");
      localStorage.removeItem(legacyKey);
    }
    $("eraseDialog").close();
    toast(t("Removed from this browser.", "已从本浏览器移除。"));
  });
};
function editor(e = null, draft = null) {
  draftType = draft?.type || null;
  $("note").reset();
  editing = e?.id || "";
  $("saveCopyRow").hidden = !e;
  $("saveCopy").checked = false;
  $("editorTitle").textContent = e
    ? t("Edit memory", "编辑记忆")
    : t("New memory", "新建记忆");
  $("name").value = e?.name || draft?.name || "";
  $("body").value = e?.body || draft?.body || "";
  $("origin").value = e?.origin || "";
  $("labels").value = e?.tags.join(" ") || "";
  $("star").checked = !!e?.pin;
  editStamp = draftStamp();
  openDialog("editor");
  $("name").focus();
}
function draftStamp() {
  return JSON.stringify(
    ["name", "body", "origin", "labels"]
      .map((id) => $(id).value)
      .concat($("star").checked, $("saveCopy").checked),
  );
}
function cancel() {
  if (
    editStamp === draftStamp() ||
    confirm(t("Discard your unsaved changes?", "放弃未保存的更改？"))
  ) {
    $("editor").close();
    clearDraft();
  }
}
$("add").onclick = () => {
  if (requireJournal("new")) editor();
};
$("cancelNote").onclick = cancel;
$("editor").oncancel = (e) => {
  e.preventDefault();
  cancel();
};
$("note").onsubmit = (e) => {
  e.preventDefault();
  attempt(async () => {
    const old = journal.list.find((m) => m.id === editing);
    const name = $("name").value.trim(),
      body = $("body").value,
      origin = $("origin").value.trim();
    if (!name || !body.trim()) throw new Vault.Problem("blank");
    const type =
      draftType ||
      (old && ["file", "screen"].includes(old.type)
        ? old.type
        : origin
          ? "clip"
          : "note");
    const entry = Collect.make({
      name,
      body,
      origin,
      type,
      labels: $("labels").value,
      pin: $("star").checked,
    });
    const keep = old && $("saveCopy").checked;
    if (old && !keep) {
      entry.date = old.date;
      entry.id = old.id;
      if (old.lineage) entry.lineage = old.lineage;
    }
    if (keep) entry.lineage = old.lineage || old.id;
    await journal.save(
      old && !keep
        ? journal.list.map((m) => (m.id === old.id ? entry : m))
        : [entry, ...journal.list],
    );
    clearFilter();
    selected = entry.id;
    render();
    $("editor").close();
    clearDraft();
    toast(t("Saved to the encrypted journal.", "已保存到加密日记。"));
  });
};
function memoryAction(action) {
  const e = current();
  if (!e) return;
  if (action === "versions")
    return comparison.open(familyIndex.get(e.id), e.id, true);
  if (action === "copy") {
    copyText(e.body);
    return;
  }
  if (!requireJournal()) return;
  if ($("mobile").open) $("mobile").close();
  if (action === "edit") {
    editor(e);
    return;
  }
  if (action === "destroy") {
    erase("memory");
    return;
  }
  const next = { ...e, updated: Date.now() };
  if (action === "pin") next.pin = !e.pin;
  if (action === "trash") next.deleted = Date.now();
  if (action === "restore") next.deleted = 0;
  attempt(async () => {
    await journal.save(
      journal.list.map((item) => (item.id === e.id ? next : item)),
    );
    if (action === "trash")
      toast(
        t("Moved to Trash. Restore it there.", "已移至回收站，可以随时还原。"),
      );
    if (action === "restore") toast(t("Restored.", "已还原。"));
  });
}

function sources() {
  pending = null;
  $("pick").hidden = false;
  $("preview").hidden = true;
  $("mask").checked = true;
  $("importTags").value = "";
  $("pending").replaceChildren();
  $("chooseFolder").disabled = !window.showDirectoryPicker || !!watcher;
  if (!window.showDirectoryPicker)
    $("watchHelp").textContent = t(
      "Folder watching needs a desktop browser with the File System Access API, such as Chrome or Edge. You can still select files.",
      "目录跟踪需要支持文件系统访问的桌面浏览器，如 Chrome 或 Edge。仍可手动选择文件。",
    );
  if (watcher)
    $("watchHelp").textContent = t(
      "Stop the current watch before selecting a different folder.",
      "请先停止当前跟踪，再选择其他目录。",
    );
  else if (window.showDirectoryPicker) $("watchHelp").textContent = watchGuide;
  openDialog("sources");
}
const watchGuide = $("watchHelp").textContent;
$("import").onclick = () => {
  if (requireJournal("import")) sources();
};
$("chooseFiles").onclick = () => $("files").click();
$("sources").onclose = () => {
  if ($("sources").open) return;
  pending = null;
  $("pending").replaceChildren();
  $("summary").textContent = "";
  $("importTags").value = "";
};
$("files").onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  if (files.length) attempt(() => review(files));
};
$("chooseFolder").onclick = () =>
  attempt(async () => {
    const epoch = journal.epoch;
    const handle = await showDirectoryPicker({ mode: "read" });
    journal.verify(epoch);
    const { files, skipped } = await Collect.folder(handle);
    journal.verify(epoch);
    await review(files, handle, skipped);
  });
async function review(files, handle = null, ignored = 0) {
  const options = {
    scope: handle?.name || "",
    watch: !!handle,
    labels: $("importTags").value,
    mask: $("mask").checked,
  };
  const epoch = journal.epoch;
  const { items, skipped } = await Collect.read(files, options);
  journal.verify(epoch);
  if (!$("sources").open) return;
  const fresh = Collect.dedupe(journal.list, items);
  if (!fresh.length && !handle) throw new Vault.Problem("empty");
  pending = {
    items: fresh,
    handle,
    options,
    known: new Set(files.map(Collect.stamp)),
    epoch,
  };
  $("pick").hidden = true;
  $("preview").hidden = false;
  $("summary").textContent =
    (handle
      ? t(
          "Watch “" +
            handle.name +
            "” for current and future .md and .txt snapshots. ",
          "将跟踪「" + handle.name + "」目录当前和后续的 MD、TXT 快照。 ",
        )
      : "") +
    t(
      fresh.length +
        " new · " +
        (ignored + skipped + items.length - fresh.length) +
        " skipped. ",
      fresh.length +
        " 条新增 · " +
        (ignored + skipped + items.length - fresh.length) +
        " 项跳过。",
    ) +
    (options.mask
      ? t(
          "Masking is best effort. Check the text before saving.",
          "隐藏处理可能有遗漏，请检查内容后再保存。",
        )
      : t("Saved as written.", "原文保存。"));
  $("pending").innerHTML = fresh
    .map(
      (m, i) =>
        `<div class="pending row">${handle ? "" : `<input type="checkbox" checked data-import="${i}" aria-label="${esc(m.name)}">`}<details class="grow"><summary>${esc(m.name)} · ${fmt(m.body.length)}</summary><pre>${esc(m.body)}</pre></details></div>`,
    )
    .join("");
  $("apply").textContent = handle
    ? t("Save & start watching", "保存并开始跟踪")
    : t("Save selected", "保存选中项");
}
$("returnPick").onclick = () => {
  pending = null;
  $("pick").hidden = false;
  $("preview").hidden = true;
  $("pending").replaceChildren();
};
$("apply").onclick = () =>
  attempt(async () => {
    const batch = pending;
    if (!batch) return;
    journal.verify(batch.epoch);
    const items = batch.handle
      ? batch.items
      : [...$("pending").querySelectorAll("input:checked")].map(
          (b) => batch.items[+b.dataset.import],
        );
    if (!items.length && !batch.handle) throw new Vault.Problem("empty");
    if (items.length) await journal.save([...items, ...journal.list]);
    journal.verify(batch.epoch);
    if (batch.handle) {
      watcher = {
        ...batch,
        items: [],
        added: items.length,
        paused: false,
        timer: setInterval(() => checkWatch(), 15000),
      };
      watchStatus();
    }
    $("sources").close();
    clearFilter();
    render();
    toast(
      t(
        "Added " + items.length + " memories.",
        "已新增 " + items.length + " 条记忆。",
      ),
    );
  });
function watchStatus() {
  $("watchbar").hidden = !watcher;
  if (!watcher) return;
  const { paused, handle, added } = watcher;
  $("watchStatus").textContent =
    (paused || document.hidden
      ? t("Paused", "已暂停")
      : t("Watching", "跟踪中")) +
    " · " +
    handle.name +
    " · " +
    t(added + " saved", added + " 条已保存");
  $("pause").textContent = paused ? t("Resume", "继续") : t("Pause", "暂停");
  $("sync").disabled = paused || watchBusy;
}
function stopWatch() {
  if (watcher) clearInterval(watcher.timer);
  watcher = null;
  $("watchbar").hidden = true;
  $("watchStatus").textContent = "";
}
async function checkWatch() {
  const current = watcher;
  const canRead = () =>
    current &&
    watcher === current &&
    journal.active &&
    !journal.dirty &&
    !current.paused &&
    !document.hidden &&
    !busy;
  if (!canRead() || watchBusy) return;
  watchBusy = true;
  watchStatus();
  try {
    const { files } = await Collect.folder(current.handle);
    if (!canRead()) return;
    const { items } = await Collect.read(files, {
      ...current.options,
      skip: (file) => current.known.has(Collect.stamp(file)),
    });
    if (!canRead()) return;
    const fresh = Collect.dedupe(journal.list, items);
    if (fresh.length) {
      busy = true;
      try {
        await journal.save([...fresh, ...journal.list]);
      } finally {
        busy = false;
      }
      current.added += fresh.length;
    }
    current.known = new Set(files.map(Collect.stamp));
  } catch (error) {
    if (watcher === current) {
      current.paused = true;
      fault(error);
    }
  } finally {
    watchBusy = false;
    watchStatus();
  }
}
$("pause").onclick = () => {
  if (watcher) {
    watcher.paused = !watcher.paused;
    watchStatus();
    if (!watcher.paused) checkWatch();
  }
};
$("stop").onclick = stopWatch;
$("sync").onclick = checkWatch;
fileDrop(t("Drop text files to review", "放下文本文件以预览"), (files) => {
  if (document.querySelector("dialog[open]") || !journal.active) {
    toast(
      t(
        "Open your journal and close any dialogs first.",
        "请先解锁日记并关闭对话框。",
      ),
    );
    return;
  }
  sources();
  attempt(() => review(files));
});
function checkIdle() {
  if (journal.active && Date.now() - lastActive >= idleMinutes * 60000) {
    journal.lock();
    return true;
  }
  return false;
}
for (const type of ["pointerdown", "keydown", "wheel", "input", "touchstart"]) {
  window.addEventListener(
    type,
    () => {
      if (!checkIdle()) lastActive = Date.now();
    },
    { capture: true, passive: true },
  );
}
window.addEventListener("pagehide", () => {
  if (journal.active) journal.lock();
});
window.addEventListener("focus", checkIdle);
document.addEventListener("visibilitychange", () => {
  checkIdle();
  watchStatus();
});
setInterval(checkIdle, 5000);
document.addEventListener("keydown", (e) => {
  if (e.altKey && e.key.toLowerCase() === "l" && journal.active) {
    e.preventDefault();
    journal.lock();
    return;
  }
  if ($("editor").open && e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    $("note").requestSubmit();
    return;
  }
  if (typing(e) || journal.state === "locked") return;
  if (e.key === "/") {
    e.preventDefault();
    $("q").focus();
  }
  if (e.key.toLowerCase() === "n") {
    e.preventDefault();
    $("add").click();
  }
  if (e.key === "Escape") {
    clearFilter();
    render();
  }
});
journal
  .start()
  .then(() => {
    if (params.get("tour") === "changes" && journal.state === "example") {
      const id = "example-1";
      openItem(id);
      comparison.open(familyIndex.get(id), id, true);
    }
  })
  .catch(fault);
