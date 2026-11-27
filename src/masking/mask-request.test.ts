import { describe, expect, it } from "vitest";
import { maskReply, maskRequest, unmaskRequest } from "./mask-secrets";

// Valores sintéticos construidos a partir de fragmentos.
const awsKey = "AKIA" + "EXAMPLE000000000";
const otherAwsKey = "ASIA" + "EXAMPLE000000001";
const password = "FaK3!" + "aZ9qN2";

const marker = (requestId: string, number: number) => `<SECRET_${requestId}_${number}>`;

describe("maskRequest", () => {
  it.each(["", "¿Cómo ordeno un array en TypeScript?", 'token = ${TOKEN}\n<SECRET_1>\r\n'])(
    "deja intacta una entrada sin secretos y no guarda mapeo (%j)",
    (input) => {
      const { requestId, content, mapping } = maskRequest(input);

      expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
      expect(content).toBe(input);
      expect(mapping.size).toBe(0);
      expect(unmaskRequest(content, mapping)).toBe(input);
    },
  );

  it("asigna un marcador propio a cada coincidencia y restaura el texto original", () => {
    const input = `AWS=${awsKey}\r\npassword = "${password}"\nAWS2=${otherAwsKey} 🔒 AWS=${awsKey}`;
    const { requestId, content, mapping } = maskRequest(input);

    expect(content).toBe(
      `AWS=${marker(requestId, 1)}\r\npassword = "${marker(requestId, 2)}"\n`
      + `AWS2=${marker(requestId, 3)} 🔒 AWS=${marker(requestId, 4)}`,
    );
    expect([...mapping]).toEqual([
      [marker(requestId, 1), awsKey],
      [marker(requestId, 2), password],
      [marker(requestId, 3), otherAwsKey],
      [marker(requestId, 4), awsKey],
    ]);
    expect(unmaskRequest(content, mapping)).toBe(input);
  });

  it("enmascara también los valores conocidos de peticiones anteriores", () => {
    const knownValue = "valor-inventado-sin-patron";
    const input = `usa ${knownValue} y ${awsKey}`;
    const { requestId, content, mapping } = maskRequest(input, [knownValue, ""]);

    expect(content).toBe(`usa ${marker(requestId, 1)} y ${marker(requestId, 2)}`);
    expect(unmaskRequest(content, mapping)).toBe(input);
  });
});

describe("unmaskRequest", () => {
  it("conserva los marcadores que no pertenecen al mapeo", () => {
    const { requestId, content, mapping } = maskRequest(awsKey);
    const foreign = marker("00000000-0000-0000-0000-000000000000", 1);

    expect(unmaskRequest(`${content} ${foreign} <SECRET_1> ${marker(requestId, 2)}`, mapping))
      .toBe(`${awsKey} ${foreign} <SECRET_1> ${marker(requestId, 2)}`);
  });
});

describe("aislamiento entre solicitudes", () => {
  it("usa identificadores y marcadores distintos aunque el texto sea el mismo", () => {
    const first = maskRequest(`AWS=${awsKey}`);
    const second = maskRequest(`AWS=${awsKey}`);

    expect(first.requestId).not.toBe(second.requestId);
    expect(first.content).not.toBe(second.content);
    expect([...first.mapping.keys()].some((key) => second.mapping.has(key))).toBe(false);
  });

  it("solo restaura los marcadores de la solicitud cuyo mapeo se usa", () => {
    const first = maskRequest(`AWS=${awsKey}`);
    const second = maskRequest(`AWS=${otherAwsKey}`);
    const combined = `${first.content} | ${second.content}`;

    expect(unmaskRequest(first.content, second.mapping)).toBe(first.content);
    expect(unmaskRequest(combined, first.mapping)).toBe(`AWS=${awsKey} | ${second.content}`);
    expect(unmaskRequest(combined, second.mapping)).toBe(`${first.content} | AWS=${otherAwsKey}`);
  });
});

describe("maskReply", () => {
  it("deja intacta una respuesta sin secretos ni valores conocidos", () => {
    const { mapping } = maskRequest(`AWS=${awsKey}`);

    expect(maskReply("Respuesta sin datos sensibles", mapping)).toBe("Respuesta sin datos sensibles");
  });

  it("reutiliza los marcadores de la solicitud para los valores repetidos y permite restaurarlos", () => {
    const { requestId, mapping } = maskRequest(`AWS=${awsKey} password = "${password}"`);
    const reply = `Rota ${awsKey}; la contraseña "${password}" y de nuevo x${awsKey}x`;
    const masked = maskReply(reply, mapping);

    expect(masked).toBe(
      `Rota ${marker(requestId, 1)}; la contraseña "${marker(requestId, 2)}" y de nuevo x${marker(requestId, 1)}x`,
    );
    expect(unmaskRequest(masked, mapping)).toBe(reply);
  });

  it("enmascara con marcadores nuevos los secretos que no estaban en la solicitud", () => {
    const { mapping } = maskRequest(`AWS=${awsKey}`);
    const masked = maskReply(`Otra clave: ${otherAwsKey}`, mapping);

    expect(masked).toBe("Otra clave: <SECRET_1>");
    expect(unmaskRequest(masked, mapping)).toBe(masked);
  });
});
