// Compare stored text snapshots. A group is an explicit line of edits or a set
// of files with the same displayed folder and filename. No filesystem IDs exist.
const Changes = (() => {
  function ordered(list) {
    // Import puts the most recently captured item first. Reverse ties so the
    // most recent capture is on the right, even when filesystem times tie.
    return [...list].reverse().sort((a, b) => a.date - b.date);
  }
  function families(list) {
    const items = ordered(list.filter((e) => !e.deleted));
    const byKey = new Map(),
      parent = items.map((_, i) => i);
    function root(i) {
      while (i !== parent[i]) {
        parent[i] = parent[parent[i]];
        i = parent[i];
      }
      return i;
    }
    function join(key, i) {
      if (byKey.has(key)) parent[root(i)] = root(byKey.get(key));
      else byKey.set(key, i);
    }
    items.forEach((e, i) => {
      join("edit:" + e.id, i);
      if (e.lineage) join("edit:" + e.lineage, i);
      if (e.type === "file")
        join("file:" + JSON.stringify([e.origin, e.name]), i);
    });
    const groups = new Map(),
      result = new Map();
    items.forEach((e, i) => {
      const key = root(i);
      if (!groups.has(key)) groups.set(key, []);
      const group = groups.get(key);
      group.push(e);
      result.set(e.id, group);
    });
    return result;
  }

  // Equal prefixes and suffixes are removed before alignment. On large inputs,
  // divide at unique lines in increasing order. Spend at most 1.5M LCS cells
  // across all the remaining spans. An unaligned span is shown as a replacement.
  function anchors(a, b, x, y, u, v) {
    const uniques = (lines, i, j) => {
      const seen = new Map();
      for (; i < j; i++) seen.set(lines[i], seen.has(lines[i]) ? -1 : i);
      return seen;
    };
    const first = uniques(a, x, y),
      second = uniques(b, u, v);
    const tails = [],
      points = [];
    for (const [line, i] of first) {
      const j = second.get(line);
      if (i < 0 || j === undefined || j < 0 || !line.trim()) continue;
      let left = 0,
        right = tails.length;
      while (left < right) {
        const mid = (left + right) >> 1;
        if (tails[mid].j < j) left = mid + 1;
        else right = mid;
      }
      tails[left] = { i, j, prev: left ? tails[left - 1] : null };
    }
    for (let n = tails.at(-1); n; n = n.prev) points.push([n.i, n.j]);
    return points.reverse();
  }
  function lines(text) {
    const normalized = text.replace(/\r\n?/g, "\n");
    if (!normalized) return [];
    let count = 1;
    for (let i = 0; i < normalized.length; i++)
      if (normalized[i] === "\n" && ++count > 25000) return null;
    return normalized.split("\n");
  }
  function compare(before, after) {
    const a = lines(before),
      b = lines(after);
    if (!a || !b) return { tooLong: true };
    const rows = [];
    let budget = 1500000,
      coarse = false,
      added = 0,
      removed = 0;
    function same(i, j) {
      rows.push({ kind: "same", left: i + 1, right: j + 1, text: a[i] });
    }
    function del(i) {
      rows.push({ kind: "del", left: i + 1, right: 0, text: a[i] });
      removed++;
    }
    function ins(j) {
      rows.push({ kind: "ins", left: 0, right: j + 1, text: b[j] });
      added++;
    }
    function align(x, y, u, v, depth) {
      while (x < y && u < v && a[x] === b[u]) same(x++, u++);
      let suffix = 0;
      while (x < y && u < v && a[y - 1] === b[v - 1]) {
        suffix++;
        y--;
        v--;
      }
      const width = v - u + 1,
        cells = (y - x + 1) * width;
      if (x < y && u < v && cells <= budget) {
        budget -= cells;
        const table = new Uint16Array(cells);
        for (let i = y - 1; i >= x; i--)
          for (let j = v - 1; j >= u; j--) {
            const k = (i - x) * width + j - u;
            table[k] =
              a[i] === b[j]
                ? 1 + table[k + width + 1]
                : Math.max(table[k + 1], table[k + width]);
          }
        let i = x,
          j = u;
        while (i < y || j < v) {
          const k = (i - x) * width + j - u;
          if (i < y && j < v && a[i] === b[j]) same(i++, j++);
          else if (j === v || (i < y && table[k + width] >= table[k + 1]))
            del(i++);
          else ins(j++);
        }
      } else {
        const pivots =
          depth < 4 && x < y && u < v ? anchors(a, b, x, y, u, v) : [];
        if (pivots.length) {
          for (const [i, j] of pivots) {
            align(x, i, u, j, depth + 1);
            same(i, j);
            x = i + 1;
            u = j + 1;
          }
          align(x, y, u, v, depth + 1);
        } else {
          if (x < y && u < v) coarse = true;
          while (x < y) del(x++);
          while (u < v) ins(u++);
        }
      }
      for (let i = 0; i < suffix; i++) same(y + i, v + i);
    }
    align(0, a.length, 0, b.length, 0);
    const hunks = [];
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].kind === "same") continue;
      const start = Math.max(0, i - 2),
        end = Math.min(rows.length, i + 3);
      const last = hunks.at(-1);
      if (last && last.end >= start) last.end = end;
      else hunks.push({ start, end });
    }
    return { rows, hunks, coarse, added, removed };
  }
  // Only mark the middle of a single line replacement. Iterate over code
  // points so that emoji are never sliced in the middle of a surrogate pair.
  function middle(before, after) {
    if (before.length > 4096 || after.length > 4096) return null;
    const a = Array.from(before),
      b = Array.from(after);
    let from = 0,
      to = 0;
    const n = Math.min(a.length, b.length);
    while (from < n && a[from] === b[from]) from++;
    while (to < n - from && a[a.length - 1 - to] === b[b.length - 1 - to]) to++;
    return [a, b].map((s) => [
      s.slice(0, from).join(""),
      s.slice(from, s.length - to).join(""),
      s.slice(s.length - to).join(""),
    ]);
  }
  return { ordered, families, compare, middle };
})();
if (typeof module !== "undefined") module.exports = Changes;
