# ADR-001: TypeScript sobre Node.js para la extensión

## Estado

Aceptado

## Requisitos relacionados

- RNF-09

## Contexto

AURA se ejecuta como extensión de Visual Studio Code (RNF-09). La Extension API de VS Code corre sobre Node.js (Electron) y su ecosistema, el empaquetado y las pruebas están pensados para JavaScript y TypeScript. Hay que fijar el lenguaje antes de escribir código y de elegir el resto de dependencias.

## Opciones consideradas

- **TypeScript sobre Node.js**: es el estándar de la Extension API, con tipos oficiales, empaquetado con `vsce` y pruebas con `@vscode/test-electron`. Permite compartir lenguaje con el backend de cuentas (ADR-002). Añade un paso de compilación.
- **JavaScript sin tipos**: evita la compilación, pero pierde la comprobación de tipos en un código que maneja secretos, y no aporta nada a cambio.
- **Rust o WASM para las partes críticas**: ofrece más rendimiento en la detección de secretos, pero complica el empaquetado y la contribución del equipo. Queda descartado por ahora, y puede volver a valorarse con una medición real.

## Decisión

La extensión se escribe en TypeScript sobre Node.js, se empaqueta con `vsce` y se prueba con `@vscode/test-electron`. La versión concreta de Node y de la Extension API la fija el manifiesto del proyecto. Las pruebas unitarias de los módulos que no dependen del editor se ejecutan con Vitest, y `@vscode/test-electron` queda para las pruebas de integración con VS Code. `vsce` y `@vscode/test-electron` se añaden al proyecto al empaquetar la primera versión y al escribir la primera prueba de integración, respectivamente.

Los módulos que no dependen de la Extension API, como el catálogo de patrones de secretos, se prueban con Vitest, que corre sobre Node sin arrancar VS Code. `@vscode/test-electron` queda para las pruebas de integración con el editor. Esta precisión se añadió al aceptar el ADR (issue #7).

## Consecuencias

- Se puede compartir código y tipos con el backend de cuentas.
- Las dependencias nativas se evitan (ver ADR-003), porque complican el empaquetado para Electron.
- Hay que rellenar la sección de stack de `README.md` y de `AGENTS.md` con esta decisión, y definir los comandos de ejecución y verificación.
