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

<!-- Pendiente: rellenar cuando se decida el stack, enlazando el ADR que lo elige. -->

| Componente | Tecnología | Para qué se usa |
| :--- | :--- | :--- |
| **Extensión** | Visual Studio Code Extension API | Integrar las funcionalidades en el editor del desarrollador (RNF-09). |
| **{{Componente}}** | {{Tecnología y versión}} | {{Propósito en el proyecto}}. |

## Puesta en marcha

<!-- Pendiente: completar cuando exista código. Nunca incluyas credenciales reales. -->

### Requisitos

- {{Herramienta y versión}}

### Configuración

{{Archivos o variables de entorno que hay que crear antes de la primera ejecución, a partir de los ejemplos versionados.}}

### Arranque

```bash
{{comando}}
```

## Documentación

- [Documento General de Requisitos](docs/Documento%20General%20de%20Requisitos.md): requisitos funcionales y no funcionales.
- [Arquitectura](docs/architecture.md): módulos, flujos de datos e interfaces externas.
- [Decisiones de arquitectura (ADR)](docs/adr/).
- [Guía de contribución](CONTRIBUTING.md) y [changelog](CHANGELOG.md).
