# Historias de Usuario del Sprint 2

En el Sprint 1 se completaron HU02, HU03 y HU09. Quedan 10 historias para los dos últimos Sprints. En este Sprint entran las de más riesgo y las que desbloquean a las demás, para que el Sprint 3 tenga margen si algo se retrasa.

Además, se completa lo que el [cierre del Sprint 1](TG04-cierre-sprint1.md) dejó pendiente de HU09: hoy solo funciona OpenAI y se acordó llegar a cinco proveedores (OpenAI, Anthropic, Gemini, Groq y DeepSeek). Va al principio del Sprint, porque HU07 y HU12 eligen entre proveedores y necesitan que haya varios disponibles.

| Historia | Requisitos | Motivo para entrar en el Sprint 2 |
| ----- | :---: | ----- |
| HU09 Configurar proveedores (tareas pendientes) | RF-06, RF-09, RNF-02, RNF-03 | Pendiente del Sprint 1. Desbloquea HU07 y HU12. |
| HU01 Registro, inicio y cierre de sesión | RF-01, RF-02, RNF-02, RNF-05 | Muy arriesgada y bloquea HU04, HU06, HU08 y HU13. |
| HU05 Optimización del prompt | RF-10, RNF-12 | Muy arriesgada y muy valiosa. |
| HU07 Selección manual de proveedor | RF-07, RNF-09, RNF-10 | Poco esfuerzo, muy valiosa. Es el respaldo del modo Auto (ADR-006). |
| HU10 Alerta de vulnerabilidades | RF-13, RNF-01, RNF-11 | Poco esfuerzo, muy valiosa. Solo depende de HU03, ya terminada. |
| HU12 Selección automática de modelo | RF-08, RNF-08, RNF-12 | Muy arriesgada y de mucho esfuerzo. Necesita HU07. Incluye la antigua HU14, fusionada con ella. |

Quedan para el Sprint 3: HU04 (registro de secretos interceptados, necesita el usuario de HU01), HU06 (eliminar cuenta), HU08 (modificar cuenta), HU11 (historial, usa la salida de HU10 y HU12) y HU13 (recuperar contraseña).

# Capacidad del Equipo (Sprint 2)

| Miembro | Disponibilidad | Capacidad |
| :---- | :---- | :---- |
| Miguel Alba Ruiz | 12h | 10h |
| Gonzalo Pantín de Miguel | 12h | 10h |
| Carlos García Guzmán | 16h | 14h |
| José Javier Gutiérrez Berastain | 13h | 11h |
| Ignacio Freijeiro Tapia | 13h | 11h |
| Fernando Luis Pinilla Molina | 12h | 10h |
| José Carlos Durán Nuño | 17h | 12h |
| Candela Dávila Moreno | 14h | 12h |

La disponibilidad sube respecto al Sprint 1 para incluir las tareas pendientes de HU09: 2 h más para seis miembros y 1 h más para Carlos y José Javier, lo justo para que nadie supere el 90 %.

# Tareas y Esfuerzo

| Tarea | Esfuerzo |
| ----- | :---: |
| HU09-T08 Ampliar la validación de conectividad a los cinco proveedores acordados | 3h |
| HU09-T09 Añadir Groq y DeepSeek al catálogo y habilitar los cinco proveedores en la vista | 1h |
| HU09-T10 Enviar prompts a los cinco proveedores desde el chat | 4h |
| HU09-T11 Pruebas de los cinco proveedores | 1,5h |
| HU01-T01 Crear módulo de persistencia de datos de usuario | 3h |
| HU01-T02 Crear módulo de gestión de usuarios | 4h |
| HU01-T03 Crear módulo de verificación de las credenciales | 2,5h |
| HU05-T01 Definir estrategia de optimización de prompts | 2h |
| HU05-T02 Diseñar módulo de optimización | 1,5h |
| HU05-T03 Implementar transformación del prompt | 3h |
| HU05-T04 Permitir comparar prompt original y optimizado | 1,5h |
| HU05-T05 Integrar optimizador con el flujo de envío | 1,5h |
| HU05-T06 Crear pruebas de optimización | 2h |
| HU07-T01 Diseño de la interfaz de selección en la extensión de VS Code | 1,5h |
| HU07-T02 Implementación de la selección manual de modelos en la extensión | 3h |
| HU07-T03 Pruebas de integración del flujo de elección manual | 2h |
| HU10-T01 Definir estructura del informe | 1h |
| HU10-T02 Generar el informe a partir de la salida de HU03 | 2h |
| HU10-T03 Diseñar formato de alerta | 1h |
| HU10-T04 Integrar la alerta en la respuesta devuelta al desarrollador | 1,5h |
| HU10-T05 Crear pruebas del informe | 1,5h |
| HU12-T01 Análisis y diseño del algoritmo de enrutamiento automático (costes y capacidades, diseño del algoritmo, prototipo de clasificación) | 4h |
| HU12-T02 Implementación de la arquitectura de proxy y niveles de clasificación (proxy, niveles 0, 1 y 2) | 6,5h |
| HU12-T03 Pruebas de la lógica de selección y redirección automática | 2h |
| TG01 Auditoría inicial del Backlog y configuración de campos | 1,5h |
| TG02 Recopilación de tiempos y control de flujo interno | 2h |
| TG03 Auditoría de métricas de calidad y seguridad | 3h |
| TG04 Cierre de iteración e informe de estado externo | 2h |

