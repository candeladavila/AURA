# Patrones de detección de secretos

Este documento describe el catálogo de patrones con el que AURA detecta secretos en el prompt antes de enviarlo (RF-11), según la decisión de [ADR-005](adr/005-deteccion-y-enmascarado-de-secretos.md). Explica qué detecta cada patrón y qué se le escapa.

- **Código:** [`src/masking/secret-patterns.ts`](../src/masking/secret-patterns.ts).
- **Investigación de formatos de claves de proveedores y herramientas, con fuentes:** [`investigacion/claves-habituales.md`](investigacion/claves-habituales.md).
- **Ejemplos sintéticos de coincidencia y de descarte de cada patrón:** [`src/masking/secret-patterns.test.ts`](../src/masking/secret-patterns.test.ts). El tipado obliga a que cada patrón del catálogo tenga ejemplos, así que un patrón nuevo no compila sin ellos.

## Cómo funciona un patrón

Cada patrón tiene un identificador, una descripción del tipo de secreto y una expresión regular. Se aplica con `matchSecrets(patrón, texto)`, que devuelve la posición y el valor de cada secreto encontrado.

- **Solo el valor:** si la expresión tiene un grupo con nombre `secret`, el secreto es ese grupo. En `password = "valor"` se devuelve `valor`, no la asignación entera, para que el enmascarado sustituya solo el valor y conserve el resto del prompt.
- **Entropía mínima:** los patrones sin un prefijo reconocible exigen además una entropía de Shannon mínima del valor, medida en bits por carácter. Así se descartan valores de ejemplo como `changeme` (2,75 bits) o `********` (0 bits).
- **Referencias:** los patrones genéricos y el de URL descartan los valores que apuntan a otro valor en lugar de contenerlo: `${DB_PASSWORD}`, `$(cmd)`, `$DB_PASSWORD` (solo si es el valor entero), `<tu-clave>`, `{{token}}` y `%TOKEN%`. Un valor como `$uperS3cr3t!X9q` sí se detecta. (El glosario reserva *marcador* para el texto que sustituye al secreto, como `<SECRET_1>`.)
- **Rendimiento:** los patrones se escriben para evaluarse en tiempo lineal, porque un prompt puede incluir ficheros enteros. Los tests usan entradas adversarias (palabras clave repetidas, bloques alfanuméricos, asignaciones sin cerrar, prefijos `sk-` encadenados, nombres separados por puntos, cabeceras de clave privada sin cierre) y comprueban dos cosas con todo el catálogo: que 100 KB se procesan en menos de 200 ms, y que al multiplicar la entrada por 4 el tiempo crece menos de 8 veces (lineal, no cuadrático). Como referencia, en un portátil de 8 núcleos el catálogo completo tarda unos 3 ms con 100 KB de código real, 30 ms con 1 MB y 300 ms con 9 MB; el peor caso adversario de 1 MB ronda los 100 ms.

La descripción es lo único que puede aparecer en informes e incidencias de secreto. El valor nunca puede aparecer (RNF-01).

## Catálogo

