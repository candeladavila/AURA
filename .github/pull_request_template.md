## Descripción

<!-- Qué cambia en esta PR y por qué. Enlaza el ADR o requisito relacionado si existe. -->

Describe brevemente los cambios realizados.


## Tipo de cambio

<!-- Marca la opción correspondiente: -->

- [ ] `feat`: nueva funcionalidad
- [ ] `fix`: corrección de un error
- [ ] `docs`: documentación o ADRs
- [ ] `test`: pruebas
- [ ] `refactor`: refactorización sin cambio de comportamiento
- [ ] `chore`: tareas internas


## Issue relacionado

<!-- Indica el Issue relacionado, si existe. Si no, borra la línea -->

Closes #XX

## Cambios realizados

-

## Verificación

- [ ] Los tests del módulo afectado pasan (`cd api && ./gradlew test` para el backend)
- [ ] El cliente pasa las comprobaciones (`cd app && pnpm run typecheck && pnpm run lint`)
- [ ] Se han probado los casos positivos, los límites y los fallos relevantes
- [ ] En cambios de documentación: enlaces, rutas y coherencia revisados

## Checklist

- [ ] El cambio se limita al problema descrito
- [ ] No contradice los requisitos ni los ADRs existentes
- [ ] Documentación actualizada (SRS, ADR, README) si procede
- [ ] Cambios de API documentados en OpenAPI y cambios de BD reflejados en el SQL, si procede
- [ ] No incluye credenciales, datos personales ni información sensible
- [ ] Los commits siguen Conventional Commits

## Información adicional

<!-- Añade cualquier información que pueda ser útil para revisar el Pull Request. -->