# Carga de Trabajo

| Alumno | Capacidad | Tareas | Revisiones (0,5 h c/u) | Carga total |
| :---- | :---- | :---- | :---- | :---- |
| Miguel Alba Ruiz | 10h | HU01-T01, HU05-T02, HU05-T05, HU10-T04 (7,5h) | 3 (1,5h) | 9h (90%) |
| Gonzalo Pantín de Miguel | 10h | HU07-T03, HU10-T01, HU10-T05, TG03 (7,5h) | 3 (1,5h) | 9h (90%) |
| Carlos García Guzmán | 14h | HU05-T03, HU12-T02 (9,5h) | 6 (3h) | 12,5h (89%) |
| José Javier Gutiérrez Berastain | 11h | HU05-T04, HU07-T01, HU07-T02, HU10-T03 (7h) | 5 (2,5h) | 9,5h (86%) |
| Ignacio Freijeiro Tapia | 11h | HU01-T02, HU01-T03, HU09-T11 (8h) | 3 (1,5h) | 9,5h (86%) |
| Fernando Luis Pinilla Molina | 10h | HU05-T06, HU09-T10, TG04 (8h) | 2 (1h) | 9h (90%) |
| José Carlos Durán Nuño | 12h | HU09-T09, HU10-T02, HU12-T03, TG01, TG02 (8,5h) | 3 (1,5h) | 10h (83%) |
| Candela Dávila Moreno | 12h | HU05-T01, HU09-T08, HU12-T01 (9h) | 3 (1,5h) | 10,5h (88%) |

Total asignado: 79 h de 90 h de capacidad (87,8 %): 56,5 h de desarrollo, 8,5 h de tareas de gestión y 14 h de revisión. Ningún miembro supera el tope del 90 % del acuerdo de trabajo.

Las tareas de gestión rotan: ni los responsables ni los revisores de TG01-TG04 repiten respecto al Sprint 1 (Miguel, Carlos, Ignacio y José Javier), y tampoco Candela, que llevó TG05.

# Asignación de Revisores

| Tarea | Responsable | Revisor |
| ----- | :---: | :---: |
| HU09-T08 Validación de conectividad con los cinco proveedores | Candela | Carlos |
| HU09-T09 Groq y DeepSeek en el catálogo y la vista | José Carlos | José Javier |
| HU09-T10 Envío de prompts a los cinco proveedores | Fernando | Miguel |
| HU09-T11 Pruebas de los cinco proveedores | Ignacio | Carlos |
| HU01-T01 Crear módulo de persistencia de datos de usuario | Miguel | Ignacio |
| HU01-T02 Crear módulo de gestión de usuarios | Ignacio | Carlos |
| HU01-T03 Crear módulo de verificación de las credenciales | Ignacio | Miguel |
| HU05-T01 Definir estrategia de optimización de prompts | Candela | Carlos |
| HU05-T02 Diseñar módulo de optimización | Miguel | José Javier |
| HU05-T03 Implementar transformación del prompt | Carlos | Candela |
| HU05-T04 Permitir comparar prompt original y optimizado | José Javier | Candela |
| HU05-T05 Integrar optimizador con el flujo de envío | Miguel | Carlos |
| HU05-T06 Crear pruebas de optimización | Fernando | Gonzalo |
| HU07-T01 Diseño de la interfaz de selección | José Javier | Ignacio |
| HU07-T02 Implementación de la selección manual de modelos | José Javier | Miguel |
| HU07-T03 Pruebas de integración del flujo de elección manual | Gonzalo | José Javier |
| HU10-T01 Definir estructura del informe | Gonzalo | José Carlos |
| HU10-T02 Generar el informe a partir de la salida de HU03 | José Carlos | Gonzalo |
| HU10-T03 Diseñar formato de alerta | José Javier | Carlos |
| HU10-T04 Integrar la alerta en la respuesta | Miguel | José Javier |
| HU10-T05 Crear pruebas del informe | Gonzalo | Ignacio |
| HU12-T01 Análisis y diseño del algoritmo de enrutamiento | Candela | José Carlos |
| HU12-T02 Arquitectura de proxy y niveles de clasificación | Carlos | Candela |
| HU12-T03 Pruebas de selección y redirección automática | José Carlos | José Javier |
| TG01 Auditoría inicial del Backlog y configuración de campos | José Carlos | Fernando |
| TG02 Recopilación de tiempos y control de flujo interno | José Carlos | Fernando |
| TG03 Auditoría de métricas de calidad y seguridad | Gonzalo | José Carlos |
| TG04 Cierre de iteración e informe de estado externo | Fernando | Gonzalo |

