# ADR-007: Modelo de almacenamiento de proveedores y contrato del almacén de API Keys

## Estado

Aceptado

## Requisitos relacionados

- RF-06
- RNF-02, RNF-01
- RNF-09, RNF-10

## Contexto

La historia HU09 pide añadir, consultar, modificar y eliminar proveedores de IA con su API Key (RF-06). La API Key debe comprobarse al añadirla o modificarla, mostrarse siempre enmascarada y guardarse en el almacenamiento seguro de VS Code, nunca en texto plano ni en archivos de configuración (RNF-02). El sistema debe soportar al menos tres proveedores.

El [ADR-004](004-almacen-de-credenciales.md) ya decide que las API Keys se guardan con `SecretStorage` y que se muestran enmascaradas. Este ADR no cambia esa decisión: la concreta para HU09. Faltan tres cosas para que las tareas de la historia puedan trabajar en paralelo:

- dónde se guardan los datos del proveedor que **no** son secretos (nombre, modelos, estado),
- la interfaz exacta que la tarea HU09-T04 (almacén de credenciales) ofrece a HU09-T03 (CRUD de proveedores),
- el formato de la clave enmascarada y las pruebas que deben cumplirse.

Según el [ADR-002](002-arquitectura-cliente-servidor.md), no hay un servicio local separado: todo lo que no es la cuenta de usuario se ejecuta dentro de la extensión. Por eso no hace falta ningún canal para pasar las claves a otro proceso.

El [ADR-003](003-base-de-datos-local.md) reserva SQLite para chats, historial e incidencias de secreto, con consultas y filtros. La configuración de proveedores es poca, se lee entera y no necesita consultas.

## Opciones consideradas

### Datos no sensibles del proveedor

- **`globalState` de la extensión (`context.globalState`)**: almacenamiento clave-valor de VS Code, sin dependencias, pensado para configuración pequeña. No está cifrado, así que nunca puede contener la API Key ni partes de ella.
- **SQLite (ADR-003)**: permite consultas, pero el volumen no las necesita y obligaría a HU09 a depender del módulo de persistencia de HU02.
- **Configuración de usuario (`settings.json`)**: el usuario la ve y la edita a mano, y se sincroniza con Settings Sync. Queda descartada: es justo donde el criterio de aceptación prohíbe acercar las claves, y mezclar ahí la lista de proveedores invita a errores.

### Cifrado de las API Keys

- **Delegar en `SecretStorage` (ADR-004)**: VS Code cifra cada secreto con el mecanismo de Electron (`safeStorage`), cuya clave custodia el llavero del sistema operativo (Keychain en macOS, DPAPI en Windows, libsecret o KWallet en Linux). Cada extensión solo ve sus propios secretos y no se sincronizan entre equipos.
- **Cifrado propio (por ejemplo AES-GCM) antes de guardar**: obliga a custodiar una clave maestra, que acabaría en disco junto a los datos cifrados o exigiría pedir una contraseña al usuario en cada arranque. Implementar criptografía propia es una fuente conocida de errores y no añade protección real sobre la del sistema.
- **Doble cifrado (propio + `SecretStorage`)**: la clave maestra propia tendría que guardarse también en `SecretStorage`, así que la protección final es la misma con más código y más riesgo.

## Decisión

### 1. Qué se guarda y dónde

| Dato | Dónde | Cifrado | Responsable |
| :--- | :--- | :--- | :--- |
| Configuración del proveedor: identificador, nombre, modelos disponibles, estado y fecha de la última comprobación | `context.globalState`, clave `aura.providers` | No | HU09-T03 |
| API Key de cada proveedor | `context.secrets` (`SecretStorage`), clave `aura.apiKey.<providerId>` | Sí, por el sistema operativo | HU09-T04 |
| Índice de proveedores con clave (solo identificadores) | `context.secrets`, clave `aura.apiKeyIndex` | Sí | HU09-T04 |
| Clave enmascarada | No se guarda: se calcula al consultarla | — | HU09-T04 |

