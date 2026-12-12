const { spawnSync } = require("node:child_process");
const path = require("node:path");

const packagePath = require.resolve("tailwindcss/package.json");
const { bin } = require(packagePath);
const tailwindCli = path.resolve(path.dirname(packagePath), bin.tailwindcss);
const result = spawnSync(
  process.execPath,
  [tailwindCli, "-i", "./src/tailwind.css", "-o", "./assets/tailwind.css", "--minify"],
  {
    stdio: "inherit",
    env: { ...process.env, BROWSERSLIST_IGNORE_OLD_DATA: "1" },
  }
);

if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
