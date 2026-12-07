# HU05-T02: diseño del módulo de optimización

Este documento fija la interfaz del optimizador de prompts y su posición en el flujo de envío. Es la referencia de HU05-T03 (implementación), HU05-T04 (comparación) y HU05-T05 (integración), y el contrato acordado con HU10-T04 y HU12-T02 (ver [supuestos](#supuestos-del-diseño)).

- **Tarea:** HU05-T02 ([#63](https://github.com/candeladavila/AURA/issues/63)), parte de HU05 ([#55](https://github.com/candeladavila/AURA/issues/55)).
- **Requisitos:** RF-10, además de RNF-01 (ningún secreto en claro) y RNF-12.
- **Estrategia:** [HU05-T01](hu05-estrategia-optimizacion.md), con las reglas, las salvaguardas y el plan de medición.
- **Decisión relacionada:** [ADR-011](adr/011-optimizacion-local-de-prompts.md), aceptado en HU05-T03.

## Alcance

Incluye qué recibe y qué devuelve el optimizador, cómo se mide el ahorro de tokens, qué pasa si falla y dónde se llama dentro del envío.

Queda fuera:

- las reglas de transformación y el contador concreto de cada modelo (HU05-T03, #64);
- [cómo se muestra la comparación en la conversación](ui/hu05-comparacion-prompts.md) (HU05-T04, #65);
- el código de integración y la prueba de contrato (HU05-T05, #66);
- el enrutador del modo automático (HU12-T02, #77).

## Interfaz

El módulo vive en `src/optimization/` y exporta una función asíncrona:

```ts
import type { MaskedText } from "../masking/mask-secrets";
import type { ModelPair } from "../chat/pairChooser";

/** Cuenta tokens de un texto enmascarado para una pareja concreta. */
interface TokenCounter {
  /** Nombre y versión del contador, para poder repetir la medición (HU05-T06). */
  readonly id: string;
  /** `true` si el número es una estimación y no el conteo del proveedor. */
  readonly estimate: boolean;
  count(text: MaskedText): Promise<number>;
}

/** Devuelve el contador de la pareja, o nada si no hay uno apropiado. */
type CounterFor = (pair: ModelPair) => TokenCounter | undefined;

interface OptimizationInput {
  /** Prompt original, ya enmascarado por `ChatHistory`. */
  readonly prompt: MaskedText;
  /** Pareja a la que se enviará, ya resuelta (manual o elegida por el enrutador). */
  readonly pair: ModelPair;
}

interface TokenMeasure {
  readonly before: number;
  readonly after: number;
  readonly counterId: string;
  readonly estimate: boolean;
}

type OptimizationResult =
  | { readonly status: "optimized"; readonly original: MaskedText; readonly optimized: MaskedText; readonly tokens: TokenMeasure }
  | { readonly status: "unchanged"; readonly original: MaskedText; readonly optimized: MaskedText; readonly reason: UnchangedReason; readonly tokens?: TokenMeasure }
  | { readonly status: "failed"; readonly original: MaskedText; readonly optimized: MaskedText };

type UnchangedReason =
  | "empty"          // prompt vacío
  | "no_opportunity" // ninguna regla aplica
  | "unsafe"         // análisis incierto, zona protegida o marcador alterado
  | "no_reduction"   // el candidato no tiene menos tokens
  | "no_counter";    // la pareja no tiene contador apropiado o el contador falla

function optimizePrompt(input: OptimizationInput, counterFor: CounterFor): Promise<OptimizationResult>;
```

### Qué recibe

- **Solo el prompt enmascarado** (`MaskedText`) y la pareja. No recibe el texto original, el mapeo, el identificador del chat ni el de la petición, así que no puede acceder a secretos aunque quiera.
- **La pareja ya resuelta**, para elegir el contador. El optimizador no vuelve a enrutar.

### Qué devuelve

- `original`: el prompt de entrada, sin cambios.
- `optimized`: el prompt que se envía. Es igual a `original` salvo con `status: "optimized"`. Así el llamador siempre envía `result.optimized` sin mirar el estado.
- `tokens`: el conteo antes y después con el mismo contador, su `id` y si es una estimación. Con `optimized` siempre existe y cumple `after < before`. Con `unchanged` existe solo si se llegó a contar (`no_reduction`), y con `failed` no existe: sin un conteo fiable no se inventa una medida. La medida sirve para decidir si se acepta el candidato y para la evaluación de HU05-T06; no se guarda en el historial ni la muestra la comparación.

Los tres textos son `MaskedText`: ninguno contiene un secreto en claro (RNF-01).

### Garantías del optimizador

1. **No rechaza la promesa.** Si el contador no existe o falla, devuelve `unchanged` con `no_counter`, como pide la estrategia (entrada sin cambios y sin aviso). Cualquier otra excepción interna se convierte en `status: "failed"`.
2. **No modifica marcadores.** Si el candidato cambia el contenido, el número o el orden de los marcadores, devuelve `unchanged` con `unsafe`.
3. **No escribe logs** ni guarda nada. Es una función pura salvo por la llamada al contador.
4. **No llama a servicios externos** (ADR-011). El contador también es local.

## Si la optimización falla

| Caso | Qué se envía | Qué ve el usuario | Historial |
| :--- | :--- | :--- | :--- |
| `optimized` | `optimized` | La comparación de HU05-T04 entre el original y el optimizado. | `optimized_content` = optimizado, `optimized` = 1 |
| `unchanged` | `original` | La comparación indica que el prompt no se optimizó. No es un error: no hay aviso. | `optimized_content` = `NULL`, `optimized` = 0 |
| `failed` | `original` | Aviso O-01 junto a la respuesta. | `optimized_content` = `NULL`, `optimized` = 0 |
| La promesa se rechaza pese a la garantía 1 | `original` | Igual que `failed`. HU05-T05 envuelve la llamada en `try`/`catch`. | Igual que `failed` |

Un fallo del optimizador nunca impide el envío ni muestra el error interno: el mensaje es fijo para no filtrar contenido del prompt.

| Id | Texto |
| :--- | :--- |
| O-01 | No se pudo optimizar el prompt; se ha enviado sin optimizar. |

Las columnas del historial son las acordadas en el [diseño de HU07](ui/hu07-seleccion-modelo.md#contrato-con-otras-tareas) (supuesto S-4). `content` conserva siempre el original enmascarado. Como `unchanged` y `failed` se guardan igual, al reabrir el chat la comparación solo indica que el prompt no se optimizó: el aviso O-01 se ve al recibir la respuesta, no después.

## Posición en el flujo de envío

```mermaid
flowchart LR
    Send["send / retry<br/>(webview)"] --> Check["Pareja manual<br/>resolvePair (M-02)"]
    Check --> Mask["Enmascarado<br/>ChatHistory.savePromptWithDetections"]
    Mask --> Pair["Solo en auto<br/>resolveAutoPair (HU12-T02)"]
    Pair --> Opt["optimizePrompt (HU05)"]
    Opt --> Provider["sendPrompt<br/>result.optimized"]
    Provider --> Reply["saveReply<br/>+ informe (HU10-T04)"]
```

El código actual ya hace el primer paso como pide el [diseño de HU07](ui/hu07-seleccion-modelo.md): `conversationView` comprueba la pareja manual (`resolvePair`) antes de llamar a `sendConversation`, que es donde se enmascara. HU05-T05 llama a `optimizePrompt` antes de `sendPrompt`; falta llamar a `resolveAutoPair` detrás del enmascarado (HU12-T02).

1. **Pareja manual.** Antes de guardar nada, se comprueba que la pareja elegida sigue disponible y se busca la dirección de su proveedor. Si no lo está, se avisa con M-02 y el prompt no se guarda, para no dejar en el historial un mensaje que no se envía. En modo automático es la pareja de respaldo.
2. **Enmascarado.** `ChatHistory.savePromptWithDetections` guarda y enmascara el prompt y devuelve el original enmascarado, su `requestId` y las detecciones.
3. **Pareja automática.** Solo en modo automático: `resolveAutoPair` recibe el **original enmascarado**, no el optimizado, y si el enrutador no decide usa la pareja manual del paso 1 (ADR-006, ADR-011). Si elige otra pareja, se busca la dirección de su proveedor. En modo manual se usa la pareja del paso 1.
4. **Optimización.** `optimizePrompt({ prompt: original, pair }, counterFor)`. HU05-T05 actualiza el mensaje del usuario guardado en el paso 2 con `optimized_content` y `optimized` (`ChatHistory.saveOptimization`). `ChatStore.getMessages` expone `optimized_content` como `optimizedContent`, que solo existe si `optimized` = 1; HU05-T04 lo lee de ahí.
5. **Envío.** `sendPrompt` recibe `result.optimized` y la pareja del paso 3.
6. **Respuesta y alerta.** `saveReply` y el informe de detecciones siguen como en HU10-T04.

### Acuerdo con HU12-T02

- La comprobación de la pareja manual (M-02) sigue antes del enmascarado. Detrás solo van `resolveAutoPair` y la búsqueda de la dirección del proveedor de la pareja elegida.
- El enrutador clasifica el original enmascarado y su firma (`ChoosePair`) no cambia.
- El optimizador recibe la pareja que devuelve `resolveAutoPair` y no la cambia. Si el enrutador elige un modelo sin contador, el prompt se envía sin optimizar (`no_counter`) a esa pareja.

### Acuerdo con HU10-T04

- El informe se sigue creando con las detecciones del paso 2. Sus ubicaciones se refieren al prompt que escribió el desarrollador y sus marcadores no cambian, porque el optimizador los conserva (garantía 2). El informe no depende del resultado de la optimización.
- El aviso O-01 va aparte de la alerta de detecciones: no se mezcla con ella ni cambia su texto. Su posición en la conversación la decide HU05-T04.

### Reintento

Al reintentar, la extensión reutiliza el original enmascarado guardado (no vuelve a enmascarar ni duplica el mensaje), comprueba otra vez la pareja manual, resuelve la automática si procede y vuelve a optimizar con la pareja resultante, porque el ahorro depende de su contador. El nuevo resultado sustituye a `optimized_content` y `optimized` del mismo mensaje.

## Prueba de contrato

HU05-T05 y HU12-T02 cubren esta interfaz con una prueba de contrato que compruebe, con un optimizador y un proveedor simulados (la parte del optimizador está en [`optimization.contract.test.ts`](../src/chat/optimization.contract.test.ts); la del enrutador corresponde a HU12-T02):

- si la pareja manual no está disponible, no se guarda el prompt ni se llama al enrutador ni al optimizador;
- el enrutador recibe el original enmascarado;
- el optimizador recibe solo `{ prompt, pair }`, con el prompt enmascarado y la pareja resuelta, y el `CounterFor`;
- el proveedor recibe `result.optimized`;
- con `failed` o una promesa rechazada se envía el original y se avisa con O-01;
- el historial guarda solo texto enmascarado en `content` y `optimized_content`.

## Supuestos del diseño

| Id | Supuesto | Estado |
| :--- | :--- | :--- |
| O-S1 | La pareja manual se comprueba antes de enmascarar; el enrutador recibe el original enmascarado y el optimizador la pareja resultante, sin volver a enrutar. | Confirmado por HU12-T02 |
| O-S2 | El informe de detecciones no depende de la optimización y O-01 va aparte de la alerta. | Confirmado por HU10-T04 |
| O-S3 | Al reintentar se vuelve a optimizar con la pareja resuelta en ese momento. | Confirmado por HU05-T05 |
| O-S4 | HU05-T03 elige el contador de cada pareja; si necesita una dependencia, la justifica en su pull request. | Resuelto en HU05-T03: `gpt-tokenizer` (`o200k_base`), exacto para OpenAI y estimación para el resto |
