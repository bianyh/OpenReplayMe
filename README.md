# OpenReplayMe

A private searchable timeline for notes and local text files.

![OpenReplayMe screenshot with example data](preview.png)

## Run locally

Download the [ZIP](https://github.com/bianyh/OpenReplayMe/archive/refs/heads/main.zip) and open `index.html` in a modern desktop browser. For a stable local origin and access to browser features that require localhost, run the following from the project folder.

```sh
python3 -m http.server 8083 --bind 127.0.0.1
```

Open http://127.0.0.1:8083. No build, account or package installation required.

## Search your archive

Add a note or select UTF-8 text files (up to 1 MB per batch). Files use their last modified date. Type a phrase to search titles and contents, filter by source, or expand a result to read the full entry. The first save replaces the example collection.

This is a manual archive with literal search. It does not record your screen, watch applications, redact sensitive details or provide AI answers. Entries are stored **unencrypted** in localStorage for this browser origin. Use a dedicated localhost port. Private mode, storage limits and browser cleanup may affect persistence. Keep backups of important files. Delete individual entries or choose **Erase archive** to remove the collection. Original files remain unchanged.

## Development

Edit the plain HTML, CSS and JavaScript directly. Reload the page to test. The preview uses fictional demo data. Contributions with a reproducible example are welcome. Please remove personal information from examples and screenshots.

## License

[MIT](LICENSE)
