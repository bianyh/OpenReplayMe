// A user gesture is required for each frame. Never retain image data after closing.
const Scan = (() => {
  const canvas = $("crop"),
    ctx = canvas.getContext("2d"),
    source = document.createElement("canvas");
  let selection = null,
    drag = null,
    generation = 0,
    worker = null,
    stream = null,
    timer = 0,
    working = false;
  function stopMedia() {
    for (const track of stream?.getTracks() || []) track.stop();
    stream = null;
  }
  function setWork(active) {
    working = active;
    $("pickImage").disabled =
      $("pickScreen").disabled =
      $("ocrLang").disabled =
      $("clearCrop").disabled =
        active;
    $("recognize").disabled =
      active || !source.width || location.protocol === "file:";
  }
  function clear() {
    generation++;
    worker?.terminate();
    worker = null;
    clearTimeout(timer);
    stopMedia();
    source.width = source.height = canvas.width = canvas.height = 0;
    $("scanStatus").textContent = "";
    $("imageFile").value = "";
    $("frame").hidden = true;
    $("clearCrop").hidden = true;
    selection = drag = null;
    setWork(false);
  }
  function valid(id) {
    return id === generation && journal.active && $("scan").open;
  }
  function render() {
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    $("clearCrop").hidden = !selection;
    if (!selection) return;
    const k = canvas.width / source.width;
    const { x, y, w, h } = selection;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    ctx.rect(x * k, y * k, w * k, h * k);
    ctx.fillStyle = "#0f211999";
    ctx.fill("evenodd");
    ctx.strokeStyle = "#38dfac";
    ctx.lineWidth = 4;
    ctx.strokeRect(x * k, y * k, w * k, h * k);
    ctx.restore();
  }
  function preview(input, width, height) {
    if (!width || !height || width * height > 32000000)
      throw Error("Image size");
    const scale = Math.min(
      1,
      5000 / Math.max(width, height),
      Math.sqrt(10000000 / (width * height)),
    );
    source.width = Math.max(1, Math.floor(width * scale));
    source.height = Math.max(1, Math.floor(height * scale));
    const c = source.getContext("2d");
    c.fillStyle = "#fff";
    c.fillRect(0, 0, source.width, source.height);
    c.drawImage(input, 0, 0, source.width, source.height);
    canvas.width = Math.min(1500, source.width);
    canvas.height = Math.max(
      1,
      Math.round((source.height * canvas.width) / source.width),
    );
    $("frame").hidden = false;
    selection = null;
    render();
    $("scanStatus").textContent = t(
      "Drag across the preview to keep just one block of text.",
      "在预览上拖动，框选要识别的一段文字。",
    );
  }
  function fail(text) {
    worker?.terminate();
    worker = null;
    clearTimeout(timer);
    setWork(false);
    $("scanStatus").textContent = "";
    $("scan").querySelector(".error").textContent = text;
  }
  async function openImage(file) {
    if (!file || working || !$("scan").open) return;
    const id = ++generation;
    $("scan").querySelector(".error").textContent = "";
    setWork(true);
    let bitmap;
    try {
      if (
        !["image/jpeg", "image/webp", "image/png"].includes(file.type) ||
        file.size > 16000000
      )
        throw Error("format");
      bitmap = await createImageBitmap(file);
      if (valid(id)) preview(bitmap, bitmap.width, bitmap.height);
    } catch {
      if (valid(id))
        fail(
          t(
            "Choose a PNG, JPEG or WebP up to 16 MB and 32 megapixels.",
            "请选择 16 MB、3,200 万像素以内的 PNG、JPEG 或 WebP 图片。",
          ),
        );
    } finally {
      bitmap?.close();
      if (valid(id)) setWork(false);
    }
  }
  $("startScan").onclick = () => {
    $("sources").close();
    clear();
    $("pickScreen").hidden = !navigator.mediaDevices?.getDisplayMedia;
    $("ocrLang").value = zh ? "both" : "en";
    if (location.protocol === "file:")
      $("scanStatus").textContent = t(
        "Serve the project on localhost to use OCR.",
        "请通过本机服务打开项目以使用文字识别。",
      );
    openDialog("scan");
  };
  $("scan").oncancel = () => clear();
  $("exitScan").onclick = () => {
    clear();
    $("scan").close();
  };
  $("pickImage").onclick = () => $("imageFile").click();
  $("imageFile").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    openImage(file);
  };
  $("scan").onpaste = (e) => {
    const image = [...e.clipboardData.files].find((file) =>
      file.type.startsWith("image/"),
    );
    if (image) {
      e.preventDefault();
      openImage(image);
    }
  };
  $("pickScreen").onclick = async () => {
    if (working) return;
    const id = ++generation;
    setWork(true);
    $("scan").querySelector(".error").textContent = "";
    let local, timeout;
    const video = document.createElement("video");
    try {
      local = await navigator.mediaDevices.getDisplayMedia({
        audio: false,
        video: true,
      });
      if (!valid(id)) return;
      stream = local;
      video.srcObject = local;
      video.muted = true;
      video.playsInline = true;
      await Promise.race([
        video.play(),
        new Promise(
          (_, reject) =>
            (timeout = setTimeout(() => reject(Error("frame")), 8000)),
        ),
      ]);
      if (valid(id)) preview(video, video.videoWidth, video.videoHeight);
    } catch {
      if (valid(id))
        fail(
          t(
            "Capture canceled or unavailable. You can open an image instead.",
            "已取消截图或当前环境不支持，请选择图片。",
          ),
        );
    } finally {
      clearTimeout(timeout);
      for (const track of local?.getTracks() || []) track.stop();
      video.srcObject = null;
      if (valid(id)) {
        stream = null;
        setWork(false);
      }
    }
  };
  function position(e) {
    const r = canvas.getBoundingClientRect();
    return [
      clamp(
        Math.round(((e.clientX - r.x) * source.width) / r.width),
        0,
        source.width,
      ),
      clamp(
        Math.round(((e.clientY - r.y) * source.height) / r.height),
        0,
        source.height,
      ),
    ];
  }
  canvas.onpointerdown = (e) => {
    if (working) return;
    drag = position(e);
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const [x, y] = position(e);
    selection = {
      x: Math.min(x, drag[0]),
      y: Math.min(y, drag[1]),
      w: Math.abs(x - drag[0]),
      h: Math.abs(y - drag[1]),
    };
    render();
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    drag = null;
    if (selection && (selection.w < 10 || selection.h < 10)) selection = null;
    render();
  };
  $("clearCrop").onclick = () => {
    selection = null;
    render();
  };
  // Estimate text height from separated rows. Enlarging an already large
  // heading can reduce OCR accuracy. Uniformly small UI text benefits from 2×.
  function sampling(x, y, w, h) {
    const mini = document.createElement("canvas");
    const ratio = Math.min(1, 950 / w, 1100 / h);
    mini.width = Math.max(1, Math.round(w * ratio));
    mini.height = Math.max(1, Math.round(h * ratio));
    const c = mini.getContext("2d");
    c.drawImage(source, x, y, w, h, 0, 0, mini.width, mini.height);
    const { data } = c.getImageData(0, 0, mini.width, mini.height);
    const bands = [];
    let run = 0;
    for (let i = 0; i <= mini.height; i++) {
      let changes = 0;
      if (i < mini.height) {
        const start = i * mini.width * 4;
        for (let k = start + 4; k < start + 4 * mini.width; k += 4)
          if (Math.abs(data[k + 1] - data[k - 3]) > 38) changes++;
      }
      if (changes > Math.max(1, mini.width * 0.006)) run++;
      else {
        if (run >= 4 && run / ratio < 140) bands.push(run / ratio);
        run = 0;
      }
    }
    mini.width = mini.height = 0;
    if (!bands.length) return 2;
    bands.sort((a, b) => a - b);
    const median = bands[Math.floor(bands.length / 2)];
    return median >= 30 ? 1 : median >= 20 ? 1.5 : 2;
  }
  $("recognize").onclick = async () => {
    if (!source.width || working) return;
    const id = ++generation;
    setWork(true);
    $("scan").querySelector(".error").textContent = "";
    $("scanStatus").textContent = t(
      "Loading the local reader…",
      "正在加载本地识别引擎…",
    );
    const { x, y, w, h } = selection || {
      x: 0,
      y: 0,
      w: source.width,
      h: source.height,
    };
    const scale = Math.min(
      sampling(x, y, w, h),
      Math.sqrt(4800000 / (w * h)),
      4500 / Math.max(w, h),
    );
    const work = document.createElement("canvas");
    work.width = Math.round(w * scale) + 32;
    work.height = Math.round(h * scale) + 32;
    const c = work.getContext("2d");
    c.fillStyle = "#fff";
    c.fillRect(0, 0, work.width, work.height);
    c.drawImage(source, x, y, w, h, 16, 16, work.width - 32, work.height - 32);
    const error = t(
      "Could not read the image. Check the local assets and retry with a smaller crop.",
      "识别失败。请检查本地资源，尝试缩小框选范围。",
    );
    try {
      const png = await new Promise((resolve) =>
        work.toBlob(resolve, "image/png"),
      );
      if (!valid(id)) return;
      // A fresh worker gets a fresh engine instance. Keep only the cropped PNG
      // during bounded retries, and never start another worker after a lock.
      const lang = $("ocrLang").value;
      async function launch(attempt) {
        const image = await png.arrayBuffer();
        if (!valid(id)) return;
        const reader = new Worker("ocr-worker.js");
        worker = reader;
        const active = () => valid(id) && worker === reader;
        const retry = () => {
          if (!active()) return;
          if (attempt >= 2) return fail(error);
          reader.terminate();
          worker = null;
          $("scanStatus").textContent = t(
            "Restarting the local reader…",
            "正在重新启动本地识别引擎…",
          );
          clearTimeout(timer);
          timer = setTimeout(
            () => {
              if (valid(id))
                launch(attempt + 1).catch(() => {
                  if (valid(id)) fail(error);
                });
            },
            360 * (attempt + 1),
          );
        };
        timer = setTimeout(() => {
          if (active()) fail(error);
        }, 90000);
        reader.onerror = (e) => {
          e.preventDefault();
          retry();
        };
        reader.onmessage = ({ data }) => {
          if (!active()) return;
          if (data.error === "assets" || data.error === "initialize")
            return retry();
          if (data.error) return fail(error);
          if (data.stage) {
            $("scanStatus").textContent = t(
              "Reading the selected text on this device…",
              "正在本机识别框选的文字…",
            );
            return;
          }
          const body = data.text
            .trim()
            .replace(/(\p{Script=Han})[ \t]+(?=\p{Script=Han})/gu, "$1");
          if (!body)
            return fail(
              t(
                "No text found. Try a clearer image or switch language.",
                "未识别到文字。请尝试更清晰的图片或切换语言。",
              ),
            );
          clear();
          $("scan").close();
          editor(null, {
            name: t("Capture · ", "摘录 · ") + fullLabel.format(Date.now()),
            body,
            type: "screen",
          });
          $("editorTitle").textContent = t(
            "Review recognized text",
            "校对识别结果",
          );
          $("body").focus();
        };
        reader.postMessage({ image, lang }, [image]);
      }
      await launch(0);
    } catch {
      if (valid(id)) fail(error);
    } finally {
      work.width = work.height = 0;
    }
  };
  return { clear };
})();
