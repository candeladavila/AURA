# ADR-003: SQLite compilado a WASM como base de datos local

## Estado

Aceptado. Modificado por el [ADR-015](015-incidencias-en-el-backend.md) en lo que respecta a las incidencias de secreto (RF-14), que se guardan en el backend.

## Requisitos relacionados

- RNF-07, RF-09, RF-14, RF-15
- RNF-01

## Contexto

Los chats, el historial de peticiones y el registro de incidencias de secreto se guardan en local (RNF-07), con acceso mediante un servicio dedicado. El historial exige ordenar por fecha y filtrar por modelo, proveedor y presencia de secretos (RF-15), lo que pide consultas reales. Las librerías nativas de SQLite, como `better-sqlite3`, hay que recompilarlas para la versión de Electron de VS Code y para cada plataforma.

## Opciones consideradas

- **SQLite compilado a WASM (`sql.js` o equivalente)**: no usa binarios nativos y simplifica el empaquetado. Es algo más lento y obliga a volcar el fichero a disco de forma explícita.
- **SQLite nativo (`better-sqlite3`)**: es más rápido, pero requiere recompilar y distribuir un binario por plataforma y versión de Electron.
- **JSON o LevelDB**: es simple, pero los filtros de RF-15 se vuelven incómodos y propensos a errores.
- **`globalState` de VS Code**: no está pensado para este volumen de datos ni para consultas.

## Decisión

Se usa SQLite compilado a WASM, detrás de un módulo de persistencia propio que es el único que accede a los datos (el servicio dedicado de RNF-07). El fichero de base de datos se guarda en el almacenamiento de la extensión. La base de datos solo contiene prompts ya enmascarados e incidencias de secreto sin valor (RNF-01), y referencias a las API Keys en lugar de las claves (ADR-004).

## Consecuencias

- El empaquetado no depende de binarios por plataforma.
- El módulo de persistencia debe asegurar que el volcado a disco es seguro ante cierres inesperados.
- Si el rendimiento resulta insuficiente con un historial grande, se sustituye por SQLite nativo mediante un ADR nuevo. Como el acceso está tras un único módulo, el cambio queda acotado.
