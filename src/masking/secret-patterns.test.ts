import { describe, expect, it } from "vitest";

import { SECRET_PATTERNS, matchSecrets, type SecretPatternId } from "./secret-patterns";

// Todos los secretos de este archivo son inventados (AGENTS.md). Se construyen
// concatenando trozos para que los escáneres de secretos no los confundan con
// credenciales reales.
const join = (...parts: string[]): string => parts.join("");

interface Examples {
  /** Texto de entrada y valor secreto que debe extraerse de él. */
  readonly matches: ReadonlyArray<{ readonly text: string; readonly secret: string }>;
  /** Textos en los que el patrón no debe encontrar nada. */
  readonly discards: readonly string[];
}

const awsKeyId = join("AKIA", "IOSFODNN7", "EXAMPLE");
const pemBlock = (label: string, body: string): string =>
  join("-----BEGIN ", label, "-----\n", body, "\n-----END ", label, "-----");
const rsaKey = pemBlock("RSA PRIVATE KEY", "MIIEfakeKEYbodyNOTreal0123456789abcdef\nZm9vYmFyYmF6cXV4");
const pkcs8Key = pemBlock("PRIVATE KEY", "MIIfakePKCS8");
const opensshKey = pemBlock("OPENSSH PRIVATE KEY", "b3BlbnNzaC1rZXktdjEAAAAfakeNOTreal");

// Cabecera {"alg":"HS256","typ":"JWT"}, carga {"sub":"1234567890"} y firma inventada.
const jwtHeader = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";
const jwtPayload = "eyJzdWIiOiIxMjM0NTY3ODkwIn0";
const jwt = join(jwtHeader, ".", jwtPayload, ".", "fAkE-SiGnAtUrE_0123456789abcdef");
// Token sin firma (alg "none"): sigue dando acceso en servicios mal configurados.
const unsignedJwt = join("eyJhbGciOiJub25lIn0", ".", jwtPayload, ".");

const anthropicKey = join("sk-ant-", "api03-", "fAkEkEy0123456789_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-0123456789xyzAA");
const openaiProjectKey = join("sk-", "proj-", "FaKe0123456789abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJ");
const openaiLegacyKey = join("sk-", "FaKe0123456789abcdefT3BlbkFJghijklmnopqrstuvwx");
const googleKey = join("AIza", "SyFAKE0123456789abcdefghij_klmnopqr");

// Valor aleatorio genérico (entropía alta) para las asignaciones sin prefijo conocido.
const randomValue = join("hX9kL2", "mQ7vRz", "4TpW");
// Empieza por "$" pero no es una referencia: contiene otros símbolos.
const dollarValue = join("$uper", "S3cr3t!", "X9q");
const awsTemporaryKeyId = join("ASIA", "Q3EGRJXY7LQEXAMP");
const githubServerToken = join("ghs", "_", "Z9y8X7w6V5u4T3s2R1q0P9o8N7m6L5k4J3i2");
const githubClassic = join("ghp", "_", "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8");
const githubFineGrained = join("github", "_pat_", "11ABCDEFG0aB3dE5gH7jK9", "_", "mN1pQ3sT5v".repeat(5), "wXyZ01234");

