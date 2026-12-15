# HU08-T10 · Evidencia de la modificación de la cuenta

Dos suites de integración prueban la modificación completa de la cuenta de HU08 ([#144](https://github.com/candeladavila/AURA/issues/144)), una en cada lado del contrato de `PATCH /auth/me` y `PUT /auth/me/password` ([API](../backend/api-cuentas.md#modificación-de-la-cuenta-hu08)):

- **Backend:** la API completa sobre la base de datos creada con las migraciones, con `pg-mem` y los logs activados. [Suite](../../backend/src/auth/accountUpdate.integration.test.ts).
- **Equipo:** el formulario de **AURA: Modificar cuenta**, la sesión y el cliente reales, cableados como en [`registerAccountCommands.ts`](../../src/account/registerAccountCommands.ts). El backend es un doble que reproduce las respuestas del contrato que usa la suite. [Suite](../../src/account/accountUpdate.integration.test.ts).

La ejecución parte de la rama `test/154-pruebas-modificacion-cuenta` en `d2f115c`, que sale de `develop` con HU08-T02 a T09 ya integradas (#185, #186, #193, #194, #196, #198 y #209). Usa datos inventados: ninguna contraseña es real.

```bash
npm ci && npx vitest run src/account/accountUpdate.integration.test.ts
cd backend && npm ci && npx vitest run src/auth/accountUpdate.integration.test.ts
```

## Criterios de aceptación cubiertos

| Criterio | Casos |
| --- | --- |
| HU08: permite modificar nombre, apellidos y correo. | Backend: modifica los tres y solo los enviados. Equipo: envía solo los datos cambiados y la lista muestra los nuevos. |
| HU08: permite modificar la contraseña. | Backend: la contraseña nueva inicia sesión y la anterior no. Equipo: los tres pasos en campos ocultos y un único `PUT`. |
| HU08: valida el formato del correo nuevo. | Backend: `400` con `field: email` sin arroba, sin dominio, con espacios o de más de 254 caracteres. Equipo: el formulario lo indica al escribirlo y no envía nada; si el backend lo rechaza (`ada@example..com`), muestra «Revisa el correo: no es válido.». |
| HU08: impide usar el correo de otra cuenta. | Backend: `409` con el correo igual y con otras mayúsculas, y la otra cuenta no cambia; el propio correo con otras mayúsculas sí se guarda. Equipo: «Ese correo ya pertenece a otra cuenta. Usa otro.». |
| HU08: exige la contraseña actual correcta. | Backend: `403`, no cambia nada y las sesiones siguen valiendo. Equipo: muestra el error y vuelve al primer paso, vacío. |
| HU08: la contraseña nueva cumple la política (12 a 256 caracteres). | Backend: `400` con 11, 0 y 257 caracteres; acepta 12. Equipo: el paso lo indica y no envía nada; también si la repetición no coincide. |
| HU08: los cambios quedan almacenados. | Backend: se leen igual tras reiniciar la API sobre la misma base de datos, y el inicio de sesión usa el correo nuevo. Equipo: al volver a abrir el formulario, carga los datos guardados. |
| HU08: informa del éxito. | Equipo: «Se han guardado los cambios de tu cuenta.» y «Se ha cambiado la contraseña. Se han cerrado tus otras sesiones.». |
| HU08: con datos no válidos, muestra un error y no aplica los cambios. | Backend: con un nombre en blanco, unos apellidos vacíos o de más de 100 caracteres, no se guarda ningún campo, aunque el correo sea válido; sin sesión válida (sin cabecera, token inventado o cerrado), `401` en las dos rutas. Equipo: el formulario indica el nombre o los apellidos no válidos al escribirlos y no envía nada; los cambios siguen pendientes tras un error del backend, y con la sesión rechazada pide iniciar sesión. |
| T10: las contraseñas no aparecen en respuestas, mensajes ni logs. | Backend: ninguna contraseña, hash ni `argon2` en los cuerpos y cabeceras de las respuestas ni en los logs, en todos los casos de éxito y error; el token tampoco en los logs. La contraseña se guarda como hash argon2id. Equipo: ninguna contraseña en los mensajes, títulos, valores visibles, la consola ni las rutas. |

## Resultado

| Ejecución | Resultado |
| --- | --- |
| Suites sin alterar | Backend 24 de 24 casos. Equipo 14 de 14 casos. |
| B1 · `PATCH /auth/me` sin formato de correo | Fallan 3 casos del backend. |
| B2 · No se comprueba la contraseña actual | Fallan 2 casos del backend, entre ellos el de las fugas. |
| B3 · El cambio de contraseña no cierra las demás sesiones | Falla 1 caso del backend. |
| B4 · La contraseña nueva sin la política | Fallan 2 casos del backend. |
| B5 · El `400` devuelve el cuerpo recibido | Fallan 9 casos del backend, entre ellos el de las fugas. |
| B6 · Sin la ruta de cambio de contraseña | Fallan 10 casos del backend. |
| B7 · Nombre y apellidos sin validar | Fallan 3 casos del backend. |
| E1 · El formulario no valida el formato del correo | Falla 1 caso del equipo. |
| E2 · El `409` sin mensaje propio | Falla 1 caso del equipo. |
| E3 · No se informa del éxito al guardar | Fallan 2 casos del equipo. |
| E4 · Las contraseñas en campos visibles | Fallan 3 casos del equipo, entre ellos el de las fugas. |
| E5 · El error muestra la contraseña escrita | Fallan 2 casos del equipo, entre ellos el de las fugas. |
| E6 · No se comprueba la repetición de la contraseña | Falla 1 caso del equipo. |
| E7 · El cliente no envía la contraseña actual | Fallan 2 casos del equipo. |
| E8 · El formulario no valida el nombre ni los apellidos | Fallan 3 casos del equipo. |

B1 a B6 y E1 a E7 se ejecutaron sobre `02df6f7`, con 21 y 11 casos; B7 y E8, sobre `d2f115c`. Las alteraciones fueron temporales y no se commitearon. Al retirarlas, las dos suites volvieron a pasar. No han aparecido defectos en el código de producción.

## Límites conocidos

- **No es una prueba de extremo a extremo con los dos procesos.** Cada suite prueba su lado contra el contrato, como en HU06-T06: unirlas obligaría a que la extensión dependiera del paquete del backend ([ADR-010](../adr/010-paquete-propio-backend.md)).
- **El doble del backend** solo reproduce las reglas que usa la suite: el formato de correo (por ejemplo, dos puntos seguidos en el dominio), los campos permitidos, el nombre y los apellidos, y la longitud de la contraseña nueva. Las reglas reales las prueba la suite del backend, y la lectura de los datos guardados en el equipo depende de ese doble.
- **El `400` del backend con `field: newPassword`** no se puede provocar desde el formulario, porque el paso de la contraseña nueva aplica antes la misma política. Lo prueba [`editAccountForm.test.ts`](../../src/account/editAccountForm.test.ts) (HU08-T09).
- **Los logs del backend** no incluyen nunca los cuerpos de las peticiones; la comprobación de fugas detecta sobre todo una contraseña devuelta en las respuestas (B5).
- **La persistencia tras reiniciar** se comprueba creando de nuevo la API sobre la misma base de datos en memoria de `pg-mem`, como en HU08-T08 ([`updateProfile.test.ts`](../../backend/src/auth/updateProfile.test.ts)), no contra un PostgreSQL real.
