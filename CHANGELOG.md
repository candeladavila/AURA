# Changelog

Todos los cambios relevantes del proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto sigue [Semantic Versioning](https://semver.org/lang/es/).

<!-- Agrupa los cambios en Added, Changed, Deprecated, Removed, Fixed y Security, y deja solo los grupos con entradas. Al publicar una versión, renombra "Unreleased" con la versión y la fecha, añade encima una sección "Unreleased" vacía y actualiza los enlaces del final. -->

## [Unreleased]

### Added

- Documento General de Requisitos con los requisitos funcionales (RF-01 a RF-15) y no funcionales (RNF-01 a RNF-12).
- Catálogo de patrones de detección de secretos (RF-11) con ejemplos sintéticos de coincidencia y de descarte, y documentación de sus límites conocidos. Cubre claves de proveedores de IA (Anthropic, OpenAI y compatibles, OpenRouter, Google, Groq, xAI) y de herramientas de desarrollo (GitHub, GitLab, Docker Hub, Hugging Face, npm, PyPI, Stripe, Slack, AWS).
- Proyecto TypeScript con Vitest y los comandos `npm run typecheck`, `npm test` y `npm run check`.
- Documentación del proyecto: README, arquitectura, guía de contribución, instrucciones para agentes, plantilla de ADR y plantillas de issues y pull requests.

### Changed

- ADR-001 (TypeScript sobre Node.js) y ADR-005 (detección local por patrones) pasan a `Aceptado`.

[Unreleased]: https://github.com/candeladavila/AURA/commits/main