| Identificador | Qué detecta | Cómo lo reconoce |
| :--- | :--- | :--- |
| `aws-access-key-id` | ID de clave de acceso de AWS | `AKIA` o `ASIA` seguido de 16 mayúsculas o dígitos, como palabra aislada. |
| `github-token` | Tokens de GitHub | Prefijos `ghp_`, `gho_`, `ghu_`, `ghs_` o `ghr_` con al menos 36 caracteres, o `github_pat_` con el formato de grano fino (22 + `_` + 59). |
| `anthropic-api-key` | API Key de Anthropic | `sk-ant-`, un tipo con versión (`api03-`, `admin01-`) y al menos 32 caracteres. |
| `openai-api-key` | API Key con prefijo `sk-` (OpenAI o compatible, como DeepSeek) | `sk-`, opcionalmente `proj-`, `svcacct-` o `admin-`, y al menos 32 caracteres. Excluye `sk-ant-` y `sk-or-`. |
| `openrouter-api-key` | API Key de OpenRouter | `sk-or-v1-` seguido de 64 hexadecimales en minúscula. |
| `google-api-key` | API Key de Google Cloud (también Gemini) | `AIza` seguido de exactamente 35 caracteres. |
| `groq-api-key` | API Key de Groq | `gsk_` y al menos 40 alfanuméricos. Formato no confirmado en fuente oficial. |
| `xai-api-key` | API Key de xAI (Grok) | `xai-` y al menos 70 caracteres `[A-Za-z0-9_]`. Formato no confirmado en fuente oficial. |
| `huggingface-token` | Token de Hugging Face | `hf_` y al menos 34 alfanuméricos. |
| `docker-hub-token` | Token de Docker Hub | `dckr_pat_` (personal) o `dckr_oat_` (de organización) y al menos 20 caracteres. |
| `gitlab-token` | Tokens de GitLab | `glpat-`, `gldt-`, `glrt-`, `glrtr-` o `glptt-`, al menos 20 caracteres y un sufijo opcional `.` + 9. |
| `npm-token` | Token de npm | `npm_` y al menos 36 alfanuméricos. |
| `pypi-token` | Token de PyPI | `pypi-AgE` (inicio de un macaroon en base64url) y al menos 50 caracteres. |
| `stripe-secret-key` | Clave secreta o restringida de Stripe | `sk_` o `rk_`, `live_` o `test_`, y al menos 20 alfanuméricos. Las publicables (`pk_`) no se detectan porque no son secretas. |
| `slack-token` | Tokens de Slack | `xoxb-`, `xoxp-`, `xapp-`, `xoxe.xapp-` o `xwfp-` y al menos 20 caracteres. |
| `slack-webhook` | Webhook entrante de Slack | `https://hooks.slack.com/services/T…/B…/` + 24 caracteres. Solo devuelve el último tramo, que es el secreto. |
| `private-key` | Claves privadas PEM y OpenSSH | El bloque completo, desde `-----BEGIN … PRIVATE KEY-----` hasta el `-----END` con la misma etiqueta. |
| `jwt` | JSON Web Tokens | Tres segmentos base64url separados por puntos, con cabecera y carga que empiezan por `eyJ`. La firma puede estar vacía (`alg: none`). |
| `url-credentials` | Contraseña dentro de una URL | `esquema://usuario:contraseña@`. Solo devuelve la contraseña, que llega hasta la última `@` antes del host por si contiene una `@` sin codificar. |
| `generic-quoted-assignment` | Secreto asignado entre comillas | Un nombre con `password`, `passwd`, `pwd`, `secret`, `token`, `api_key`, `access_key`, `private_key` o `auth_key`, un operador (`=`, `:`, `:=`, `=>`) y un valor entre comillas de 8 o más caracteres con entropía ≥ 3. |
| `generic-unquoted-assignment` | Secreto en un fichero de configuración | Igual que el anterior, con el valor sin comillas, pero solo al principio de una línea, con `export` opcional. Cubre `.env`, YAML y `.properties`. |

La entropía mínima de 3 bits por carácter es una primera estimación. Hay que ajustarla cuando se midan falsos positivos y negativos con prompts reales, como pide ADR-005.

**Diferencia con ADR-005:** el ADR habla de detectar "claves genéricas por entropía". En este catálogo la entropía solo filtra valores asignados a un nombre que sugiere un secreto; una cadena aleatoria suelta en el texto no se detecta. Buscar cualquier cadena de alta entropía daría muchos falsos positivos en código (hashes de commits, UUID, identificadores en base64) y se deja para cuando haya mediciones.

## Límites conocidos

### Falsos negativos (secretos que no se detectan)

