# Diseño del formulario de modificación de la cuenta (HU08-T01)

Este documento describe el formulario de la extensión desde el que el usuario consulta y modifica su nombre, sus apellidos, su correo y su contraseña. Es la referencia de HU08-T02, que lo rellena con los datos actuales, y de HU08-T09, que muestra los mensajes de éxito y error. El contrato de las operaciones del backend está en [`docs/backend/api-cuentas.md`](../backend/api-cuentas.md#modificación-de-la-cuenta-hu08).

- **Tarea:** HU08-T01 ([#145](https://github.com/candeladavila/AURA/issues/145)), parte de HU08 ([#144](https://github.com/candeladavila/AURA/issues/144)).
- **Requisitos:** RF-03, RNF-02, RNF-04, RNF-05, RNF-10 y RNF-11.
- **Decisiones relacionadas:** [ADR-002](../adr/002-arquitectura-cliente-servidor.md) (backend de cuentas) y [ADR-008](../adr/008-componentes-nativos-para-vistas.md) (componentes nativos para las vistas).
- **Diseño de referencia:** [gestión de proveedores](hu09-gestion-proveedores.md), que usa los mismos componentes.

## Alcance

Incluye el comando que abre el formulario, su estructura, los flujos de modificación de los datos y de la contraseña, sus estados (sin sesión, carga, éxito y error), los textos que ve el usuario y las reglas de seguridad en la interfaz.

Queda fuera:

- las operaciones del backend: nombre y apellidos (HU08-T03, #147), correo (HU08-T04, #148, y HU08-T05, #149), contraseña (HU08-T06, #150, y HU08-T07, #151) y su persistencia (HU08-T08, #152);
- las pruebas de integración de la historia (HU08-T10, #154);
- la recuperación de la contraseña (HU13) y la baja de la cuenta (HU06).

## Principios

1. **Las contraseñas solo existen mientras el usuario las escribe.** Se escriben en campos ocultos, nunca se rellenan de nuevo ni se copian, y ningún mensaje, título ni log las incluye (RNF-02).
2. **Nada se guarda a medias.** Los cambios de nombre, apellidos y correo se envían juntos en una sola operación: si uno no es válido, no se guarda ninguno.
3. **Cada error dice qué dato corregir** y conserva lo que el usuario ya había escrito, salvo las contraseñas.
4. **Componentes nativos de VS Code** (ADR-008), como la gestión de proveedores. El formulario hereda el tema, el teclado y el lector de pantalla del editor.
5. **Mensajes fijos.** La extensión muestra los textos del catálogo según el código y el campo de la respuesta, nunca el texto que devuelve el servidor.

## Estructura del formulario

El formulario se abre con el comando **AURA: Modificar cuenta** (`aura.account.edit`), desde la paleta de comandos.

### Lista de la cuenta

Es un `QuickPick` con el título «Modificar cuenta de AURA». Cada dato muestra su valor actual como descripción:

```text
Modificar cuenta de AURA
  Nombre                Ada
  Apellidos             Lovelace
  Correo electrónico    ada@example.com
  ─────────────────────
  Cambiar contraseña…
```

Cuando el usuario cambia un dato, la lista muestra el valor nuevo seguido de «(modificado)» y aparece **Guardar cambios** al final. Sin cambios pendientes, **Guardar cambios** no aparece.

```text
Modificar cuenta de AURA
  Nombre                Ada
  Apellidos             Byron (modificado)
  Correo electrónico    ada@example.com
  ─────────────────────
  Cambiar contraseña…
  Guardar cambios
```

### Campos de los datos

Al elegir un dato se abre un `InputBox` con el valor que tiene en la lista. Valida al escribir (CU-V01 a CU-V06) y tiene botón **Atrás**.

| Dato | Título | Validación en el campo |
| :--- | :--- | :--- |
| Nombre | Nombre | No vacío ni solo espacios (CU-V01); como máximo 100 caracteres (CU-V03). |
| Apellidos | Apellidos | No vacíos ni solo espacios (CU-V02); como máximo 100 caracteres (CU-V04). |
| Correo electrónico | Correo electrónico | Forma de correo, sin espacios y con `@` y dominio (CU-V05); como máximo 254 caracteres (CU-V06). |

La validación de la extensión evita peticiones que fallarían seguro. Quien decide es el backend: si rechaza un dato, se muestra su error (CU-E05 a CU-E07).

### Pasos de la contraseña

**Cambiar contraseña…** abre tres `InputBox` en modo contraseña, con el título «Cambiar contraseña» y el paso (1/3, 2/3 y 3/3). Los pasos 2 y 3 tienen botón **Atrás**.

| Paso | Texto del campo | Validación en el campo |
| :--- | :--- | :--- |
| 1 | Contraseña actual | No vacía (CU-V07); como máximo 256 caracteres (CU-V08). |
| 2 | Contraseña nueva (entre 12 y 256 caracteres) | Entre 12 y 256 caracteres (CU-V09): la política de contraseñas, que exige la complejidad de RNF-04 por longitud. |
| 3 | Repite la contraseña nueva | Igual que la del paso 2 (CU-V10). |

Repetir la contraseña nueva solo se comprueba en la extensión: el backend recibe la contraseña actual y la nueva.

## Flujos

### Abrir el formulario

1. Sin sesión iniciada en la extensión, se muestra CU-E01 con el botón **Iniciar sesión**, que abre **AURA: Iniciar sesión**. El formulario no se abre.
2. Con sesión, la extensión pide los datos actuales a `GET /auth/me` mientras muestra una notificación de progreso: «Cargando tu cuenta…».
3. Con `200`, se abre la lista con el nombre, los apellidos y el correo recibidos.
4. Con `401`, se muestra CU-E02 con el botón **Iniciar sesión**. Con un fallo de conexión, CU-E11, y con cualquier otra respuesta, CU-E12. En los tres casos el formulario no se abre.

### Modificar nombre, apellidos o correo

1. El usuario elige un dato, lo cambia y pulsa Enter. La lista vuelve a abrirse con el dato marcado como «(modificado)» y con **Guardar cambios**.
2. **Atrás** vuelve a la lista sin cambiar ese dato. Si el usuario deja un dato igual que el original, deja de estar modificado.
3. Puede cambiar varios datos antes de guardar.
4. **Guardar cambios** envía `PATCH /auth/me` solo con los datos que han cambiado, mientras muestra «Guardando los cambios…».
5. Con `200`, se muestra CU-S01 y la lista vuelve a abrirse con los datos que devuelve el backend, sin cambios pendientes.
6. Con un error, se muestra su mensaje y la lista vuelve a abrirse con los cambios pendientes, para corregir el dato que indica. No se ha guardado nada.

Un correo distinto solo en mayúsculas y minúsculas cuenta como un cambio y se guarda tal como se escribió.

### Cambiar la contraseña

1. El usuario recorre los tres pasos. **Atrás** vuelve al paso anterior con el campo vacío.
2. Al terminar el paso 3, la extensión envía `PUT /auth/me/password` con la contraseña actual y la nueva, mientras muestra «Cambiando la contraseña…».
3. Con `204`, se muestra CU-S02 y la lista vuelve a abrirse, con los cambios pendientes de los datos si los había. La sesión de la extensión sigue abierta; las demás sesiones de la cuenta se han cerrado.
4. Con `403`, se muestra CU-E04 y se vuelve al paso 1. Con `400`, se muestra el error del campo (CU-E08 o CU-E09) y se vuelve al paso de ese campo. Los pasos siempre empiezan vacíos.
5. Con un fallo de conexión (CU-E11) o cualquier otro error (CU-E12), la lista vuelve a abrirse. La contraseña no ha cambiado.

### Cerrar el formulario

- Esc en un campo de dato o en un paso de la contraseña vuelve a la lista sin cambiar nada.
- Esc en la lista, sin cambios pendientes, cierra el formulario.
- Esc en la lista, con cambios pendientes, abre un diálogo modal (CU-C01) con **Descartar** y **Seguir editando**. **Descartar** cierra el formulario sin guardar; **Seguir editando** vuelve a la lista con los cambios. VS Code añade siempre **Cancelar** a un diálogo modal; se comporta como **Seguir editando**.

### Sesión caducada durante la edición

Si `PATCH /auth/me` o `PUT /auth/me/password` responden `401`, se muestra CU-E02 con **Iniciar sesión** y el formulario se cierra. Los cambios pendientes se pierden.

## Matriz de estados

| Pantalla | Sin sesión | Carga | Éxito | Error |
| :--- | :--- | :--- | :--- | :--- |
| Abrir el formulario | CU-E01 (sin sesión en la extensión) o CU-E02 (`401`); no se abre | «Cargando tu cuenta…» | Lista con los datos actuales | CU-E11 o CU-E12; no se abre |
| Guardar cambios | CU-E02; se cierra | «Guardando los cambios…» | CU-S01 y lista actualizada | CU-E03, CU-E05 a CU-E07, CU-E10, CU-E11 o CU-E12; lista con los cambios pendientes, nada guardado |
| Cambiar contraseña | CU-E02; se cierra | «Cambiando la contraseña…» | CU-S02 y lista | CU-E04, CU-E08 o CU-E09 en su paso; CU-E11 o CU-E12 en la lista; la contraseña no cambia |

## Catálogo de mensajes

Los textos están en español. **Ningún mensaje incluye una contraseña**, ni la actual ni la nueva, ni el texto que devuelve el servidor.

| Id | Tipo | Cuándo | Texto | Acción |
| :--- | :--- | :--- | :--- | :--- |
| CU-S01 | Información | `PATCH /auth/me` responde `200` | Se han guardado los cambios de tu cuenta. | — |
| CU-S02 | Información | `PUT /auth/me/password` responde `204` | Se ha cambiado la contraseña. Se han cerrado tus otras sesiones. | — |
| CU-V01 | Validación (en el campo) | Nombre vacío o solo espacios | El nombre no puede estar vacío. | — |
| CU-V02 | Validación (en el campo) | Apellidos vacíos o solo espacios | Los apellidos no pueden estar vacíos. | — |
| CU-V03 | Validación (en el campo) | Nombre de más de 100 caracteres | El nombre no puede tener más de 100 caracteres. | — |
| CU-V04 | Validación (en el campo) | Apellidos de más de 100 caracteres | Los apellidos no pueden tener más de 100 caracteres. | — |
| CU-V05 | Validación (en el campo) | Correo vacío o sin forma de correo | Escribe un correo electrónico válido. | — |
| CU-V06 | Validación (en el campo) | Correo de más de 254 caracteres | El correo no puede tener más de 254 caracteres. | — |
| CU-V07 | Validación (en el campo) | Contraseña actual vacía | Escribe tu contraseña actual. | — |
| CU-V08 | Validación (en el campo) | Contraseña actual de más de 256 caracteres | La contraseña actual no puede tener más de 256 caracteres. | — |
| CU-V09 | Validación (en el campo) | Contraseña nueva de menos de 12 o más de 256 caracteres | La contraseña nueva debe tener entre 12 y 256 caracteres. | — |
| CU-V10 | Validación (en el campo) | La repetición no coincide con la contraseña nueva | Las contraseñas no coinciden. | — |
| CU-C01 | Diálogo modal | Esc en la lista con cambios pendientes | Tienes cambios sin guardar. ¿Quieres descartarlos? | Descartar / Seguir editando |
| CU-E01 | Error | No hay sesión iniciada en la extensión | Inicia sesión para modificar tu cuenta. | Iniciar sesión |
| CU-E02 | Error | Cualquier operación responde `401` | Tu sesión ha caducado. Inicia sesión para modificar tu cuenta. | Iniciar sesión |
| CU-E03 | Error | `PATCH /auth/me` responde `409` | Ese correo ya pertenece a otra cuenta. Usa otro. | — |
| CU-E04 | Error | `PUT /auth/me/password` responde `403` | La contraseña actual no es correcta. | — |
| CU-E05 | Error | `400` con `field: "firstName"` | Revisa el nombre: no es válido. | — |
| CU-E06 | Error | `400` con `field: "lastName"` | Revisa los apellidos: no son válidos. | — |
| CU-E07 | Error | `400` con `field: "email"` | Revisa el correo: no es válido. | — |
| CU-E08 | Error | `400` con `field: "currentPassword"` | Revisa la contraseña actual: no es válida. | — |
| CU-E09 | Error | `400` con `field: "newPassword"` | Revisa la contraseña nueva: debe tener entre 12 y 256 caracteres. | — |
| CU-E10 | Error | `400` sin `field` o con otro campo | No se pudieron guardar los cambios. Revisa los datos e inténtalo de nuevo. | — |
| CU-E11 | Error | No hay conexión con el backend | No se pudo conectar con el servidor de cuentas. | — |
| CU-E12 | Error | `500`, otro código o una respuesta sin los datos esperados | Se ha producido un error inesperado. Inténtalo de nuevo. | — |

CU-E11 es el mensaje que ya usan los comandos de cuenta de HU01. Los textos de progreso («Cargando tu cuenta…», «Guardando los cambios…» y «Cambiando la contraseña…») no son mensajes de resultado y no llevan identificador.

## Seguridad en la interfaz

| Regla | Cómo se cumple |
| :--- | :--- |
| Las contraseñas se escriben sin que se vean | `InputBox` con `password: true` en los tres pasos. |
| No se vuelven a mostrar | Los pasos de la contraseña siempre empiezan vacíos, también al volver con **Atrás** o tras un error. |
| No salen en textos | Mensajes fijos del catálogo, sin interpolar valores ni el texto de la respuesta del servidor. |
| No se retienen | La extensión pasa las contraseñas a la petición y no las guarda en ningún estado propio ni en `globalState`. |
| No se registran | El formulario no escribe en la consola ni en un `OutputChannel` las contraseñas ni los errores del transporte, que podrían llevar el token. |
| El token no sale de la petición | El token de sesión se lee del `SecretStorage` (`aura.session`) solo para la cabecera `Authorization`. |

Los datos de perfil (nombre, apellidos y correo) se muestran en la lista porque son del propio usuario, que ha iniciado sesión.

En las pruebas solo se usan datos y contraseñas inventados, como `contraseña-inventada-segura`.

### Riesgos anotados para HU13

Estos dos riesgos no se resuelven en HU08. Se revisan en HU13 (recuperación de contraseña), porque el correo es el canal de recuperación:

- **Cambiar el correo no pide la contraseña.** Con una sesión robada se podría cambiar el correo de la cuenta y, después, recuperar la contraseña con él. Lo limitan las sesiones de 60 minutos sin renovación.
- **La comprobación de la contraseña actual no limita los intentos.** Con una sesión robada se podría probar contraseñas contra `PUT /auth/me/password` sin límite. Lo frena el coste de argon2id, pero no lo impide.

## Contrato con el backend

| Operación | Uso en el formulario |
| :--- | :--- |
| `GET /auth/me` | Datos actuales al abrir el formulario (HU08-T02). |
| `PATCH /auth/me` | **Guardar cambios**, solo con los datos cambiados. Devuelve los datos guardados. |
| `PUT /auth/me/password` | Cambio de contraseña, con la actual y la nueva. Cierra las demás sesiones. |

Las tres llevan la cabecera `Authorization: Bearer <token>` y pasan por `requireSession`. Las rutas, los campos, las validaciones y las respuestas están en [`docs/backend/api-cuentas.md`](../backend/api-cuentas.md#modificación-de-la-cuenta-hu08).

| Dato | Dirección | ¿En claro? |
| :--- | :--- | :--- |
| Nombre, apellidos y correo | Extensión ↔ backend | Sí: son los datos que el usuario ve y edita. |
| Contraseña actual y nueva | Extensión → backend | Solo en el cuerpo de `PUT /auth/me/password`, por HTTPS. Nunca vuelven en una respuesta. |
| Token de sesión | Extensión → backend | Solo en la cabecera `Authorization`. |

El cliente de la extensión (`src/account/accountClient.ts`) hoy solo envía `GET` y `POST`. HU08-T09 le añade `PATCH` y `PUT`.

## Entornos

Como el resto de comandos de cuenta, el formulario está soportado en VS Code de escritorio. Las pruebas de integración se ejecutan en Linux; en Windows y macOS está soportado, pero no se verifica de forma automática. En la web (vscode.dev) no está disponible, porque la extensión usa módulos de Node.js, y en iOS y Android no aplica.

## Accesibilidad

- Los componentes nativos se manejan con el teclado y los lee el lector de pantalla.
- Los elementos de un `QuickPick` no admiten una etiqueta accesible propia: el lector de pantalla lee la etiqueta y la descripción de cada dato, con su valor y, si está cambiado, «(modificado)»; por ejemplo: «Apellidos», «Byron (modificado)».
- El estado «(modificado)» es texto, no un color ni un icono.
- Los errores de validación se muestran en el propio campo, y los de la operación, como notificaciones que lee el lector de pantalla.