// `satisfies Record<SecretPatternId, Examples>` obliga a que cada patrón del
// catálogo tenga ejemplos de coincidencia y de descarte (criterio de la issue #7).
const EXAMPLES = {
  "aws-access-key-id": {
    matches: [
      { text: `aws_access_key_id = ${awsKeyId}`, secret: awsKeyId },
      { text: `"${awsTemporaryKeyId}"`, secret: awsTemporaryKeyId },
    ],
    discards: [
      join("AKIA", "IOSFODNN7"), // demasiado corta
      join("AKIA", "iosfodnn7example"), // minúsculas
      join("XAKIA", "IOSFODNN7", "EXAMPLE", "X"), // dentro de otra palabra
    ],
  },
  "github-token": {
    matches: [
      { text: `export GITHUB_TOKEN=${githubClassic}`, secret: githubClassic },
      { text: `token: ${githubFineGrained}\n`, secret: githubFineGrained },
      { text: `(${githubServerToken})`, secret: githubServerToken },
      { text: `${githubClassic}_suffix`, secret: githubClassic }, // seguido de "_"
    ],
    discards: [
      join("ghp", "_", "short123"), // demasiado corto
      join("ghx", "_", "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8"), // prefijo inexistente
      "git push origin github_pat_handling", // texto normal
    ],
  },
  "generic-quoted-assignment": {
    matches: [
      { text: `const password = "${randomValue}";`, secret: randomValue },
      { text: `{"apiKey": "${randomValue}", "debug": true}`, secret: randomValue },
      { text: `client_secret='${randomValue}'`, secret: randomValue },
      { text: `headers = { "X-Auth-Token" => "${randomValue}" }`, secret: randomValue },
      { text: `password = "${dollarValue}"`, secret: dollarValue }, // empieza por "$" sin ser una referencia
    ],
    discards: [
      `password = "changeme"`, // baja entropía: valor de ejemplo
      `password = "********"`, // ya enmascarado
      `password: "\${DB_PASSWORD}"`, // referencia a variable
      `password: "$DB_PASSWORD"`, // referencia a variable de shell
      `apiKey: "<your-api-key>"`, // marcador de posición
      `const password = process.env.DB_PASSWORD;`, // sin valor literal
      `const name = "${randomValue}";`, // el nombre no sugiere un secreto
    ],
  },
  "generic-unquoted-assignment": {
    matches: [
      { text: `DB_PASSWORD=${randomValue}`, secret: randomValue },
      { text: `export SECRET_KEY=${randomValue}\nDEBUG=true`, secret: randomValue },
      { text: `database:\n  password: ${randomValue}\n`, secret: randomValue },
      { text: `oauth.client-secret = ${randomValue}`, secret: randomValue },
    ],
    discards: [
      `PASSWORD=changeme`, // baja entropía
      `PASSWORD=\${DB_PASSWORD}`, // referencia a variable
      `password: getPasswordFromVault()`, // llamada, no valor literal
      `const token = ${randomValue}`, // código, no fichero de configuración
      `USERNAME=${randomValue}`, // el nombre no sugiere un secreto
    ],
  },
  "private-key": {
    matches: [
      { text: `Mi clave:\n${rsaKey}\n¿Por qué falla?`, secret: rsaKey },
      { text: `key = """${opensshKey}"""`, secret: opensshKey },
      { text: pkcs8Key, secret: pkcs8Key },
    ],
    discards: [
      pemBlock("PUBLIC KEY", "MIIBfakePUBLICkey"), // clave pública
      pemBlock("CERTIFICATE", "MIIDfakeCERT"), // certificado
      join("-----BEGIN ", "RSA PRIVATE KEY-----\nMIIEtruncada"), // bloque sin cierre
      "Genera una private key con ssh-keygen", // solo se menciona
    ],
  },
  jwt: {
    matches: [
      { text: `Authorization: Bearer ${jwt}`, secret: jwt },
      { text: `curl -H "token: ${unsignedJwt}" https://api.example.com`, secret: unsignedJwt },
    ],
    discards: [
      join(jwtHeader, ".", jwtPayload), // faltan la firma y su separador
      join(jwtHeader, ".", "notJsonPayload", ".", "sig"), // la carga no es JSON en base64url
      "El prefijo eyJ indica JSON en base64", // solo se menciona
    ],
  },
  "url-credentials": {
    matches: [
      { text: `DATABASE_URL=postgres://aura:${randomValue}@db.example.com:5432/aura`, secret: randomValue },
      { text: `mongodb+srv://admin:${join("S3cr", "eta")}@cluster0.example.net/test`, secret: join("S3cr", "eta") },
      { text: `git clone https://oauth2:${randomValue}@gitlab.example.com/grupo/repo.git`, secret: randomValue },
      { text: `redis://default:${join("p@ss", "W0rd")}@cache.example.com`, secret: join("p@ss", "W0rd") }, // "@" sin codificar
    ],
    discards: [
      "postgres://aura@db.example.com/aura", // sin contraseña
      "https://example.com:8080/ruta?x=1", // puerto, no credenciales
      "postgres://aura:\${DB_PASSWORD}@db.example.com/aura", // referencia a variable
      "Escribe usuario:clave@host en la URL", // sin esquema
    ],
  },
  "anthropic-api-key": {
    matches: [{ text: `ANTHROPIC_API_KEY=${anthropicKey}`, secret: anthropicKey }],
    discards: [
      join("sk-ant-", "api03-", "corta"), // demasiado corta
      "Las claves de Anthropic empiezan por sk-ant-", // solo se menciona
    ],
  },
  "openai-api-key": {
    matches: [
      { text: `client = OpenAI(api_key="${openaiProjectKey}")`, secret: openaiProjectKey },
      { text: `OPENAI_API_KEY=${openaiLegacyKey}`, secret: openaiLegacyKey },
    ],
    discards: [
      anthropicKey, // es de Anthropic, la cubre su propio patrón
      "pip install sk-learn-extra", // nombre de paquete
      join("sk-", "proj-", "corta123"), // demasiado corta
    ],
  },
  "google-api-key": {
    matches: [{ text: `?key=${googleKey}&q=madrid`, secret: googleKey }],
    discards: [
      join("AIza", "SyFAKE0123"), // demasiado corta
      join("AIza", "SyFAKE0123456789abcdefghij_klmnopqEXTRA"), // demasiado larga
    ],
  },
} satisfies Record<SecretPatternId, Examples>;

