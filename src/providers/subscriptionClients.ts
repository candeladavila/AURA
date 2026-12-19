import { spawn } from "node:child_process";
import { open } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fromClaudeSnapshot, fromCodexAccount, type SubscriptionProvider, type SubscriptionUsage } from "./subscriptionUsage";
export { ChatGptPlan } from "./chatGptPlan";

type Reply = { id?: number; result?: unknown; error?: unknown };
const maxOutput = 1024 * 1024;
const unavailable: SubscriptionUsage = { status: "unavailable" };

function readCodexUsage(): Promise<SubscriptionUsage> {
  return new Promise((resolve) => {
    const process = spawn("codex", ["app-server", "--listen", "stdio://"], {
      cwd: homedir(), stdio: ["pipe", "pipe", "ignore"], windowsHide: true,
    });
    const lines = createInterface({ input: process.stdout });
    let account: unknown;
    let received = 0;
    let state: 1 | 2 | 3 | "done" = 1;
    const finish = (result: SubscriptionUsage) => {
      if (state === "done") return;
      state = "done";
      clearTimeout(timer);
      lines.close();
      process.stdin.destroy();
      process.kill();
      resolve(result);
    };
    const timer = setTimeout(() => finish(unavailable), 8_000);
    const send = (method: string, id?: number, params?: object) => {
      process.stdin.write(JSON.stringify({ method, id, params }) + "\n");
    };
    process.once("error", () => finish(unavailable));
    process.once("exit", () => finish(unavailable));
    process.stdin.once("error", () => finish(unavailable));
    process.stdout.once("error", () => finish(unavailable));
    process.stdout.on("data", (chunk: Buffer) => {
      received += chunk.length;
      if (received > maxOutput) finish(unavailable);
    });
    lines.on("line", (line) => {
      let reply: Reply;
      try { reply = JSON.parse(line) as Reply; } catch { return; }
      if (reply?.id !== state) return;
      if (state === 1 && !reply.error) {
        state = 2;
        send("initialized");
        send("account/read", 2, { refreshToken: false });
      } else if (state === 2 && !reply.error) {
        account = reply.result;
        const info = fromCodexAccount(account, undefined, Date.now());
        if (info.status !== "available") { finish(info); return; }
        state = 3;
        send("account/rateLimits/read", 3);
      } else if (state === 3) {
        finish(fromCodexAccount(account, reply.result, Date.now()));
      } else {
        finish(unavailable);
      }
    });
    send("initialize", 1, { clientInfo: { name: "aura", title: "AURA", version: "0.0.1" } });
  });
}

async function readClaudeUsage(): Promise<SubscriptionUsage> {
  const file = await open(join(homedir(), ".aura", "claude-plan-usage.json"), "r");
  try {
    // El exportador escribe únicamente metadatos de cuota y el reconocimiento del plan.
    const info = await file.stat();
    if (!info.isFile() || info.size > 4096) return unavailable;
    const buffer = Buffer.alloc(4097);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    if (bytesRead > 4096) return unavailable;
    return fromClaudeSnapshot(JSON.parse(buffer.toString("utf8", 0, bytesRead)), Date.now());
  } finally { await file.close(); }
}

export async function readSubscriptionUsage(provider: SubscriptionProvider): Promise<SubscriptionUsage> {
  try {
    return await (provider === "chatgpt" ? readCodexUsage() : readClaudeUsage());
  } catch {
    return unavailable;
  }
}
