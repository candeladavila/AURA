# HU12-T01: primer prototipo de clasificación

## Pregunta y alcance

¿Bastan unas reglas léxicas pequeñas para clasificar consultas de desarrollo sin decidir ante una entrada ambigua? Se ensayó un prototipo local desechable que identifica cuatro categorías: depuración, implementación, pruebas y explicación. Si coinciden categorías distintas o no coincide ninguna, se abstiene. La abstención del prototipo no es todavía la decisión final del modo auto.

El prototipo está en la rama local `prototype/hu12-t01-clasificacion`, commit `46e7e91`, fichero `src/chat/prototipo-hu12-clasificacion.html`. Se abre el HTML y se pulsa **Evaluar ejemplos**. El código y las 20 consultas inventadas no requieren conexión ni registran datos. Esta rama es experimental y no contiene la implementación de HU12-T02.

## Resultado exploratorio

En la ejecución del 5 de diciembre de 2026 se evaluaron 20 ejemplos diseñados junto con las reglas: cuatro por cada categoría y cuatro ambiguos o sin categoría. El resultado fue 13/20 etiquetas esperadas, contando como acierto las cuatro abstenciones esperadas. El prototipo tomó nueve decisiones, todas correctas en esta muestra, y se abstuvo en siete consultas que tenían categoría esperada. Por tanto, su cobertura total fue 9/20 y la cobertura entre los 16 ejemplos con categoría fue 9/16.

Entre los fallos, «El programa falla al iniciar» se abstiene porque `programa` también coincide con una regla de implementación. «Escribe tests para el formulario» se abstiene por la coincidencia simultánea de pruebas e implementación. Otros fallos no contienen las palabras elegidas, como «El servidor devuelve 500». Las reglas y los ejemplos se diseñaron juntos: estas cifras no estiman la calidad fuera de esta muestra ni justifican desplegar el clasificador.

## Qué falta medir

- Preparar ejemplos independientes, equilibrados entre categorías e idiomas, con consultas ambiguas, fuera de dominio, código y marcadores sintéticos. Separar ejemplos de referencia KNN, calibración y evaluación final, sin repetir variantes equivalentes entre particiones.
- Comparar modelos de embeddings locales con el mismo conjunto y configuración de KNN. Registrar versión, licencia, artefactos, tamaño total distribuido, hardware, calentamiento, tiempos de carga e inferencia y precisión, cobertura y errores por categoría. Medir por separado la latencia en frío y en caliente.
- Elegir los umbrales de cada nivel a partir de calibración y verificar después el resultado en el conjunto final. Una similitud o puntuación del modelo no es, por sí sola, una probabilidad calibrada.
- Evaluar también abstenciones, empate y ausencia de proveedor apto. Si ningún nivel decide con la confianza establecida, el contrato de HU07/HU12 devuelve la pareja manual.

El [ADR-006](../adr/006-enrutador-multinivel.md) sigue **Propuesto**: este ensayo no usa embeddings y no mide calidad, latencia ni tamaño de un modelo candidato. No permite elegirlo ni aceptar el ADR.
