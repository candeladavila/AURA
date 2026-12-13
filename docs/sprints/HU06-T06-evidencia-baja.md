# HU06-T06 · Evidencia de la baja de la cuenta para el KPI 4

Dos suites de integración prueban la baja completa de HU06 ([#137](https://github.com/candeladavila/AURA/issues/137)), una en cada lado del contrato de `DELETE /auth/me` ([API](../backend/api-cuentas.md#baja-de-la-cuenta-hu06)):

- **Backend:** la API completa sobre la base de datos creada con las migraciones, con `pg-mem`. [Suite](../../backend/src/auth/accountDeletion.integration.test.ts).
- **Equipo:** el comando **AURA: Eliminar cuenta**, la sesión y el cliente reales, con los chats en SQLite, y los mapeos de secretos y la sesión en el mismo `SecretStorage`, como en VS Code. El backend es un doble que cumple el contrato. [Suite](../../src/account/accountDeletion.integration.test.ts).

La ejecución parte de la rama `test/143-pruebas-baja-cuenta` en `1dac01f`, actualizada con `develop`, donde ya están integradas HU06-T01 a T05 (#199, #200, #201, #203 y #204). Usa datos inventados: ninguna contraseña ni secreto es real.

```bash
npm ci && npx vitest run src/account/accountDeletion.integration.test.ts
cd backend && npm ci && npx vitest run src/auth/accountDeletion.integration.test.ts
```

## Criterios de aceptación de HU06 cubiertos

| Criterio de la #137 | Casos |
| --- | --- |
| Un usuario autenticado puede solicitar la eliminación de su cuenta. | Backend: baja completa (`204`). Equipo: baja completa. |
| El sistema solicita confirmación antes de realizar la eliminación. | Equipo: cancelar en la confirmación y al pedir la contraseña no envía nada ni borra nada (2 casos). |
| La cuenta deja de estar disponible una vez completado el proceso. | Backend: ningún token anterior vale para `GET`, `PATCH` y `DELETE /auth/me` ni para `POST /auth/logout`. Equipo: no queda sesión que usar. |
| El usuario eliminado no puede volver a iniciar sesión con esas credenciales. | Backend: el inicio de sesión responde igual que con un correo inexistente. Equipo: el inicio de sesión falla con `401`. |
| Los datos asociados se eliminan o anonimizan según la política. | Backend: no queda ninguna fila del usuario en `users` ni en ninguna tabla con columna `user_id`, y las demás cuentas no cambian ([política](../backend/modelo-er.md#baja-de-un-usuario-hu06)). Equipo: no quedan chats en SQLite, al reabrirlo desde el disco, ni mapeos de secretos, ni sesión, y se borra el historial. Los datos de otras claves se conservan. |
| El sistema informa cuando la eliminación se ha completado. | Equipo: «Tu cuenta de AURA se ha eliminado.», solo cuando el backend y el borrado local han terminado. |
| Si ocurre un error, informa y evita un estado inconsistente. | Backend: sin sesión válida (sin cabecera, token inventado, caducado o cerrado) responde `401`, y con la contraseña incorrecta, `403`; en ningún caso se borra nada. Equipo: contraseña incorrecta, sesión rechazada, backend sin respuesta y fallo del borrado local, con y sin reintento. La transacción del backend la prueba [`deleteAccount.test.ts`](../../backend/src/auth/deleteAccount.test.ts) (HU06-T03). |

## Resultado

| Ejecución | Resultado |
| --- | --- |
| Suites sin alterar | Backend 8 de 8 casos. Equipo 10 de 10 casos. |
| B1 · La baja no borra las sesiones | Fallan 4 casos del backend: la clave ajena impide borrar el usuario y responde `500`. |
| B2 · `DELETE /auth/me` sin `requireSession` | Fallan los 8 casos del backend. |
| B3 · No se comprueba la contraseña actual | Falla el caso de la contraseña incorrecta. |
| E1 · No se borra el historial | Falla la baja completa en el equipo. |
| E2 · No se borra la sesión local tras la baja | Falla la baja completa en el equipo. |
| E3 · Se da la baja por terminada aunque falle el borrado local | Falla el caso sin reintento. |
| E4 · No se pide confirmación | Falla el caso de cancelar en la confirmación. |

Las siete alteraciones se ejecutaron sobre `73f974e`, cuando la rama aún estaba apilada. Fueron temporales y no se commitearon. Al retirarlas, las dos suites volvieron a pasar. Sobre `1dac01f`, las suites sin alterar vuelven a pasar con el mismo resultado.

## Dato para el KPI 4

| Métrica | Valor |
| --- | --- |
| Casos críticos de privacidad de la baja: cada caso comprueba que tras la baja no queda ningún dato ni credencial del usuario, o que una baja cancelada o rechazada no borra nada | **18/18 = 100 %**. Hubo cero fallos críticos y el aviso de la regla 4 queda sin activar. |

## Límites conocidos

- **El historial de peticiones** se comprueba en esta suite con el contrato de HU11-T01 (`deleteAll`). El borrado sobre el almacén SQLite real de HU11-T02 (#202) lo prueba [`localAccountData.sqlite.test.ts`](../../src/account/localAccountData.sqlite.test.ts) (HU06-T05).
- **La transacción del backend** se comprueba registrando las sentencias (`BEGIN`, `ROLLBACK`, `COMMIT`), porque `pg-mem` no deshace los cambios con `ROLLBACK`.
- **Los datos locales no son por usuario:** la baja borra todos los chats y el historial guardados en el equipo.