# Dependencias identificadas

| Tarea | Depende de |
| ----- | :---: |
| HU09-T10 Envío a los cinco proveedores | HU09-T09 |
| HU09-T11 Pruebas de los cinco proveedores | HU09-T08, T09, T10 |
| HU01-T02 Gestión de usuarios | HU01-T01 |
| HU01-T03 Verificación de credenciales | HU01-T02 |
| HU05-T02 Diseño del módulo | HU05-T01 |
| HU05-T03 Transformación del prompt | HU05-T02 |
| HU05-T04 Comparar original y optimizado | HU05-T03 |
| HU05-T05 Integrar con el flujo de envío | HU05-T03 |
| HU05-T06 Pruebas de optimización | HU05-T03, T05 |
| HU07-T02 Selección manual | HU07-T01, HU09-T09 |
| HU07-T03 Pruebas de elección manual | HU07-T02 |
| HU10-T02 Generar el informe | HU10-T01 |
| HU10-T03 Formato de alerta | HU10-T01 |
| HU10-T04 Integrar la alerta | HU10-T02, T03 |
| HU10-T05 Pruebas del informe | HU10-T02, T04 |
| HU12-T02 Proxy y niveles de clasificación | HU12-T01, HU07-T02, HU09-T10 |
| HU12-T03 Pruebas de selección automática | HU12-T02 |
| TG03 Auditoría de métricas | HU05-T06, HU10-T05, HU12-T03 |
| TG04 Cierre de iteración | TG02, TG03 |

# Situaciones de riesgo o incertidumbre identificadas

* **HU09, cinco proveedores:** Anthropic y Gemini usan una API y una autenticación distintas de las de OpenAI, mientras que Groq y DeepSeek son compatibles con ella. Las pruebas usan proveedores simulados; para la comprobación real hace falta una API Key de prueba de cada proveedor, que nunca se commitea. HU07-T02 y HU12-T02 dependen de estas tareas, así que hay que empezarlas el primer día.
* **HU09, tareas fuera del Sprint:** en ClickUp, HU09 tiene además T12 (avisar en el chat del saldo y los límites de uso) y T13 (integrar la suscripción de ChatGPT). No entran en este Sprint porque superarían el tope del 90 %; el equipo decidirá si van al Sprint 3. Antes de T13 hay que comprobar si existe un mecanismo oficial para usar esa suscripción desde una extensión.
* **HU01, backend de cuentas:** el ADR-002 sigue como `Propuesto` y exige desplegar un servicio propio (Node.js, PostgreSQL). HU01-T01 debe pasarlo a `Aceptado` antes de implementar y decidir dónde se despliega. Si el despliegue se retrasa, se trabaja contra una instancia local para no bloquear HU01-T02 y HU01-T03.
* **HU12, enrutador multinivel:** el ADR-006 sigue como `Propuesto` y los niveles 1 y 2 (embeddings y LLM local) son la parte más incierta del proyecto. El prototipo de clasificación (subtarea T01.3) se hace al principio del Sprint para medir la clasificación antes de comprometer HU12-T02. HU12-T01 debe pasar el ADR-006 a `Aceptado`. HU12-T02 es la tarea más grande del Sprint; el nivel 2 es opcional según el ADR-006 y, si no da tiempo, el enrutador se queda en el nivel 1 con respaldo en la selección manual.
* **Flujo de envío compartido:** HU05-T05, HU10-T04 y HU12-T02 modifican el mismo flujo (enmascarar, optimizar, enrutar, enviar, alertar). Sus responsables acuerdan el orden y la interfaz al inicio del Sprint y lo cubren con una prueba de contrato.
* **HU05 y secretos:** el optimizador recibe el prompt ya enmascarado y no puede alterar ni eliminar los marcadores, o la reidentificación fallaría. HU05-T06 lo incluye como caso crítico del KPI 4 (100 % obligatorio).
* **HU10 y RNF-01:** el informe y la alerta no pueden contener el valor original del secreto. HU10-T05 lo comprueba igual que HU03-T05.
* **Sprint 3 ajustado:** las historias restantes suman 28 tareas (10 solo de HU08), así que las revisiones pesarán más. Si este Sprint se retrasa, el margen para recuperarlo será pequeño. Se avisa al equipo de que puede ser necesario aumentar algo la disponibilidad en el Sprint 3.
