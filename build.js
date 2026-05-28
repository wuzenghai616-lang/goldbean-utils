// Simple build: copy src to dist
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
mkdirSync(__dirname + "/dist", { recursive: true });
copyFileSync(__dirname + "/src/index.js", __dirname + "/dist/index.js");
console.log("Built: dist/index.js ✓");
