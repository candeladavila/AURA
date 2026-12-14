# Historias de Usuario del Sprint 3

El Sprint 3 es el último, así que entra todo lo que queda del backlog: las cinco historias que el [plan del Sprint 2](P5%20-%20Segundo%20Sprint.md) dejó para este Sprint, las dos tareas de HU09 que quedaron fuera por capacidad (T12 y T13) y la corrección pendiente de HU12.

| Historia | Requisitos | Motivo para entrar en el Sprint 3 |
| ----- | :---: | ----- |
| HU04 Auditoría de incidentes | RF-14, RNF-01 | Necesitaba el usuario de HU01, ya terminada. |
| HU06 Eliminación de una cuenta | RF-05, RNF-05, RNF-06, RNF-13 | Necesitaba el backend de cuentas de HU01. |
| HU08 Modificar una cuenta | RF-03, RNF-04, RNF-11 | Necesitaba el backend de cuentas de HU01. |
| HU11 Ver historial de peticiones | RF-15, RNF-01, RNF-09, RNF-10, RNF-13 | Usa la salida de HU10 y HU12, ya terminadas. |
| HU13 Recuperación de contraseña | RF-04 | Necesitaba el backend de cuentas de HU01. |
| HU09 Configurar proveedores (T12 y T13) | RF-16, RF-17 | Quedaron fuera del Sprint 2 por capacidad. |
| HU12 Selección automática de modelo (#130) | RF-08 | Bug de las pruebas en Windows detectado en HU12-T03. |

# Capacidad del Equipo (Sprint 3)

| Miembro | Disponibilidad | Capacidad |
| :---- | :---- | :---- |
| Miguel Alba Ruiz | 15h | 13h |
| Gonzalo Pantín de Miguel | 16h | 14h |
| Carlos García Guzmán | 17h | 15h |
| José Javier Gutiérrez Berastain | 14h | 12h |
| Ignacio Freijeiro Tapia | 14h | 12h |
| Fernando Luis Pinilla Molina | 13h | 11h |
| José Carlos Durán Nuño | 18h | 13h |
| Candela Dávila Moreno | 15h | 13h |

La disponibilidad sube 1 h para todos respecto al Sprint 2, como se avisó en sus riesgos, y 3 h para Miguel, que asume más revisiones para descargar al resto. Con la capacidad del Sprint 2 (90 h), las 85 h de este Sprint supondrían un 94 % y no se cumpliría el tope del 90 %. El 14/12/2026 la disponibilidad de Gonzalo subió 3 h más (ver [Reajuste del 14/12/2026](#reajuste-del-14122026)).

# Tareas y Esfuerzo

| Tarea | Esfuerzo |
| ----- | :---: |
| HU04-T01 Módulo de envío de incidencias | 2,5h |
| HU04-T02 Módulo de recepción de incidencias | 3h |
| HU04-T03 Módulo de respuesta y vista de incidencias | 3h |
| HU06-T01 Implementar solicitud de eliminación de cuenta | 2h |
| HU06-T02 Validar identidad/sesión del usuario | 1h |
| HU06-T03 Eliminar o anonimizar datos asociados | 1,5h |
| HU06-T04 Eliminar credenciales y datos de autenticación | 1,5h |
| HU06-T05 Gestionar chats/datos relacionados | 2h |
| HU06-T06 Crear pruebas de eliminación y consistencia | 2h |
| HU08-T01 Diseñar formulario de modificación de cuenta | 1h |
| HU08-T02 Implementar obtención de los datos actuales del usuario | 1h |
| HU08-T03 Implementar modificación de nombre y apellidos | 1h |
| HU08-T04 Implementar modificación del correo electrónico | 1h |
| HU08-T05 Validar formato y unicidad del correo electrónico | 1h |
| HU08-T06 Implementar modificación de contraseña | 1h |
| HU08-T07 Validar contraseña actual y requisitos de la nueva contraseña | 1h |
| HU08-T08 Persistir los cambios de la cuenta | 1,5h |
| HU08-T09 Gestionar mensajes de éxito y error | 1h |
| HU08-T10 Crear pruebas de modificación de cuenta | 1,5h |
| HU11-T01 Diseñar modelo de datos del historial | 1,5h |
| HU11-T02 Implementar registro automático de cada petición procesada | 2,5h |
| HU11-T03 Implementar vista del historial ordenado por fecha | 3h |
| HU11-T04 Implementar filtro por modelo/proveedor y por detección | 2h |
| HU11-T05 Asegurar que el historial no muestra datos sensibles reales | 1,5h |
| HU11-T06 Crear pruebas del historial y sus filtros | 2h |
| HU13-T01 Diseñar flujo de recuperación de contraseña | 2h |
| HU13-T02 Implementar endpoint de recuperación | 4h |
| HU13-T03 Implementar envío de correo para recuperación | 3h |
| HU09-T12 Avisar en el chat del saldo y los límites de uso | 3h |
| HU09-T13 Integrar suscripción de ChatGPT | 4h |
| HU12 (#130) Corregir las pruebas de `modelFiles` en Windows | 1h |
| TG01 Auditoría inicial del Backlog y configuración de campos | 1,5h |
| TG02 Recopilación de tiempos y control de flujo interno | 2h |
| TG03 Auditoría de métricas de calidad y seguridad | 3h |
| TG04 Cierre de iteración e informe de estado externo | 2h |

En ClickUp, las tareas de HU13 se llaman T01.1, T01.2 y T01.3. Aquí se numeran T01 a T03, igual que en el resto de historias.

# Carga de Trabajo

| Alumno | Capacidad | Tareas | Revisiones (0,5 h c/u) | Carga total |
| :---- | :---- | :---- | :---- | :---- |
| Miguel Alba Ruiz | 13h | HU08-T03, HU08-T04, HU08-T05, HU08-T08, TG03, TG04 (9,5h) | 4 (2h) | 11,5h (88%) |
| Gonzalo Pantín de Miguel | 14h | HU04-T02, HU08-T10, HU11-T06, HU13-T03 (9,5h) | 5 (2,5h) | 12h (86%) |
| Carlos García Guzmán | 15h | HU06-T01 a HU06-T06 (10h) | 5 (2,5h) | 12,5h (83%) |
| José Javier Gutiérrez Berastain | 12h | HU08-T01, HU08-T02, HU08-T09, HU11-T03, HU11-T04 (8h) | 5 (2,5h) | 10,5h (88%) |
| Ignacio Freijeiro Tapia | 12h | HU08-T06, HU08-T07, HU13-T01, HU13-T02 (8h) | 5 (2,5h) | 10,5h (88%) |
| Fernando Luis Pinilla Molina | 11h | HU09-T12, HU09-T13, HU12 #130 (8h) | 3 (1,5h) | 9,5h (86%) |
| José Carlos Durán Nuño | 13h | HU04-T01, HU11-T01, HU11-T02, HU11-T05 (8h) | 5 (2,5h) | 10,5h (81%) |
| Candela Dávila Moreno | 13h | HU04-T03, TG01, TG02 (6,5h) | 3 (1,5h) | 8h (62%) |

Total asignado: 85 h de 103 h de capacidad (83 %): 59 h de desarrollo, 8,5 h de tareas de gestión y 17,5 h de revisión. Ningún miembro supera el tope del 90 % del acuerdo de trabajo.

## Reajuste del 14/12/2026

A mitad de Sprint, Candela abrió cuatro tareas de UX que no estaban en este plan: [#176](https://github.com/candeladavila/AURA/issues/176), [#177](https://github.com/candeladavila/AURA/issues/177), [#191](https://github.com/candeladavila/AURA/issues/191) y [#211](https://github.com/candeladavila/AURA/issues/211), las cuatro dentro de [#174](https://github.com/candeladavila/AURA/issues/174). Con ellas, su carga superaba su capacidad. Para que quepa todo, el equipo acordó:

* **HU04-T02 pasa de Candela a Gonzalo.** El revisor sigue siendo Ignacio. Gonzalo empieza por el contrato, que va con retraso y bloquea HU04-T01.
* **Gonzalo sube 3 h su disponibilidad, de 13 h a 16 h, para poder entregar.** Su capacidad pasa a 14 h y su carga queda en 12 h (86 %).
* **Candela queda en 8 h (62 %) sin contar las tareas de UX.** Puede dedicar a esas tareas hasta 3,7 h sin pasar del tope del 90 %, unos 55 min por tarea, compensando entre ellas si alguna lleva más. Contando ese margen, el total asignado sería de 88,7 h de 103 h (86 %).
* Las revisiones de las PR de UX (0,5 h cada una) se reparten entre quienes estén por debajo del 85 % de carga.

Con este cambio, HU04-T03 deja de estar en la misma cadena que HU04-T02 y Candela espera a la implementación de Gonzalo.

Las tareas de gestión rotan: ni los responsables ni los revisores de TG01-TG04 repiten respecto al Sprint 2 (José Carlos, Fernando y Gonzalo), y nadie vuelve a llevar una tarea de gestión que ya llevó en el Sprint 1.

## Cómo se ha repartido para evitar bloqueos

En el Sprint 2, el [TG02](TG02-indicadores-sprint2.md) midió una espera de 94 h en HU09-T10 y un avance del 25 % en las historias de alto riesgo en el control de mitad de Sprint, por debajo del umbral del 40 %. La causa fue que casi todas las tareas dependían de otra persona. Este reparto sigue tres reglas:

1. **Las cadenas de tareas van a una sola persona.** Si una tarea depende de otra, las dos tienen el mismo responsable siempre que es posible. Así la dependencia es el orden de trabajo de esa persona y no una espera. Por ejemplo, Carlos lleva HU06 entera, Ignacio el diseño y el endpoint de HU13, y José Carlos el modelo, el registro y la privacidad de HU11, además del envío de incidencias de HU04, que toca el mismo punto del flujo de envío.
2. **Se reparte por capas, unidas por un contrato.** Cuando una historia se divide entre backend y extensión, la tarea de diseño fija primero el contrato (rutas, campos, errores y qué va enmascarado). Cada parte trabaja después contra ese contrato con un transporte o un almacén simulado, sin esperar a que la otra se integre. Las tareas de contrato son cortas y se entregan en los dos primeros días: HU08-T01, HU11-T01, HU13-T01 y el contrato de HU04-T02.
3. **Las únicas esperas largas son las previstas.** Solo esperan a otras tareas las pruebas finales de cada historia (HU06-T06, HU08-T10 y HU11-T06) y las tareas de gestión. Mientras tanto, sus responsables preparan los casos de prueba a partir de los criterios de aceptación.

# Asignación de Revisores

| Tarea | Responsable | Revisor |
| ----- | :---: | :---: |
| HU04-T01 Módulo de envío de incidencias | José Carlos | Miguel |
| HU04-T02 Módulo de recepción de incidencias | Gonzalo | Ignacio |
| HU04-T03 Módulo de respuesta y vista de incidencias | Candela | José Javier |
| HU06-T01 Solicitud de eliminación de cuenta | Carlos | Ignacio |
| HU06-T02 Validar identidad/sesión del usuario | Carlos | Ignacio |
| HU06-T03 Eliminar o anonimizar datos asociados | Carlos | Candela |
| HU06-T04 Eliminar credenciales y datos de autenticación | Carlos | Miguel |
| HU06-T05 Gestionar chats/datos relacionados | Carlos | José Carlos |
| HU06-T06 Pruebas de eliminación y consistencia | Carlos | Gonzalo |
| HU08-T01 Diseñar formulario de modificación de cuenta | José Javier | Carlos |
| HU08-T02 Obtención de los datos actuales del usuario | José Javier | Gonzalo |
| HU08-T03 Modificación de nombre y apellidos | Miguel | Fernando |
| HU08-T04 Modificación del correo electrónico | Miguel | José Carlos |
| HU08-T05 Validar formato y unicidad del correo | Miguel | José Carlos |
| HU08-T06 Modificación de contraseña | Ignacio | Carlos |
| HU08-T07 Validar contraseña actual y requisitos de la nueva | Ignacio | Carlos |
| HU08-T08 Persistir los cambios de la cuenta | Miguel | Carlos |
| HU08-T09 Gestionar mensajes de éxito y error | José Javier | Fernando |
| HU08-T10 Pruebas de modificación de cuenta | Gonzalo | José Javier |
| HU11-T01 Diseñar modelo de datos del historial | José Carlos | José Javier |
| HU11-T02 Registro automático de cada petición | José Carlos | Fernando |
| HU11-T03 Vista del historial ordenado por fecha | José Javier | José Carlos |
| HU11-T04 Filtros por modelo/proveedor y por detección | José Javier | Gonzalo |
| HU11-T05 El historial no muestra datos sensibles reales | José Carlos | Gonzalo |
| HU11-T06 Pruebas del historial y sus filtros | Gonzalo | José Carlos |
| HU13-T01 Diseñar flujo de recuperación de contraseña | Ignacio | Gonzalo |
| HU13-T02 Endpoint de recuperación | Ignacio | Miguel |
| HU13-T03 Envío de correo para recuperación | Gonzalo | Ignacio |
| HU09-T12 Aviso de saldo y límites de uso | Fernando | Miguel |
| HU09-T13 Integrar suscripción de ChatGPT | Fernando | Carlos |
| HU12 (#130) Pruebas de `modelFiles` en Windows | Fernando | Candela |
| TG01 Auditoría inicial del Backlog y configuración de campos | Candela | José Javier |
| TG02 Recopilación de tiempos y control de flujo interno | Candela | José Javier |
| TG03 Auditoría de métricas de calidad y seguridad | Miguel | Candela |
| TG04 Cierre de iteración e informe de estado externo | Miguel | Ignacio |

# Dependencias identificadas

| Tarea | Depende de | ¿Misma persona? |
| ----- | :---: | :---: |
| HU04-T01 Envío de incidencias | Contrato de HU04-T02 | No (solo el contrato) |
| HU04-T03 Respuesta y vista de incidencias | HU04-T02 | No (desde el 14/12/2026) |
| HU06-T02 a T05 | HU06-T01 | Sí |
| HU06-T03 Eliminar o anonimizar datos asociados | Migración de HU04-T02 | No (solo la migración) |
| HU06-T05 Gestionar chats/datos relacionados | Contrato de HU11-T01 | No (solo el contrato) |
| HU06-T06 Pruebas de eliminación | HU06-T01 a T05 | Sí |
| HU08-T02, T09 | HU08-T01 | Sí |
| HU08-T03 a T08 | Contrato de HU08-T01 | No (solo el contrato) |
| HU08-T10 Pruebas de modificación | HU08-T02 a T09 | No |
| HU11-T02, T05 | HU11-T01 | Sí |
| HU11-T03, T04 | Contrato de HU11-T01 | No (solo el contrato) |
| HU11-T04 Filtros del historial | HU11-T03 | Sí |
| HU11-T06 Pruebas del historial | HU11-T02 a T05 | No |
| HU13-T02 Endpoint de recuperación | HU13-T01 | Sí |
| HU13-T03 Envío de correo | Contrato de HU13-T01 | No (solo el contrato) |
| TG02 Recopilación de tiempos | TG01 | Sí |
| TG03 Auditoría de métricas | HU06-T06, HU08-T10, HU11-T06 | No |
| TG04 Cierre de iteración | TG02, TG03 | TG03 sí, TG02 no |
| Integración final de `develop` en `main` | Todas las historias del Sprint | No |

HU09-T12, HU09-T13 y #130 no dependen de nada y se pueden empezar el primer día.

Para que un contrato no bloquee:

* Las tareas de contrato abren su PR el primer día. Si el contrato no está aprobado a las 48 h, se aplica la acción del catálogo de métricas: el responsable que espera trabaja con el borrador de la PR y un transporte o almacén simulado.
* Los contratos de HU04, HU08 y HU13 se escriben en [`docs/backend/api-cuentas.md`](../backend/api-cuentas.md). El de HU11 se escribe en [`docs/architecture.md`](../architecture.md). Cada contrato se cubre con una prueba de contrato, como pide AGENTS.md.

# Situaciones de riesgo o incertidumbre identificadas

* **Último Sprint:** no hay margen para pasar trabajo a otro Sprint. Si en el control de mitad de Sprint una historia va retrasada, se reparten sus tareas independientes entre quienes estén por debajo del 85 % de carga. La integración final de `develop` en `main` tiene su propia issue, sin esfuerzo estimado. Se hace cuando todas las historias estén cerradas y necesita la aprobación de Carlos o Ignacio.
* **Sprint 2 sin cerrar:** TG03 (#81), TG04 (#82) y la historia HU12 (#58) siguen abiertas. Deben cerrarse al comenzar este Sprint para que TG01 y TG02 partan de datos cerrados.
* **HU13 y el envío de correo:** el ADR-002 deja para un ADR nuevo cómo se envía el correo de recuperación (RF-04), y la tabla de dependencias externas de la arquitectura sigue sin rellenar. Se propone un servidor de correo de pruebas en el `compose.yaml` local, pero la decisión queda pendiente del ADR: HU13-T01 debe proponerlo y pasarlo a `Aceptado` antes de implementar. HU13-T03 trabaja detrás de una interfaz de envío, para que HU13-T02 pueda probarse con un envío simulado.
* **HU04, dónde viven las incidencias:** según el ADR-005, una incidencia solo guarda el tipo de secreto y el usuario. HU04-T02 decide en su contrato si se guardan en el backend (necesitan sesión iniciada) o en local, y qué pasa si no hay sesión. En ningún caso pueden contener el valor del secreto, el marcador ni el prompt (RNF-01). En ClickUp, uno de los criterios de aceptación habla de un administrador con panel de control. No hay rol de administrador ni lo piden la historia ni RF-14, así que cada usuario ve sus propias incidencias en la extensión, filtradas por fecha.
* **HU06, borrado en dos sitios:** la baja borra datos del backend (usuario, sesiones e incidencias) y del equipo (sesión en `SecretStorage`, chats, mapeos de secretos e historial). Según RNF-06 no pueden quedar datos huérfanos, y según RNF-13 los mapeos se borran con la cuenta. Las tablas nuevas del backend (HU04, HU13) deben borrarse en cascada al borrar el usuario. Hoy el [modelo de datos](../backend/modelo-er.md) impide borrar un usuario con sesiones. El almacén del historial de HU11 debe ofrecer el borrado completo en su contrato.
* **Cambios en los mismos archivos del backend:** HU04, HU06, HU08 y HU13 tocan las rutas y el repositorio de usuarios. Para evitar conflictos, cada historia añade sus rutas en un archivo propio y las migraciones se numeran por orden de integración. Antes de crear una migración, hay que actualizar la rama con `develop`.
* **HU08 y HU13 comparten la política de contraseñas:** RNF-04 exige los mismos requisitos al cambiar la contraseña y al recuperarla. Por eso las dos tareas las lleva Ignacio y la validación de HU08-T07 se reutiliza en HU13-T02.
* **HU09-T13, suscripción de ChatGPT:** puede que no exista un mecanismo oficial que permita usar la suscripción desde una extensión. La tarea empieza investigándolo y el resultado se documenta. Si no existe, se cumple la otra parte de RF-17: se informa al usuario de la limitación y de que la API se factura aparte, y se actualiza el DGR si cambia el alcance.
* **HU09-T12, saldo y límites:** no todos los proveedores ofrecen el saldo o los límites de forma fiable. RF-16 exige indicar que no hay datos en lugar de mostrar cifras supuestas. Las pruebas usan proveedores simulados.
* **Flujo de envío compartido:** HU04-T01 y HU11-T02 añaden pasos después del enmascarado, y HU09-T12 lee la respuesta del proveedor. Las dos primeras las lleva José Carlos. Fernando y él acuerdan el punto de enganche al inicio del Sprint, con una prueba de contrato.
* **HU11 y RNF-01/RNF-13:** el historial solo muestra que hubo detecciones, nunca el valor original. Además, el ADR-005 exige que el panel del historial permita borrar de inmediato el mapeo de un chat. HU11-T05 y HU11-T06 lo comprueban como caso crítico del KPI 4 (100 % obligatorio).
* **#130 necesita Windows:** solo falla en Windows. Fernando lo reproduce en un equipo con Windows y, si no tiene uno, lo coordina con quien lo tenga.
