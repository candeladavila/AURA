# ADR-002: Arquitectura híbrida con backend solo para cuentas

## Estado

Aceptado. Modificado por el [ADR-014](014-incidencias-en-el-backend.md) en lo que respecta a la auditoría de secretos: las incidencias de secreto (RF-14) se guardan en el backend.

## Requisitos relacionados

- RF-01, RF-02, RF-03, RF-04, RF-05
- RNF-01, RNF-03, RNF-04, RNF-05, RNF-06, RNF-07

## Contexto

El DGR pide cuentas de usuario con registro, sesión, recuperación de contraseña por correo mediante un endpoint y baja con eliminación de datos (RF-01 a RF-05). Una extensión sola no puede enviar correos de forma fiable ni mantener una base de usuarios. A la vez, los prompts, los chats y sobre todo los secretos no deben salir del equipo del desarrollador (RNF-01, RNF-07), y los prompts ya pasan por proveedores externos que el usuario elige.

## Opciones consideradas

- **Híbrido: todo local salvo las cuentas**: el enmascarado, la optimización, el enrutador, el chat, el historial y la auditoría viven en la extensión. Un backend propio gestiona solo la identidad. El backend nunca ve prompts, respuestas ni secretos. Hay que mantener un servicio.
- **Todo local, sin cuentas en servidor**: no requiere infraestructura, pero no permite la recuperación por correo (RF-04) ni cuentas reales, y obligaría a reformular RF-01 a RF-05.
- **Todo en el backend**: centraliza el trabajo, pero los prompts y secretos pasarían por un servidor propio. Contradice la idea de que los secretos no salen del equipo.
- **Servicio gestionado de identidad (Firebase, Supabase, Auth0)**: ahorra el correo y la autenticación, pero crea dependencia de un tercero con los datos de usuario.

## Decisión

Se adopta la arquitectura híbrida. El backend de cuentas es un servicio en Node.js con TypeScript, que expone una API REST sobre HTTPS y guarda los usuarios en PostgreSQL. Las contraseñas se guardan con hash argon2id y las sesiones usan tokens de corta duración, con verificación de sesión activa en las operaciones críticas (RNF-05). La baja elimina o anonimiza los datos del usuario sin dejar referencias huérfanas (RNF-06). El envío de correo de recuperación (RF-04) lo hace el backend.

El backend se despliega en local con Docker Compose ([`backend/compose.yaml`](../../backend/compose.yaml)): cada miembro del equipo levanta PostgreSQL en su equipo, escuchando solo en `127.0.0.1`. La base de datos se crea desde cero aplicando en orden las migraciones SQL de [`backend/db/migrations/`](../../backend/db/migrations/) al iniciar un volumen vacío. Un despliegue público se decidirá en un ADR nuevo cuando haga falta, por ejemplo para el envío de correo de RF-04. El modelo de datos está en [`docs/backend/modelo-er.md`](../backend/modelo-er.md).

La autenticación es por contraseña propia, como describe el DGR. OAuth2/OIDC con PKCE (por ejemplo GitHub o Google) podrá añadirse más adelante como proveedor de identidad adicional, sin sustituir al login por contraseña.

## Consecuencias

- Los prompts, chats, secretos e historial no se envían al backend: lo único que ve son los datos de cuenta.
- Hay que desplegar, operar y asegurar un servicio, y tratar sus datos personales con cuidado.
- Mientras el despliegue sea local, cada equipo tiene su propia base de usuarios y no hay cuentas compartidas entre miembros.
- Los datos de la cuenta y los del equipo del usuario están en sitios distintos: la baja (RF-05) debe borrar también los datos locales del usuario (chats, historial, mapeo) desde la extensión.
- La extensión debe funcionar sin conexión con el backend para todo lo que no sea cuenta.
- Si se añade OAuth2, hay que decidir en un ADR nuevo cómo se aplican RF-03, RF-04 y RNF-04 a esas cuentas.
- El stack del backend queda registrado en `README.md` y `AGENTS.md`.
- Las migraciones de `docker-entrypoint-initdb.d` solo se aplican al crear el volumen: una migración nueva exige recrear la base de datos local o añadir un mecanismo de migraciones.
- El despliegue local no define todavía cómo se sirve HTTPS: lo decide HU01-T02 (#60), que exige que la API solo acepte HTTPS.