describe("catálogo de patrones", () => {
  it("contiene exactamente los patrones que tienen ejemplos", () => {
    expect(SECRET_PATTERNS.map((pattern) => pattern.id).sort()).toEqual(Object.keys(EXAMPLES).sort());
  });

  it("no repite identificadores", () => {
    const ids = SECRET_PATTERNS.map((pattern) => pattern.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe.each(SECRET_PATTERNS.map((pattern) => [pattern.id, pattern] as const))(
  "patrón %s",
  (id, pattern) => {
    const examples: Examples = EXAMPLES[id];

    it("tiene al menos un ejemplo de coincidencia y uno de descarte", () => {
      expect(examples.matches.length).toBeGreaterThan(0);
      expect(examples.discards.length).toBeGreaterThan(0);
    });

    it.each(examples.matches)("detecta el secreto en $text", ({ text, secret }) => {
      const found = matchSecrets(pattern, text);

      expect(found.map((m) => m.value)).toEqual([secret]);
      expect(text.slice(found[0]!.start, found[0]!.end)).toBe(secret);
    });

    it.each(examples.discards)("descarta %s", (text) => {
      expect(matchSecrets(pattern, text)).toEqual([]);
    });
  },
);

describe("matchSecrets", () => {
  const aws = SECRET_PATTERNS.find((pattern) => pattern.id === "aws-access-key-id")!;
  const otherKey = join("AKIA", "ZZZZZZZZ", "EXAMPLE2");

  it("devuelve todas las coincidencias en orden de aparición, con sus posiciones", () => {
    const text = `a=${awsKeyId}\nb=${otherKey}`;

    expect(matchSecrets(aws, text)).toEqual([
      { patternId: "aws-access-key-id", start: 2, end: 22, value: awsKeyId },
      { patternId: "aws-access-key-id", start: 25, end: 45, value: otherKey },
    ]);
  });

  it("da el mismo resultado si se llama varias veces con el mismo patrón", () => {
    const text = `key=${awsKeyId}`;

    expect(matchSecrets(aws, text)).toEqual(matchSecrets(aws, text));
    expect(matchSecrets(aws, text)).toHaveLength(1);
  });
});

describe("rendimiento", () => {
  // Un prompt puede incluir ficheros enteros; un patrón con backtracking
  // catastrófico bloquearía la extensión.
  const adversarialInputs = {
    "palabra clave repetida": "password".repeat(1_000),
    "nombre con varias palabras clave": "my_token_secret_password_".repeat(320),
    "bloque alfanumérico": "a".repeat(8_000),
    "asignaciones sin cerrar": 'api_key = "'.repeat(700),
  };

  it.each(Object.entries(adversarialInputs))("procesa 8 KB de %s en menos de 200 ms", (_, text) => {
    const started = performance.now();
    for (const pattern of SECRET_PATTERNS) {
      matchSecrets(pattern, text);
    }
    expect(performance.now() - started).toBeLessThan(200);
  });
});
