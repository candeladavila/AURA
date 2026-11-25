import { formatWithOptions } from "node:util";
import { expect, it, vi } from "vitest";
import { maskSecrets } from "./mask-secrets";

interface MaskingCase {
  readonly id: string;
  readonly input: string;
  readonly expected: string;
  readonly secretValues: readonly string[];
}

// Los valores son sintéticos y se construyen a partir de fragmentos.
const awsKey = "AKIA" + "FICTICIO00000001";
const githubToken = "ghp" + "_" + "Demo123XyZ".repeat(4);
const password = "FaK3!" + "aZ9qN2";
const slackSecret = "FicticioAb12".repeat(2);
const slackChannel = "https://hooks.slack.com/services/TFAKE0091/BFAKE0092/";
const jwt = ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiJkZW1vIn0", "FirmaFicticia"].join(".");
const privateKey = [
  "-----BEGIN " + "PRIVATE KEY-----",
  "BloqueFicticio1234567890",
  "OtroFragmentoInventado",
  "-----END " + "PRIVATE KEY-----",
].join("\n");
const overlappingPassword = `inicio!${awsKey}!fin`;

function withoutSecrets(id: string, input: string): MaskingCase {
  return { id, input, expected: input, secretValues: [] };
}

const dataset: readonly MaskingCase[] = [
  {
    id: "despliegue con AWS y GitHub y saltos CRLF",
    input: [
      "¿Por qué falla el despliegue? 🔒",
      `export AWS_ACCESS_KEY_ID=${awsKey}`,
      `const token = "${githubToken}";`,
      'console.log("Preparando el despliegue");',
    ].join("\r\n"),
    expected: [
      "¿Por qué falla el despliegue? 🔒",
      "export AWS_ACCESS_KEY_ID=<SECRET_1>",
      'const token = "<SECRET_2>";',
      'console.log("Preparando el despliegue");',
    ].join("\r\n"),
    secretValues: [awsKey, githubToken],
  },
  {
    id: "configuración JSON con un secreto y una referencia",
    input: `Revisa esta configuración:\n{"password":"${password}","apiKey":"\${API_KEY}","debug":true}`,
    expected: 'Revisa esta configuración:\n{"password":"<SECRET_1>","apiKey":"${API_KEY}","debug":true}',
    secretValues: [password],
  },
  {
    id: "URL con contraseña y datos de conexión",
    input: `Conexión local: postgres://aura:${password}@db.example.test:5432/aura?sslmode=require`,
    expected: "Conexión local: postgres://aura:<SECRET_1>@db.example.test:5432/aura?sslmode=require",
    secretValues: [password],
  },
  {
    id: "webhook con identificadores de equipo y canal",
    input: `La notificación falla al hacer POST a ${slackChannel}${slackSecret}\n¿Qué reviso?`,
    expected: `La notificación falla al hacer POST a ${slackChannel}<SECRET_1>\n¿Qué reviso?`,
    secretValues: [slackSecret],
  },
  {
    id: "JWT dentro de una cabecera de autorización",
    input: `Estoy depurando esta petición:\nAuthorization: Bearer ${jwt}\nAccept: application/json`,
    expected: "Estoy depurando esta petición:\nAuthorization: Bearer <SECRET_1>\nAccept: application/json",
    secretValues: [jwt],
  },
  {
    id: "clave privada de varias líneas",
    input: `Explica el formato de este bloque:\n${privateKey}\nFin del ejemplo.`,
    expected: "Explica el formato de este bloque:\n<SECRET_1>\nFin del ejemplo.",
    secretValues: [privateKey],
  },
  {
    id: "patrones solapados en una contraseña entre comillas",
    input: `const password = "${overlappingPassword}"; // eliminar este valor`,
    expected: 'const password = "<SECRET_1>"; // eliminar este valor',
    secretValues: [overlappingPassword, awsKey],
  },
  {
    id: "secreto repetido junto a marcadores preexistentes",
    input: `Conserva <SECRET_1>; compara ${awsKey} con <SECRET_3> y después con ${awsKey}.`,
    expected: "Conserva <SECRET_1>; compara <SECRET_2> con <SECRET_3> y después con <SECRET_4>.",
    secretValues: [awsKey],
  },
  withoutSecrets(
    "referencias de entorno y marcadores literales",
    'API_KEY=${API_KEY}\nconst token = "$TOKEN";\nconst password = "<tu-clave>";\n<SECRET_1>',
  ),
  withoutSecrets(
    "contraseñas de ejemplo y ya enmascaradas",
    'PASSWORD=changeme\nconst password = "********";\nDEBUG=true',
  ),
  withoutSecrets(
    "prefijos de clave incompletos en un diagnóstico",
    "El ejemplo usa AKIAFICTICIO, ghp_corto y sk-demo. Revisa el README.",
  ),
  withoutSecrets(
    "direcciones sin contraseña y clave publicable",
    "https://example.test:8080/ruta?x=1\npostgres://aura@db.example.test/aura\npk_test_Ficticio1234567890ABCDEF",
  ),
  withoutSecrets(
    "pregunta y código sin datos sensibles",
    '¿Cómo valido un token?\nconst buildId = "9da73b51f01a0f95e7d6fa90";\nconsole.info(buildId);',
  ),
];

const logMethods = ["log", "info", "warn", "error", "debug"] as const;

it.each(dataset)("enmascara el prompt etiquetado: $id", ({ input, expected, secretValues }) => {
  const spies = logMethods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  try {
    const masked = maskSecrets(input);
    const logs = spies.flatMap((spy) => spy.mock.calls.map((args) =>
      formatWithOptions({ depth: null, maxStringLength: null, maxArrayLength: null }, ...args),
    )).join("\n");

    for (const [index, value] of secretValues.entries()) {
      const label = `Valor etiquetado ${index + 1}`;
      expect(masked.includes(value), `${label} presente en la salida`).toBe(false);
      const escaped = JSON.stringify(value).slice(1, -1);
      expect(logs.includes(value) || logs.includes(escaped), `${label} presente en los logs`).toBe(false);
    }

    expect(masked).toBe(expected);
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
});
