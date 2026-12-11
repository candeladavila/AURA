# ADR-013: Envío del correo de recuperación por SMTP, con Mailpit en local

## Estado

Aceptado. Aprobado en la revisión de HU13-T01 (PR #182). Lo implementan HU13-T02 (#164) y HU13-T03 (#165).

## Requisitos relacionados

- RF-04
- RNF-02

## Contexto

RF-04 pide recuperar la contraseña mediante un endpoint y un correo al usuario. El [ADR-002](002-arquitectura-cliente-servidor.md) asigna el envío al backend de cuentas, pero no decide cómo se envía: lo deja para un ADR nuevo, junto con un posible despliegue público.

Hoy el backend solo corre en local, en el equipo de cada miembro del equipo, con PostgreSQL en Docker Compose y escuchando en `127.0.0.1`. No hay dominio, servidor público ni cuenta en un servicio de correo. El flujo de recuperación está descrito en la [API del backend de cuentas](../backend/api-cuentas.md#recuperación-de-contraseña): el correo lleva un código de un solo uso que el usuario pega en VS Code.

El código permite cambiar la contraseña de la cuenta, así que es una credencial: no puede escribirse en logs ni guardarse en claro (RNF-02).

## Opciones consideradas

- **SMTP hacia un servidor de correo de pruebas local (Mailpit)**: el backend envía por SMTP estándar a un servidor que corre en el mismo `compose.yaml`, captura los correos y los muestra en una web local. No necesita cuentas, claves ni dominio, y cada miembro del equipo puede probar el flujo completo. A cambio, los correos no llegan a buzones reales.
- **API de un servicio de correo externo (SendGrid, Resend, Amazon SES)**: entrega correos reales, pero exige una cuenta, una API Key en el backend, un dominio verificado para no acabar en spam y que cada miembro del equipo comparta o cree esas credenciales. Además, ata el backend a la API de un proveedor concreto.
- **SMTP real de un buzón (por ejemplo, una cuenta de Gmail del equipo)**: entrega correos reales sin dominio propio, pero obliga a compartir la contraseña de aplicación de una cuenta personal y los proveedores limitan o bloquean el envío automatizado.
- **Escribir el código en el log del backend en lugar de enviarlo**: es lo más sencillo, pero incumple RNF-02 y no cumple RF-04, que pide un correo.

## Decisión

El backend envía el correo de recuperación por **SMTP**, con el servidor configurado por variables de entorno. En local, el servidor SMTP es **Mailpit**, un servicio más de [`backend/compose.yaml`](../../backend/compose.yaml) que escucha solo en `127.0.0.1`: SMTP en el puerto 1025 y la web para leer los correos en el 8025.

El envío está detrás de la interfaz `PasswordResetMailer` definida en el [contrato de la API](../backend/api-cuentas.md#interfaz-de-envío-del-correo). Las rutas solo dependen de esa interfaz, de modo que se prueban con un envío simulado y el transporte SMTP se puede cambiar sin tocarlas.

Entregar correos a buzones reales necesita un despliegue público del backend, que el ADR-002 deja para un ADR nuevo. Como el envío ya es SMTP estándar, ese ADR solo tendrá que cambiar la configuración del servidor.

## Consecuencias

- Cada miembro del equipo prueba la recuperación de principio a fin sin cuentas ni claves de terceros: el código se lee en la web de Mailpit.
- Ningún correo sale del equipo del desarrollador. Mientras no haya despliegue público, la recuperación solo funciona en el entorno local, como el resto del backend.
- HU13-T03 añade Mailpit a `compose.yaml` con una versión fijada, las variables de entorno del servidor SMTP con su validación al arrancar, y un cliente SMTP que implementa `PasswordResetMailer`. Si usa una dependencia nueva para SMTP (por ejemplo, `nodemailer`), la justifica en su pull request.
- La implementación del envío no registra en los logs ni el código ni la dirección de correo (RNF-02).
- El SMTP local con Mailpit va sin TLS porque no sale de `127.0.0.1`. Un servidor SMTP real deberá usar TLS, y lo fijará el ADR del despliegue público.
- Riesgo conocido: no se limita cuántas solicitudes de recuperación se pueden hacer por correo o por dirección IP. En local no tiene impacto. El ADR del despliegue público debe decidirlo, porque sin límite se podrían enviar muchos correos a una misma dirección.
