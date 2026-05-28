import { context } from "esbuild";
import { cpSync, mkdirSync, existsSync, watch } from "fs";
import { join } from "path";

const root = new URL("..", import.meta.url).pathname.replace(/^\//, "");
const dest = join(root, "com.keyupdown.macro.sdPlugin");

function copyAssets() {
  function copyIfExists(src, dst) {
    if (existsSync(src)) {
      mkdirSync(dst, { recursive: true });
      cpSync(src, dst, { recursive: true });
    }
  }
  copyIfExists(join(root, "ui"), join(dest, "ui"));
  copyIfExists(join(root, "imgs"), join(dest, "imgs"));
}

const ctx = await context({
  entryPoints: ["src/plugin.ts"],
  bundle: true,
  platform: "node",
  target: "node20",
  outfile: `${dest}/bin/plugin.js`,
  external: [
    "child_process", "fs", "path", "os", "url",
    "http", "https", "net", "tls", "crypto",
    "stream", "util", "events", "buffer", "assert", "zlib"
  ],
});

await ctx.watch();
copyAssets();
console.log("Watching for changes...");

// Watch UI and imgs folders
for (const folder of ["ui", "imgs"]) {
  const src = join(root, folder);
  if (existsSync(src)) {
    watch(src, { recursive: true }, () => {
      copyAssets();
      console.log("Assets updated.");
    });
  }
}
