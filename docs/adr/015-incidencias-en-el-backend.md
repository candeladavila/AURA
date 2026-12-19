# ADR-015: Registro de incidencias de secreto en el backend de cuentas

## Estado

Aceptado. Lo decide e implementa HU04-T02 (#135). Modifica el [ADR-002](002-arquitectura-cliente-servidor.md) y el [ADR-003](003-base-de-datos-local.md) solo en lo que dicen del registro de incidencias de secreto; el resto de esos ADR sigue vigente.

## Requisitos relacionados

- RF-14
- RNF-01, RNF-05, RNF-06

## Contexto

RF-14 pide registrar las incidencias de secretos interceptados y mostrarlas con el usuario y el tipo de credencial. HU04 lo divide en tres tareas: la extensión envía una incidencia por cada tipo de secreto interceptado (HU04-T01), alguien la recibe y la guarda (HU04-T02), y la extensión devuelve y muestra las incidencias del usuario (HU04-T03). El plan del Sprint 3 deja a HU04-T02 decidir dónde se guardan y qué pasa si no hay sesión.

El ADR-002 sitúa «la auditoría» en la extensión y el ADR-003 incluye las incidencias en el SQLite local. Pero la sesión local no guarda el identificador del usuario, así que una incidencia local no sabría a qué usuario pertenece sin preguntar al backend. Además, la baja de la cuenta (HU06) tendría que borrarlas desde la extensión, como los chats.

Según el ADR-005, una incidencia solo guarda el tipo de secreto y el usuario: nunca el valor, el marcador ni el prompt (RNF-01). Es un dato de la cuenta, no del contenido de los chats.

## Opciones consideradas

- **SQLite local de la extensión**: es lo que dicen el ADR-002 y el ADR-003 y no exige conexión. A cambio, el usuario de la incidencia hay que obtenerlo del backend igualmente, las incidencias de una instalación se mezclan entre cuentas y la baja debe borrarlas en local.
- **Backend de cuentas**: el usuario sale de la sesión, sin que la extensión lo indique, y la baja las borra en cascada con el usuario en la misma transacción (RNF-06). Exige sesión iniciada y conexión con el backend, y el backend pasa a guardar un dato más que la identidad.

## Decisión

Las incidencias de secreto se guardan en el backend de cuentas, en la tabla `secret_incidents` de PostgreSQL, con el usuario, el tipo de credencial y la fecha y hora de la detección. La extensión las envía con `POST /incidents`, que exige sesión activa. El contrato está en la [API del backend de cuentas](../backend/api-cuentas.md#incidencias-de-secretos-hu04).

- El tipo de credencial solo puede ser uno de los tipos del catálogo de detección de la extensión. El backend rechaza cualquier otro texto, así que nunca guarda un valor libre que pudiera ser un secreto (RNF-01).
- Sin sesión, el backend responde `401` y no guarda nada. La extensión no guarda la incidencia: sin sesión no se sabe de qué usuario es.
- Si hay sesión pero el backend no responde, la extensión guarda la incidencia en una cola local y la envía cuando vuelve a haber conexión, como fija el [contrato de la cola](../backend/api-cuentas.md#cola-local-de-la-extensión). La cola solo guarda el tipo de credencial, la fecha y hora y el SHA-256 del token de la sesión en que se detectó, nunca el valor del secreto ni el token (RNF-01). Va en el SQLite de la extensión, detrás del módulo de persistencia ([ADR-003](003-base-de-datos-local.md)), y es temporal: el registro de incidencias sigue siendo el del backend.
- En cualquier caso, el prompt se envía igualmente al proveedor (HU04-T01).
- La clave ajena a `users` tiene `ON DELETE CASCADE`: la baja borra las incidencias con el usuario, según la [política de borrado](../backend/modelo-er.md#baja-de-un-usuario-hu06).

## Consecuencias

- El backend sigue sin ver prompts, respuestas, marcadores ni valores de secretos. Lo único nuevo que recibe es el tipo de secreto detectado y cuándo.
- Las incidencias detectadas sin sesión iniciada no se registran. RF-14 se cumple para los usuarios con sesión.
- Las detectadas con el backend caído se registran más tarde, siempre que la sesión siga abierta cuando vuelva la conexión. Si se cierra antes, se pierden: así nunca se atribuyen a otra cuenta, porque la sesión local no guarda el identificador del usuario. La extensión lo comprueba comparando el SHA-256 del token guardado en la cola con el del token actual.
- La baja de la cuenta borra las incidencias en el backend, en cascada, y en la extensión solo tiene que vaciar la cola local. HU04-T01 añade la cola al borrado local de HU06-T05, que ya está integrado.
- Si el catálogo de detección añade un tipo, hay que añadirlo también en el backend. Una prueba de contrato compara las dos listas y falla si no coinciden.
- HU04-T03 devuelve las incidencias de la cuenta autenticada con [`GET /incidents`](../backend/api-cuentas.md#get-incidents). La vista nativa muestra tipo, fecha y hora y permite filtrar por el día local de la detección.
