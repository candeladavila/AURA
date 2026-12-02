# ADR-010: Paquete npm propio para el backend de cuentas

## Estado

Aceptado

## Requisitos relacionados

- RF-01, RF-02
- RNF-09

## Contexto

El [ADR-002](002-arquitectura-cliente-servidor.md) separa la extensión del backend de cuentas, que corre en Node.js con PostgreSQL. HU01-T02 necesita dependencias que solo usa el backend: un servidor HTTP, el cliente de PostgreSQL y argon2 para las contraseñas, este último con código nativo.

Hasta ahora el backend compartía el `package.json` de la extensión. Las dependencias de ese fichero se empaquetan en la extensión (`.vsix`), que no las necesita, y argon2 obligaría además a distribuir binarios nativos, algo que el [ADR-001](001-stack-extension.md) evita en la extensión.

## Opciones consideradas

- **`package.json` raíz compartido**: no requiere cambios, pero mete en la extensión dependencias del servidor, y si se ponen como `devDependencies` para que no se empaqueten, su declaración deja de describir para qué sirven.
- **npm workspaces**: un solo lockfile y una sola instalación, pero cambia la estructura de toda la raíz y la forma de ejecutar los scripts de la extensión, que hoy funcionan sin tocarlos.
- **Paquete propio en `backend/`**: el backend tiene su `package.json`, su lockfile, su `tsconfig` y su configuración de Vitest. La extensión no cambia. A cambio, hay dos instalaciones y la CI tiene que verificar los dos paquetes.

## Decisión

El backend de cuentas es un paquete npm independiente en `backend/`, con sus propias dependencias, scripts (`build`, `start`, `typecheck`, `test` y `check`) y lockfile. El paquete raíz sigue siendo el de la extensión y no incluye nada del backend: ni sus dependencias, ni sus tipos, ni sus pruebas.

La CI instala y verifica los dos paquetes en cada pull request.

## Consecuencias

- La extensión no se empaqueta con dependencias del servidor ni con binarios nativos.
- Trabajar en el backend exige ejecutar `npm ci` también dentro de `backend/`.
- Las pruebas del esquema de HU01-T01 se ejecutan con `npm test` dentro de `backend/`, ya no desde la raíz.
- Si la extensión y el backend llegan a compartir código (por ejemplo, los tipos de la API), habrá que valorar npm workspaces en un ADR nuevo.
