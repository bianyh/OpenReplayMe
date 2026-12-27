<div align="center">
  <a href="https://bianyh.github.io/OpenReplayMe/"><img width="56" height="56" src="assets/icon.svg" alt=""></a>
  <h1>OpenReplayMe</h1>
  <p><strong>Find the line you remember. Search notes, files and screenshots on your own device.</strong></p>
  <p><a href="https://bianyh.github.io/OpenReplayMe/"><strong>▶ Try it in your browser</strong></a>　·　<a href="https://github.com/bianyh/OpenReplayMe/archive/refs/heads/main.zip">Download ZIP</a>　·　<a href="https://bianyh.github.io/AgentTown/gallery/">Project gallery</a>　·　<a href="README.zh-CN.md">简体中文</a></p>
  <a href="https://bianyh.github.io/OpenReplayMe/"><img src="demo.gif" width="100%" alt="OpenReplayMe · interactive demo with fictional data"></a>
</div>

## Try it in a minute

1. [Open the example journal](https://bianyh.github.io/OpenReplayMe/?lang=en). Ask **When is the ferry?** and press **Recall**.
2. Select a matching passage to open the original entry. Follow the related note to see what to bring.
3. Try `"Paper Kite" #studio -indoors` or choose a highlighted day. The sample archive is fictional and stays separate from your journal.

**Recall** ranks passages using term frequency, title matches, tags and query coverage. Chinese and English text are supported. Results quote stored text and link to the source memory. No API key, remote model or account is required.

## Build a journal you can take with you

| Input | How to capture it |
| --- | --- |
| A note or an excerpt | Choose **New memory**. Add a source or URL to save a clip. No page is fetched. |
| An image or window | Choose **Import → Read text**. Paste a screenshot, open a PNG, JPEG or WebP, or use the system picker for one frame. Drag a crop and review the OCR text before saving. Images are discarded. |
| A document | Preview UTF-8 Markdown, MDX, plain text, CSV, log, SRT or VTT files. Select the entries you want to keep. |
| A folder of notes | On a supported desktop browser, choose a dedicated folder. Confirm the selection, then leave the journal open to collect new or changed Markdown and TXT files. |

The reader uses a bundled [Tesseract](vendor/ocr/NOTICES.txt) engine and English and Simplified Chinese language packs. It loads the static files only when requested, from the same site. A downloaded copy served on localhost can recognize images with the internet disconnected. Check the text for errors. Window capture depends on browser support and permission. It stops the media tracks after taking one frame.

### Search without losing context

- Combine `"exact words"`, `-exclude`, `#tag`, `type:file`, `type:clip`, `type:screen` and `is:pinned`.
- `after:2025-03-01 before:2025-04-01` includes March 1 and excludes April 1, using local dates.
- Press `/` to search, `N` to write, `Ctrl/⌘ + Enter` to save or `Alt + L` to lock. Deleted entries can be restored from **Trash** until permanently removed.

### What changed between two days?

[**Compare three saved editions of a workshop inventory →**](https://bianyh.github.io/OpenReplayMe/?lang=en&tour=changes)

- Choose **Compare** above the results to compare two matching memories in date order. Use the slider to walk adjacent pairs. Select a different pair or reverse the direction with **Swap**.
- **Compare versions** on a memory opens its edit history and matching file snapshots. File groups use the displayed folder and filename. Identically named files from different locations can share a group. Check both sources before relying on the comparison.
- Editing normally replaces the selected entry. Check **Keep the previous version** to create another entry. **Save before as a note** opens a new draft for review. Versions count toward the journal limit. Moving one to Trash leaves the others intact.
- The view compares bodies with normalized line endings and shows two context lines. Large replacements may be grouped into a single block. Text over 25,000 lines per side can be opened separately.

## Before saving personal material

**For private use, serve your own copy on a dedicated localhost port.** Each browser origin has one journal. Project pages on a shared host can share the same origin. The public site is useful for trying the fictional collection.

1. **Create vault** starts an empty journal with a new passphrase. Keep the passphrase somewhere safe. There is no recovery service.
2. **Vault → Download encrypted backup** produces an `.orm` file. Keep a copy outside the browser. Clearing site data, browser eviction and private browsing can erase local storage.
3. **Restore** on a fresh origin uses the backup passphrase. **Merge** in an open journal preserves distinct edits. Older backups still use their original passphrases.
4. Upgrading from the old plaintext version on the same origin? Create a journal, use **Copy old entries**, verify the result and make a backup. Remove the older plaintext copy separately.

The app encrypts the journal before writing a single IndexedDB record. It uses a non-extractable Web Crypto key derived with [PBKDF2-HMAC-SHA256](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey), 600,000 iterations, a random 16-byte salt per key and [AES-256-GCM](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams) with a fresh 12-byte IV per save. A revision check prevents a stale tab from overwriting a later save. The passphrase and plaintext search index are kept out of the database.

This protects the stored record. An unlocked tab displays plaintext. Browser extensions, compromised code or devices, clipboard contents and prior exports are outside that protection. No independent audit has been performed. The idle lock defaults to five minutes and discards unsaved drafts.

### Limits

A journal holds up to 3,000 entries or 16 MB of serialized text including trash. Each import accepts up to 100 files, 1 MB each and 5 MB combined. Optional masking of emails and common credential fields can miss information or hide benign text. Review the preview. The watcher checks the top level every 15 seconds while visible, skips dotfiles and selected sensitive filenames, and uses filename, size and modification time to detect changes. It stores snapshots, leaves originals untouched and stops on lock or page exit. It cannot recover changes made between polls.

## Run locally

Extract the ZIP and run the built-in local server from the project directory with Node.js 22+. It serves only app files on loopback and requires no npm install. Return to the same port, browser profile and host address to reopen your journal. The bundled OCR data also works on localhost without a network connection.

```sh
node tools/serve.cjs
```

Open [127.0.0.1:8083](http://127.0.0.1:8083/). Press **?** for help. Switch between English and Chinese in the header.

Use a Chromium-based desktop browser for folder watching. The basic journal works without that capability. To include real OCR and a simulated one-frame screen capture in the browser tests, start the local server above and set `TEST_URL=http://127.0.0.1:8083/` when running the browser command below. Tests use a disposable context and fictional data.

## Tests and contributions

Use Node.js 22+ for the tests. The browser checks use Playwright Core. The default engine is Chromium. Set `BROWSER=firefox` or `BROWSER=webkit` for another Playwright engine and `BROWSER_PATH` to specify a matching binary.

```sh
node --test tests/*.test.cjs
npm install --no-save --package-lock=false playwright-core
CHROME=/path/to/chromium node tests/browser.cjs
```

For a recovery test, add `RETRY_OCR=1` to the HTTP browser run. It simulates one failed engine start, then recognizes the crop using the bundled reader. Use `CHECK_CJK=1` for a Simplified Chinese assertion when suitable fonts are installed.

When reporting a bug, include a minimal example with fictional data, browser version and expected behavior. Please keep private files out of issues and pull requests.

## License

[MIT](LICENSE) · Self-hosted fonts distributed via Fontsource · [jetbrains-mono](assets/jetbrains-mono-LICENSE.txt) · [lora](assets/lora-LICENSE.txt) · [manrope](assets/manrope-LICENSE.txt)

[Tesseract.js Core & language data](vendor/ocr/NOTICES.txt) · [Apache 2.0](vendor/ocr/tesseract-LICENSE.txt) · [Training data license](vendor/ocr/data-LICENSE.txt)
