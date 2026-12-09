# HU05-T01: estrategia de optimización de prompts

**Requisitos:** RF-10, RF-11, RF-12, RNF-01 y RNF-12. **Estado:** propuesta para HU05-T02 y revisión de HU05-T01. Decisión arquitectónica: [ADR-011](adr/011-optimizacion-local-de-prompts.md), propuesto.

## Objetivo y ubicación

Reducir tokens de entrada cuando pueda hacerse sin cambiar la petición. El flujo previsto es detección y enmascarado local → selección de proveedor y modelo → optimización local → envío. En modo automático, el enrutador clasifica el prompt original ya enmascarado; si no decide, se usa la pareja manual según el [ADR-006](adr/006-enrutador-multinivel.md). En modo manual se usa la pareja elegida. Así se conoce el modelo antes de comprobar el ahorro; la optimización no vuelve a ejecutar el enrutamiento. El optimizador solo recibe el prompt enmascarado; no recibe el mapeo ni accede a secretos. La comparación conserva el original enmascarado y el resultado enmascarado. La recuperación de valores originales al mostrar el chat sigue las reglas de [ADR-005](adr/005-deteccion-y-enmascarado-de-secretos.md) y el mapeo de cada petición.

## Transformaciones propuestas

Aplicar exclusivamente estas reglas a texto que pueda identificarse con seguridad como prosa, fuera de bloques de código y de contenido con formato sensible:

1. Eliminar espacios y tabuladores al final de una línea de prosa solo cuando no expresen un salto significativo ni otro formato protegido.
2. Reducir a una línea vacía una secuencia de dos o más líneas vacías consecutivas entre párrafos de prosa.

Estas reglas eliminan separación redundante sin reescribir palabras. No se modifican indentación, espacios internos, saltos dentro de párrafos, bloques de código delimitados, código en línea, listas, tablas, citas, texto preformateado, JSON, YAML, Markdown ambiguo ni instrucciones cuyo formato no pueda clasificarse con seguridad. Ante una delimitación incompleta o dudas sobre si el formato es significativo, se conserva el prompt completo sin cambios. No se eliminan frases, ejemplos ni contexto, y no se reformula con un modelo. Incluso una reducción de espacios puede cambiar el significado: las reglas solo se aplican si el análisis identifica inequívocamente las zonas seguras.

Ejemplo sintético (`·` representa un espacio):

```text
Entrada:  Explica este error.··


          Propón una solución.
Salida:   Explica este error.

          Propón una solución.
```

Los espacios, las líneas y el contenido de un bloque de código se conservan exactamente. Un prompt vacío o sin oportunidades válidas se devuelve idéntico. Las líneas se analizan sin su terminador, `\n` o `\r\n`, y cada una conserva el suyo en el resultado: las reglas no normalizan los saltos de línea.

Un salto explícito de Markdown se conserva: si `Primera línea··` va seguida inmediatamente de `Segunda línea`, los dos puntos representan dos espacios finales significativos. La entrada y la salida mantienen ambos espacios y el salto entre líneas:

```text
Primera línea··
Segunda línea
```

## Salvaguardas y aceptación del resultado

- Tratar los marcadores como texto opaco: conservar exactamente su contenido, número de apariciones y orden, incluidos los repetidos. En el flujo actual tienen la forma `<SECRET_<UUID>_<n>>`; también deben preservarse los marcadores literales que aparezcan en la entrada. No reconstruirlos ni acceder al mapeo.
- Comparar entrada y candidato antes de aceptarlo: si cambia cualquier marcador, si se modifica una zona protegida o si el análisis es incierto, devolver la entrada enmascarada íntegra.
- Aceptar el candidato solo si un contador apropiado para el proveedor y modelo seleccionados confirma que tiene menos tokens. Contar la entrada y el candidato con el mismo contador y configuración. Con igual cantidad, resultado mayor, contador no disponible o fallo, devolver la entrada sin cambios. Una estimación no garantiza una reducción real en el proveedor y debe identificarse como tal; no tratar caracteres o palabras como tokens exactos.
- Si falla el optimizador, continuar con el prompt enmascarado sin optimizar y avisar al usuario, como exige [HU05-T05](https://github.com/candeladavila/AURA/issues/66). No registrar prompts, mapeos ni secretos en logs; el historial guarda solo texto enmascarado.

## Plan de medición para HU05-T06

Antes de declarar una mejora, preparar un conjunto versionado de ejemplos inventados que incluya prosa, código con indentación, Markdown y tablas, JSON/YAML, texto ambiguo, prompts vacíos, marcadores repetidos y solicitudes con restricciones concretas. Registrar la versión del conjunto, modelo, proveedor, versión del contador y configuración de la prueba. No usar credenciales ni datos reales.

1. Para cada ejemplo, contar con el mismo contador y modelo los tokens de entrada antes y después. Registrar ambos conteos, número de casos modificados y reducción total `100 × (suma antes − suma después) / suma antes`; si la suma antes es cero, indicar que no se puede calcular. Informar por separado cuando el contador sea una estimación y contrastar el consumo real del proveedor cuando esté disponible. La reducción puede ser cero; no presentar el objetivo como resultado medido.
2. Definir para cada caso una lista previa de intención, restricciones, datos y formato que deben conservarse. Revisar la entrada y el resultado enmascarados frente a esa lista, incluyendo casos en los que no debe cambiarse nada. Registrar casos conformes y total; investigar cada diferencia. La revisión humana no demuestra equivalencia semántica universal.
3. Para medir calidad de respuesta, ejecutar las dos versiones contra el mismo proveedor y modelo, con parámetros iguales y datos sintéticos. Evaluar las respuestas de forma ciega y en orden alternado contra una rúbrica previa de corrección, cumplimiento de restricciones y formato. Registrar resultados y diferencias; repetir o documentar variabilidad cuando el proveedor no sea determinista. No afirmar que mejora la calidad sin evidencia.
4. Verificar en el 100 % de casos críticos la conservación exacta de marcadores y que el valor original no aparece en los datos enviados, historial o logs. Cualquier fallo crítico impide cerrar la historia. Registrar los resultados de optimización para KPI 4 según el [catálogo de métricas](sprints/Métricas%20locales-20261127173908.md).

## Entrega a HU05-T02

Acordar con sus responsables y los de HU05-T05 y HU12-T02 la interfaz para recibir la pareja ya seleccionada, el contador correspondiente, el tratamiento de fallos y los datos de comparación. El enrutador recibe el original enmascarado y el optimizador usa la pareja resultante; esta secuencia no implica que esas interfaces estén ya acordadas ni implementadas. La interfaz propuesta está en el [diseño del módulo de optimización](hu05-modulo-optimizacion.md).
