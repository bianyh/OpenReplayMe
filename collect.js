// Only user-selected text files. Directory watches do not recurse or keep handles.
const Collect = (() => {
  const V = typeof module !== "undefined" ? require("./vault.js") : Vault;
  function tags(text) {
    return [
      ...new Set(
        String(text || "")
          .normalize("NFKC")
          .toLowerCase()
          .split(/[\s,#，]+/)
          .map((t) => t.slice(0, 50))
          .filter(Boolean),
      ),
    ].slice(0, 24);
  }
  function make({
    name,
    body,
    type = "note",
    date = Date.now(),
    origin = "",
    labels = "",
    pin = false,
  }) {
    return {
      id: V.id(),
      name: name.trim(),
      body,
      type,
      date,
      origin: origin.trim(),
      tags: tags(labels),
      pin,
      updated: Date.now(),
      deleted: 0,
    };
  }
  const textExt = /\.(md|mdx|txt|csv|log|srt|vtt)$/i;
  const safeExt = /\.(md|txt)$/i;
  const sensitive =
    /(?:^|[._ -])(?:passwords?|secrets?|private|tokens?|credentials?|keys?|env)(?:[._ -]|$)/i;
  function eligible(name, watch = false) {
    return (
      !!name &&
      name.length <= 480 &&
      !(name.startsWith(".") || name.startsWith("~") || name.includes("/")) &&
      (watch ? safeExt.test(name) && !sensitive.test(name) : textExt.test(name))
    );
  }
  function clean(text) {
    return text
      .replace(
        /(?<![A-Z0-9._%+-])[A-Z0-9._%+-]{1,254}@[\w.-]+\.[A-Za-z]{2,}/gi,
        "[email]",
      )
      .replace(
        /(\b(?:password|passwd|api[-_]?key|secret|access[-_]?token|authorization)\b\s*[:=]\s*)[^\n]+/gi,
        "$1[hidden]",
      )
      .replace(/\bBearer\s+\S+/gi, "Bearer [hidden]")
      .replace(
        /-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?-----END [^-]*PRIVATE KEY-----/g,
        "[private block hidden]",
      );
  }
  async function folder(handle) {
    const files = [];
    let skipped = 0;
    for await (const item of handle.values()) {
      if (item.kind !== "file" || !eligible(item.name, true)) {
        skipped++;
        continue;
      }
      if (files.length >= 100) throw new V.Problem("folder");
      const file = await item.getFile();
      files.push(file);
    }
    return { files, skipped };
  }
  async function read(
    files,
    {
      watch = false,
      scope = "",
      mask = false,
      labels = "",
      skip = () => false,
    } = {},
  ) {
    if (files.length > 100) throw new V.Problem("folder");
    let skipped = 0,
      bytes = 0;
    const selected = [];
    for (const f of files) {
      if (!eligible(f.name, watch) || f.size > 1e6 || !f.size) {
        skipped++;
        continue;
      }
      if (skip(f)) continue;
      bytes += f.size;
      if (bytes > 5e6) throw new V.Problem("batch");
      selected.push(f);
    }
    const items = [];
    for (const file of selected) {
      let body;
      try {
        body = new TextDecoder("utf-8", { fatal: true }).decode(
          await file.arrayBuffer(),
        );
      } catch {
        skipped++;
        continue;
      }
      if (body.includes("\0") || !body.trim()) {
        skipped++;
        continue;
      }
      items.push(
        make({
          name: file.name,
          type: "file",
          body: mask ? clean(body) : body,
          origin: scope,
          date: file.lastModified || Date.now(),
          labels,
        }),
      );
    }
    return { items, skipped };
  }
  function legacy(raw) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new V.Problem("format");
    }
    if (!Array.isArray(data) || data.length > V.maxEntries)
      throw new V.Problem("format");
    return V.entries(
      data.map((e) => {
        if (
          !e ||
          typeof e.name !== "string" ||
          typeof e.body !== "string" ||
          !Number.isFinite(e.date)
        )
          throw new V.Problem("format");
        return make({
          name: e.name || "Untitled",
          body: e.body,
          type: e.type === "File" ? "file" : "note",
          date: e.date,
          labels: "legacy",
        });
      }),
    );
  }
  function dedupe(old, items) {
    const known = new Map();
    function remember(e) {
      const key = JSON.stringify([e.type, e.name, e.origin, e.date]);
      let bodies = known.get(key);
      if (!bodies) {
        bodies = new Set();
        known.set(key, bodies);
      }
      if (bodies.has(e.body)) return false;
      bodies.add(e.body);
      return true;
    }
    old.forEach(remember);
    return items.filter(remember);
  }
  const stamp = (file) =>
    JSON.stringify([file.name, file.lastModified, file.size]);
  return { tags, make, eligible, clean, read, legacy, dedupe, folder, stamp };
})();
if (typeof module !== "undefined") module.exports = Collect;
