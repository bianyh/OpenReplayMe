// The one record written to IndexedDB is also the portable backup format.
// No data key, passphrase, plaintext index or document name goes in the record.
const Vault = (() => {
  const format = "OpenReplayMe/2",
    kdf = "PBKDF2-SHA256",
    rounds = 600000;
  const maxBytes = 16000000,
    maxFileBytes = 23000000,
    maxEntries = 3000;
  const encoder = new TextEncoder();
  class Problem extends Error {
    constructor(code) {
      super(code);
      this.code = code;
    }
  }
  const fail = (code) => {
    throw new Problem(code);
  };
  function pack(bytes) {
    const chunks = [];
    for (let i = 0; i < bytes.length; i += 32768)
      chunks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
    return btoa(chunks.join(""));
  }
  function unpack(s, n) {
    if (
      typeof s !== "string" ||
      !s.length ||
      s.length > maxFileBytes ||
      s.length % 4 ||
      (n && s.length > 64)
    )
      fail("format");
    let bytes;
    try {
      const binary = atob(s);
      bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    } catch {
      fail("format");
    }
    if (n && bytes.length !== n) fail("format");
    return bytes;
  }
  const random = (n) => crypto.getRandomValues(new Uint8Array(n));
  const id = () => crypto.randomUUID();
  const size = (text) => encoder.encode(text).byteLength;
  function entries(list) {
    if (!Array.isArray(list)) fail("format");
    if (list.length > maxEntries) fail("full");
    const seen = new Set();
    const date = (v) =>
      Number.isSafeInteger(v) && v >= -62135596800000 && v <= 253402300799999;
    for (const item of list) {
      if (
        !item ||
        typeof item !== "object" ||
        typeof item.id !== "string" ||
        !/^[a-zA-Z0-9_-]{1,80}$/.test(item.id) ||
        (item.lineage !== undefined &&
          (typeof item.lineage !== "string" ||
            !/^[a-zA-Z0-9_-]{1,80}$/.test(item.lineage))) ||
        seen.has(item.id)
      )
        fail("format");
      seen.add(item.id);
      if (
        typeof item.name !== "string" ||
        !item.name.trim() ||
        item.name.length > 500 ||
        typeof item.body !== "string" ||
        item.body.length > 1e6 ||
        !["note", "file", "clip", "screen"].includes(item.type) ||
        typeof item.origin !== "string" ||
        item.origin.length > 2048 ||
        !Array.isArray(item.tags) ||
        item.tags.length > 24 ||
        item.tags.some(
          (tag) => typeof tag !== "string" || !tag || tag.length > 50,
        ) ||
        typeof item.pin !== "boolean" ||
        !date(item.date) ||
        !date(item.updated) ||
        !date(item.deleted)
      )
        fail("format");
    }
    return list;
  }
  function meta(data) {
    if (
      !data ||
      data.format !== format ||
      data.kdf !== kdf ||
      data.rounds !== rounds
    )
      fail("format");
    return { format, kdf, rounds, salt: data.salt };
  }
  function parse(raw) {
    if (typeof raw !== "string" || raw.length > maxFileBytes) fail("format");
    let record;
    try {
      record = JSON.parse(raw);
    } catch {
      fail("format");
    }
    const head = meta(record);
    unpack(head.salt, 16);
    unpack(record.iv, 12);
    if (typeof record.payload !== "string" || record.payload.length < 24)
      fail("format");
    return { ...head, iv: record.iv, payload: record.payload };
  }
  async function derive(pass, salt = pack(random(16))) {
    if (!globalThis.crypto?.subtle) fail("crypto");
    if (typeof pass !== "string" || !pass.length || pass.length > 1024)
      fail("pass");
    const base = await crypto.subtle.importKey(
      "raw",
      encoder.encode(pass),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    const key = await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        iterations: rounds,
        hash: "SHA-256",
        salt: unpack(salt, 16),
      },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    return { key, salt };
  }
  function settings(head, iv) {
    return {
      name: "AES-GCM",
      iv,
      additionalData: encoder.encode(JSON.stringify(head)),
      tagLength: 128,
    };
  }
  async function seal(session, list) {
    entries(list);
    const plaintext = encoder.encode(JSON.stringify(list));
    if (plaintext.length > maxBytes) fail("full");
    const head = { format, kdf, rounds, salt: session.salt };
    const iv = random(12);
    const cipher = await crypto.subtle.encrypt(
      settings(head, iv),
      session.key,
      plaintext,
    );
    return { ...head, iv: pack(iv), payload: pack(new Uint8Array(cipher)) };
  }
  async function open(record, pass) {
    const head = meta(record);
    const iv = unpack(record.iv, 12),
      bytes = unpack(record.payload);
    if (bytes.length > maxBytes + 16) fail("format");
    const session = await derive(pass, head.salt);
    let text;
    try {
      const raw = await crypto.subtle.decrypt(
        settings(head, iv),
        session.key,
        bytes,
      );
      text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
    } catch {
      fail("unlock");
    }
    let list;
    try {
      list = JSON.parse(text);
    } catch {
      fail("format");
    }
    return { session, list: entries(list) };
  }
  // A backup never silently replaces an edited local memory. Keep both versions.
  function merge(current, imported) {
    const byID = new Map(current.map((e) => [e.id, e])),
      result = [...current];
    const fingerprints = new Set(current.map(fingerprint));
    for (const e of imported) {
      if (fingerprints.has(fingerprint(e))) continue;
      const item = byID.has(e.id) ? { ...e, id: id() } : e;
      byID.set(item.id, item);
      fingerprints.add(fingerprint(item));
      result.push(item);
    }
    return entries(result);
  }
  function fingerprint(e) {
    return JSON.stringify([
      e.name,
      e.body,
      e.origin,
      e.type,
      e.date,
      e.updated,
      e.pin,
      e.tags,
      e.deleted,
      e.lineage,
    ]);
  }
  // Compare and write in the same transaction. A stale tab must re-open the journal.
  function database() {
    return new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) return reject(new Problem("storage"));
      const req = indexedDB.open("openreplayme-v2", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("archive");
      req.onblocked = req.onerror = () => reject(new Problem("storage"));
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        const transact = (expected, replacement, write = false) =>
          new Promise((done, bad) => {
            const tx = db.transaction(
              "archive",
              write ? "readwrite" : "readonly",
            );
            const store = tx.objectStore("archive"),
              q = store.get("vault");
            let record = null,
              conflict = false;
            tx.oncomplete = () => done(record);
            tx.onabort = () =>
              bad(new Problem(conflict ? "conflict" : "storage"));
            q.onsuccess = () => {
              record = q.result ?? null;
              if (!write) return;
              if (
                (record?.iv ?? null) !== (expected?.iv ?? null) ||
                (record?.salt ?? null) !== (expected?.salt ?? null)
              ) {
                conflict = true;
                tx.abort();
                return;
              }
              if (replacement) store.put(replacement, "vault");
              else store.delete("vault");
              record = replacement;
            };
          });
        resolve({
          read: () => transact(),
          write: (prior, next) => transact(prior, next, true),
          close: () => db.close(),
        });
      };
    });
  }
  return {
    Problem,
    maxBytes,
    maxFileBytes,
    maxEntries,
    entries,
    size,
    id,
    derive,
    parse,
    open,
    seal,
    merge,
    database,
  };
})();
if (typeof module !== "undefined") module.exports = Vault;