La configuración que guarda HU09-T03 en `globalState` tiene esta forma:

```ts
type ProviderStatus = "unchecked" | "valid" | "invalid";

interface ProviderConfig {
  id: string;             // identificador del catálogo, p. ej. "openai"; es el mismo providerId del almacén de credenciales
  name: string;           // nombre visible, p. ej. "OpenAI"
  models: string[];       // modelos disponibles
  status: ProviderStatus; // resultado de la última comprobación de la API Key
  lastCheckedAt?: string; // fecha ISO 8601 de la última comprobación
}
```

`ProviderConfig` nunca contiene la API Key, ni enmascarada ni en parte. El catálogo de proveedores soportados (al menos tres) lo define HU09-T03. La clave `aura.providers` no se registra con `setKeysForSync`, para que no se sincronice entre equipos.

El cifrado lo hace el sistema operativo a través de `SecretStorage`; AURA no implementa criptografía propia. Así se cumple RNF-02 («cifradas en reposo en el almacén seguro del sistema operativo») sin custodiar una clave maestra. El nombre de la tarea HU09-T04 habla de «cifrado»: lo que implementa es el uso correcto de ese almacén cifrado, no un algoritmo de cifrado.

Las claves no se pasan a ningún otro proceso. Cuando un módulo de la extensión tiene que llamar a un proveedor (la comprobación de conectividad de HU09-T05 o el chat), pide la clave con `getApiKey` justo antes de la petición HTTPS y la guarda solo en una variable local de esa llamada. Ningún módulo la conserva en memoria entre peticiones.

La validación HU09-T05 recibe un identificador y una URL HTTPS de listado de modelos procedentes de un catálogo de confianza, y utiliza autenticación Bearer. Acepta un lector `getApiKey` para claves guardadas o una clave temporal para comprobarla antes de guardarla. Devuelve `valid`, `invalid`, `network_error` o `provider_error`; un destino inválido o un almacén inaccesible producen errores seguros de código fijo. El catálogo y la integración de la interfaz corresponden a HU09-T03 y HU09-T07; los proveedores con otros mecanismos de autenticación necesitan un adaptador propio.

### Integración provisional de HU09-T05

Hasta que HU09-T03, HU09-T04 y HU09-T07 estén disponibles, el comando nativo `aura.testOpenAIConnectivity` comprueba exclusivamente `https://api.openai.com/v1/models`. Consulta `aura.apiKey.openai` en `SecretStorage` conforme al contrato de HU09-T04; si no hay clave, permite introducir una temporal en un campo oculto y no la guarda. La cancelación no hace ninguna petición. El comando muestra resultados mediante mensajes fijos y no registra credenciales ni respuestas. No sustituye al catálogo, al CRUD ni a la vista de proveedores; esas tareas deberán conectar la función genérica y retirar este punto de entrada provisional cuando corresponda.

### 2. Interfaz de HU09-T04 para HU09-T03

El módulo vive en `src/credentials/`. Todas las operaciones son asíncronas.

```ts
/** Almacén de API Keys de proveedores. Es el contrato entre HU09-T04 y HU09-T03. */
export interface CredentialStore {
  /** Guarda la API Key del proveedor. Si ya existía, la sustituye. */
  saveApiKey(providerId: string, apiKey: string): Promise<void>;

  /** Devuelve la API Key en claro, o undefined si el proveedor no tiene clave. */
  getApiKey(providerId: string): Promise<string | undefined>;

  /** Borra la API Key del proveedor. Si no existía, no hace nada y no falla. */
  deleteApiKey(providerId: string): Promise<void>;

  /** Indica si el proveedor tiene una API Key guardada. */
  hasApiKey(providerId: string): Promise<boolean>;

  /** Devuelve los identificadores de los proveedores con clave guardada, ordenados alfabéticamente. Nunca devuelve claves. */
  listProvidersWithKey(): Promise<string[]>;

  /** Devuelve la API Key enmascarada (formato del apartado 3), o undefined si el proveedor no tiene clave. */
  getMaskedApiKey(providerId: string): Promise<string | undefined>;
}

/** Implementación sobre SecretStorage. Recibe solo lo que necesita, para poder probarla con un doble. */
export class SecretStorageCredentialStore implements CredentialStore {
  constructor(secrets: Pick<vscode.SecretStorage, "get" | "store" | "delete">);
}

/** Función pura de enmascarado, exportada para la interfaz y las pruebas. */
export function maskApiKey(apiKey: string): string;
```

