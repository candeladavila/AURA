# Changelog

Todos los cambios relevantes del proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto sigue [Semantic Versioning](https://semver.org/lang/es/).

<!-- Agrupa los cambios en Added, Changed, Deprecated, Removed, Fixed y Security, y deja solo los grupos con entradas. Al publicar una versión, renombra "Unreleased" con la versión y la fecha, añade encima una sección "Unreleased" vacía y actualiza los enlaces del final. -->

## [Unreleased]

### Added

- ADR-007: modelo de almacenamiento de proveedores y contrato del almacén de API Keys (HU09-T01).
- Documento General de Requisitos con los requisitos funcionales (RF-01 a RF-15) y no funcionales (RNF-01 a RNF-12).
- Documentación del proyecto: README, arquitectura, guía de contribución, instrucciones para agentes, plantilla de ADR y plantillas de issues y pull requests.

### Changed

- Instrucciones para agentes: proceso de desarrollo (TDD obligatorio, integración por `develop`, Definition of Done, trazabilidad con ClickUp y reglas de diseño) y reglas sobre el tratamiento local de secretos y el mapeo en memoria.
- Guía de contribución: las ramas de trabajo salen de `develop` y se integran en ella; `main` solo recibe cambios desde `develop`.
- Las pull requests las aprueba el revisor asignado a cada tarea, no solo Carlos o Ignacio.
- Plantilla de pull request: secciones de trazabilidad con ClickUp y de evidencia TDD.
- RNF-02: las API Keys se guardan cifradas en reposo en el almacén seguro del sistema operativo, no en la base de datos (ADR-004, ADR-007).

### Removed

- `CODEOWNERS`, que obligaba a pedir revisión siempre a Carlos e Ignacio.

[Unreleased]: https://github.com/candeladavila/AURA/commits/main
