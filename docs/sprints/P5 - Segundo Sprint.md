# Historias de Usuario del Sprint 2

En el Sprint 1 se completaron HU02, HU03 y HU09. Quedan 10 historias para los dos últimos Sprints. En este Sprint entran las de más riesgo y las que desbloquean a las demás, para que el Sprint 3 tenga margen si algo se retrasa.

| Historia | Requisitos | Motivo para entrar en el Sprint 2 |
| ----- | :---: | ----- |
| HU01 Registro, inicio y cierre de sesión | RF-01, RF-02, RNF-02, RNF-05 | Muy arriesgada y bloquea HU04, HU06, HU08 y HU13. |
| HU05 Optimización del prompt | RF-10, RNF-12 | Muy arriesgada y muy valiosa. |
| HU07 Selección manual de proveedor | RF-07, RNF-09, RNF-10 | Poco esfuerzo, muy valiosa. Es el respaldo del modo Auto (ADR-006). |
| HU10 Alerta de vulnerabilidades | RF-13, RNF-01, RNF-11 | Poco esfuerzo, muy valiosa. Solo depende de HU03, ya terminada. |
| HU12 Selección automática de modelo | RF-08, RNF-08, RNF-12 | Muy arriesgada y de mucho esfuerzo. Necesita HU07. Incluye la antigua HU14, fusionada con ella. |

Quedan para el Sprint 3: HU04 (registro de secretos interceptados, necesita el usuario de HU01), HU06 (eliminar cuenta), HU08 (modificar cuenta), HU11 (historial, usa la salida de HU10 y HU12) y HU13 (recuperar contraseña).

# Capacidad del Equipo (Sprint 2)

| Miembro | Disponibilidad | Capacidad |
| :---- | :---- | :---- |
| Miguel Alba Ruiz | 10h | 8h |
| Gonzalo Pantín de Miguel | 10h | 8h |
| Carlos García Guzmán | 15h | 13h |
| José Javier Gutiérrez Berastain | 12h | 10h |
| Ignacio Freijeiro Tapia | 11h | 9h |
| Fernando Luis Pinilla Molina | 10h | 8h |
| José Carlos Durán Nuño | 15h | 10h |
| Candela Dávila Moreno | 12h | 10h |

# Tareas y Esfuerzo

| Tarea | Esfuerzo |
| ----- | :---: |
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
| Miguel Alba Ruiz | 8h | HU01-T01, HU05-T05, HU10-T04 (6h) | 2 (1h) | 7h (88%) |
| Gonzalo Pantín de Miguel | 8h | HU10-T01, HU10-T05, TG03 (5,5h) | 3 (1,5h) | 7h (88%) |
| Carlos García Guzmán | 13h | HU05-T03, HU12-T02 (9,5h) | 4 (2h) | 11,5h (88%) |
| José Javier Gutiérrez Berastain | 10h | HU05-T04, HU07-T01, HU07-T02, HU10-T03 (7h) | 4 (2h) | 9h (90%) |
| Ignacio Freijeiro Tapia | 9h | HU01-T02, HU01-T03 (6,5h) | 3 (1,5h) | 8h (89%) |
| Fernando Luis Pinilla Molina | 8h | HU05-T06, HU07-T03, TG04 (6h) | 2 (1h) | 7h (88%) |
| José Carlos Durán Nuño | 10h | HU10-T02, HU12-T03, TG01, TG02 (7,5h) | 3 (1,5h) | 9h (90%) |
| Candela Dávila Moreno | 10h | HU05-T01, HU05-T02, HU12-T01 (7,5h) | 3 (1,5h) | 9h (90%) |

Total asignado: 67,5 h de 76 h de capacidad (88,8 %): 47 h de desarrollo, 8,5 h de tareas de gestión y 12 h de revisión. Ningún miembro supera el tope del 90 % del acuerdo de trabajo.

Las tareas de gestión rotan: ni los responsables ni los revisores de TG01-TG04 repiten respecto al Sprint 1 (Miguel, Carlos, Ignacio y José Javier), y tampoco Candela, que llevó TG05.

# Asignación de Revisores

