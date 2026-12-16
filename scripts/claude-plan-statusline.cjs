#!/usr/bin/env node

const { execFile } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { mkdir, rename, rm, writeFile } = require("node:fs/promises");
const { homedir } = require("node:os");
const { join } = require("node:path");
const { promisify } = require("node:util");

const run = promisify(execFile);
const directory = join(homedir(), ".aura");
const filename = join(directory, "claude-plan-usage.json");

function windowFor(value) {
  const used = value?.used_percentage;
  const reset = value?.resets_at;
  if (!Number.isFinite(used) || used < 0 || used > 100 || !Number.isFinite(reset) || reset * 1000 <= Date.now()) return undefined;
  return { used_percentage: used, resets_at: reset };
}

async function main() {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > 1024 * 1024) return;
    chunks.push(chunk);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const fiveHour = windowFor(data?.rate_limits?.five_hour);
  const sevenDay = windowFor(data?.rate_limits?.seven_day);
  if (!fiveHour && !sevenDay) return;

  const { stdout } = await run("claude", ["auth", "status"], { timeout: 2000, maxBuffer: 16_384, windowsHide: true });
  const auth = JSON.parse(stdout);
  if (auth.loggedIn !== true || auth.authMethod !== "claude.ai") return;
  const plan = ["pro", "max", "max_5x", "max_20x", "ultra", "team", "enterprise"]
    .includes(auth.subscriptionType) ? auth.subscriptionType : undefined;
  const snapshot = {
    capturedAt: Date.now(),
    subscriptionType: plan,
    rateLimits: { five_hour: fiveHour, seven_day: sevenDay },
  };
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temporary = filename + "." + randomUUID();
  try {
    await writeFile(temporary, JSON.stringify(snapshot), { mode: 0o600, flag: "wx" });
    await rename(temporary, filename);
  } finally { await rm(temporary, { force: true }); }

  const labels = [];
  if (fiveHour) labels.push(`5h: ${Math.round(100 - fiveHour.used_percentage)} % disponible`);
  if (sevenDay) labels.push(`7d: ${Math.round(100 - sevenDay.used_percentage)} % disponible`);
  process.stdout.write(labels.join(" | ") + "\n");
}

main().catch(() => undefined);
