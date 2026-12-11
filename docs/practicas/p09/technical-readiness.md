# P9 · Preparación técnica y seguridad

## Situación actual

- Código separado en `chat`, `masking` y `persistence`, con tests y contratos documentados.
- `.gitignore` excluye claves, `.env` y bases locales. No encontramos archivos con esos nombres en el repositorio ni en su historial, pero aún debemos revisar el contenido para buscar secretos.
- Las dependencias se instalan correctamente, aunque aparecen **2 vulnerabilidades críticas y 1 moderada**. Debemos comprobar cómo afectan al proyecto y resolverlas.
- Las dependencias directas usan MIT, salvo TypeScript (Apache-2.0), según el [lockfile](../../../package-lock.json). Falta revisar las licencias y atribuciones de las dependencias indirectas, WASM, imágenes y `skills/`.
- La [CI](../../../.github/workflows/verify.yml) comprueba tipos, tests y compilación en Node 20/24 para PRs a `develop`; no publica versiones.

## Configuración y automatización

Mantendremos los secretos en `SecretStorage`, como recogen los ADR. Documentaremos los requisitos del llavero, los proveedores HTTPS y el borrado de mapeos tras 30 días sin actividad (RNF-01, RNF-02 y RNF-13).

Seguiremos usando TDD y pruebas de contrato. Añadiremos comprobaciones de secretos y dependencias a la CI y probaremos la extensión y el llavero en Windows, macOS y Linux; las pruebas actuales simulan el almacén seguro.

## Tres riesgos y acciones del equipo B

| Riesgo | Qué haremos antes de publicar |
| --- | --- |
| Secretos históricos | Escanear todas las referencias, revisar hallazgos y revocar cualquier clave real antes de sanear. |
| Dependencias vulnerables o atribuciones incompletas | Resolver las críticas, evaluar la moderada y preparar inventario y avisos de terceros. |
| Flujo incompleto | Verificar el recorrido mínimo y generar un VSIX reproducible antes de ofrecer una versión instalable. |