| Tarea | Responsable | Revisor |
| ----- | :---: | :---: |
| HU01-T01 Crear módulo de persistencia de datos de usuario | Miguel | Ignacio |
| HU01-T02 Crear módulo de gestión de usuarios | Ignacio | Carlos |
| HU01-T03 Crear módulo de verificación de las credenciales | Ignacio | Miguel |
| HU05-T01 Definir estrategia de optimización de prompts | Candela | Carlos |
| HU05-T02 Diseñar módulo de optimización | Candela | José Javier |
| HU05-T03 Implementar transformación del prompt | Carlos | Candela |
| HU05-T04 Permitir comparar prompt original y optimizado | José Javier | Candela |
| HU05-T05 Integrar optimizador con el flujo de envío | Miguel | Carlos |
| HU05-T06 Crear pruebas de optimización | Fernando | Gonzalo |
| HU07-T01 Diseño de la interfaz de selección | José Javier | Ignacio |
| HU07-T02 Implementación de la selección manual de modelos | José Javier | Miguel |
| HU07-T03 Pruebas de integración del flujo de elección manual | Fernando | José Javier |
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
| HU01-T02 Gestión de usuarios | HU01-T01 |
| HU01-T03 Verificación de credenciales | HU01-T02 |
| HU05-T02 Diseño del módulo | HU05-T01 |
| HU05-T03 Transformación del prompt | HU05-T02 |
| HU05-T04 Comparar original y optimizado | HU05-T03 |
| HU05-T05 Integrar con el flujo de envío | HU05-T03 |
| HU05-T06 Pruebas de optimización | HU05-T03, T05 |
| HU07-T02 Selección manual | HU07-T01 |
| HU07-T03 Pruebas de elección manual | HU07-T02 |
| HU10-T02 Generar el informe | HU10-T01 |
| HU10-T03 Formato de alerta | HU10-T01 |
| HU10-T04 Integrar la alerta | HU10-T02, T03 |
| HU10-T05 Pruebas del informe | HU10-T02, T04 |
| HU12-T02 Proxy y niveles de clasificación | HU12-T01, HU07-T02 |
| HU12-T03 Pruebas de selección automática | HU12-T02 |
| TG03 Auditoría de métricas | HU05-T06, HU10-T05, HU12-T03 |
| TG04 Cierre de iteración | TG02, TG03 |

# Situaciones de riesgo o incertidumbre identificadas

* **HU01, backend de cuentas:** el ADR-002 sigue como `Propuesto` y exige desplegar un servicio propio (Node.js, PostgreSQL). HU01-T01 debe pasarlo a `Aceptado` antes de implementar y decidir dónde se despliega. Si el despliegue se retrasa, se trabaja contra una instancia local para no bloquear HU01-T02 y HU01-T03.
* **HU12, enrutador multinivel:** el ADR-006 sigue como `Propuesto` y los niveles 1 y 2 (embeddings y LLM local) son la parte más incierta del proyecto. El prototipo de clasificación (subtarea T01.3) se hace al principio del Sprint para medir la clasificación antes de comprometer HU12-T02. HU12-T01 debe pasar el ADR-006 a `Aceptado`. HU12-T02 es la tarea más grande del Sprint; el nivel 2 es opcional según el ADR-006 y, si no da tiempo, el enrutador se queda en el nivel 1 con respaldo en la selección manual.
* **Flujo de envío compartido:** HU05-T05, HU10-T04 y HU12-T02 modifican el mismo flujo (enmascarar, optimizar, enrutar, enviar, alertar). Sus responsables acuerdan el orden y la interfaz al inicio del Sprint y lo cubren con una prueba de contrato.
* **HU05 y secretos:** el optimizador recibe el prompt ya enmascarado y no puede alterar ni eliminar los marcadores, o la reidentificación fallaría. HU05-T06 lo incluye como caso crítico del KPI 4 (100 % obligatorio).
* **HU10 y RNF-01:** el informe y la alerta no pueden contener el valor original del secreto. HU10-T05 lo comprueba igual que HU03-T05.
* **Sprint 3 ajustado:** las historias restantes suman 28 tareas (10 solo de HU08), así que las revisiones pesarán más. Si este Sprint se retrasa, el margen para recuperarlo será pequeño. Se avisa al equipo de que puede ser necesario aumentar algo la disponibilidad en el Sprint 3.
