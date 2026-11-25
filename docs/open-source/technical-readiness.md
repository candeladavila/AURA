# P9 · Preparación técnica y seguridad

Revisión: `develop`, commit `def2580`, 25/11/2026.

## Estado comprobado

- Código separado en `chat`, `masking` y `persistence`, con tests y contratos documentados.
- `.gitignore` excluye claves, `.env` y bases locales. Sin esas rutas en la revisión de nombres actuales e históricos; **pendiente escanear contenido**.
- `npm ci` instala correctamente y comunica **2 vulnerabilidades críticas y 1 moderada**; falta determinar alcance y correcciones.
- El [lockfile](../../package-lock.json) declara licencias en sus 109 entradas. Dependencias directas: MIT, salvo TypeScript (Apache-2.0). Pendiente revisar obligaciones transitivas, WASM, imágenes y `skills/`.
- La [CI](../../.github/workflows/verify.yml) comprueba tipos, tests y compilación en Node 20/24 para PRs a `develop`; no publica versiones.

## Configuración y automatización

Mantener secretos en `SecretStorage`, según los ADR. Documentar llavero, catálogo HTTPS y caducidad de mapeos a 30 días (RNF-01, RNF-02 y RNF-13).

Conservar TDD y contratos; añadir escaneo de secretos y dependencias a CI. Probar VS Code y llavero reales en Windows, macOS y Linux; hoy se usan dobles.

## Tres riesgos y acciones del equipo B

| Riesgo | Condición de cierre |
| --- | --- |
| Secretos históricos | Escanear todas las referencias, revisar hallazgos y revocar cualquier clave real antes de sanear. |
| Dependencias vulnerables o atribuciones incompletas | Resolver las críticas, evaluar la moderada y preparar inventario y avisos de terceros. |
| Flujo incompleto | Verificar el recorrido mínimo y generar un VSIX reproducible antes de ofrecer una versión instalable. |
