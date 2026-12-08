# HU05-T06 · Evidencia para el KPI 4

La suite mide el flujo de envío con enmascarado, optimizador, contador y SQLite reales. El proveedor HTTPS está simulado y el transporte bloquea el acceso a la red. Cada caso usa datos sintéticos. Los UUID de los marcadores se fijan en la prueba para que el conteo sea repetible. [Pruebas](../../src/chat/promptOptimization.baseline.test.ts) · [HU05-T06](https://github.com/candeladavila/AURA/issues/67) · [Auditoría #81](https://github.com/candeladavila/AURA/issues/81)

## Casos verificados

| Caso | Entrada | Resultado |
| --- | --- | --- |
| OPT-01 | Dos párrafos con la misma instrucción de resumen y separación redundante | El proveedor recibe ambas instrucciones íntegras. Solo cambian los espacios finales y las líneas vacías de la prosa. |
| OPT-02 | Dos claves AWS sintéticas distintas en un prompt con prosa optimizable | Se envía el candidato con los dos marcadores en su orden original. SQLite conserva las versiones enmascaradas en `content` y `optimized_content`. |
| OPT-03 | Un marcador generado que se repite antes y después de otro secreto | Se optimiza la prosa y el proveedor recibe la secuencia completa `A, B, A`. |
| OPT-04 | Cadena vacía | El enmascarador conserva el contenido vacío y el optimizador devuelve `unchanged` con motivo `empty`. Este caso se verifica en la interfaz del optimizador porque un prompt vacío no se envía desde el chat. |
| OPT-P01 | OPT-02 con un fallo simulado del optimizador | El proveedor recibe el original enmascarado exacto. El flujo de conversación devuelve el aviso O-01 y SQLite conserva solo `content`. |

La [#116](https://github.com/candeladavila/AURA/pull/116) ya comprueba que la webview muestra el aviso O-01. Aquí se verifica la privacidad durante esa recuperación. La ampliación de formatos protegidos corresponde a la [#115](https://github.com/candeladavila/AURA/issues/115).

## Medición ejecutada

La diferencia es `antes − después`. El porcentaje usa `100 × diferencia / antes` cuando la entrada supera cero. Se contó el texto enmascarado de entrada y el texto efectivamente enviado. En OPT-04 se contó la salida vacía del optimizador. [ADR-011](../adr/011-optimizacion-local-de-prompts.md) · [Estrategia HU05-T01](../hu05-estrategia-optimizacion.md)

### Conteo local para OpenAI

| Caso | Proveedor | Modelo | Contador | Antes | Después | Diferencia | Reducción |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| OPT-01 | OpenAI | `gpt-4.1` | `gpt-tokenizer@4.1.2/o200k_base` | 17 | 14 | 3 | 17,65 % |
| OPT-02 | OpenAI | `gpt-4.1` | `gpt-tokenizer@4.1.2/o200k_base` | 70 | 67 | 3 | 4,29 % |
| OPT-04 | OpenAI | `gpt-4.1` | `gpt-tokenizer@4.1.2/o200k_base` | 0 | 0 | 0 | No aplica |
| OPT-P01 | OpenAI | `gpt-4.1` | `gpt-tokenizer@4.1.2/o200k_base` | 70 | 70 | 0 | 0,00 % |
| **Total** | **OpenAI** | **gpt-4.1** | | **157** | **151** | **6** | **3,82 %** |

### Estimación para Anthropic

| Caso | Proveedor | Modelo | Contador | Antes | Después | Diferencia | Reducción estimada |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| OPT-03 | Anthropic | `claude-sonnet-5` | `gpt-tokenizer@4.1.2/o200k_base` | 94 | 92 | 2 | 2,13 % |

Los números corresponden al texto de los prompts sintéticos. La estimación de Anthropic se presenta aparte porque usa el vocabulario de OpenAI.

## Casos críticos para la #81

**3 de 3 casos críticos superados (100 %).** OPT-02, OPT-03 y OPT-P01 conservaron las **7 apariciones** de marcadores y su orden completo. Las claves sintéticas quedaron fuera del cuerpo HTTP, los logs, `content`, `optimized_content` y el archivo SQLite. Los casos sin marcadores se excluyen del denominador.

La suite pasó cinco casos. Se introdujeron tres alteraciones temporales para comprobar las aserciones. OPT-02 falló al retirar un marcador o al añadir el valor original al cuerpo HTTP. OPT-P01 falló al escribir un valor original en un error de consola durante la recuperación. Tras retirar las alteraciones, los cinco casos volvieron a pasar y la medición se repitió con los mismos valores.

## Reproducción

Commit [ac51d27](https://github.com/candeladavila/AURA/commit/ac51d27acf51209defbc087abe9b40ea19d0d336), Node `24.13.1` y las dependencias de `package-lock.json`. En PowerShell:

```powershell
npm ci
$env:AURA_OPTIMIZATION_EVIDENCE = '1'
npm test -- src/chat/promptOptimization.baseline.test.ts
Remove-Item Env:AURA_OPTIMIZATION_EVIDENCE
```

En Bash, la variable se aplica a una única ejecución.

```bash
AURA_OPTIMIZATION_EVIDENCE=1 npm test -- src/chat/promptOptimization.baseline.test.ts
```

La salida `KPI4` imprime una fila por caso con la pareja, el identificador de contador, el tipo de conteo, la diferencia y el porcentaje. El porcentaje de OPT-04 se imprime como `null`.
