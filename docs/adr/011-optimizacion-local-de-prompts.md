# ADR-011: Optimización local conservadora de prompts

## Estado

Aceptado. Se implementa en HU05-T03 (#64).

## Requisitos relacionados

- RF-10, RF-11, RF-12
- RNF-01, RNF-12

## Contexto

HU05 debe reducir el consumo de tokens sin alterar la intención del usuario ni los marcadores necesarios para reidentificar secretos. Los prompts pueden contener código, espacios significativos y texto cuyo formato es parte de la petición. La medición exacta de tokens depende del proveedor y del modelo.

## Opciones consideradas

- **Reglas locales conservadoras:** no requieren otro servicio ni enviar datos para optimizarlos; solo permiten ahorros limitados y necesitan una evaluación por modelo.
- **Modelo de lenguaje local:** puede reformular más texto, pero añade coste, tamaño y riesgo de cambiar instrucciones o marcadores; requeriría evaluar y distribuir un modelo.
- **Servicio externo de optimización:** puede reformular el texto, pero introduce otra salida de datos, latencia y coste; no se adopta para esta estrategia local.

## Decisión

Se propone ejecutar en la extensión, después del enmascarado y de seleccionar la pareja de proveedor y modelo, y antes del envío, únicamente las reglas conservadoras y las salvaguardas descritas en [HU05-T01](../hu05-estrategia-optimizacion.md). En modo automático el enrutador clasifica el prompt original enmascarado; si no decide se usa la pareja manual. El optimizador recibe esa pareja para comprobar el ahorro con su contador, sin volver a enrutar el resultado. No utiliza ningún modelo ni servicio externo. Si no puede verificar sus condiciones de seguridad y de medición, devuelve el prompt enmascarado sin cambios.

La interfaz concreta se acordó en [HU05-T02](../hu05-modulo-optimizacion.md). Como contador se usa `gpt-tokenizer`, que funciona en local: cuenta de forma exacta los tokens de los modelos de OpenAI y, para el resto de proveedores, da una estimación que se identifica como tal.

## Consecuencias

- Se conserva la privacidad del flujo y se evita el coste de una llamada adicional, pero no se garantiza una reducción para todos los prompts.
- Es necesario validar marcadores, estructura y reducción con el contador apropiado; una estimación no equivale a facturación real.
- La evaluación de calidad debe contrastar las respuestas y la conservación de instrucciones, además de medir tokens. No hay resultados medidos todavía.
