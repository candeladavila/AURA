# AURA

AURA es una extensión de Visual Studio Code que actúa de intermediario entre el desarrollador y los proveedores de IA: oculta los secretos del código antes de enviarlo, optimiza los prompts y elige el modelo más adecuado para cada consulta.

## Funcionalidades principales

- **Enmascaramiento de secretos:** detecta credenciales y datos sensibles en el prompt y los oculta antes de que salgan del equipo, con alertas sobre lo detectado (RF-11 a RF-13).
- **Gestión de proveedores y modelos:** el usuario configura sus proveedores de IA y API Keys y elige el modelo manualmente o deja que el modo auto lo seleccione según coste y capacidades (RF-06 a RF-08).
- **Optimización de prompts:** mejora el prompt antes de enviarlo y permite compararlo con el original (RF-10).
- **Auditoría e historial:** registra cada petición y cada secreto interceptado, con filtros por modelo, proveedor y presencia de información sensible (RF-14 y RF-15).
- **Cuentas de usuario:** registro, inicio de sesión, edición, recuperación de contraseña y baja de cuenta (RF-01 a RF-05).

El alcance completo está en el [Documento General de Requisitos](docs/Documento%20General%20de%20Requisitos.md).

## Tecnologías y su propósito

| Componente | Tecnología | Para qué se usa |
| :--- | :--- | :--- |
| **Extensión** | Visual Studio Code Extension API 1.95+ | Integrar las funcionalidades en el editor del desarrollador (RNF-09). |
| **Lenguaje** | TypeScript sobre Node.js 20+ | Escribir la extensión con comprobación de tipos ([ADR-001](docs/adr/001-stack-extension.md)). |
| **Base de datos local** | SQLite compilado a WASM (`sql.js`) | Guardar chats e historial sin binarios nativos ([ADR-003](docs/adr/003-base-de-datos-local.md)). |
| **Backend de cuentas** | Node.js con TypeScript, Fastify, argon2 y PostgreSQL 16 en local con Docker Compose, solo por HTTPS | Registro, inicio y cierre de sesión; solo ve datos de cuenta ([ADR-002](docs/adr/002-arquitectura-cliente-servidor.md), [ADR-010](docs/adr/010-paquete-propio-backend.md), [API](docs/backend/api-cuentas.md), [modelo de datos](docs/backend/modelo-er.md)). |
| **Pruebas** | Vitest y `pg-mem` | Pruebas unitarias de los módulos que no dependen del editor y del backend contra PostgreSQL en memoria. |

## Puesta en marcha

### Requisitos

- Node.js 20 o superior.
- Visual Studio Code 1.95 o superior.

### Arranque

Para instalar las dependencias, comprobar el código y compilar la extensión:

```bash
npm ci
npm run check
npm run compile
```

Al abrir **Inicio**, puedes iniciar sesión, crear una cuenta o continuar sin cuenta. Para usar una cuenta, arranca el backend y selecciona **Crear cuenta** o **Iniciar sesión**; también puedes utilizar los comandos de la paleta ([detalles](docs/backend/api-cuentas.md#usar-la-cuenta-desde-la-extensión)).

La pestaña **Cuenta** indica si hay una sesión guardada vigente y permite iniciar o cerrar sesión. La pestaña **Proveedores** muestra el estado de conexión y las acciones disponibles; el gasto aún no está disponible ([issue #211](https://github.com/candeladavila/AURA/issues/211)).

El backend de cuentas es un paquete aparte: se verifica con los mismos comandos dentro de `backend/`, y para arrancarlo en local sigue [la guía de la API](docs/backend/api-cuentas.md#arrancar-el-backend-en-local).

Después, abre la carpeta en VS Code y pulsa `F5` para lanzar una ventana con la extensión cargada. Los comandos de verificación están en la [guía de contribución](CONTRIBUTING.md#comandos-de-verificación).

La depuración genera dos variantes con `npm run build:variants`: `dist/extension-variants/legacy` para VS Code 1.95–1.105 y `dist/extension-variants/modern` para VS Code 1.106 o superior. La configuración de depuración moderna es la predeterminada; la de compatibilidad se elige desde **Ejecutar y depurar**. La variante antigua también es compatible con versiones posteriores si se selecciona expresamente. Estas carpetas contienen la extensión y sus dependencias de ejecución; no son paquetes VSIX publicados.

Para iniciar una conversación, configura un proveedor desde **AURA → Proveedores** y selecciona **Abrir chat** en **Inicio**. En VS Code 1.106 o posterior el chat se abre en la barra lateral derecha; en versiones anteriores aparece en el contenedor AURA de la barra lateral principal y puede moverse a la secundaria. También puedes ejecutar **AURA: Abrir chat** desde la paleta de comandos. Elige el modelo debajo del campo de texto y escribe el prompt. Si falla el proveedor, la vista muestra el error y permite reintentar. Al ocultarla conserva la conversación y el borrador. El historial completo está disponible desde la pestaña **Historial**.

## Documentación

- [Documento General de Requisitos](docs/Documento%20General%20de%20Requisitos.md): requisitos funcionales y no funcionales.
- [Arquitectura](docs/architecture.md): módulos, flujos de datos e interfaces externas.
- [Decisiones de arquitectura (ADR)](docs/adr/).
- [ConOps y requisitos verificables del Sprint 1](docs/sprints/TG05-conops-requisitos-sprint1.md).
- [Guía de contribución](CONTRIBUTING.md) y [changelog](CHANGELOG.md).
- [Gobernanza](GOVERNANCE.md), [mantenedores](MAINTAINERS.md) y [sostenibilidad](docs/sostenibilidad.md): quién decide, quién se ocupa de cada área y cómo se financia el proyecto.
- [Código de conducta](CODE_OF_CONDUCT.md), [soporte](SUPPORT.md) y [política de seguridad](SECURITY.md).

## Licencia

AURA se distribuye bajo la licencia [Apache-2.0](LICENSE). Copyright 2026 los autores de AURA; el aviso de copyright está en [NOTICE](NOTICE).
