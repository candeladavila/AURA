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
| **Extensión** | Visual Studio Code Extension API | Integrar las funcionalidades en el editor del desarrollador (RNF-09). |
| **Módulos de la extensión** | TypeScript 5.9 y Node.js | Ejecutar el envío HTTPS al proveedor desde la extensión. |
| **Pruebas** | Vitest 3 y Undici MockAgent | Verificar la detección de secretos y el intercambio con un proveedor simulado. |

## Puesta en marcha

Con Node.js 20.x desde 20.19, o Node.js 22.12 en adelante, ejecuta las pruebas desde la raíz. El proveedor simulado funciona sin configurar una API Key.

Todavía no hay una extensión que arrancar. Para instalar las dependencias y comprobar el código:

```bash
npm ci
npm run check
npm run compile
```

El [ADR-001](docs/adr/001-stack-extension.md) describe el stack y la [guía de contribución](CONTRIBUTING.md#comandos-de-verificación) recoge las comprobaciones de tipos y compilación.

## Documentación

- [Documento General de Requisitos](docs/Documento%20General%20de%20Requisitos.md): requisitos funcionales y no funcionales.
- [Arquitectura](docs/architecture.md): módulos, flujos de datos e interfaces externas.
- [Decisiones de arquitectura (ADR)](docs/adr/).
- [Guía de contribución](CONTRIBUTING.md) y [changelog](CHANGELOG.md).
