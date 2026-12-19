# AURA — instrucciones para agentes

AURA es una extensión de Visual Studio Code que hace de proxy entre el desarrollador y los proveedores de IA: enmascara secretos, optimiza prompts y enruta cada consulta al modelo más adecuado.

El alcance está en [`docs/Documento General de Requisitos.md`](docs/Documento%20General%20de%20Requisitos.md) (DGR). Cada funcionalidad se identifica por su requisito (`RF-XX`, `RNF-XX`); úsalos para nombrar el trabajo en issues, pull requests y ADRs.

## Stack

- TypeScript sobre Node.js 20 o superior, como extensión de VS Code 1.95 o superior ([ADR-001](docs/adr/001-stack-extension.md)).
- SQLite compilado a WASM (`sql.js`) para la base de datos local ([ADR-003](docs/adr/003-base-de-datos-local.md)).
- Backend de cuentas en Node.js con TypeScript, Fastify, argon2 y PostgreSQL 16, desplegado en local con Docker Compose y servido solo por HTTPS ([ADR-002](docs/adr/002-arquitectura-cliente-servidor.md)). Es un paquete npm propio en `backend/` ([ADR-010](docs/adr/010-paquete-propio-backend.md)). El esquema se crea con las migraciones SQL de `backend/db/migrations/` y la API está descrita en [`docs/backend/api-cuentas.md`](docs/backend/api-cuentas.md).
- Vitest para las pruebas unitarias; en el backend, `pg-mem` para probar contra PostgreSQL en memoria.

## Comandos

```bash
# Instalar dependencias
npm ci

# Compilar la extensión en out/
npm run compile

# Verificar (tipos y tests)
npm run typecheck
npm test
npm run check

# Pruebas de integración: descargan VS Code y prueban la extensión dentro de él.
# Necesitan Node.js 22 o superior. En Linux sin pantalla, ejecútalas con xvfb: xvfb-run -a npm run test:integration
npm run test:integration

# Backend de cuentas (paquete propio, ADR-010): instalar, verificar y compilar
cd backend && npm ci && npm run check && npm run build

# Base de datos local del backend de cuentas (antes, copia backend/.env.example a backend/.env)
docker compose -f backend/compose.yaml up -d

# Arrancar la API (necesita backend/.env y el certificado de mkcert, ver docs/backend/api-cuentas.md)
cd backend && npm start
```

Usa solo estos comandos o los definidos en los manifiestos del proyecto; no te inventes otros.

## Reglas del proyecto

- Ningún secreto interceptado puede aparecer en texto plano en logs, informes, incidencias de secreto ni historial (RNF-01). Revisa cualquier cambio que toque esas salidas con esta regla en mente.
- La detección, el enmascaramiento y la reidentificación de secretos se hacen solo en local, sin llamar a APIs ni modelos externos.
- El historial guarda texto enmascarado. Para recuperar el texto original al mostrar un chat, conserva su mapeo por petición en el `SecretStorage` cifrado de VS Code y aplica el plazo y las reglas de borrado del [ADR-005](docs/adr/005-deteccion-y-enmascarado-de-secretos.md).
- Las API Keys y credenciales se guardan cifradas y se muestran enmascaradas (RNF-02).
- En pruebas y ejemplos usa secretos inventados, nunca reales.
- Si un cambio añade o modifica un requisito, actualiza el DGR sin renumerar los existentes.
- Si una propuesta contradice un ADR existente, dilo explícitamente en lugar de ignorarlo.
- Los ADR nacen como `Propuesto`. Al implementar una decisión, el PR debe pasar a `Aceptado` los ADR relacionados o crear uno nuevo que los sustituya (marcando el antiguo como `Sustituido por ADR-NNN`). No implementes sobre un ADR que siga como `Propuesto` sin hacerlo.
- La documentación se escribe en español; los mensajes de commit, en inglés.
- Sigue el flujo de trabajo y Conventional Commits descritos en [CONTRIBUTING.md](CONTRIBUTING.md).
- No commitees nunca credenciales, tokens ni datos personales.

## Proceso de desarrollo

### TDD (obligatorio)

Todo código de producción se escribe con Test-Driven Development, comportamiento a comportamiento:

1. **Red:** escribe primero la prueba, ejecútala y comprueba que falla por la funcionalidad ausente, no por un error de compilación o configuración.
2. **Green:** implementa el código mínimo que la hace pasar y ejecuta toda la suite.
3. **Refactor:** mejora el diseño sin cambiar el comportamiento y vuelve a ejecutar toda la suite.

- Cada fase va en su propio commit, de modo que el ciclo se vea en el historial: `test:` (Red), `feat:` o `fix:` (Green) y `refactor:` (Refactor).
- Nunca modifiques ni desactives una prueba existente para que pase. Si crees que una prueba es incorrecta, dilo y espera a que el equipo decida.
- Conserva la salida de la ejecución en rojo y en verde: el responsable la registra como evidencia en la tarea de ClickUp.

### Integración

- Nunca hagas push directo a `main`. A `develop` solo se hace push directo en los [cambios menores](CONTRIBUTING.md#cambios-menores) (erratas, comentarios o ajustes mínimos de formato o documentación), tras un `pull` previo y sin conflictos de fusión; cualquier otro cambio va por rama y pull request.
- Cada tarea se desarrolla en su propia rama, que sale de `develop`, y se integra por pull request contra `develop`. Nunca abras una pull request de una rama de trabajo contra `main`: `main` solo recibe versiones finales desde `develop`.
- Antes de integrar, actualiza la rama con `develop` y vuelve a pasar la CI. Solo se integra con la CI en verde y la aprobación del revisor asignado, que siempre es una persona distinta del autor.

### Definition of Done

Un elemento está terminado si:

- cumple sus criterios de aceptación,
- sus pruebas unitarias y de integración pasan,
- ha recibido revisión de código,
- está integrado en `develop`,
- no introduce defectos conocidos que impidan su uso,
- tiene actualizada la documentación necesaria,
- no expone ningún dato sensible fuera del mapeo protegido (base de datos, logs o prompts enviados a proveedores).

### Trazabilidad

La planificación del Sprint (historias, tareas, responsables, revisores y dependencias) está en ClickUp. Cada pull request indica en su descripción:

- la tarea de ClickUp (p. ej. `HU09-T04`) y los requisitos del DGR que cubre,
- los criterios de aceptación cubiertos,
- la evidencia del ciclo TDD,
- el revisor asignado.

### Diseño

- Para decisiones de diseño o desarrollo del frontend, consulta [las referencias de interfaz](docs/ui-references/README.md) y aplica las skills pertinentes, incluida `skills/ui-from-image/SKILL.md`. Los ADR prevalecen sobre las imágenes; para proveedores, consulta también [su diseño](docs/ui/hu09-gestion-proveedores.md).
- Implementa solo lo que piden los criterios de aceptación; nada de código especulativo para casos futuros.
- No añadas dependencias sin justificarlo en la pull request.
- Cuando dos módulos de tareas distintas intercambian datos, la interfaz (qué datos se pasan y si van enmascarados o no) se acuerda antes y se cubre con una prueba de contrato. No implementes código de otra tarea: avisa a su responsable.

## Documentación

- [README](README.md), [arquitectura](docs/architecture.md), [DGR](docs/Documento%20General%20de%20Requisitos.md) y [ADRs](docs/adr/).
- Las issues viven en GitHub Issues de `candeladavila/AURA`; usa la CLI `gh`.