Comportamiento:

| Operación | Si el proveedor no tiene clave | Notas |
| :--- | :--- | :--- |
| `saveApiKey` | La crea | Quita los espacios y saltos de línea del principio y del final antes de guardar, porque al pegar una clave es habitual arrastrarlos. |
| `getApiKey` | Devuelve `undefined` | No lanza error. |
| `deleteApiKey` | No hace nada | Es idempotente. |
| `hasApiKey` | Devuelve `false` | |
| `listProvidersWithKey` | — | Devuelve `[]` si no hay ninguno. |
| `getMaskedApiKey` | Devuelve `undefined` | |

Errores. Todos extienden `Error`, tienen un mensaje fijo y **nunca incluyen la API Key**, ni siquiera como `cause`:

| Error | Cuándo |
| :--- | :--- |
| `InvalidProviderIdError` | `providerId` vacío o que no cumple `^[a-z0-9][a-z0-9-]{0,63}$`. |
| `InvalidApiKeyError` | `apiKey` vacía o formada solo por espacios. Comprobar si la clave funciona no es tarea del almacén, sino de HU09-T05. |
| `CredentialStoreUnavailableError` | `SecretStorage` falla, por ejemplo porque el llavero del sistema no está disponible. La clave no se guarda en ningún otro sitio. |

Como la versión mínima de VS Code del proyecto no permite listar las claves de `SecretStorage`, el almacén mantiene el índice `aura.apiKeyIndex` con los identificadores. Las escrituras se hacen en serie dentro del almacén para que dos operaciones simultáneas no pierdan entradas del índice.

Orden de operaciones que debe seguir HU09-T03 para no dejar datos huérfanos:

- **Añadir o modificar:** HU09-T05 comprueba la clave → `saveApiKey` → guardar `ProviderConfig`. Si falla lo segundo al añadir, se llama a `deleteApiKey`.
- **Consultar:** leer `ProviderConfig` y, para cada uno, `getMaskedApiKey`.
- **Eliminar:** confirmación del usuario (HU09-T07) → `deleteApiKey` → borrar `ProviderConfig`. Se borra primero el secreto para que nunca quede una clave sin proveedor.

### 3. Formato de la clave enmascarada

`maskApiKey` devuelve siempre 8 puntos (`••••••••`) seguidos de los 4 últimos caracteres de la clave, por ejemplo `••••••••a1b2`. Si la clave tiene menos de 16 caracteres, devuelve solo `••••••••`, sin ningún carácter visible.

- El número de puntos es fijo, así que no revela la longitud de la clave.
- Con 16 caracteres o más, quedan al menos 12 caracteres desconocidos: los 4 visibles no permiten deducir la clave.
- No se muestra el prefijo (como `sk-`), porque el nombre del proveedor ya aparece en la interfaz.

Esto concreta el ejemplo del ADR-004 (`sk-…a1b2`) sin contradecirlo.

### 4. Reglas de seguridad

- La API Key nunca se escribe en logs, en la consola ni en un `OutputChannel` (RNF-01).
- Los mensajes de error que ve el usuario o que se registran no contienen la clave. Los errores del almacén tienen mensajes fijos.
- La clave nunca se guarda en `globalState`, `workspaceState`, `settings.json`, la base de datos SQLite ni ningún otro archivo de configuración.
- La clave nunca se conserva en memoria fuera de la operación que la usa.
- En pruebas y ejemplos solo se usan claves inventadas, como `sk-test-FAKE-000000000000a1b2`. Ninguna clave real llega al repositorio.

