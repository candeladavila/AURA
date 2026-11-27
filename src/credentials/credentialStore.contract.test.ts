import { afterEach, beforeEach, expect, it } from "vitest";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { sendPrompt, type PromptRequest } from "../chat/sendPrompt";
import { SecretStorageCredentialStore, type SecretStorageLike } from "./secretStorageCredentialStore";

// Prueba de contrato entre HU09-T04 (almacén) y HU02-T01 (envío): el flujo autorizado
// usa la clave guardada para autenticar la petición y la interfaz solo ve la enmascarada.

const origin = "https://proveedor.invalid";
const path = "/v1/chat/completions";
const request: PromptRequest = {
  provider: { id: "proveedor-simulado", chatCompletionsUrl: origin + path },
  model: "modelo-de-prueba",
  prompt: "Hola" as PromptRequest["prompt"],
};
// Clave inventada: nunca uses claves reales en las pruebas.
const testKey = "sk-test-FAKE-" + "000000000000a1b2";
const originalDispatcher = getGlobalDispatcher();
let agent: MockAgent;

function fakeSecretStorage(): SecretStorageLike {
  const entries = new Map<string, string>();
  return {
    get: async (key) => entries.get(key),
    store: async (key, value) => void entries.set(key, value),
    delete: async (key) => void entries.delete(key),
  };
}

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
});

afterEach(async () => {
  setGlobalDispatcher(originalDispatcher);
  await agent.close();
});

it("sendPrompt autentica la petición con la clave guardada en el almacén", async () => {
  const store = new SecretStorageCredentialStore(fakeSecretStorage());
  await store.saveApiKey(request.provider.id, testKey);
  agent.get(origin)
    .intercept({ path, method: "POST", headers: { authorization: `Bearer ${testKey}` } })
    .reply(200, { choices: [{ message: { content: "Respuesta" } }] });

  await expect(sendPrompt(request, store)).resolves.toBe("Respuesta");
  agent.assertNoPendingInterceptors();
  await expect(store.getMaskedApiKey(request.provider.id)).resolves.toBe("••••••••a1b2");
});
