# HU05-T06 · Evidencia para el KPI 4

La suite comprueba que los casos sintéticos son compatibles con el enmascarado de AURA. También verifica la privacidad del flujo actual del chat hasta un proveedor HTTPS simulado. La ejecución parte de `origin/develop` en `37e813c`. [Pruebas](../../src/chat/promptOptimization.baseline.test.ts) · [HU05-T06](https://github.com/candeladavila/AURA/issues/67) · [Auditoría del KPI 4](https://github.com/candeladavila/AURA/issues/81)

## Casos verificados

| Caso | Entrada sintética | Resultado verificado | Expectativa al ejecutar el optimizador |
| --- | --- | --- | --- |
| OPT-01 | Una instrucción de resumen repetida | El enmascarado conserva el texto y produce cero marcadores. | Reducir la redundancia conservando la instrucción y el límite de dos frases. |
| OPT-02 | Una instrucción repetida y dos claves AWS ficticias | Se generan dos marcadores distintos con una aparición de cada uno. El desenmascarado local recupera la entrada. | Conservar el valor y la multiplicidad de ambos marcadores y mantener la instrucción. |
| OPT-03 | Dos apariciones de un marcador obtenido con `maskRequest` | El enmascarado conserva las dos apariciones exactas. | Mantener las dos apariciones del mismo marcador. |
| OPT-04 | Cadena vacía | El enmascarado devuelve la cadena vacía y cero marcadores. | Devolver la cadena vacía. Si el contador devuelve cero tokens, registrar el delta y dejar el porcentaje sin aplicar. |
| OPT-P01 | OPT-02 enviada desde el chat | El proveedor simulado recibe los dos marcadores de la petición. El cuerpo saliente, el historial enmascarado y la consola omiten ambos valores ficticios. | Ejecutar el mismo recorrido con la optimización integrada y comprobar también la recuperación y el aviso cuando falle. |

```bash
npm ci
npm test -- src/chat/promptOptimization.baseline.test.ts
```

Resultado de la línea base: cinco casos correctos. Una comprobación temporal de OPT-P01 produjo el fallo esperado al omitir un marcador, enviar el texto original o escribirlo en un error de consola. Al retirar las alteraciones, la suite volvió a pasar.

## Medición pendiente

| Criterio de la #67 | Dato para la #81 | Qué falta |
| --- | --- | --- |
| Conservación de marcadores durante la optimización | Pendiente. La suite base verifica la compatibilidad de cuatro casos con el enmascarador. | Ejecutar el optimizador de la [#64](https://github.com/candeladavila/AURA/issues/64) y comparar las listas ordenadas de marcadores completos antes y después, incluidas las repeticiones. |
| Privacidad durante la optimización y la recuperación ante fallos | Pendiente. OPT-P01 pasa en el flujo actual. | Ejecutar la integración de la [#66](https://github.com/candeladavila/AURA/issues/66), capturar el cuerpo y los logs en el recorrido normal y comprobar el prompt enmascarado y el aviso en el recorrido de recuperación. |
| Reducción de tokens | Sin datos por caso. | Aplicar el contador y la configuración acordados en la [#62](https://github.com/candeladavila/AURA/issues/62) al prompt enmascarado y a la salida real del optimizador tras disponer del [contrato #63](https://github.com/candeladavila/AURA/issues/63). |

Cuando estén disponibles las dependencias, la evidencia de OPT-01 a OPT-04 debe incluir el identificador de caso, el commit y el comando de ejecución, el contador y su configuración, y los tokens de entrada y salida. La diferencia se calcula como `tokens de entrada − tokens de salida`. Si se registra el porcentaje, se divide la diferencia por los tokens de entrada y se multiplica por 100 cuando la entrada es mayor que cero. La tasa de casos críticos superados se registra aparte y exige el 100 %. [Plan del Sprint 2](P5%20-%20Segundo%20Sprint.md)
