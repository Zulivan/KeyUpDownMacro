import { cpSync, mkdirSync, existsSync } from "fs";
import { join } from "path";

const root = new URL("..", import.meta.url).pathname.replace(/^\//, "");
const dest = join(root, "com.keyupdown.macro.sdPlugin");

function copyIfExists(src, dst) {
  if (existsSync(src)) {
    mkdirSync(dst, { recursive: true });
    cpSync(src, dst, { recursive: true });
    console.log(`Copied: ${src} → ${dst}`);
  }
}

copyIfExists(join(root, "ui"), join(dest, "ui"));
copyIfExists(join(root, "imgs"), join(dest, "imgs"));
console.log("Assets copied.");
