# Fragmentos de changelog

Cada pull request deja aquí su entrada del [changelog](../CHANGELOG.md) en un archivo propio, en lugar de editar `CHANGELOG.md`, para que varias pull requests abiertas a la vez no entren en conflicto.

- Nombre: la rama con `/` cambiado por `-` y el grupo en minúsculas (`added`, `changed`, `deprecated`, `removed`, `fixed` o `security`). Ejemplo: `feat-164-recuperar-contrasena.added.md`.
- Contenido: la entrada en una lista de Markdown, sin encabezados.

Al publicar una versión, los fragmentos se pasan a `CHANGELOG.md` y se borran. Las reglas completas están en [CONTRIBUTING](../CONTRIBUTING.md#changelog).
