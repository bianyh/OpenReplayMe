// Session state. An epoch invalidates delayed file reads and crypto work on lock.
class Journal {
  constructor() {
    this.state = "loading";
    this.list = [];
    this.db = null;
    this.record = null;
    this.session = null;
    this.epoch = 0;
    this.dirty = false;
    this.listener = () => {};
    this.channel = null;
  }
  get active() {
    return this.state === "open";
  }
  async start() {
    try {
      if (!globalThis.crypto?.subtle) throw new Vault.Problem("crypto");
      this.db = await Vault.database();
      this.record = await this.db.read();
      if ("BroadcastChannel" in window) {
        this.channel = new BroadcastChannel("openreplayme-v2-updates");
        this.channel.onmessage = async () => {
          try {
            const saved = await this.db.read();
            if (this.active) {
              this.dirty =
                saved?.iv !== this.record?.iv ||
                saved?.salt !== this.record?.salt;
              this.listener("sync");
            } else {
              this.record = saved;
              this.listener("sync");
            }
          } catch {
            /* a future write still compares revisions atomically */
          }
        };
      }
    } catch (error) {
      this.startError = error;
    }
    if (this.record) this.lock();
    else this.example();
  }
  example() {
    this.epoch++;
    this.session = null;
    this.dirty = false;
    this.list = fictional();
    this.state = "example";
    this.listener("view");
  }
  lock() {
    this.epoch++;
    this.session = null;
    this.list = [];
    this.dirty = false;
    this.state = "locked";
    this.listener("lock");
  }
  verify(epoch) {
    if (epoch !== this.epoch) throw new Vault.Problem("expired");
  }
  async unlock(pass) {
    const epoch = this.epoch;
    const saved = await this.db.read();
    if (!saved) throw new Vault.Problem("conflict");
    const { session, list } = await Vault.open(saved, pass);
    this.verify(epoch);
    this.accept(saved, session, list, "view");
  }
  async create(pass) {
    if (this.record || !this.db) throw new Vault.Problem("conflict");
    const epoch = this.epoch;
    const session = await Vault.derive(pass);
    this.verify(epoch);
    await this.commit([], session, "view");
  }
  async rotate(current, pass) {
    const epoch = this.epoch;
    if (!this.active) throw new Vault.Problem("expired");
    await Vault.open(this.record, current);
    const session = await Vault.derive(pass);
    this.verify(epoch);
    await this.commit(this.list, session);
  }
  async restore(record, pass) {
    const epoch = this.epoch;
    const { session, list } = await Vault.open(record, pass);
    this.verify(epoch);
    if (this.active) {
      const count = this.list.length;
      const merged = Vault.merge(this.list, list);
      if (merged.length !== count) await this.save(merged);
      return merged.length - count;
    }
    if (this.record) throw new Vault.Problem("conflict");
    // Re-encrypt using a fresh IV so the restored copy has an independent revision.
    await this.commit(list, session, "view");
    return list.length;
  }
  accept(record, session, list, event) {
    if (event === "view") this.epoch++;
    this.record = record;
    this.session = session;
    this.list = list;
    this.state = "open";
    this.dirty = false;
    this.listener(event);
  }
  async commit(list, session, event = "save") {
    const epoch = this.epoch,
      prior = this.record;
    const sealed = await Vault.seal(session, list);
    this.verify(epoch);
    await this.db.write(prior, sealed);
    this.channel?.postMessage("changed");
    this.verify(epoch);
    this.accept(sealed, session, list, event);
  }
  async save(next) {
    if (!this.active || !this.session) throw new Vault.Problem("expired");
    if (this.dirty) throw new Vault.Problem("conflict");
    await this.commit(next, this.session);
  }
  async erase() {
    await this.db.write(this.record, null);
    this.channel?.postMessage("changed");
    this.record = null;
    this.lock();
    this.example();
  }
}
