import { randomUUID } from "node:crypto";
import type * as vscode from "vscode";
import type { ProviderView } from "../providers/providersService";
import type { Chat } from "../persistence/chatStore";
import { parseSelectorMessage, type SavedChatAction } from "../chat/selectorMessages";
import type { MonthlyBudgetView } from "../providers/monthlyBudget";
import { supportsMonthlySpend, type SpendProvider } from "../providers/monthlySpend";

import { renderAccountEntry, renderHome, type Summary } from "./homeHtml";
export { renderHome } from "./homeHtml";

const allowed = new Set(["aura.history.focus", "aura.providers.add", "aura.providers.testConnection", "aura.providers.edit", "aura.providers.delete", "aura.chat.open", "aura.account.create", "aura.account.login", "aura.account.edit", "aura.account.delete", "aura.account.logout"]);

export function registerHomeView(api: typeof vscode, deps: {
  listProviders(): Promise<readonly ProviderView[]>;
  listChats(): Chat[];
  onChanged(listener: () => void): vscode.Disposable;
  onChatsChanged?(listener: () => void): vscode.Disposable;
  onChatAction?(action: SavedChatAction): Promise<void>;
  billing?: {
    read(provider: SpendProvider): Promise<MonthlyBudgetView>;
    configure(provider: SpendProvider): Promise<boolean>;
  };
  isSignedIn?(): Promise<boolean>;
  guestState?: { get(key: string): unknown; update(key: string, value: boolean): Thenable<void> };
}): vscode.Disposable[] {
  let guest = deps.guestState?.get("aura.home.guest") === true;
  let configuring = false;
  let configured = false;
  let activePage: "home" | "providers" | "account" | "history" = "home";
  let refresh: (() => void) | undefined;
  const registration = api.window.registerWebviewViewProvider("aura.home", {
    resolveWebviewView(view) {
      view.webview.options = { enableScripts: true };
      let generation = 0;
      let providerIds = new Set<string>();
      let signedIn = false;
      let lastSummaries: Summary[] = [];
      let lastChats: Chat[] = [];
      const configuringBilling = new Set<SpendProvider>();
      const currentBillingQueries = new Map<SpendProvider, symbol>();
      const update = async () => {
        const revision = ++generation;
        try {
          signedIn = await (deps.isSignedIn?.() ?? Promise.resolve(true));
          if (revision !== generation) return;
          if (!signedIn && !guest) { view.webview.html = renderAccountEntry(); return; }
          const providers = await deps.listProviders();
          if (revision !== generation) return;
          providerIds = new Set(providers.map((p) => p.id));
          const summaries: Summary[] = providers.map((p) => ({ id: p.id, name: p.name, status: p.maskedApiKey === undefined ? "missing" : p.status }));
          lastSummaries = summaries;
          lastChats = deps.listChats();
          view.webview.html = renderHome(summaries, lastChats, randomUUID(), signedIn, activePage);
        } catch {
          if (revision === generation) view.webview.html = renderHome(lastSummaries, lastChats, randomUUID(), signedIn, activePage, true);
        }
      };
      refresh = () => { void update(); };
      view.webview.onDidReceiveMessage(async (message: unknown) => {
        if (typeof message !== "object" || message === null) return;
        const billingAction = Reflect.get(message, "billingAction");
        if (billingAction === "refresh" || billingAction === "configure") {
          const provider = Reflect.get(message, "provider");
          if (!deps.billing || typeof provider !== "string" || !supportsMonthlySpend(provider) || !providerIds.has(provider)) return;
          const revision = generation;
          const publish = async (read: () => Promise<MonthlyBudgetView>) => {
            const query = Symbol();
            currentBillingQueries.set(provider, query);
            const result = await read();
            if (revision === generation && currentBillingQueries.get(provider) === query) {
              await view.webview.postMessage({ type: "monthlySpend", provider, result });
            }
          };
          const { billing } = deps;
          if (billingAction === "configure") {
            if (configuringBilling.has(provider)) return;
            configuringBilling.add(provider);
            try {
              if (!await billing.configure(provider)) return;
              await publish(() => billing.read(provider));
            } catch {
              await publish(async () => ({ status: "error" }));
            } finally { configuringBilling.delete(provider); }
          } else {
            await publish(() => billing.read(provider));
          }
          return;
        }
        const chatAction = parseSelectorMessage({ type: Reflect.get(message, "chatAction"), chatId: Reflect.get(message, "chatId") });
        if (chatAction && "chatId" in chatAction) {
          if (lastChats.some(({ id }) => id === chatAction.chatId)) await deps.onChatAction?.(chatAction);
          return;
        }
        const page = Reflect.get(message, "page");
        if (page === "home" || page === "providers" || page === "account" || page === "history") { activePage = page; return; }
        const command = Reflect.get(message, "command");
        if (command === "aura.home.retry") { refresh?.(); return; }
        if (command === "aura.home.guest") { guest = true; void Promise.resolve(deps.guestState?.update("aura.home.guest", true)).finally(() => refresh?.()); return; }
        if (command === "aura.home.setup") {
          configuring = true; configured = false;
          void Promise.resolve(api.commands.executeCommand("aura.providers.add")).finally(() => {
            configuring = false;
            if (configured) { guest = true; void deps.guestState?.update("aura.home.guest", true); }
            refresh?.();
          });
          return;
        }
        if (typeof command !== "string" || !allowed.has(command)) return;
        const needsProvider = ["aura.providers.testConnection", "aura.providers.edit", "aura.providers.delete"].includes(command);
        const provider = Reflect.get(message, "provider");
        if (needsProvider && (typeof provider !== "string" || !providerIds.has(provider))) return;
        void Promise.resolve(needsProvider ? api.commands.executeCommand(command, { id: provider }) : api.commands.executeCommand(command)).finally(() => {
          if (command === "aura.account.logout") guest = false;
          if (command.startsWith("aura.account.")) refresh?.();
        });
      });
      view.onDidChangeVisibility(() => { if (view.visible) refresh?.(); });
      view.onDidDispose(() => { refresh = undefined; generation++; });
      refresh();
    },
  });
  const disposables = [registration, deps.onChanged(() => { if (configuring) configured = true; refresh?.(); })];
  if (deps.onChatsChanged) disposables.push(deps.onChatsChanged(() => refresh?.()));
  return disposables;
}
