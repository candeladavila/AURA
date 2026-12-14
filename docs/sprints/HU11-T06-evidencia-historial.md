# HU11-T06 · Evidencia del historial para el KPI 4

La suite envía cada prompt del dataset sintético de HU03-T05 por el flujo real de la extensión: enmascarado, SQLite en una carpeta temporal, `SecretStorage` en memoria y un proveedor HTTPS simulado. Después lee el historial desde la vista real (`registerHistoryView`), con las mismas dependencias que la extensión, y usa sus comandos **Filtrar historial…**, **Quitar filtros** y **Borrar datos sensibles guardados**. La ejecución parte del commit `8365bc2`, sobre `develop` en `fd47843`. [Pruebas](../../src/history/history.integration.test.ts) · [Dataset](../../src/masking/synthetic-prompts.fixture.ts) · [HU11-T06](https://github.com/candeladavila/AURA/issues/161) · [HU11](https://github.com/candeladavila/AURA/issues/155) · [Auditoría del KPI 4](https://github.com/candeladavila/AURA/issues/170)

## Cobertura de los criterios de HU11

Los casos pares del dataset se envían a OpenAI, alternando `gpt-4.1-mini` y `gpt-4.1`, y los impares a Groq (`openai/gpt-oss-20b`), un minuto después del anterior, para que el orden y los filtros tengan qué separar. Los dos modelos de OpenAI hacen que el filtro por modelo deje fuera peticiones del mismo proveedor.

| Criterio de HU11 | Qué se comprueba | Prueba |
| :--- | :--- | :--- |
| Cada petición queda registrada con fecha, modelo usado y resumen de lo detectado. | Las 13 peticiones quedan en SQLite con su fecha exacta, su proveedor y modelo, sus tokens y los tipos detectados con su recuento (10 detecciones en 8 prompts; la clave repetida cuenta 2). | CA1 |
| El desarrollador puede consultar el historial ordenado por fecha desde VS Code. | Tras cerrar y volver a activar la extensión, la vista muestra las 13 filas de la más reciente a la más antigua, con su fecha, proveedor, modelo, tokens, datos sensibles, icono y resumen por tipo en el tooltip. | CA2 |
| Se puede filtrar por modelo/proveedor y por si hubo información sensible. | Con la lista de filtros real: solo OpenAI; OpenAI y `gpt-4.1-mini`, que deja fuera las de `gpt-4.1`; OpenAI, `gpt-4.1-mini` y con datos sensibles; Groq sin datos sensibles; solo sin datos sensibles, y **Quitar filtros**. Cada paso comprueba las filas y el texto «Filtrado por: …». | CA3 |
| El historial no muestra los datos sensibles reales, solo la versión enmascarada. | Ver [KPI 4](#dato-para-el-kpi-4). | 13 casos del KPI 4 |

Además, al eliminar un chat sus peticiones desaparecen de la vista y las demás se conservan, y **Borrar datos sensibles guardados** borra el mapeo del chat del `SecretStorage` solo al confirmarlo, conserva su entrada del historial y deja el chat con marcadores (ADR-005, RNF-13).

Estas pruebas completan las unitarias y de contrato de HU11-T01 a T05 (`src/persistence/requestHistory.contract.test.ts`, `src/chat/chatHistory.test.ts` y `src/history/*.test.ts`) y las de VS Code real (`src/test/integration/`), que comprueban que la vista, sus comandos y sus filas existen en el editor.

```bash
npm ci
npm test -- src/history/history.integration.test.ts
```

## Qué se comprueba en cada caso del KPI 4

Para cada uno de los 13 casos del dataset, cada valor etiquetado se busca, en texto plano y escapado en JSON, en:

- las entradas del historial que devuelve el almacén;
- las filas de la vista, sin filtros y con los filtros de proveedor y datos sensibles: etiqueta, descripción, tooltip y etiqueta accesible;
- el texto de filtros activos;
- los mensajes y el diálogo de confirmación del borrado, que nombra el chat;
- el chat tras borrar su mapeo;
- el fichero SQLite completo;
- todo lo que se escribe en la consola durante el caso. Hoy la extensión no escribe en la consola ni en un canal de salida, así que esta comprobación protege frente a registros futuros (alteración M7).

Las entradas tampoco pueden contener marcadores `<SECRET_…>`. El título del chat es el propio prompt, así que la vista lo muestra en el tooltip y en el diálogo: el caso crítico cubre también su enmascarado.

## Resultado

| Ejecución | Resultado |
| :--- | :--- |
| Suite sin alterar | 17 de 17 correctas. |
| Suite completa (`npm run check`) | 1016 correctas, 1 omitida. |
| Pruebas en VS Code real (`npm run test:integration`, Linux) | 20 de 20 correctas, 3 de ellas de HU11. |

Para comprobar que la suite detecta los fallos, se aplicaron una a una ocho alteraciones temporales del código de producción. Ninguna se commiteó, y al retirarlas la suite volvió a pasar.

| Alteración | Pruebas que fallan |
| :--- | :--- |
| M1 · El resumen cuenta 1 por tipo aunque el tipo se repita | CA1, CA2 y el caso de la clave repetida |
| M2 · El almacén ordena de la más antigua a la más reciente | CA2 y CA3 |
| M3 · El almacén ignora el filtro de proveedor | CA3 |
| M4 · El filtro de datos sensibles va al revés | CA3 y los 13 casos del KPI 4 |
| M5 · El título del chat se guarda sin enmascarar | Los 8 casos con secretos: «presente en las filas de la vista», la primera salida que lo muestra |
| M6 · Borrar datos sensibles guardados no borra el mapeo | Los 13 casos del KPI 4 |
| M7 · Un `console.debug` escribe el prompt original | Los 8 casos con secretos: «presente en los logs» |
| M8 · El almacén ignora el filtro de modelo | CA3 |

No han aparecido defectos en el código de producción.

## Dato para el KPI 4

| Métrica | Valor |
| :--- | :--- |
| Casos críticos de privacidad del historial | **13/13 = 100 %**. Ningún valor original aparece en el historial, la vista, SQLite ni la consola. Los 8 casos con secretos son los que lo prueban; los 5 sin secretos comprueban que el historial los registra sin datos sensibles. |
| Borrado del mapeo desde la vista | 13/13 casos: el mapeo desaparece del `SecretStorage` y el historial se conserva. |
| Resúmenes de detección correctos | 10/10 detecciones en 8 prompts. |

## Entornos

| Entorno | Resultado |
| :--- | :--- |
| VS Code de escritorio en Linux | Verificado: la suite se ejecutó con Node.js en Linux, y las pruebas de la vista en VS Code real. |
| VS Code de escritorio en Windows y macOS | Soportado, sin verificación automática. |
| Web (vscode.dev) | No disponible: la extensión usa módulos de Node.js. |
| iOS y Android | No aplica. |
