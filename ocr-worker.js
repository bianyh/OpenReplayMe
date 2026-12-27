// Disposable local worker. The only resources read are these static files.
const dir = "vendor/ocr/";
importScripts(dir + "tesseract-core-lstm.js");
async function language(name) {
  const res = await fetch(dir + name + ".traineddata.gz", {
    credentials: "omit",
  });
  if (!res.ok) throw Error("language");
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes[0] !== 31 || bytes[1] !== 139) return bytes;
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
self.onmessage = async ({ data: { image, lang } }) => {
  try {
    const names =
      lang === "both"
        ? ["chi_sim", "eng"]
        : lang === "zh"
          ? ["chi_sim"]
          : ["eng"];
    const [core, ...trained] = await Promise.all([
      TesseractCore({
        locateFile: (name) => dir + name,
        print: () => {},
        printErr: () => {},
      }),
      ...names.map(language),
    ]);
    names.forEach((name, i) =>
      core.FS.writeFile(name + ".traineddata", trained[i]),
    );
    const api = new core.TessBaseAPI();
    if (api.Init(null, names.join("+"), 1) !== 0) throw Error("model");
    api.SetVariable("tessedit_pageseg_mode", "6");
    api.SetVariable("user_defined_dpi", "150");
    postMessage({ stage: "read" });
    core.FS.writeFile("/input", new Uint8Array(image));
    if (api.SetImageFile(1, 0) === 1) throw Error("image");
    api.Recognize(null);
    const text = api.GetUTF8Text(),
      confidence = api.MeanTextConf();
    api.End();
    postMessage({ text, confidence });
  } catch (error) {
    postMessage({ error: "recognition failed" });
  }
};
