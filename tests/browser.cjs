const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const engine = process.env.BROWSER || "chromium";
if (!["chromium", "firefox", "webkit"].includes(engine))
  throw Error("Unknown BROWSER");
const driver = require("playwright-core")[engine];
const file = (name, raw) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(raw),
});
async function check(run) {
  const browser = await driver.launch({
    executablePath:
      process.env.BROWSER_PATH ||
      (engine === "chromium" ? process.env.CHROME : undefined),
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1360, height: 900 },
      locale: "en-US",
    });
    const p = await context.newPage();
    const errors = [];
    p.setDefaultTimeout(15000);
    p.on("pageerror", (err) => errors.push(String(err)));
    const url =
      process.env.TEST_URL ||
      pathToFileURL(path.resolve(__dirname, "../index.html")).href;
    await p.goto(url);
    await p.evaluate(() => document.fonts.ready);
    const download = async (selector) => {
      const [d] = await Promise.all([
        p.waitForEvent("download"),
        p.click(selector),
      ]);
      return require("node:fs").readFileSync(await d.path());
    };
    await run(p, download);
    for (const width of [1280, 768, 390, 320]) {
      await p.setViewportSize({ width, height: 850 });
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        width,
        "horizontal overflow at " + width,
      );
    }
    assert.deepEqual(errors, []);
    console.log(engine + " browser checks passed");
  } finally {
    await browser.close();
  }
}

