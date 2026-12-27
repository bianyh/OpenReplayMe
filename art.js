// Small engraved landscapes, drawn from the date and type of the selected entry.
function engraving(entry) {
  const day = new Date(entry.date).getDate();
  const colors = {
    note: ["#e2ecdb", "#749b7d", "#185842", "#ee965a"],
    file: ["#e0e9ee", "#7299ac", "#26566f", "#eaa25d"],
    clip: ["#f5e5cd", "#bf855f", "#873f2c", "#e87545"],
    screen: ["#e7e5ef", "#968eb1", "#514b7e", "#ca785b"],
  };
  const [sky, far, ink, sun] = colors[entry.type];
  const path = (s, color, width = 1, fill = "none") =>
    `<path d="${s}" stroke="${color}" stroke-width="${width}" fill="${fill}" stroke-linecap="round"/>`;
  const random = (i) => Math.abs(Math.sin(i * 76.27 + day) * 5742) % 1;
  const peak = 112 + (day % 16) * 7;
  let picture = `<rect width="460" height="156" fill="${sky}"/><circle cx="${peak + 86}" cy="52" r="26" fill="${sun}"/>`;
  for (let j = 0; j < 3; j++) {
    const ridge = Array.from({ length: 94 }, (_, i) => {
      const x = i * 5;
      const y =
        76 +
        j * 13 -
        23 * Math.sin(i / 10 + j * 3 + day * 0.2) -
        14 * Math.cos(i / 6.8 + 1.6 * j) -
        4 * random(i + 106 * j);
      return [x, Math.round(Math.min(y, 109))];
    });
    picture +=
      `<g opacity="${[0.36, 0.76, 1][j]}">` +
      path(
        "M0 112L" + ridge.map(([x, y]) => x + " " + y).join("L") + "L466 112Z",
        "none",
        0,
        j === 2 ? ink : far,
      );
    for (const [i, [x, y]] of ridge.entries())
      if (i % 2 === 0) picture += path(`M${x} ${y}l-6 10`, sky, 0.6);
    picture += "</g>";
  }
  for (let i = 0; i < 135; i++) {
    const x = Math.floor(random(310 + i) * 460),
      y = 115 + Math.floor(random(580 + i) * 45);
    picture += path(
      `M${x} ${y}h${Math.floor(5 + 17 * random(i))}`,
      Math.abs(x - peak - 78) < 28 ? sun : far,
      0.8,
    );
  }
  for (let i = 0; i < 7; i++) {
    const x = 222 + Math.round(random(95 + i) * 140),
      y = 12 + Math.round(random(35 + i) * 28);
    picture += path(`M${x} ${y}q5 -1 7 3q2 -5 9 -5`, ink, 1.35);
  }
  for (let i = 0; i < 17; i++) {
    const x = i < 9 ? i * 10 : 390 + (i - 9) * 10;
    const y = 120 + Math.round(random(i) * 20);
    const h = Math.round((y - 58) * (0.35 + 0.72 * random(i + 71)));
    picture += path(`M${x} ${y}v-${h}`, ink, 1.7);
    for (let j = 2; j <= 9; j++) {
      const w = 1.5 * j;
      picture += path(
        `M${x - w} ${y - h + (j * h) / 12}l${w} -${j * 1.2}l${w} ${j * 1.2}l-${w} -2Z`,
        ink,
        0.65,
        ink,
      );
    }
  }
  picture += path(
    "M0 122Q55 116 133 153L145 158H0ZM460 115Q407 119 361 148L312 158H460Z",
    ink,
    1,
    ink,
  );
  return `<svg aria-hidden="true" class="etch" viewBox="0 0 460 156" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">${picture}</svg>`;
}
