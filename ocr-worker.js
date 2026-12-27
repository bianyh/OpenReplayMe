// Disposable local worker. The only resources read are these static files.
const dir = "vendor/ocr/";
importScripts(dir + "tesseract-core-lstm.js");
async function language(name) {
  const res = await fetch(dir + name + ".traineddata.gz", {
    credentials: "omit",
  });
  if (!res.ok) throw Error("language");
  const bytes = new Uint8Array(await res.arrayBuffer());
  const expected = name === "chi_sim" ? 2471033 : 5199098;
  if (bytes.length === expected) return bytes;
  if (bytes[0] !== 31 || bytes[1] !== 139) throw Error("language-data");
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const model = new Uint8Array(await new Response(stream).arrayBuffer());
  if (model.length !== expected) throw Error("partial");
  return model;
}
async function loadEngine() {
  const response = await fetch(dir + "tesseract-core-lstm.wasm", {
    credentials: "omit",
  });
  if (!response.ok) throw Error("engine");
  const wasmBinary = new Uint8Array(await response.arrayBuffer());
  if (wasmBinary.length !== 2855361) throw Error("incomplete engine");
  return TesseractCore({
    wasmBinary,
    locateFile: (name) => dir + name,
    print: () => {},
    printErr: () => {},
  });
}
self.onmessage = async ({ data: { image, lang } }) => {
  let phase = "assets";
  try {
    const names =
      lang === "both"
        ? ["chi_sim", "eng"]
        : lang === "zh"
          ? ["chi_sim"]
          : ["eng"];
    const [core, ...trained] = await Promise.all([
      loadEngine(),
      ...names.map(language),
    ]);
    names.forEach((name, i) =>
      core.FS.writeFile(name + ".traineddata", trained[i]),
    );
    phase = "initialize";
    const api = new core.TessBaseAPI();
    if (api.Init(null, names.join("+"), 1) !== 0) throw Error("model");
    phase = "read";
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
    postMessage({ error: phase });
  }
};