- **Tipos sin patrón propio:** las claves de Mistral, Azure, Twilio o SendGrid, entre otras, solo se detectan si aparecen en una asignación con un nombre reconocible. Los motivos para no añadirlas están en [claves-habituales.md](investigacion/claves-habituales.md#descartados).
- **Longitudes no confirmadas:** los formatos de Groq y xAI, y las longitudes de Hugging Face, Docker y npm, vienen de herramientas de terceros. Los patrones exigen un mínimo en lugar de una longitud exacta, pero si el proveedor cambia el prefijo dejarán de detectarlas.
- **Prefijos configurables:** en una instalación propia de GitLab el prefijo de los tokens se puede cambiar, y uno personalizado no se detecta.
- **npm antiguo:** los tokens de npm anteriores a 2021 (UUID sin prefijo) no se distinguen de un identificador cualquiera.
- **Secreto de acceso de AWS:** los 40 caracteres de `aws_secret_access_key` no tienen un prefijo propio. Solo se detectan como asignación genérica (el nombre contiene `secret`), no sueltos en el texto.
- **Contraseñas sencillas:** un valor con poca variedad de caracteres, como `hunter22`, no supera la entropía mínima en las asignaciones genéricas.
- **Valores cortos:** las asignaciones genéricas exigen al menos 8 caracteres.
- **Nombres que no sugieren un secreto:** `const clave = "…"` o `pass = "…"` no se detectan, porque la lista de palabras está en inglés y no incluye `pass` para no dar falsos positivos con `passport`, `bypass` o `passenger`.
- **Valores partidos o construidos:** un secreto concatenado (`"ab" + "cd"`), codificado en base64, cifrado o repartido en varias líneas no se reconoce.
- **Cadenas aleatorias sueltas:** un secreto sin prefijo conocido y sin un nombre que lo acompañe no se detecta (ver la diferencia con ADR-005 arriba).
- **Valores con espacios o comillas:** `password = "correct horse battery staple"` no se detecta, porque el valor entre comillas no puede contener espacios.
- **Valores que son una referencia aparente:** `password = "$abc123"` se toma por una variable y se descarta.
- **Cabeceras de autenticación:** `Authorization: Bearer <token opaco>` y `Authorization: Basic <base64>` no tienen patrón propio. Solo se detectan si el token es un JWT o tiene un prefijo conocido.
- **Claves privadas incompletas o PGP:** un bloque sin la línea `-----END` no se detecta, ni los bloques `-----BEGIN PGP PRIVATE KEY BLOCK-----`.
- **Asignaciones sin comillas dentro de código:** `token = abc…` dentro de una función no se detecta. Solo se aceptan sin comillas al principio de línea.
- **Datos personales:** correos, teléfonos, DNI o números de tarjeta no están cubiertos por este catálogo.
- **Cambios de formato:** los patrones con prefijo dependen del formato actual de cada proveedor y hay que revisarlos cuando cambie.

### Falsos positivos (texto que se toma por secreto)

- **Nombres con `token` o `secret` que no guardan un secreto:** `tokenizer = "bert-base-uncased"`, `token_url = "https://auth.example.com/oauth/token"` o `max_tokens: "gpt4o-mini-2048"` superan la entropía y se enmascaran. Es frecuente en código que llama a modelos de IA.
- **Ejemplos de documentación:** `postgres://user:password@localhost` se enmascara, porque el patrón de URL no exige entropía.
- **Prefijos `sk-` ajenos a OpenAI:** cualquier identificador de al menos 35 caracteres que empiece por `sk-` se enmascara como `openai-api-key`. Es intencionado para DeepSeek y otros proveedores compatibles con OpenAI, cuyas claves no se distinguen por formato, pero el informe no puede decir de qué proveedor es la clave.
- **Ejemplos de documentación de Slack:** el webhook de ejemplo de la documentación (`…/XXXXXXXXXXXXXXXXXXXXXXXX`) se enmascara.
- **JWT de ejemplo:** los tokens de muestra, como los de jwt.io, se detectan igual que los reales.

En una herramienta de seguridad se prefieren los falsos positivos: enmascarar de más solo cuesta que el modelo vea un marcador en lugar de un valor inofensivo.

### Solapes entre patrones

Un mismo tramo puede coincidir con varios patrones. Por ejemplo, una clave de OpenAI entre comillas asignada a `api_key` puede coincidir con `openai-api-key` y con `generic-quoted-assignment`. [`maskSecrets(text)`](../src/masking/mask-secrets.ts) aplica el catálogo al texto original, combina los tramos que se solapan y sustituye cada tramo resultante por un marcador.

Los marcadores siguen el formato `<SECRET_1>`, `<SECRET_2>`, etc., en orden de aparición. La función omite los números de marcadores ya presentes en el texto y conserva íntegro el contenido fuera de las coincidencias. Devuelve únicamente el texto procesado y se ejecuta en local.

El flujo reversible de chat usa `<SECRET_{idPetición}_{n}>`, con un identificador aleatorio por petición y un ordinal por tramo. El desenmascarado resuelve coincidencias exactas dentro de la petición del mensaje. El [contrato del historial](architecture.md#contrato-del-historial-con-enmascarado-hu03-t03) describe dónde se conserva el mapeo y cómo se aplica al mostrar el chat.
