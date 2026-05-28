/**
 * Generates PNG icons from SVG sources.
 * Requires: npm install -D sharp
 * Run once: node scripts/generate-icons.mjs
 */
import { readFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

let sharp;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.error("Please install sharp first: npm install -D sharp");
  process.exit(1);
}

const icons = [
  { src: "imgs/plugin/icon.svg", sizes: [72, 144], outName: "imgs/plugin/icon" },
  { src: "imgs/actions/key-macro/action.svg", sizes: [72, 144], outName: "imgs/actions/key-macro/action" },
  { src: "imgs/actions/key-macro/state.svg", sizes: [72, 144], outName: "imgs/actions/key-macro/state" },
  { src: "imgs/actions/updown-logic/action.svg", sizes: [72, 144], outName: "imgs/actions/updown-logic/action" },
  { src: "imgs/actions/updown-logic/state0.svg", sizes: [72, 144], outName: "imgs/actions/updown-logic/state0" },
  { src: "imgs/actions/updown-logic/state1.svg", sizes: [72, 144], outName: "imgs/actions/updown-logic/state1" },
];

for (const { src, sizes, outName } of icons) {
  const svgPath = join(root, src);
  const svgBuffer = readFileSync(svgPath);

  for (const [i, size] of sizes.entries()) {
    const suffix = i === 0 ? "" : `@${i + 1}x`;
    const outPath = join(root, `${outName}${suffix}.png`);
    mkdirSync(dirname(outPath), { recursive: true });
    await sharp(svgBuffer).resize(size, size).png().toFile(outPath);
    console.log(`Generated: ${outName}${suffix}.png (${size}×${size})`);
  }
}

console.log("Done.");