### 5. Casos de prueba de HU09-T04

Son las pruebas «Red» de la implementación. Se escriben contra la interfaz `CredentialStore`, usando `SecretStorageCredentialStore` con un doble en memoria de `SecretStorage`, de modo que la misma batería sirva como prueba de contrato para cualquier implementación.

| Id | Caso | Resultado esperado |
| :--- | :--- | :--- |
| CP-01 | Guardar una clave y recuperarla | `getApiKey` devuelve la misma clave. Si se guardó con espacios o saltos de línea alrededor, la devuelve sin ellos. |
| CP-02 | Guardar otra clave para el mismo proveedor | `getApiKey` devuelve la nueva y la anterior ya no existe en `SecretStorage`. |
| CP-03 | Borrar una clave | `getApiKey` devuelve `undefined`, `hasApiKey` devuelve `false` y el proveedor desaparece de `listProvidersWithKey`. |
| CP-04 | Operar sobre un proveedor sin clave | `getApiKey` y `getMaskedApiKey` devuelven `undefined`, `hasApiKey` devuelve `false` y `deleteApiKey` no lanza error. |
| CP-05 | Listar proveedores con clave | Devuelve solo los identificadores, ordenados. Ningún elemento contiene una clave guardada. |
| CP-06 | Enmascarar una clave de 16 caracteres o más | Devuelve `••••••••` más los 4 últimos caracteres y no contiene ningún otro fragmento de la clave. |
| CP-07 | Enmascarar claves de longitudes distintas | El resultado tiene siempre la misma longitud. Una clave de menos de 16 caracteres devuelve `••••••••`. |
| CP-08 | Ninguna operación filtra la clave | Con espías sobre `console`, ninguna llamada recibe la clave. El almacén no recibe `globalState` ni la configuración, así que no puede escribir en ellos. |
| CP-09 | Datos de entrada no válidos | Una clave vacía o de solo espacios lanza `InvalidApiKeyError`. Un identificador no válido lanza `InvalidProviderIdError`. Nada se guarda. |
| CP-10 | `SecretStorage` falla | Se lanza `CredentialStoreUnavailableError`, cuyo mensaje y propiedades no contienen la clave, y no se guarda nada en otro sitio. |
| CP-11 | Guardar dos proveedores a la vez | Los dos aparecen en `listProvidersWithKey`. |

## Consecuencias

- HU09-T03 puede empezar ya: programa contra la interfaz `CredentialStore` y usa en sus pruebas un doble de esa interfaz.
- No hay que diseñar ni custodiar un esquema de cifrado propio. La seguridad de las claves depende del llavero del sistema operativo.
- En Linux sin servicio de llavero, VS Code puede recurrir a un cifrado débil y avisa él mismo al usuario. La API de extensiones no permite detectarlo, así que AURA no puede evitarlo. Si el almacén falla, AURA avisa y no guarda la clave en ningún otro sitio.
- Los datos de proveedor (`globalState`) y las claves (`SecretStorage`) están en sitios distintos y pueden desincronizarse si una operación falla a medias. El orden de operaciones del apartado 2 lo minimiza, y `hasApiKey` permite detectar un proveedor sin clave.
- La baja de cuenta (RF-05, RNF-06) tendrá que borrar todas las claves usando `listProvidersWithKey` y `deleteApiKey`. Queda fuera de HU09.
- Con este ADR, RNF-02 se reformula en el DGR para decir «cifradas en reposo en el almacén seguro del sistema operativo» en lugar de «cifradas en la base de datos», como pedía el ADR-004.
- Este ADR se acepta en HU09-T05; la implementación del almacén de credenciales corresponde a HU09-T04.
