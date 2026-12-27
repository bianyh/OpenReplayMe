// Local retrieval. Every passage returned to the reader is an exact slice of one entry.
const Recall = (() => {
  const fold = (value) =>
    String(value || "")
      .normalize("NFKC")
      .toLowerCase();
  const stop = new Set(
    (
      "a an and as at be been by did do does for from had has have he her here how i in is it its me my of on or our should that the their they this to us was we were what when where which who why will with would you your can could tell find about remind please " +
      "我 你 我们 的 了 可以 吗 呢 在 是 什么 怎么 怎么样 为什么 如何 哪个 哪些 那个 时间 时候 什么时候 何时 哪里 有 没有 到 谁 帮 找 找到 记得 一下 这 个 那 说 请 问 为 与 和 过 要 会 还"
    ).split(" "),
  );
  const segment =
    typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter("zh", { granularity: "word" })
      : null;
  function words(raw) {
    const text = fold(raw);
    const parts =
      text.match(/[\p{Script=Han}]+|[\p{Letter}\p{Number}_+#]+/gu) || [];
    const out = [];
    for (const word of parts) {
      if (/[\p{Script=Han}]/u.test(word) && word.length > 1) {
        if (segment) {
          for (const part of segment.segment(word))
            if (part.isWordLike) out.push(part.segment);
        } else
          for (let i = 0; i < word.length - 1; i++)
            out.push(word.slice(i, i + 2));
      } else out.push(word);
    }
    return out;
  }
  function day(ts) {
    const d = new Date(ts);
    return [
      String(d.getFullYear()).padStart(4, "0"),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  }
  function query(raw = "") {
    const required = [],
      exclude = [],
      tags = [],
      tokens = [],
      types = [];
    let before = "",
      after = "",
      pin = false;
    for (const match of fold(raw).matchAll(/(-?)"([^"]+)"|(\S+)/gu)) {
      if (match[2]) {
        (match[1] ? exclude : required).push(match[2]);
        continue;
      }
      const part = match[3].replace(/[?？!！。]+$/u, "");
      if (part.startsWith("-") && part.length > 1) exclude.push(part.slice(1));
      else if (part.startsWith("#") && part.length > 1)
        tags.push(part.slice(1));
      else if (part.startsWith("tag:")) tags.push(part.slice(4));
      else if (/^after:\d{4}-\d\d-\d\d$/.test(part)) after = part.slice(6);
      else if (/^before:\d{4}-\d\d-\d\d$/.test(part)) before = part.slice(7);
      else if (/^type:(note|file|clip|screen)$/.test(part))
        types.push(part.slice(5));
      else if (part === "is:pinned") pin = true;
      else tokens.push(...words(part));
    }
    const kept = tokens.filter((s) => !stop.has(s)),
      k = kept.length ? kept : tokens;
    const terms = [...new Set([...required, ...k])].slice(0, 28);
    return { terms, required, exclude, tags, types, before, after, pin };
  }
  function make(items) {
    return items.map((entry) => {
      const body = fold(entry.body);
      const title = fold(entry.name),
        tags = entry.tags.map(fold),
        meta = title + "\n" + tags.join(" ") + "\n" + fold(entry.origin);
      return { entry, body, title, tags, meta, date: day(entry.date) };
    });
  }
  function count(s, term) {
    let k = 0,
      start = 0;
    while (k < 12) {
      const idx = s.indexOf(term, start);
      if (idx < 0) break;
      k++;
      start = idx + term.length;
    }
    return k;
  }
  function filter(doc, q, options) {
    const e = doc.entry,
      group = options.group || "all";
    if ((group === "trash") !== !!e.deleted) return false;
    if ((group === "pinned" || q.pin) && !e.pin) return false;
    if (!["all", "trash", "pinned"].includes(group) && e.type !== group)
      return false;
    if (q.types.length && !q.types.includes(e.type)) return false;
    if (options.day && options.day !== doc.date) return false;
    if (options.tag && !doc.tags.includes(fold(options.tag))) return false;
    if ((q.after && doc.date < q.after) || (q.before && doc.date >= q.before))
      return false;
    if (!q.tags.every((tag) => doc.tags.includes(tag))) return false;
    const has = (term) => doc.meta.includes(term) || doc.body.includes(term);
    return q.required.every(has) && !q.exclude.some(has);
  }
  function search(docs, raw, options = {}) {
    const q = query(raw),
      matches = [];
    const filtered = docs.filter((d) => filter(d, q, options));
    const df = q.terms.map(() => 0);
    let total = 0;
    for (const d of filtered) {
      total += d.body.length;
      let coverage = 0;
      const freq = q.terms.map((term, i) => {
        const tf = count(d.body, term);
        const boost = d.title.includes(term)
          ? 6
          : d.tags.includes(term)
            ? 4
            : d.meta.includes(term)
              ? 2
              : 0;
        if (tf || boost) {
          df[i]++;
          coverage++;
        }
        return [tf, boost];
      });
      if (coverage || !q.terms.length)
        matches.push({ entry: d.entry, freq, coverage, score: 0 });
    }
    const avg = Math.max(1, total / Math.max(1, filtered.length));
    const weights = df.map((n) =>
      Math.log(1 + (filtered.length - n + 0.5) / (n + 0.5)),
    );
    for (const m of matches) {
      const k = 1.25 * (0.4 + (0.6 * m.entry.body.length) / avg);
      let score = 0;
      for (const [i, [tf, boost]] of m.freq.entries())
        score += weights[i] * (boost + (tf * 2.25) / (tf + k));
      m.score =
        score * (0.25 + (0.75 * m.coverage) / Math.max(1, q.terms.length)) +
        m.coverage;
    }
    matches.sort(
      (a, b) =>
        (options.sort === "old"
          ? a.entry.date - b.entry.date
          : options.sort === "new"
            ? b.entry.date - a.entry.date
            : b.score - a.score) || b.entry.date - a.entry.date,
    );
    return { q, matches };
  }
  // Try bounded windows around hits, then extend to nearby sentence edges.
  function passage(body, terms, limit = 185) {
    if (!body) return { start: 0, end: 0, text: "", coverage: 0 };
    const text = fold(body),
      starts = new Set([0]);
    for (const term of terms) {
      let offset = 0;
      for (let i = 0; i < 5; i++) {
        const hit = text.indexOf(term, offset);
        if (hit === -1) break;
        const pos = Math.max(0, hit - Math.floor(limit * 0.32));
        const prior = body.slice(pos, hit).search(/[^。.!?！？\n]*$/u);
        starts.add(pos + prior);
        starts.add(Math.max(0, hit - Math.floor(limit * 0.25)));
        offset = hit + term.length;
      }
    }
    let best = { score: -1 };
    for (let start of starts) {
      if (start >= body.length) continue;
      let end = Math.min(body.length, start + limit);
      const last = body
        .slice(start, end)
        .match(/[\n。.!?！？](?=[^\n。.!?！？]*$)/u);
      if (end < body.length && last && last.index > limit * 0.58)
        end = start + last.index + 1;
      while (start < end && /\s/.test(body[start])) start++;
      const sample = body.slice(start, end),
        slice = fold(sample);
      const coverage = terms.filter((term) => slice.includes(term)).length;
      const begins =
        start === 0 ||
        /[。.!?！？\n]\s*$/u.test(body.slice(Math.max(0, start - 5), start));
      const score = coverage * 10 + (begins ? 1 : 0);
      if (score > best.score)
        best = { score, start, end, text: sample, coverage };
    }
    return best;
  }
  function answers(results) {
    if (!results.q.terms.length) return [];
    return results.matches
      .slice(0, 18)
      .map((m) => ({
        entry: m.entry,
        score: m.score,
        passage: passage(m.entry.body, results.q.terms, 246),
      }))
      .filter((r) => r.passage.coverage > 0)
      .sort(
        (a, b) => b.passage.coverage - a.passage.coverage || b.score - a.score,
      )
      .slice(0, 3);
  }
  function related(docs, entry) {
    const terms = [
      ...new Set(
        words(entry.name + " " + entry.body.slice(0, 380)).filter(
          (t) => t.length > 1 && !stop.has(t),
        ),
      ),
    ].slice(0, 16);
    const tags = entry.tags.map(fold);
    return docs
      .filter((d) => !d.entry.deleted && d.entry.id !== entry.id)
      .map((d) => {
        const shared = tags.filter((tag) => d.tags.includes(tag)).length;
        const strength = terms.reduce(
          (v, s) => v + (d.title.includes(s) ? 3 : d.body.includes(s) ? 1 : 0),
          0,
        );
        return { entry: d.entry, score: shared * 6 + strength };
      })
      .filter((r) => r.score >= 2)
      .sort((a, b) => b.score - a.score || b.entry.date - a.entry.date)
      .slice(0, 3);
  }
  return { fold, words, day, query, make, search, passage, answers, related };
})();
if (typeof module !== "undefined") module.exports = Recall;
