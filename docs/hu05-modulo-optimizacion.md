# HU05-T02: diseño del módulo de optimización

Este documento fija la interfaz del optimizador de prompts y su posición en el flujo de envío. Es la referencia de HU05-T03 (implementación), HU05-T04 (comparación) y HU05-T05 (integración), y la propuesta de contrato para HU10-T04 y HU12-T02, pendiente de que sus responsables la confirmen (ver [supuestos](#supuestos-del-diseño)).

- **Tarea:** HU05-T02 ([#63](https://github.com/candeladavila/AURA/issues/63)), parte de HU05 ([#55](https://github.com/candeladavila/AURA/issues/55)).
- **Requisitos:** RF-10, además de RNF-01 (ningún secreto en claro) y RNF-12.
- **Estrategia:** [HU05-T01](hu05-estrategia-optimizacion.md), con las reglas, las salvaguardas y el plan de medición.
- **Decisión relacionada:** [ADR-011](adr/011-optimizacion-local-de-prompts.md), en estado `Propuesto`. Este diseño no lo implementa: HU05-T03 debe pasarlo a `Aceptado` (o sustituirlo) en su pull request, como exige el proceso.

## Alcance

Incluye qué recibe y qué devuelve el optimizador, cómo se mide el ahorro de tokens, qué pasa si falla y dónde se llama dentro del envío.

Queda fuera:

- las reglas de transformación y el contador concreto de cada modelo (HU05-T03, #64);
- cómo se muestra la comparación en la conversación (HU05-T04, #65);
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
- `tokens`: el conteo antes y después con el mismo contador, su `id` y si es una estimación. Con `optimized` siempre existe y cumple `after < before`. Con `unchanged` existe solo si se llegó a contar (`no_reduction`), y con `failed` no existe: sin un conteo fiable no se inventa una medida, y la comparación lo indica como «no optimizado».

Los tres textos son `MaskedText`: ninguno contiene un secreto en claro (RNF-01).

### Garantías del optimizador

1. **No rechaza la promesa.** Si el contador no existe o falla, devuelve `unchanged` con `no_counter`, como pide la estrategia (entrada sin cambios y sin aviso). Cualquier otra excepción interna se convierte en `status: "failed"`.
2. **No modifica marcadores.** Si el candidato cambia el contenido, el número o el orden de los marcadores, devuelve `unchanged` con `unsafe`.
3. **No escribe logs** ni guarda nada. Es una función pura salvo por la llamada al contador.
4. **No llama a servicios externos** (ADR-011). El contador también es local.

## Si la optimización falla

| Caso | Qué se envía | Qué ve el usuario | Historial |
| :--- | :--- | :--- | :--- |
| `optimized` | `optimized` | La comparación de HU05-T04 con el ahorro de tokens. | `optimized_content` = optimizado, `optimized` = 1 |
| `unchanged` | `original` | La comparación indica que el prompt no se optimizó. No es un error: no hay aviso. | `optimized_content` = `NULL`, `optimized` = 0 |
| `failed` | `original` | Aviso O-01 junto a la respuesta. | `optimized_content` = `NULL`, `optimized` = 0 |
| La promesa se rechaza pese a la garantía 1 | `original` | Igual que `failed`. HU05-T05 envuelve la llamada en `try`/`catch`. | Igual que `failed` |

Un fallo del optimizador nunca impide el envío ni muestra el error interno: el mensaje es fijo para no filtrar contenido del prompt.

| Id | Texto |
| :--- | :--- |
| O-01 | No se pudo optimizar el prompt; se ha enviado sin optimizar. |

Las columnas del historial son las acordadas en el [diseño de HU07](ui/hu07-seleccion-modelo.md#contrato-con-otras-tareas) (supuesto S-4). `content` conserva siempre el original enmascarado.

## Posición en el flujo de envío

```mermaid
flowchart LR
    Send["send / retry<br/>(webview)"] --> Mask["Enmascarado<br/>ChatHistory.savePromptWithDetections"]
    Mask --> Pair["Pareja<br/>manual o resolveAutoPair (HU12-T02)"]
    Pair --> Opt["optimizePrompt (HU05)"]
    Opt --> Provider["sendPrompt<br/>result.optimized"]
    Provider --> Reply["saveReply<br/>+ informe (HU10-T04)"]
```

Este es el orden propuesto, no el del código actual: hoy `conversationView` resuelve la pareja antes de llamar a `sendConversation`, que es donde se enmascara, y `resolveAutoPair` todavía no se llama desde el envío. HU12-T02 y HU05-T05 deben mover la resolución de la pareja detrás del enmascarado.

1. **Enmascarado.** `ChatHistory.savePromptWithDetections` guarda y enmascara el prompt y devuelve el original enmascarado, su `requestId` y las detecciones.
2. **Pareja.** En modo manual, la pareja elegida. En modo automático, `resolveAutoPair` recibe el **original enmascarado**, no el optimizado, y si el enrutador no decide usa la pareja manual (ADR-006, ADR-011).
3. **Optimización.** `optimizePrompt({ prompt: original, pair }, counterFor)`. HU05-T05 guarda `optimized_content` y `optimized` en el mensaje del usuario.
4. **Envío.** `sendPrompt` recibe `result.optimized` y la pareja del paso 2.
5. **Respuesta y alerta.** `saveReply` y el informe de detecciones siguen como en HU10-T04.

### Propuesta para HU12-T02

- El enrutador clasifica el original enmascarado y su firma (`ChoosePair`) no cambia.
- El optimizador recibe la pareja que devuelve `resolveAutoPair` y no la cambia. Si el enrutador elige un modelo sin contador, el prompt se envía sin optimizar (`no_counter`) a esa pareja.

### Propuesta para HU10-T04

- El informe se sigue creando con las detecciones del paso 1. Sus ubicaciones se refieren al prompt que escribió el desarrollador y sus marcadores no cambian, porque el optimizador los conserva (garantía 2). El informe no depende del resultado de la optimización.
- El aviso O-01 va aparte de la alerta de detecciones: no se mezcla con ella ni cambia su texto. Su posición en la conversación la decide HU05-T04.

### Reintento

Al reintentar, la extensión reutiliza el original enmascarado guardado (no vuelve a enmascarar ni duplica el mensaje), resuelve otra vez la pareja y vuelve a optimizar con ella, porque el ahorro depende del contador de la pareja. Cómo se guarda el resultado del reintento lo decide HU05-T05: hoy `ChatHistory` solo añade mensajes.

## Prueba de contrato

HU05-T05 y HU12-T02 cubren esta interfaz con una prueba de contrato que compruebe, con un optimizador y un proveedor simulados:

- el enrutador recibe el original enmascarado;
- el optimizador recibe solo `{ prompt, pair }`, con el prompt enmascarado y la pareja resuelta, y el `CounterFor`;
- el proveedor recibe `result.optimized`;
- con `failed` o una promesa rechazada se envía el original y se avisa con O-01;
- el historial guarda solo texto enmascarado en `content` y `optimized_content`.

## Supuestos del diseño

| Id | Supuesto | Estado |
| :--- | :--- | :--- |
| O-S1 | El enrutador recibe el original enmascarado y el optimizador la pareja resultante, sin volver a enrutar. | Pendiente de confirmar por HU12-T02 |
| O-S2 | El informe de detecciones no depende de la optimización y O-01 va aparte de la alerta. | Pendiente de confirmar por HU10-T04 |
| O-S3 | Al reintentar se vuelve a optimizar con la pareja resuelta en ese momento. | Pendiente de confirmar por HU05-T05 |
| O-S4 | HU05-T03 elige el contador de cada pareja; si necesita una dependencia, la justifica en su pull request. | Pendiente de HU05-T03 |
