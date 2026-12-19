import story from "./storyData.json";

const amount = story.amountMAD.toLocaleString("en-US", { minimumFractionDigits: 2 });
const cyan = "#67ebff", white = "#f1fbff", amber = "#ffc180";
const turn = 2 * Math.PI;

function ease(x: number) {
  const p = Math.max(0, Math.min(1, x));
  return p * p * (3 - 2 * p);
}

// Two hypothetical paths leave the same proposed control. Neither is a logged decision.
export function drawAdvisor(c: CanvasRenderingContext2D, t: number) {
  c.save();
  const phase = (a: number, b: number) => ease((t - a) / (b - a));
  const incoming = phase(.08, .34);
  const scan = phase(.33, .56);
  const pass = phase(.53, .78);
  const review = phase(.63, .89);

  function text(x: number, y: number, s: string, size: number, color = white,
                align: CanvasTextAlign = "left", mono = false) {
    c.fillStyle = color;
    c.font = mono ? size + 'px "JetBrains Mono", monospace' : '500 ' + size + 'px "DM Sans", sans-serif';
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillText(s, x, y);
  }
  function light(x: number, y: number, radius: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color + "ba");
    g.addColorStop(.33, color + "32");
    g.addColorStop(1, color + "00");
    c.fillStyle = g;
    c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }
  function arc(x: number, y: number, radius: number, color: string, line: number, start = 0, end = turn) {
    c.strokeStyle = color;
    c.lineWidth = line;
    c.beginPath();
    c.arc(x, y, radius, start, end);
    c.stroke();
  }
  function documentAt(x: number, y: number, scale: number, color: string, tilt: number) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.rotate(tilt);
    light(0, 0, 154, color);
    for (let i = 2; i >= 0; i--) {
      c.save();
      c.translate(-i * 9, i * 6);
      c.beginPath();
      c.moveTo(-46, -68); c.lineTo(18, -68); c.lineTo(50, -36);
      c.lineTo(50, 68); c.lineTo(-46, 68); c.closePath();
      const g = c.createLinearGradient(-50, -68, 50, 68);
      g.addColorStop(0, color + "bc");
      g.addColorStop(.38, "#0b2758e6");
      g.addColorStop(1, color + "66");
      c.fillStyle = g;
      c.fill();
      c.strokeStyle = i ? color + "99" : white;
      c.lineWidth = i ? 2 : 3;
      c.stroke();
      c.restore();
    }
    c.beginPath(); c.moveTo(18, -67); c.lineTo(18, -36); c.lineTo(49, -36);
    c.fillStyle = white; c.fill();
    c.fillRect(-29, -47, 28, 8);
    for (let j = 0; j < 4; j++) c.fillRect(-29, -14 + j * 13, j === 3 ? 38 : 62, 3);
    c.fillStyle = color;
    c.fillRect(6, 44, 27, 6);
    c.restore();
  }
  function filament(x: number, y: number, endX: number, endY: number, color: string, progress: number) {
    const d = endX - x;
    c.save();
    c.globalCompositeOperation = "lighter";
    const wave = c.createLinearGradient(x, 0, endX, 0);
    wave.addColorStop(0, color + "24");
    wave.addColorStop(progress, color + "49");
    wave.addColorStop(Math.min(1, progress + .03), color + "0b");
    wave.addColorStop(1, color + "08");
    c.strokeStyle = wave;
    c.lineWidth = 1.35;
    for (let j = 0; j < 36; j++) {
      const theta = j * .176 + 11 * t;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x + d * .37, y + 60 * Math.sin(theta),
        endX - d * .37, endY + 83 * Math.sin(theta * 2 + t * 6), endX, endY);
      c.stroke();
    }
    c.restore();
  }

  text(88, 106, "A proposed rule for small orders", 47);
  text(1448, 106, story.caseId, 30, cyan, "right", true);
  text(238, 251, amount + " MAD", 43, white, "center");
  text(238, 620, "Below 5,000 MAD", 32, cyan, "center");
  text(675, 227, "Budget check", 35, white, "center");
  text(675, 653, "Split order check", 35, white, "center");

  filament(238, 439, 675, 439, cyan, incoming);
  filament(675, 439, 1073, 280, cyan, pass);
  filament(675, 439, 1073, 595, amber, review);
  arc(238, 439, 96, cyan + "54", 2);
  arc(238, 439, 9, white, 2);

  // A rotating reticle with a horizontal scan across the arriving order.
  arc(675, 439, 154, cyan + "6c", 2);
  arc(675, 439, 130, cyan + "5a", 2);
  for (let i = 0; i < 60; i++) {
    const a = i * turn / 60 + t;
    arc(675, 439, 142, cyan + "9e", i % 5 === 0 ? 14 : 5, a, a + .014);
  }
  arc(675, 439, 159, cyan, 5, -.25 * turn, -.25 * turn + scan * turn);
  const theta = 10 * t;
  arc(675, 439, 132, white, 3, theta, theta + .88);
  c.save();
  c.globalAlpha = 1 - phase(.54, .62);
  documentAt(238 + 437 * incoming, 439, .94 + .16 * incoming, cyan, .18 * Math.sin(incoming * Math.PI));
  c.restore();
  if (scan > 0 && scan < 1) {
    const y = 344 + 190 * scan;
    light(675, y, 105, cyan);
    c.fillStyle = white;
    c.fillRect(580, y - 2, 190, 4);
  }
  c.save();
  c.globalAlpha = phase(.56, .66);
  c.fillStyle = "#062245";
  c.beginPath();
  c.moveTo(675, 369); c.lineTo(745, 439);
  c.lineTo(675, 509); c.lineTo(605, 439);
  c.closePath();
  c.fill();
  c.strokeStyle = cyan;
  c.lineWidth = 3;
  c.stroke();
  text(675, 439, "?", 56, white, "center");
  c.restore();

  for (const [p, dest, color, condition, outcome] of [
    [pass, 280, cyan, "Checks pass", "Fast track"],
    [review, 595, amber, "Exception", "Manual review"],
  ] as const) {
    const x = 675 + 398 * p;
    const y = 439 + (dest - 439) * ease(p);
    arc(1073, dest, 80, color + "64", 2);
    c.save();
    c.globalAlpha = .52 + .48 * ease(p * 1.6);
    text(1180, dest - 24, condition, 31, color);
    text(1180, dest + 25, outcome, 39);
    c.globalAlpha = ease(p * 6);
    documentAt(x, y, .65 + .13 * p, color, Math.sign(dest - 439) * .27 * Math.sin(Math.PI * p));
    c.restore();
  }
  text(768, 765, "Keep manual sign-off during the trial.", 34, white, "center");
  c.restore();
}
