import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public", { recursive: true });
for (const file of ["index.html", "style.css", "script.js", "assets"]) {
  cpSync(file, `public/${file}`, { recursive: true });
}
