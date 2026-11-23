# Claves habituales que faltan en el catálogo de secretos

- **Pregunta:** ¿qué otros tipos de clave pega con frecuencia un desarrollador en un prompt de IA y se pueden detectar con un patrón barato y fiable, además de los que ya tiene [`secret-patterns.ts`](../../src/masking/secret-patterns.ts)?
- **Fecha:** 2026-11-18.
- **Criterios de selección:**
  1. Uso frecuente entre desarrolladores que trabajan con asistentes de IA. Se priorizan proveedores de IA y herramientas de desarrollo.
  2. Prefijo o formato distintivo y documentado, que permita una regex lineal (sin cuantificadores anidados, compatible con `RegExp` de JS) con pocos falsos positivos.
  3. Formato confirmado en una fuente primaria: documentación oficial, especificación de la API o código fuente oficial. Lo que solo aparece en [gitleaks](https://github.com/gitleaks/gitleaks/blob/master/config/gitleaks.toml) o [TruffleHog](https://github.com/trufflesecurity/trufflehog/tree/main/pkg/detectors) se marca como **no confirmado en fuente oficial**.

Ningún ejemplo de este documento es una clave real. Los ejemplos de prueba se describen como concatenaciones, igual que en [`secret-patterns.test.ts`](../../src/masking/secret-patterns.test.ts).

## Resumen

| Proveedor | Prefijo/formato | Longitud/charset | Regex propuesta | Confianza | Fuente |
| :--- | :--- | :--- | :--- | :--- | :--- |
| OpenRouter | `sk-or-v1-` | 64 hex minúsculas (73 en total) | `\bsk-or-v1-[0-9a-f]{64}(?![A-Za-z0-9_-])` | alta | [Docs OpenRouter][or] |
| Hugging Face | `hf_` | 34 alfanuméricos (no confirmado) | `\bhf_[A-Za-z0-9]{34}(?![A-Za-z0-9])` | alta | [Docs HF][hf], [SDK][hf-sdk] |
| Docker Hub | `dckr_pat_`, `dckr_oat_` | `[A-Za-z0-9_-]`, 27/32 (no confirmado) | `\bdckr_(?:pat\|oat)_[A-Za-z0-9_-]{20,}` | alta | [API Hub][docker-api] |
| GitLab | `glpat-` (y `gldt-`, `glrt-`, `glrtr-`, `glptt-`) | ≥ 20, sufijo opcional `.xxxxxxxxx` | `\bgl(?:pat\|dt\|rtr?\|ptt)-[A-Za-z0-9_-]{20,}(?:\.[0-9a-z]{9})?` | alta | [Docs GitLab][gitlab] |
| npm | `npm_` | 36 alfanuméricos, CRC32 al final | `\bnpm_[A-Za-z0-9]{36}(?![A-Za-z0-9])` | alta | [Changelog GitHub][npm] |
| PyPI | `pypi-AgE…` | macaroon base64url, > 100 | `\bpypi-AgE[A-Za-z0-9_=-]{50,}` | alta | [Código Warehouse][pypi-src] |
| Stripe | `sk_live_`, `sk_test_`, `rk_live_`, `rk_test_` | alfanumérico, longitud no documentada | `\b[rs]k_(?:live\|test)_[A-Za-z0-9]{20,}` | alta | [Docs Stripe][stripe] |
| Slack (tokens) | `xoxb-`, `xoxp-`, `xapp-`, `xoxe.xapp-`, `xwfp-` | secciones separadas por `-` | `\b(?:xox[bp]\|(?:xoxe\.)?xapp\|xwfp)-[A-Za-z0-9-]{20,}` | alta | [Docs Slack][slack] |
| Slack (webhook) | `https://hooks.slack.com/services/T…/B…/…` | último tramo de 24 | `\bhttps://hooks\.slack(?:-gov)?\.com/services/T[A-Z0-9]+/B[A-Z0-9]+/[A-Za-z0-9]{24}(?![A-Za-z0-9])` | alta | [Docs Slack][slack-hook] |
| Groq | `gsk_` | 52 alfanuméricos | `\bgsk_[A-Za-z0-9]{40,}` | media | no confirmado en fuente oficial |
| xAI (Grok) | `xai-` | 80 `[A-Za-z0-9_]` | `\bxai-[A-Za-z0-9_]{70,}` | media | no confirmado en fuente oficial |

En la tabla, `\|` es solo el escape de Markdown; en el código es `|`. Todas las regex tienen un prefijo fijo seguido de una única clase de caracteres con un solo cuantificador, así que se evalúan en tiempo lineal. Se comprobaron con Node: coinciden con los ejemplos sintéticos descritos abajo y procesan 24 KB de entrada adversaria en unos milisegundos.

## Recomendadas

### OpenRouter (`sk-or-v1-`)

- **Formato:** la documentación oficial lo define: "`sk-or-v1-` followed by 64 lowercase hexadecimal characters (73 characters in total)". OpenRouter es partner de secret scanning de GitHub ([OpenRouter][or]).
- **Ejemplo sintético:** `join("sk-or-", "v1-", "0123456789abcdef".repeat(4))`.
- **Solape:** antes de añadir este patrón lo detectaba `openai-api-key` y lo informaba como OpenAI, porque `sk-or-v1-…` cumple `sk-` + 32 o más caracteres. Se resolvió añadiendo `or-` al lookahead negativo de OpenAI: `\bsk-(?!ant-|or-)(?:proj-|svcacct-|admin-)?…`.
- **Falsos positivos:** prácticamente nulos, porque exige un prefijo con versión y 64 hex exactos.

### Hugging Face (`hf_`)

- **Formato:** la documentación de tokens usa `access_token = "hf_..."` ([HF][hf]) y el SDK oficial `huggingface_hub` distingue los tokens de Hugging Face por `startswith("hf_")` ([código][hf-sdk]). La longitud de 34 caracteres tras el prefijo solo está en gitleaks (`hf_` + 34 letras) y TruffleHog (34 alfanuméricos): **no confirmado en fuente oficial**.
- **Ejemplo sintético:** `join("hf", "_", "FaKe".repeat(8), "xy")` (34 caracteres tras `hf_`).
- **Solape:** ninguno.
- **Falsos positivos:** identificadores como `hf_token` o `hf_hub_download` no llegan a 34 alfanuméricos seguidos. Si se quiere tolerar un cambio de longitud, usar `{34,}` en lugar de `{34}`. Los tokens de organización antiguos (`api_org_`) se dejan fuera porque están en desuso.

### Docker Hub (`dckr_pat_`, `dckr_oat_`)

- **Formato:** la guía de tokens de Docker no documenta el formato, pero la especificación oficial de la API de Docker Hub usa `dckr_pat_` para tokens personales y `dckr_oat_` para tokens de organización en sus ejemplos ([API Hub][docker-api]). Las longitudes (27 caracteres `[A-Za-z0-9_-]` para PAT y 32 para OAT) vienen de TruffleHog: **no confirmado en fuente oficial**. gitleaks no tiene regla para Docker.
- **Regex:** se usa un mínimo de 20 en lugar de la longitud exacta porque el prefijo ya es muy distintivo y la longitud no está documentada.
- **Ejemplo sintético:** `join("dckr", "_pat_", "FaKe0123456789abcdefghijk_-")`.
- **Solape y falsos positivos:** ninguno conocido.

### GitLab (`glpat-` y otros `gl*-`)

- **Formato:** la tabla oficial de prefijos lista `glpat-` (tokens personales, de proyecto, de grupo y de suplantación), `gldt-` (deploy), `glrt-`/`glrtr-` (runner) y `glptt-` (trigger), entre otros ([GitLab][gitlab]). La guía de PAT dice que un token creado por programa "must be 20 characters long" ([GitLab PAT][gitlab-pat]). El sufijo de los tokens *routable* (`.` + 9 caracteres) solo está en gitleaks: **no confirmado en fuente oficial**; por eso es opcional en la regex.
- **Ejemplo sintético:** `join("glpat", "-", "FaKe0123456789abcdefgh", ".01", "abcdefg")`.
- **Límites:** en instalaciones propias el prefijo de los PAT es configurable; un prefijo personalizado no se detecta. Se excluyen los tokens efímeros (`glcbt-`) y los poco habituales (`glft-`, `glimt-`, `glagent-`…).

### npm (`npm_`)

- **Formato:** el changelog oficial anuncia que los tokens "now start with an identifiable prefix" `npm_` y que "the last six characters of the tokens consist of CRC32 checksum, which is encoded in Base62" ([GitHub Changelog][npm]). La longitud total de 36 tras el prefijo viene de gitleaks: **no confirmado en fuente oficial**. Ojo: la página [About access tokens][npm-docs] aún describe los tokens como "a hexadecimal string" (formato antiguo, UUID de 36 caracteres sin prefijo, que no se puede detectar por formato).
- **Ejemplo sintético:** `join("npm", "_", "FaKe0123456789".repeat(2), "abcdefgh")`.
- **Falsos positivos:** variables como `npm_config_registry` tienen guiones bajos y no llegan a 36 alfanuméricos seguidos.

### PyPI (`pypi-`)

- **Formato:** el código de Warehouse (el servidor de PyPI) serializa los tokens como `f"pypi-{m.serialize()}"` y busca filtraciones con `pypi-[A-Za-z0-9-_=]+` ([services.py][pypi-src], [utils.py][pypi-leak]). El tramo `AgE` es el inicio de un macaroon v2 serializado en base64url (versión `0x02` y campo de ubicación `0x01`); gitleaks fija `pypi-AgEIcHlwaS5vcmc`, que es `AgE` + la ubicación `pypi.org`. Exigir solo `AgE` cubre también TestPyPI. Esta derivación es propia y está contrastada con gitleaks.
- **Ejemplo sintético:** `join("pypi-", "AgEIcHlwaS5vcmc", "FaKe0123456789".repeat(4))`.
- **Falsos positivos:** muy bajos; `pypi-` solo con texto normal detrás (nombres de paquete como `pypi-server`) no cumple `AgE` + 50 caracteres.

### Stripe (`sk_live_`, `rk_live_`, `sk_test_`, `rk_test_`)

- **Formato:** la documentación oficial dice que las claves de modo activo empiezan por `pk_live_`, `rk_live_` y `sk_live_`, y las de prueba por `pk_test_`, `rk_test_` y `sk_test_` ([Stripe][stripe]). No documenta la longitud.
- **Regex:** se dejan fuera las publicables (`pk_`), que Stripe considera seguras de exponer. Se incluyen las de prueba porque siguen dando acceso a la cuenta de pruebas. La nueva clave de organización `sk_org_` no se incluye hasta conocer su formato.
- **Ejemplo sintético:** `join("sk", "_live_", "FaKe0123456789abcdefghij")`.
- **Solape:** ninguno con OpenAI: Stripe usa `_` tras `sk` y OpenAI usa `-`.

### Slack (tokens y webhooks entrantes)

- **Formato de los tokens:** la documentación oficial dice que los tokens de bot empiezan por `xoxb-`, los de usuario por `xoxp-`, los de app por `xapp-`, los de app rotatorios por `xoxe.xapp-` y los de workflow por `xwfp-`; las secciones van separadas por `-` y el secreto es la última, normalmente de 32 caracteres ([Slack][slack]).
- **Formato del webhook:** la documentación muestra `https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXXXXXX` y advierte que "your webhook URL contains a secret"; GovSlack usa `slack-gov.com` ([Slack webhooks][slack-hook]).
- **Ejemplos sintéticos:** `join("xoxe.", "xapp-", "1-A0FAKE-0123456789-abcdef")` y `join("https://hooks.slack.com/services/", "TFAKE0001/", "BFAKE0002/", "FaKe0123456789abcdefghij")`.
- **Solape:** el webhook no tiene `usuario:contraseña@`, así que no lo cubre `url-credentials`. Se puede devolver como `secret` solo el último tramo para conservar la URL en el prompt.
- **Falsos positivos:** el marcador de la documentación (`XXXX…`) también se enmascara; es inofensivo.

### Groq (`gsk_`) — no confirmado en fuente oficial

- **Formato:** ni la documentación de Groq (incluido `llms-full.txt`) ni sus SDK oficiales de Python y TypeScript mencionan `gsk_`. Solo lo confirman guías de terceros y TruffleHog (`gsk_` + 52 alfanuméricos). GitHub lo lista como `groq_api_key` en sus [patrones de secret scanning][gh-scan], pero sin formato. gitleaks no tiene regla.
- **Regex:** mínimo de 40 en lugar de 52 para tolerar cambios de longitud; el prefijo es raro fuera de este uso.
- **Ejemplo sintético:** `join("gsk", "_", "FaKe0123".repeat(6), "wxyz")`.
- **Recomendación:** añadirlo por su frecuencia en proyectos de IA, documentando que el formato es empírico.

### xAI (`xai-`) — no confirmado en fuente oficial

- **Formato:** la documentación de xAI (`docs.x.ai/llms-full.txt`) solo menciona el prefijo `xai-client-secret.` para tokens efímeros, no el de las API Keys. `xai-` + 80 `[A-Za-z0-9_]` viene de TruffleHog. GitHub lo lista como `xai_api_key` ([secret scanning][gh-scan]).
- **Regex:** mínimo de 70 caracteres; así no coinciden nombres como `xai-org`, `xai-sdk` o `@xai-official/grok`.
- **Ejemplo sintético:** `join("xai", "-", "FaKe0123456789".repeat(5), "abcdefghij")`.

## Descartados

- **DeepSeek:** su documentación oficial no muestra el formato de la clave. TruffleHog usa `sk-` + 32 alfanuméricos en minúscula, pero solo si la palabra `deepseek` aparece cerca: el formato no basta para distinguirla. Ya la detecta `openai-api-key` (cumple `sk-` + 32), aunque la informa como OpenAI. **Recomendación:** no crear patrón; cambiar la descripción de `openai-api-key` a "API Key con prefijo `sk-` (OpenAI o compatible)", ya anotado en los falsos positivos de [patrones-de-secretos.md](../patrones-de-secretos.md).
- **Mistral:** las claves no tienen prefijo (32 alfanuméricos, según terceros). Solo se detectan como asignación genérica (`MISTRAL_API_KEY=…`).
- **Google Gemini:** según Google, "every Gemini API key is associated with a Google Cloud project" ([AI Studio][gemini]); son claves de Google Cloud y ya las cubre `google-api-key` (`AIza`). Esa página no documenta el prefijo.
- **Azure (OpenAI y otros):** claves hex de 32 caracteres sin prefijo; indistinguibles de un hash o un ID por formato.
- **Twilio:** las API Keys (`SK` + 32 hex) chocan con cualquier hex de 32 precedido de `SK`, y el SID de cuenta (`AC…`) no es secreto por sí solo. Riesgo de falsos positivos alto y poco uso en flujos de IA.
- **SendGrid (`SG.`):** prefijo distintivo, pero fuera del foco (correo transaccional) y formato confirmado solo con gitleaks. Buen candidato para una segunda tanda.
- **Tokens de Docker Swarm y otros prefijos de GitLab (`glcbt-`, `glft-`…):** raros en prompts o de vida corta.
- **Ya cubiertos:** AWS, GitHub, Anthropic, OpenAI y Google.

## Fuentes

- OpenRouter, *Authentication*: <https://openrouter.ai/docs/api/reference/authentication>
- Hugging Face, *User access tokens*: <https://huggingface.co/docs/hub/security-tokens>
- `huggingface_hub`, comprobaciones de `startswith("hf_")`: <https://github.com/huggingface/huggingface_hub/blob/main/src/huggingface_hub/inference/_providers/_common.py>
- Docker Hub API (OpenAPI), ejemplos `dckr_pat_` y `dckr_oat_`: <https://docs.docker.com/reference/api/hub/latest.yaml>
- Docker, *Personal access tokens* (sin formato): <https://docs.docker.com/security/access-tokens/personal-access-tokens/>
- GitLab, *Token prefixes*: <https://docs.gitlab.com/security/tokens/>
- GitLab, *Personal access tokens*: <https://docs.gitlab.com/user/profile/personal_access_tokens/>
- GitHub Changelog, *npm has a new access token format* (2021-09-23): <https://github.blog/changelog/2021-09-23-npm-has-a-new-access-token-format/>
- npm, *About access tokens*: <https://docs.npmjs.com/about-access-tokens>
- Warehouse, `warehouse/macaroons/services.py`: <https://github.com/pypi/warehouse/blob/main/warehouse/macaroons/services.py>
- Warehouse, `warehouse/integrations/secrets/utils.py`: <https://github.com/pypi/warehouse/blob/main/warehouse/integrations/secrets/utils.py>
- Stripe, *API keys*: <https://docs.stripe.com/keys>
- Slack, *Tokens*: <https://docs.slack.dev/authentication/tokens>
- Slack, *Sending messages using incoming webhooks*: <https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks>
- Google AI Studio, *API keys*: <https://aistudio.google.com/docs/api-key>
- DeepSeek, *API docs*: <https://api-docs.deepseek.com/>
- GitHub, *Supported secret scanning patterns*: <https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns>
- Contraste secundario (MIT): gitleaks, `config/gitleaks.toml`: <https://github.com/gitleaks/gitleaks/blob/master/config/gitleaks.toml>
- Contraste secundario: TruffleHog, detectores (`groq`, `xai`, `deepseek`, `dockerhub/v2`, `openrouter`, `huggingface`): <https://github.com/trufflesecurity/trufflehog/tree/main/pkg/detectors>

[or]: https://openrouter.ai/docs/api/reference/authentication
[hf]: https://huggingface.co/docs/hub/security-tokens
[hf-sdk]: https://github.com/huggingface/huggingface_hub/blob/main/src/huggingface_hub/inference/_providers/_common.py
[docker-api]: https://docs.docker.com/reference/api/hub/latest.yaml
[gitlab]: https://docs.gitlab.com/security/tokens/
[gitlab-pat]: https://docs.gitlab.com/user/profile/personal_access_tokens/
[npm]: https://github.blog/changelog/2021-09-23-npm-has-a-new-access-token-format/
[npm-docs]: https://docs.npmjs.com/about-access-tokens
[pypi-src]: https://github.com/pypi/warehouse/blob/main/warehouse/macaroons/services.py
[pypi-leak]: https://github.com/pypi/warehouse/blob/main/warehouse/integrations/secrets/utils.py
[stripe]: https://docs.stripe.com/keys
[slack]: https://docs.slack.dev/authentication/tokens
[slack-hook]: https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks
[gemini]: https://aistudio.google.com/docs/api-key
[gh-scan]: https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
