import { randomUUID } from "node:crypto";
import type * as vscode from "vscode";
import type { ProviderView } from "../providers/providersService";
import type { Chat } from "../persistence/chatStore";
import { parseSelectorMessage, type SavedChatAction } from "../chat/selectorMessages";
import type { MonthlyBudgetView } from "../providers/monthlyBudget";
import { supportsMonthlySpend, type SpendProvider } from "../providers/monthlySpend";
import { isSubscriptionProvider, type SubscriptionProvider, type SubscriptionUsage } from "../providers/subscriptionUsage";
import type { ChatGptAction } from "../providers/ui/chatGptPlanFlow";
import type { ChatGptPlanView } from "../providers/chatGptPlan";

import { renderAccountEntry, renderHome, type Summary } from "./homeHtml";
import type { BillingPanelState } from "./monthlySpendHtml";
export { renderHome } from "./homeHtml";

const allowed = new Set(["aura.history.focus", "aura.providers.add", "aura.providers.testConnection", "aura.providers.edit", "aura.providers.delete", "aura.chat.open", "aura.account.create", "aura.account.login", "aura.account.edit", "aura.account.delete", "aura.account.logout", "aura.incidents.open"]);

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
  subscriptions?: {
    read(provider: SubscriptionProvider): Promise<SubscriptionUsage>;
    manage(provider: SubscriptionProvider): PromiseLike<unknown>;
    chatGpt?: {
      supported(): boolean;
      view(): Promise<ChatGptPlanView | undefined>;
      act(action: ChatGptAction): Promise<void>;
    };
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
      const billingStates = new Map<SpendProvider, BillingPanelState>();
      const subscriptionStates = new Map<SubscriptionProvider, SubscriptionUsage>();
      let connecting = false;
      let disposed = false;
      const postBilling = (provider: SpendProvider, result: BillingPanelState) =>
        view.webview.postMessage({ type: "monthlySpend", provider, result });
      const postChatGptConnection = async () => {
        const chatGpt = deps.subscriptions?.chatGpt;
        if (!chatGpt) return;
        const supported = chatGpt.supported();
        const connection = supported ? await chatGpt.view().catch(() => undefined) : undefined;
        if (!disposed) await view.webview.postMessage({
          type: "chatGptConnection", supported, connected: connection !== undefined,
          modelCount: connection?.models.length, accountHint: connection?.accountHint,
        });
      };
      const update = async () => {
        const revision = ++generation;
        try {
          signedIn = await (deps.isSignedIn?.() ?? Promise.resolve(true));
          if (revision !== generation) return;
          if (!signedIn && !guest) { view.webview.html = renderAccountEntry(); return; }
          const providers = await deps.listProviders();
          if (revision !== generation) return;
          providerIds = new Set(providers.map((p) => p.id));
          for (const id of billingStates.keys()) {
            if (providerIds.has(id)) continue;
            billingStates.delete(id);
            currentBillingQueries.delete(id);
          }
          const summaries: Summary[] = providers.map((p) => ({ id: p.id, name: p.name, status: p.maskedApiKey === undefined ? "missing" : p.status }));
          lastSummaries = summaries;
          lastChats = deps.listChats();
          view.webview.html = renderHome(summaries, lastChats, randomUUID(), signedIn, activePage, false, billingStates, subscriptionStates);
        } catch {
          if (revision === generation) view.webview.html = renderHome(lastSummaries, lastChats, randomUUID(), signedIn, activePage, true, billingStates, subscriptionStates);
        }
      };
      refresh = () => { void update(); };
      view.webview.onDidReceiveMessage(async (message: unknown) => {
        if (typeof message !== "object" || message === null) return;
        const subscriptionAction = Reflect.get(message, "subscriptionAction");
        if (subscriptionAction === "connect" || subscriptionAction === "disconnect" || subscriptionAction === "models") {
          const chatGpt = deps.subscriptions?.chatGpt;
          if (!chatGpt?.supported() || connecting || Reflect.get(message, "provider") !== "chatgpt") return;
          connecting = true;
          try { await chatGpt.act(subscriptionAction); }
          finally { connecting = false; await postChatGptConnection(); }
          return;
        }
        if (subscriptionAction === "refresh" || subscriptionAction === "manage") {
          const provider = Reflect.get(message, "provider");
          const { subscriptions } = deps;
          if (!subscriptions || !isSubscriptionProvider(provider)) return;
          if (subscriptionAction === "manage") {
            await subscriptions.manage(provider);
          } else if (subscriptionStates.get(provider)?.status !== "loading") {
            subscriptionStates.set(provider, { status: "loading" });
            const result = await subscriptions.read(provider).catch(() => ({ status: "unavailable" } as const));
            if (!disposed) {
              subscriptionStates.set(provider, result);
              await view.webview.postMessage({ type: "subscriptionUsage", provider, result });
            }
          }
          return;
        }
        if (Reflect.get(message, "type") === "homeReady") {
          // La respuesta puede llegar mientras el webview está cargando un HTML nuevo.
          for (const [provider, result] of billingStates) void postBilling(provider, result);
          for (const [provider, result] of subscriptionStates) {
            void view.webview.postMessage({ type: "subscriptionUsage", provider, result });
          }
          await postChatGptConnection();
          return;
        }
        const billingAction = Reflect.get(message, "billingAction");
        if (billingAction === "refresh" || billingAction === "configure") {
          const provider = Reflect.get(message, "provider");
          if (!deps.billing || typeof provider !== "string" || !supportsMonthlySpend(provider) || !providerIds.has(provider)) return;
          const publish = async (read: () => Promise<MonthlyBudgetView>) => {
            if (!providerIds.has(provider)) return;
            const query = Symbol();
            currentBillingQueries.set(provider, query);
            const loading = { status: "loading" } as const;
            billingStates.set(provider, loading);
            void postBilling(provider, loading);
            const result = await read().catch(() => ({ status: "error" } as const));
            if (currentBillingQueries.get(provider) === query) {
              currentBillingQueries.delete(provider);
              billingStates.set(provider, result);
              await postBilling(provider, result);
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
      view.onDidDispose(() => {
        disposed = true; refresh = undefined; generation++;
        currentBillingQueries.clear(); billingStates.clear(); subscriptionStates.clear();
      });
      refresh();
    },
  });
  const disposables = [registration, deps.onChanged(() => { if (configuring) configured = true; refresh?.(); })];
  if (deps.onChatsChanged) disposables.push(deps.onChatsChanged(() => refresh?.()));
  return disposables;
}
