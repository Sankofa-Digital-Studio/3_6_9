const { spawnSync } = require("node:child_process");
const path = require("node:path");

const tailwindBin = process.platform === "win32"
  ? path.join(process.cwd(), "node_modules", ".bin", "tailwindcss.cmd")
  : path.join(process.cwd(), "node_modules", ".bin", "tailwindcss");

const result = spawnSync(
  tailwindBin,
  ["-i", "./src/tailwind.css", "-o", "./assets/tailwind.css", "--minify"],
  {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      BROWSERSLIST_IGNORE_OLD_DATA: "1",
    },
  }
);

process.exit(result.status ?? 1);

