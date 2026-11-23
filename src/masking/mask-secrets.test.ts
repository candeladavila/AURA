import { expect, it } from "vitest";
import { maskSecrets } from "./mask-secrets";
import type { PromptRequest } from "../chat/sendPrompt";
import type { Message } from "../persistence/chatStore";

const fakeAwsId = "AKIA" + "EXAMPLE000000000";

it("conserva el texto circundante y sustituye todas las coincidencias por orden", () => {
  const input = `🔒 AWS=${fakeAwsId}\r\npassword = "Ejemplo9!X"\r\nAWS=${fakeAwsId}`;
  const masked: PromptRequest["prompt"] & Message["content"] = maskSecrets(input);

  expect(masked).toBe('🔒 AWS=<SECRET_1>\r\npassword = "<SECRET_2>"\r\nAWS=<SECRET_3>');
});

it.each(["", '  password = "changeme"\r\n', "token = ${TOKEN}\n<SECRET_1>"])(
  "devuelve intacto el texto sin coincidencias (%j)",
  (input) => expect(maskSecrets(input)).toBe(input),
);

it("cubre todo el tramo cuando coinciden un patrón específico y uno genérico", () => {
  expect(maskSecrets(`password = "inicio!${fakeAwsId}!fin"`)).toBe('password = "<SECRET_1>"');
  expect(maskSecrets(`password = "${fakeAwsId}"`)).toBe('password = "<SECRET_1>"');
});

it("evita colisiones con marcadores que ya estaban en el prompt", () => {
  const masked = maskSecrets(`<SECRET_1> ${fakeAwsId} <SECRET_3> ${fakeAwsId}`);

  expect(masked).toBe("<SECRET_1> <SECRET_2> <SECRET_3> <SECRET_4>");
  expect(maskSecrets(masked)).toBe(masked);
});
