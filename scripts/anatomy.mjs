import { mkdir, writeFile } from "node:fs/promises";
import { build, createPattern, frameAt } from "../dist/index.js";

const WIDTH = 880;
const HEIGHT = 480;
const MODULE_SIZE = 10;
const CODE_X = 30;
const CODE_Y = 30;
const QUIET_ZONE = 1;
const LEGEND_X = 440;
const TEXT_X = 480;
const FONT_FAMILY = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";

const ZONES = [
  {
    classes: [0],
    strong: "#475569",
    pale: "#e2e8f0",
    title: "Fixed patterns",
    description: "Finder squares, timing, alignment, format. Never change.",
  },
  {
    classes: [1],
    strong: "#2563eb",
    pale: "#dbeafe",
    title: "Your data",
    description: "Mode, length and the bytes of your text. Never change.",
  },
  {
    classes: [2, 4],
    strong: "#ea580c",
    pale: "#ffedd5",
    title: "Filler",
    description: "Unused padding bytes. Your animation draws here.",
  },
  {
    classes: [3],
    strong: "#7c3aed",
    pale: "#ede9fe",
    title: "Error correction",
    description: "Reed–Solomon bytes. Calculated again each frame.",
  },
];

const CLASS_TO_ZONE = new Map();
ZONES.forEach((zone, zoneIndex) => {
  for (const moduleClass of zone.classes) {
    CLASS_TO_ZONE.set(moduleClass, zoneIndex);
  }
});

const L = build({ text: "https://example.com", ecl: "M", minVersion: 5 });
const modules = frameAt(L, createPattern("wave"), 0.6);
const codeSize = (L.size + 2 * QUIET_ZONE) * MODULE_SIZE;
const codeCentreY = CODE_Y + codeSize / 2;
const caption = `Version ${L.version} · ${L.size}×${L.size} modules · level ${L.ecl} · "https://example.com" · one frame of the wave pattern`;

function escapeXml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function colourAt(x, y) {
  const index = y * L.size + x;
  const zoneIndex = CLASS_TO_ZONE.get(L.cls[index]);
  if (zoneIndex === undefined) {
    throw new Error(`Unknown module class ${L.cls[index]} at ${x},${y}.`);
  }
  const zone = ZONES[zoneIndex];
  return modules[index] === 1 ? zone.strong : zone.pale;
}

const rects = [
  `<rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>`,
  `<rect x="${CODE_X}" y="${CODE_Y}" width="${codeSize}" height="${codeSize}" fill="#ffffff"/>`,
];

for (let y = 0; y < L.size; y++) {
  let x = 0;
  while (x < L.size) {
    const colour = colourAt(x, y);
    let end = x + 1;
    while (end < L.size && colourAt(end, y) === colour) {
      end++;
    }
    const rectX = CODE_X + (x + QUIET_ZONE) * MODULE_SIZE;
    const rectY = CODE_Y + (y + QUIET_ZONE) * MODULE_SIZE;
    rects.push(
      `<rect x="${rectX}" y="${rectY}" width="${(end - x) * MODULE_SIZE}" height="${MODULE_SIZE}" fill="${colour}"/>`,
    );
    x = end;
  }
}

const rowHeight = 46;
const rowGap = 24;
const legendHeight = ZONES.length * rowHeight + (ZONES.length - 1) * rowGap;
const legendY = codeCentreY - legendHeight / 2;
const text = [];

ZONES.forEach((zone, index) => {
  const y = legendY + index * (rowHeight + rowGap);
  const swatchY = y + 9;
  const cell = 14;
  rects.push(
    `<rect x="${LEGEND_X}" y="${swatchY}" width="${cell}" height="${cell}" fill="${zone.strong}"/>`,
    `<rect x="${LEGEND_X + cell}" y="${swatchY}" width="${cell}" height="${cell}" fill="${zone.pale}"/>`,
    `<rect x="${LEGEND_X}" y="${swatchY + cell}" width="${cell}" height="${cell}" fill="${zone.pale}"/>`,
    `<rect x="${LEGEND_X + cell}" y="${swatchY + cell}" width="${cell}" height="${cell}" fill="${zone.strong}"/>`,
  );
  text.push(
    `<text x="${TEXT_X}" y="${y + 16}" font-size="16" font-weight="700">${escapeXml(zone.title)}</text>`,
    `<text x="${TEXT_X}" y="${y + 40}" font-size="13" fill="#475569">${escapeXml(zone.description)}</text>`,
  );
});

text.push(
  `<text x="${CODE_X}" y="456" font-size="12" fill="#64748b">${escapeXml(caption)}</text>`,
);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" font-family="${FONT_FAMILY}" fill="#0f172a">
<title>Anatomy of an animated QR code</title>
<g shape-rendering="crispEdges">
${rects.join("\n")}
</g>
${text.join("\n")}
</svg>
`;

const outputDirectory = new URL("../docs/", import.meta.url);
const outputFile = new URL("../docs/qr-anatomy.svg", import.meta.url);
await mkdir(outputDirectory, { recursive: true });
await writeFile(outputFile, svg, "utf8");
console.log(`Wrote docs/qr-anatomy.svg (${WIDTH}×${HEIGHT}).`);
