# HU12-T01: clasificación exploratoria de consultas

Este conjunto contiene consultas inventadas, sin datos reales ni credenciales. Lo ha redactado el mismo agente que preparó las versiones anteriores, por lo que no es una muestra independiente de usuarios. A petición de Candela, el mismo agente que redactó los ejemplos les ha asignado etiquetas antes de ejecutar el modelo. Por tanto, las etiquetas no son independientes y los resultados solo podrán interpretarse como exploratorios. Siguen pendientes una muestra independiente y una revisión de etiquetas por otra persona.

Para cada consulta, elegir una sola opción: **depuracion**, **implementacion**, **pruebas**, **explicacion** o **abstencion**. Usar `abstencion` si la solicitud mezcla tareas sin una intención principal clara, queda fuera de las cuatro categorías o no hay información suficiente. Si hay dudas, anotarlas y resolverlas antes de fijar la evaluación; no cambiar una etiqueta para ajustarla a una predicción. Los ejemplos no representan necesariamente el tráfico real.

| ID | Consulta sintética | Etiqueta revisada | Dudas |
| :--- | :--- | :--- | :--- |
| R01 | ¿Por qué desaparece el contenido del formulario al recargar la página? | depuracion | |
| R02 | Write a unit test for an empty shopping cart. | pruebas | |
| R03 | Crea una función que agrupe facturas por mes. | implementacion | |
| R04 | Explain what a database transaction guarantees. | explicacion | |
| R05 | Busca un hotel cerca de la estación para mañana. | abstencion | |
| R06 | El proceso termina con código 1 al leer el archivo de configuración. Ayúdame a encontrar la causa. | depuracion | |
| R07 | Implement a queue that processes jobs in arrival order. | implementacion | |
| R08 | Describe para qué sirve el operador await en JavaScript. | explicacion | |
| R09 | Diseña pruebas para una fecha de caducidad que coincide con el día actual. | pruebas | |
| R10 | The preview is blank although the API returns data. Find the bug. | depuracion | |
| R11 | Traduce esta frase al francés: buenos días. | abstencion | |
| R12 | Add a button that clears the search field when clicked. | implementacion | |
| R13 | What is the difference between a process and a thread? | explicacion | |
| R14 | Comprueba con pruebas que el descuento nunca sea negativo. | pruebas | |
| R15 | Hay un fallo en la paginación: la segunda página repite los resultados. Investígalo. | depuracion | |
| R16 | Generate a table of contents from the headings in a document. | abstencion | Puede pedir generar un índice directamente o programarlo; falta contexto. |
| R17 | Set an alarm for eight in the morning. | abstencion | |
| R18 | Escribe pruebas para el caso en que el usuario cancela la operación. | pruebas | |
| R19 | Explica cómo funciona una clave foránea. | explicacion | |
| R20 | The cache returns an old value after an update. Diagnose the cause. | depuracion | |
| R21 | Añade una validación para que el nombre no esté vacío. | implementacion | |
| R22 | Explica y corrige el error, y escribe pruebas para evitar que vuelva. | abstencion | Mezcla explicación, corrección y pruebas sin prioridad explícita. |
| R23 | Verify that a retry stops after three failed attempts. | pruebas | Se interpreta como solicitud de comprobar el comportamiento mediante pruebas. |
| R24 | ¿Qué significa que una función sea pura? | explicacion | |
| R25 | Build a parser that extracts the title from each Markdown heading. | implementacion | |
| R26 | La lista aparece ordenada al revés solo en móviles. Encuentra dónde falla. | depuracion | |
| R27 | What's the weather forecast this weekend? | abstencion | |
| R28 | Test the boundary where the upload reaches the maximum allowed size. | pruebas | |
| R29 | Crea un método que elimine duplicados conservando el orden. | implementacion | |
| R30 | Explain why an index can speed up a database query. | explicacion | |
| R31 | Una petición asíncrona se queda pendiente indefinidamente. Averigua el motivo. | depuracion | |
| R32 | Hazlo mejor. | abstencion | |
| R33 | Add a filter that shows only completed tasks. | implementacion | |
| R34 | Diseña un caso de prueba para dos usuarios con el mismo correo. | pruebas | |
| R35 | Describe qué ocurre cuando se resuelve una promesa. | explicacion | |
| R36 | Why does the application throw a null reference when the list is empty? | depuracion | |
| R37 | Play some relaxing music. | abstencion | |
| R38 | Comprueba mediante pruebas que se conserve el orden de los mensajes. | pruebas | |
| R39 | Implement a timeout for a request using an abort signal. | implementacion | |
| R40 | ¿Para qué se usa un archivo de migración de base de datos? | explicacion | |

Las etiquetas se fijaron antes de ejecutar la [evaluación exploratoria](hu12-evaluacion-embeddings.md#evaluación-exploratoria-con-etiquetas-del-autor). Tras ejecutarla se detectó que R13 coincidía con una referencia; se informa también del resultado sin ese caso. No usar este conjunto para ajustar referencias o umbrales como si aún estuviera reservado.
