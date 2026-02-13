#!/usr/bin/env node
const { spawn } = require("child_process");
const path = require("path");

const args = process.argv.slice(2);
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const cypressBin = path.join(__dirname, "..", "node_modules", "cypress", "bin", "cypress");
const child = spawn(process.execPath, [cypressBin, ...args], {
  stdio: "inherit",
  env
});

child.on("exit", (code) => process.exit(code ?? 1));
child.on("error", () => process.exit(1));
