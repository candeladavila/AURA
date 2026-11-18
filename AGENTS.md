# AURA — instrucciones para agentes

AURA es una extensión de Visual Studio Code que hace de proxy entre el desarrollador y los proveedores de IA: enmascara secretos, optimiza prompts y enruta cada consulta al modelo más adecuado.

El alcance está en [`docs/Documento General de Requisitos.md`](docs/Documento%20General%20de%20Requisitos.md) (DGR). Cada funcionalidad se identifica por su requisito (`RF-XX`, `RNF-XX`); úsalos para nombrar el trabajo en issues, pull requests y ADRs.

## Stack

- TypeScript sobre Node.js 20 o superior, como extensión de VS Code 1.95 o superior ([ADR-001](docs/adr/001-stack-extension.md)).
- SQLite compilado a WASM (`sql.js`) para la base de datos local ([ADR-003](docs/adr/003-base-de-datos-local.md)).
- Vitest para las pruebas unitarias.

## Comandos

```bash
# Instalar dependencias
npm install

# Compilar la extensión en out/
npm run compile

# Verificar (tipos y tests)
npm run typecheck
npm test
```

Usa solo estos comandos o los definidos en los manifiestos del proyecto; no te inventes otros.

## Reglas del proyecto

- Ningún secreto interceptado puede aparecer en texto plano en logs, informes, incidencias de secreto ni historial (RNF-01). Revisa cualquier cambio que toque esas salidas con esta regla en mente.
- Las API Keys y credenciales se guardan cifradas y se muestran enmascaradas (RNF-02).
- En pruebas y ejemplos usa secretos inventados, nunca reales.
- Si un cambio añade o modifica un requisito, actualiza el DGR sin renumerar los existentes.
- Si una propuesta contradice un ADR existente, dilo explícitamente en lugar de ignorarlo.
- Los ADR nacen como `Propuesto`. Al implementar una decisión, el PR debe pasar a `Aceptado` los ADR relacionados o crear uno nuevo que los sustituya (marcando el antiguo como `Sustituido por ADR-NNN`). No implementes sobre un ADR que siga como `Propuesto` sin hacerlo.
- La documentación se escribe en español; los mensajes de commit, en inglés.
- Sigue el flujo de trabajo y Conventional Commits descritos en [CONTRIBUTING.md](CONTRIBUTING.md).
- Todos los cambios a `main` requieren una pull request y la aprobación de Carlos o Ignacio, según [CONTRIBUTING.md](CONTRIBUTING.md).
- No commitees nunca credenciales, tokens ni datos personales.

## Documentación

- [README](README.md), [arquitectura](docs/architecture.md), [DGR](docs/Documento%20General%20de%20Requisitos.md) y [ADRs](docs/adr/).
- Las issues viven en GitHub Issues de `candeladavila/AURA`; usa la CLI `gh`.
