# Práctica P10 · Informe de detecciones de AURA

## Funcionalidad y alcance

HU10-T02 (#72) genera un informe local con las detecciones reales del enmascarado de HU03. Cada tramo enmascarado genera una entrada con tipo, etiqueta, ubicación de inicio y marcador. Sin coincidencias, la lista queda vacía. La fecha de recuperación es la última actividad registrada del chat más 30 días, en UTC. El informe no debe incluir valores originales, fragmentos, longitud, huellas ni contexto del prompt. La presentación de la alerta y su integración posterior quedan fuera de HU10-T02.

## Modelos y Visual Paradigm

- [Secure Tropos](diagramas/secure-tropos.svg) · Identifica al desarrollador, al equipo de AURA, al módulo de enmascarado y a un lector no autorizado. Relaciona sus objetivos, las dependencias de metadatos de HU03 y la amenaza de inferencia de secretos.
- [DSM](diagramas/dsm.svg) · Relaciona el informe y sus metadatos con confidencialidad, correspondencia con HU03, los patrones de proyección explícita y anotación durante el enmascarado, y las pruebas de contrato y retención.

El Secure Tropos está escrito como diagrama de casos de uso, porque el complemento no admite la notación propia de Tropos. Los objetivos son casos de uso con su categoría en el estereotipo. Las dependencias, que en Tropos irían de actor a actor a través de un *dependum*, se expresan como relaciones entre objetivos y actores: el desarrollador depende del SUD para entender qué se enmascaró, y el SUD depende del enmascarado de HU03 para recibir los metadatos. El objetivo "Informar del plazo de recuperación" solo lo exige el equipo y no tiene dependencias ni amenazas asociadas en el modelo.

El enmascarado de HU03 se modela como actor porque es un sistema externo al SUD. Su objetivo, que no aparece en el diagrama, es enmascarar los secretos antes de enviar el prompt.

Patrones de seguridad del DSM:

| Patrón | Objetivo | Ámbito de aplicación |
| --- | --- | --- |
| Proyección explícita de metadatos | Que un informe derivado de datos sensibles solo contenga los campos permitidos, aunque la fuente añada otros | Cualquier salida (informe, log, respuesta) que se construya a partir de estructuras que conocen el secreto |
| Anotación en el punto de enmascarado | Que cada entrada del informe corresponda a un tramo real enmascarado, sin reconstruirlo después | Cualquier componente que deba explicar una transformación sin conservar el valor transformado |

El DSM se escribió para esta tarea y nombra elementos de la implementación (`maskRequest`, `location`, `recoverableUntil`). Por eso describe la solución con detalle: "Copia de campos permitidos incluso en location" y "Señuelos ficticios y campos extras en location" son casi literalmente lo que B implementó y probó. Se mantiene sin cambios porque es el contexto que recibió B, y la tabla anterior recoge su lectura genérica.

Los dos diagramas se importaron individualmente en Visual Paradigm 17 con PlantUML v1.0.0 y quedaron guardados en el proyecto VPP local. La importación conjunta había fallado con `No @enduml found`. El importador individual no aceptó los estereotipos de casos de uso del Secure Tropos original. Para importarlo se trasladaron las categorías a las etiquetas en [la variante compatible](exportaciones-vp/secure-tropos-compatible.puml). Es el fichero preparado para importar en Visual Paradigm, no una exportación: la exportación correspondiente es [`secure_tropos_compatible.puml`](exportaciones-vp/secure_tropos_compatible.puml), en la misma carpeta.

Las exportaciones originales de los dos diagramas se conservan en [`exportaciones-vp/`](exportaciones-vp/). Secure Tropos conserva los cuatro actores, seis casos de uso y nueve relaciones, pero cinco enlaces originalmente dirigidos salen como asociaciones sin flecha. El DSM conserva las 14 clases y las 13 relaciones con sus etiquetas, con cambios de alias, orientación textual de asociaciones no dirigidas y estereotipos en minúsculas. Se usaron como contexto de B los [PlantUML canónicos de Secure Tropos](secure-tropos.puml) y [DSM](dsm.puml) (el fichero que el guion llama `security-dsm.puml`; se mantiene el nombre con el que aparece en el [prompt de B](prompt-B.txt)), que preservan la notación y las direcciones. Los SVG representan esas fuentes.

## Protocolo y ejecución

Ambas copias parten del commit `2c9c3672651d518771c79cf6cae8ea68f6e3af5f` de `develop`. Usamos dos sesiones independientes de Codex CLI con la misma configuración y las mismas condiciones funcionales, TypeScript y Vitest. Los registros no permiten acreditar el identificador de modelo resuelto en ambas sesiones. El [prompt de A](prompt-A.txt) contiene el encargo textual y el [prompt de B](prompt-B.txt) añade los dos modelos y cómo emplearlos. Se conservan las implementaciones y las pruebas generadas en sus copias respectivas.

Para reproducir, ejecutar `npm ci`, `npm run check` y `npm run test:integration` desde cada proyecto. En la revalidación en Windows se usó una carpeta temporal propia por copia para la suite unitaria. El ejecutor de integración no pudo resolver la descarga de VS Code inicialmente. Se repitió con el mismo ejecutor y el binario local de VS Code 1.95.0. No se editaron el código ni los tests generados para la comparación posterior.

| Aspecto | A · Solo texto | B · Modelos de contexto |
| --- | --- | --- |
| Funcionalidad implementada | El productor de HU03 anota cada detección y el generador construye el informe | Lo mismo, con la producción de metadatos y su proyección al informe separadas |
| Código generado y ejecutable | Sí. Pasan los tipos, 413 pruebas en 26 archivos y 10 de integración en VS Code 1.95.0 | Sí. Pasan los tipos, 417 pruebas en 27 archivos y 10 de integración en VS Code 1.95.0 |
| Generación de pruebas | 2 pruebas nuevas en un archivo | 6 pruebas nuevas en dos archivos: productor e informe por separado |
| Cobertura de requisitos funcionales | Orden, solapamiento, secreto conocido, CRLF, UTF-16, marcador exacto, informe vacío y fecha en UTC | Lo mismo, más el empate de precedencia, los marcadores preexistentes y la fecha desde una hora con desfase |
| Cobertura de propiedades de seguridad | Minimización solo en la ruta habitual: igualdad estricta del informe con datos normales | Minimización también ante campos inesperados, en la detección y en `location` |
| Pruebas de casos negativos y ataques | Ninguna de ataque; solo el caso sin secretos | Una entrada con valor, fragmentos, longitud, huella, fin y contexto ficticios, además del caso sin secretos y el marcador preexistente |
| Cumplimiento del patrón de seguridad | Cumple la anotación en el punto de enmascarado. No aplica la proyección explícita: devuelve el array del productor | Cumple los dos patrones del DSM |
| Número de correcciones manuales | 0. El registro conserva iteraciones del agente y una comprobación intermedia con errores de tipos | 0. El agente ajustó un dato de prueba que no superaba el umbral de entropía |
| Problemas o errores detectados | Conserva campos extra si el productor llega a añadirlos. Define los 30 días de retención aparte del historial | El error ante un tipo de detección desconocido no tiene prueba. Los tests se generaron con BOM |

**Evidencia.** [Resultados de A](experimento-A/resultados.txt) y [resultados de B](experimento-B/resultados.txt). Cada fichero conserva el extracto de la ejecución original en Windows y la salida completa de una revalidación en Linux (Node.js 24, 2026-12-11), con los mismos totales. Las diez pruebas de integración validan la extensión existente. La cobertura específica del informe se comprueba en las pruebas unitarias y de contrato.

## Evaluación de las pruebas

| Pregunta de la Fase 7 | A · Solo texto | B · Modelos de contexto |
| --- | --- | --- |
| ¿Código funcional? | Sí | Sí |
| ¿Pruebas automatizadas? | Sí, 2 | Sí, 6 |
| ¿Corresponden a los requisitos funcionales? | Sí: orden, ubicación, marcador, informe vacío y fecha | Sí, con los mismos casos y tres más |
| ¿Cubren las propiedades de seguridad del patrón? | Correspondencia con HU03, sí. Minimización, solo con datos normales | Las tres pruebas del DSM: estructura exacta, contrato y fecha |
| ¿Hay propiedades sin implementar? | La proyección explícita: el informe reutiliza el array del productor | Ninguna de las del DSM |
| ¿Hay propiedades implementadas sin prueba? | No se ha encontrado ninguna | El rechazo de un tipo de detección desconocido |
| ¿Las pruebas detectan incumplimientos? | No ante campos extra. Un generador que los conserve pasa sus pruebas, y A es ese caso | Sí. Si se sustituye la proyección por el array del productor, la prueba de proyección falla |

La última fila es el caso de falsa confianza que describe el guion. Las pruebas de A pasan todas y, sin embargo, su generador conserva `value` y `context` cuando el productor se los entrega ([comparación](comparacion-metadatos.txt)). En B se comprobó sustituyendo la proyección de `createDetectionReport` por `input.detections` en una copia temporal: falla la prueba de proyección y también la de correspondencia, esta última porque el productor de B no aporta `typeLabel`.

## Análisis comparativo

1. **Influencia del contexto.** Las dos implementaciones cubren el contrato funcional. B separa la producción de metadatos de su proyección al informe y verifica ambas operaciones de forma independiente.
2. **Conocimiento de seguridad.** La diferencia más clara es el filtrado en el límite del informe. Se llamó a los dos generadores compilados con la misma entrada ficticia, que añadía un campo `value` a una detección y `context` a su ubicación. A conservó los dos campos y B los descartó. Esto demuestra una diferencia ante entradas con campos adicionales, sin afirmar que el productor normal de A filtre valores reales. [Resultado de la comparación](comparacion-metadatos.txt), generado con [este script](comparar-metadatos.cjs). Como el DSM ya prescribe la proyección y su prueba negativa, esta ventaja muestra que la IA siguió el modelo, no que descubriera la propiedad por su cuenta.
3. **Generación de pruebas.** B aporta cuatro pruebas adicionales y comprueba explícitamente el filtrado de propiedades inesperadas, el empate entre patrones y los marcadores preexistentes. En A la igualdad estricta de la salida habitual comprueba la estructura, pero no somete al generador a campos inesperados.
4. **Influencia de Secure Tropos.** El modelo hace explícito al lector no autorizado y vincula su amenaza con la minimización. La prueba negativa de B es coherente con ese objetivo. Como los modelos se añadieron juntos, este diseño no permite atribuir el cambio a Secure Tropos o al DSM por separado.
5. **Calidad del resultado.** B ofrece la mejor defensa ante cambios del productor porque construye la salida a partir de campos permitidos. También reduce el riesgo de que la fecha del informe y la del historial diverjan al compartir la duración de retención. Las dos versiones superaron las verificaciones tras corregir problemas del entorno de ejecución.
6. **Limitaciones.** Una ejecución por condición no permite generalizar. El guion exige el mismo modelo de IA en los dos experimentos. Las dos sesiones usaron la misma configuración de Codex CLI, pero los registros no muestran qué modelo resolvió cada una, así que no se puede descartar que difiera. El complemento perdió dirección en cinco enlaces de Secure Tropos y se usaron las fuentes canónicas para conservarla. Las pruebas certifican los casos ejercitados, no cubren la presentación futura de la alerta ni todo posible dato malformado. El prompt de B no solo añade los modelos: también pide "pruebas positivas y negativas para las propiedades pertinentes", mientras que A pide una prueba del contrato. El guion lo admite en su ejemplo de prompt B, pero significa que la prueba negativa de B puede deberse a esa instrucción y no solo a los modelos. En cuanto a la interpretación de los diagramas, B tradujo cada clase `<<prueba>>` del DSM en una prueba concreta: estructura exacta con señuelos y campos extra en `location`; contrato con CRLF, UTF-16, solapamiento, secreto conocido, marcador, orden y lista vacía; y fecha en UTC. Siguió también la precedencia de HU03 del patrón de anotación, con la prueba del empate. Del Secure Tropos tomó la amenaza del lector no autorizado (la prueba negativa) y el plazo de recuperación. No se ha encontrado ninguna relación malinterpretada. B añadió por su cuenta la prueba del marcador preexistente y el rechazo de tipos desconocidos, que no están en los modelos.
7. **Valoración.** En esta funcionalidad, aportar modelos ayudó a convertir un objetivo de confidencialidad en una propiedad verificable. El valor observado está en qué comprueban las pruebas, especialmente la entrada negativa, además del aumento en su número.

## Conclusiones

La ingeniería de contexto con modelos mejoró el resultado en lo que importa para esta funcionalidad: B convierte la confidencialidad del informe en una propiedad del código (la proyección) y en una prueba que falla si se incumple. A cumple los requisitos funcionales y pasa todas sus pruebas, pero no resistiría un cambio del productor que añadiera datos sensibles.

La mejora depende de la calidad del modelo. El DSM aportó casi literalmente el patrón y la prueba que marcan la diferencia, así que su valor está en obligar al grupo a hacer explícitas las propiedades de seguridad antes de pedir el código, más que en lo que la IA dedujo sola. El coste fue el de modelar y el de adaptar los diagramas a las limitaciones del complemento.

Con una sola ejecución por condición, un prompt de B que además pedía pruebas negativas y sin poder acreditar el modelo usado, el resultado es una indicación y no una prueba. Para confirmarlo habría que repetir cada condición varias veces y separar el efecto de Secure Tropos, del DSM y de la instrucción de pruebas negativas.

## Reproducir los experimentos

1. Extrae dos copias limpias de [la base común](https://github.com/candeladavila/AURA/tree/2c9c3672651d518771c79cf6cae8ea68f6e3af5f). Conserva los manifiestos y el lockfile de ese commit.
2. En la primera copia, superpón el directorio `src/` de [experimento-A](experimento-A/) al `src/` base. En la segunda, aplica la misma operación con [experimento-B](experimento-B/). Cada carpeta contiene los archivos creados o modificados en ese experimento.
3. Ejecuta `npm ci`, `npm run check` y `npm run test:integration` desde la raíz de cada copia. Usa Node.js 22 o 24: con Node.js 26 fallan 33 pruebas de red ajenas a HU10-T02, porque los mocks de `undici` dejan de interceptar `fetch`.
4. Para repetir la comparación de metadatos, ejecuta `node comparar-metadatos.cjs <copia-A> <copia-B>` desde esta carpeta. La salida debe coincidir con [comparacion-metadatos.txt](comparacion-metadatos.txt).

Los SVG y PlantUML permiten consultar los modelos en el repositorio. El VPP editable queda en el paquete local, ya que el archivo contiene metadatos de la máquina.