check(async (p, download) => {
  const pass = "a long fictional passphrase";
  const fresh = "other fictional passphrase";
  const body = "Sea glass from the north pier. <b>Sample</b> 蓝色的船。";
  const unlock = async (page, pass) => {
    await page.fill("#unlockInput", pass);
    await page.click("#unlockForm button");
  };
  const note = async (page, title, content) => {
    await page.click("#add");
    await page.fill("#name", title);
    await page.fill("#body", content);
    await page.click("#saveNote");
    await page.waitForSelector("#editor", { state: "hidden" });
  };
  p.setDefaultTimeout(14000);
  const outgoing = [];
  p.on("request", (r) => {
    if (["fetch", "xhr", "websocket"].includes(r.resourceType()))
      outgoing.push([r.url(), r.method()]);
  });
  await p.waitForSelector(".memory");
  await p.click('.memory:has-text("studio-inventory.md")');
  await p.click('[data-act="versions"]');
  await p.waitForSelector("#compareDesk[open]");
  assert.equal(await p.locator("#beforeVersion option").count(), 3);
  assert.equal(await p.locator("#diffRows .ins b").first().innerText(), "12");
  assert.match(await p.innerText("#diffRows"), /12 sheets/);
  await p.click("#olderPair");
  assert.match(await p.innerText("#diffRows"), /3 spools/);
  assert.equal(await p.isVisible("#duplicateBefore"), false);
  await p.click("#swapVersions");
  assert.match(await p.innerText("#diffRows"), /Order ink/);
  await p.setViewportSize({ width: 320, height: 800 });
  assert.equal(
    await p.evaluate(
      () => $("compareDesk").scrollWidth <= $("compareDesk").clientWidth,
    ),
    true,
  );
  await p.click("#goLeft");
  await p.waitForSelector("#mobile .entryText");
  await p.click("#mobile [data-close]");
  await p.setViewportSize({ width: 1360, height: 900 });
  await p.fill("#q", "studio-inventory");
  await p.click("#compare");
  assert.match(await p.innerText("#compareMode"), /Search results/i);
  await p.click("#compareDesk [data-close]");
  await p.fill("#q", '"Paper Kite" #studio -indoors');
  await p.click("#recall");
  assert.match(await p.innerText("#answers"), /August 7/);
  await p.click("#answers .quote");
  assert.match(await p.innerText(".entryText"), /courtyard/);
  await p.fill("#q", "");
  await p.click("[data-group=pinned]");
  assert.equal(await p.locator(".memory").count(), 3);
  await p.setViewportSize({ width: 360, height: 820 });
  await p.click(".memory");
  await p.waitForSelector("#mobile .entryText");
  await p.click("#mobile [data-close]");
  await p.setViewportSize({ width: 1280, height: 850 });
  await p.evaluate(() =>
    localStorage.setItem(
      "openreplayme-v1",
      JSON.stringify([
        {
          name: "Old notebook",
          body: "Earlier fictional text",
          date: 1700000000000,
          type: "File",
        },
      ]),
    ),
  );
  await p.click("#add");
  await p.waitForSelector("#oldPresent");
  await p.fill("#pass", pass);
  await p.fill("#repeat", pass + "x");
  await p.click("#confirmAccount");
  await p.waitForSelector('#accountError:has-text("do not match")');
  await p.fill("#repeat", pass);
  await p.click("#confirmAccount");
  await p.fill("#name", "Harbor visit");
  await p.fill("#body", body);
  await p.fill("#labels", "travel #weekend");
  await p.click("#saveNote");
  await p.waitForSelector('.entryText:has-text("Sea glass")');
  assert.equal(await p.locator(".entryText b").count(), 0);
  assert.equal(await p.locator(".memory").count(), 1);
  await p.click("[data-act=pin]");
  await p.waitForSelector('[data-act=pin]:has-text("Unpin")');
  await p.click("[data-act=edit]");
  await p.fill("#name", "North harbor");
  await p.keyboard.press("Control+Enter");
  await p.waitForSelector('#page h2:has-text("North harbor")');
  await p.click("#vault");
  await p.click("#migrate");
  await p.waitForSelector('.memory:has-text("Old notebook")');
  assert.ok(await p.evaluate(() => localStorage.getItem("openreplayme-v1")));
  const stored = await p.evaluate(async () =>
    JSON.stringify(await journal.db.read()),
  );
  assert.equal(stored.includes("North harbor"), false);
  assert.equal(stored.includes("Sea glass"), false);
  await p.click("#import");
  await p.setInputFiles("#files", [
    file("garden.md", "Rosemary is flowering. Write to contact@example.com"),
    file("unsupported.bin", "ignored"),
  ]);
  await p.waitForSelector("#pending details");
  assert.match(await p.textContent("#pending"), /\[email\]/);
  await p.click("#apply");
  await p.waitForSelector('.memory:has-text("garden.md")');
  await p.fill("#q", "Rosemary");
  await p.click("[data-act=trash]");
  await p.waitForSelector('#total:has-text("0 memories")');
  await p.click("[data-group=trash]");
  await p.click("[data-act=restore]");
  await p.waitForSelector(".empty");
  await p.click("[data-group=all]");
  await p.click("#vault");
  const backup = await download("#backup");
  assert.equal(backup.toString().includes("Sea glass"), false);
  await p.click("#account [data-close]");
  await p.click("#lock");
  await p.waitForSelector("#locked");
  assert.equal(
    await p.evaluate(() => document.body.textContent.includes("Sea glass")),
    false,
  );
  await p.reload();
  await unlock(p, "wrong");
  await p.waitForSelector('#lockError:has-text("Passphrase")');
  await unlock(p, pass);
  await p.waitForSelector('#total:has-text("3 memories")');
  await p.fill("#q", "蓝色的船");
  assert.equal(await p.locator(".memory").count(), 1);
  await p.click("#vault");
  await p.click("#rotate");
  await p.fill("#current", pass);
  await p.fill("#pass", fresh);
  await p.fill("#repeat", fresh);
  await p.click("#confirmAccount");
  await p.waitForSelector("#account", { state: "hidden" });
  await p.click("#lock");
  await unlock(p, pass);
  await p.waitForSelector('#lockError:has-text("Passphrase")');
  await unlock(p, fresh);
  await p.waitForSelector('#total:has-text("3 memories")');
  // The folder handle is provided by the test. No real permissions or private files.
  await p.evaluate(() => {
    window.watchVersion = 1;
    window.showDirectoryPicker = async () => ({
      name: "Notebook",
      async *values() {
        yield {
          name: "privacy.md",
          kind: "file",
          getFile: async () =>
            new File(["Entry version " + window.watchVersion], "privacy.md", {
              lastModified: window.watchVersion * 10000,
            }),
        };
        yield {
          name: "secret.txt",
          kind: "file",
          getFile: async () => {
            throw Error("unexpected file");
          },
        };
      },
    });
  });
  await p.click("#import");
  await p.click("#chooseFolder");
  await p.click("#apply");
  await p.waitForSelector("#watchbar");
  await p.click("#sync");
  await p.waitForFunction(() => !watchBusy);
  assert.equal(await p.locator(".memory").count(), 4);
  await p.click("#pause");
  await p.evaluate(() => window.watchVersion++);
  assert.equal(await p.isDisabled("#sync"), true);
  await p.click("#pause");
  await p.waitForSelector('#total:has-text("5 memories")');
  await p.click('.memory:has-text("privacy.md")');
  await p.click("[data-act=versions]");
  assert.match(await p.innerText("#diffRows .ins"), /Entry version 2/);
  assert.match(await p.innerText("#diffRows .del"), /Entry version 1/);
  await p.click("#duplicateBefore");
  await p.waitForSelector("#editor[open]");
  assert.equal(await p.inputValue("#body"), "Entry version 1");
  assert.equal(await p.isVisible("#saveCopyRow"), false);
  await p.click("#cancelNote");
  await p.click("#add");
  await p.fill("#body", "Fictional draft");
  await p.evaluate(() => {
    lastActive = Date.now() - 60 * 60000;
    checkIdle();
  });
  await p.waitForSelector("#locked");
  assert.equal(await p.inputValue("#body"), "");
  assert.equal(await p.evaluate(() => watcher === null), true);
  await unlock(p, fresh);
  await p.waitForSelector('#total:has-text("5 memories")');
  const other = await p.context().newPage();
  try {
    await other.goto(p.url());
    await unlock(other, fresh);
    await other.waitForSelector('#total:has-text("5 memories")');
    // Simulate a stale tab that did not receive the update notification.
    await other.evaluate(() => journal.channel?.close());
    await note(p, "Leave this edit intact", "One additional item.");
    await other.click("#add");
    await other.fill("#name", "Stale");
    await other.fill("#body", "Content in a separate tab.");
    await other.click("#saveNote");
    await other.waitForSelector('#editor .error:has-text("another tab")');
  } finally {
    await other.close();
  }
  await p.reload();
  await unlock(p, fresh);
  await p.waitForSelector('#total:has-text("6 memories")');
  await p.click("#vault");
  await p.setInputFiles("#archive", file("backup.orm", backup));
  await p.waitForSelector('#accountTitle:has-text("Open a backup")');
  await p.fill("#pass", pass);
  await p.click("#confirmAccount");
  await p.waitForSelector("#account", { state: "hidden" });
  assert.equal(await p.locator(".memory").count(), 6);
  await p.click("#vault");
  await p.click("#erase");
  await p.fill("#eraseInput", "ERASE");
  await p.click("#eraseForm button");
  await p.waitForSelector('#mode:has-text("Example")');
  await p.click("#vault");
  await p.setInputFiles("#archive", file("backup.orm", backup));
  await p.waitForSelector('#accountTitle:has-text("Open a backup")');
  await p.fill("#pass", pass);
  await p.click("#confirmAccount");
  await p.waitForSelector('#total:has-text("3 memories")');
  await p.fill("#q", '"Sea glass"');
  assert.equal(await p.innerText(".entryText"), body);
  await p.click("[data-act=edit]");
  assert.equal(await p.isChecked("#saveCopy"), false);
  await p.fill("#name", "Harbor, second visit");
  await p.fill("#body", "A new visit. <i>Sample</i>");
  await p.check("#saveCopy");
  await p.click("#saveNote");
  await p.waitForSelector('#total:has-text("4 memories")');
  await p.waitForSelector('.entryText:has-text("A new visit")');
  await p.click("[data-act=versions]");
  assert.match(await p.innerText("#diffRows .del"), /Sea glass/);
  assert.match(await p.innerText("#diffRows .ins"), /new visit/);
  assert.equal(await p.locator("#diffRows i").count(), 0);
  await p.keyboard.press("Alt+l");
  await p.waitForSelector("#locked");
  assert.doesNotMatch(await p.content(), /new visit|second visit|Sea glass/);
  assert.equal(await p.evaluate(() => familyIndex.size), 0);
  await unlock(p, pass);
  await p.waitForSelector('#total:has-text("4 memories")');
  await p.click('.memory:has-text("second visit")');
  await p.click("[data-act=versions]");
  await p.click("#goLeft");
  assert.equal(await p.innerText(".entryText"), body);
  if (p.url().startsWith("http")) {
    // OCR uses a local, generated test image. Screen selection is simulated.
    const image = await p.evaluate(() => {
      const canvas = document.createElement("canvas"),
        c = canvas.getContext("2d");
      canvas.width = 1100;
      canvas.height = 380;
      c.fillStyle = "white";
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = "black";
      c.font = "bold 52px sans-serif";
      c.fillText("Meet at the blue harbor", 60, 84);
      c.fillText("明天早上八点开会", 60, 178);
      c.fillText("Omit this line from the crop", 60, 346);
      return canvas.toDataURL().split(",")[1];
    });
    await p.click("#import");
    await p.click("#startScan");
    await p.selectOption("#ocrLang", "both");
    await p.setInputFiles("#imageFile", {
      name: "example.png",
      mimeType: "image/png",
      buffer: Buffer.from(image, "base64"),
    });
    await p.waitForSelector("#crop");
    await p.locator("#crop").hover({ trial: true });
    const r = await p.locator("#crop").boundingBox();
    await p.mouse.move(r.x + 4, r.y + 4);
    await p.mouse.down();
    await p.mouse.move(r.x + r.width - 8, r.y + r.height * 0.67, { steps: 6 });
    await p.mouse.up();
    let restart = false;
    if (process.env.RETRY_OCR) {
      await p.route(
        "**/ocr-worker.js",
        (r) => {
          restart = true;
          return r.fulfill({
            contentType: "application/javascript",
            body: "self.onmessage=()=>postMessage({error:'initialize'})",
          });
        },
        { times: 1 },
      );
    }
    await p.click("#recognize");
    await p.waitForSelector('#editorTitle:has-text("Review recognized text")', {
      timeout: 90000,
    });
    if (process.env.RETRY_OCR)
      assert.ok(restart, "should recover after a failed first initialization");
    const recognized = await p.inputValue("#body");
    assert.match(recognized, /blue harbor/i);
    assert.doesNotMatch(recognized, /Omit/i);
    if (
      (await p.evaluate(
        () =>
          document.fonts.check('52px "Noto Sans CJK SC"') &&
          navigator.languages.length,
      )) &&
      process.env.CHECK_CJK
    )
      assert.match(recognized, /八点开会/);
    assert.equal(await p.evaluate(() => $("crop").width), 0);
    await p.click("#saveNote");
    await p.waitForSelector("[data-group=screen]");
    await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 800;
      c.height = 600;
      const ctx = c.getContext("2d");
      window.frameStream = c.captureStream(8);
      window.frameTimer = setInterval(() => ctx.fillRect(20, 20, 50, 50), 50);
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          getDisplayMedia: async (options) => {
            if (options.audio !== false) throw Error("expected video only");
            return window.frameStream;
          },
        },
      });
    });
    await p.click("#import");
    await p.click("#startScan");
    await p.click("#pickScreen");
    await p.waitForSelector("#frame:not([hidden])");
    assert.equal(
      await p.evaluate(() => {
        clearInterval(window.frameTimer);
        return window.frameStream
          .getTracks()
          .every((t) => t.readyState === "ended");
      }),
      true,
    );
    await p.click("#exitScan");
    await p.waitForSelector("#scan", { state: "hidden" });
  }

  // WebKit can report same-tab blob downloads and the worker entry as fetches.
  const allowed = new Set(
    [
      "ocr-worker.js",
      "vendor/ocr/tesseract-core-lstm.js",
      "vendor/ocr/tesseract-core-lstm.wasm",
      "vendor/ocr/chi_sim.traineddata.gz",
      "vendor/ocr/eng.traineddata.gz",
    ].map((file) => new URL(file, p.url()).href),
  );
  for (const [url, method] of outgoing) {
    assert.equal(method, "GET");
    if (new URL(url).protocol === "blob:") {
      assert.equal(new URL(url).origin, new URL(p.url()).origin);
      continue;
    }
    assert.ok(allowed.has(url), "Unexpected data request");
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
