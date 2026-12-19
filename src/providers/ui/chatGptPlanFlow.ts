import type * as vscode from "vscode";
import type { ChatGptPlan } from "../chatGptPlan";

type VsCode = Pick<typeof vscode, "env" | "Uri" | "window" | "ProgressLocation">;
export type ChatGptAction = "connect" | "disconnect" | "models";

export async function runChatGptAction(api: VsCode, plan: ChatGptPlan, action: ChatGptAction): Promise<void> {
  try {
    if (action === "disconnect") {
      const revoked = await plan.disconnect();
      if (!revoked) {
        await api.window.showWarningMessage("La sesión de AURA se borró. Revisa las conexiones en los ajustes de ChatGPT para confirmar la revocación.");
      }
      return;
    }
    if (action === "models") {
      await plan.refreshModels();
      return;
    }
    let anotherAccount = false;
    if (await plan.hasRegistration()) {
      const choices = ["Continuar con la cuenta anterior", "Usar otra cuenta"];
      const selected = await api.window.showQuickPick(choices, { title: "Cuenta de ChatGPT", ignoreFocusOut: true });
      if (selected === undefined) return;
      anotherAccount = selected === choices[1];
    }
    const proceed = "Continuar con ChatGPT";
    const consent = await api.window.showInformationMessage(
      "Conectar tu plan de ChatGPT con AURA",
      { modal: true, detail: "AURA guarda la sesión cifrada en este equipo. Al elegir ChatGPT en modo Manual, tus peticiones enmascaradas usan la cuota o los créditos de tu plan. Puedes desconectar el acceso desde Proveedores." },
      proceed,
    );
    if (consent !== proceed) return;
    const connected = await api.window.withProgress({
      location: api.ProgressLocation.Notification, title: "Conectar con ChatGPT en el navegador", cancellable: true,
    }, async (_progress, cancellation) => {
      const controller = new AbortController();
      const subscription = cancellation.onCancellationRequested(() => controller.abort());
      if (cancellation.isCancellationRequested) controller.abort();
      try {
        await plan.connect((url) => api.env.openExternal(api.Uri.parse(url.href)), controller.signal, anotherAccount);
        return true;
      } catch (error) {
        if (controller.signal.aborted) return false;
        throw error;
      } finally { subscription.dispose(); }
    });
    if (!connected) return;
    const manage = "Gestionar uso";
    const selected = await api.window.showInformationMessage(
      "AURA ya puede usar tu plan de ChatGPT. Selecciona Suscripción ChatGPT en el chat.",
      manage,
    );
    if (selected === manage) await api.env.openExternal(api.Uri.parse("https://chatgpt.com/settings/usage"));
  } catch {
    // Los errores de OAuth o del proveedor pueden contener datos de autenticación.
    await api.window.showErrorMessage(action === "connect"
      ? "No se pudo conectar ChatGPT. Comprueba en el navegador que la cuenta es elegible y que autorizaste usar tu plan."
      : "No se pudo completar la acción de ChatGPT. Inténtalo de nuevo desde Proveedores.");
  }
}
