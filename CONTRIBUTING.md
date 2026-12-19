# Contribuir a AURA

Esta guía describe cómo llegan los cambios al repositorio. Todo el equipo sigue el mismo flujo para que el historial, las issues y los requisitos se puedan seguir de principio a fin.

## Tu primera hora

Si es tu primera contribución, este es el camino para tener una pull request abierta en una hora:

1. **Minutos 0–10: conoce el proyecto.** Lee el [README](README.md), el [código de conducta](CODE_OF_CONDUCT.md) y esta guía.
2. **Minutos 10–30: prepara el entorno.** Haz un fork del repositorio, clónalo y comprueba que todo pasa. Necesitas Node.js 20 o superior.

   ```bash
   git clone https://github.com/<tu-usuario>/AURA.git
   cd AURA
   git checkout develop
   npm ci
   npm run check
   ```

3. **Minutos 30–50: elige una tarea.** Busca una [issue con la etiqueta `good first issue`](https://github.com/candeladavila/AURA/issues?q=is%3Aopen+label%3A%22good+first+issue%22) y comenta en ella que quieres hacerla, para que te la asignen y nadie más trabaje en lo mismo.
4. **Minutos 50–60: abre tu pull request.** Crea una rama en tu fork, haz el cambio siguiendo el [flujo de trabajo](#flujo-de-trabajo) y abre una pull request en borrador contra `develop`. La persona titular de Coordinación de revisiones ([MAINTAINERS.md](MAINTAINERS.md#responsables-de-área)) te asignará un revisor.

Si te atascas en cualquier paso, [abre una issue con la etiqueta `question`](SUPPORT.md): te responderemos en un máximo de 3 días laborables.

## Antes de proponer un cambio

- Lee el [README](README.md), el [Documento General de Requisitos](docs/Documento%20General%20de%20Requisitos.md) (DGR) y la [arquitectura](docs/architecture.md).
- Comprueba si ya hay una issue o un [ADR](docs/adr/) que cubra el cambio.
- Si el cambio afecta al alcance o a la arquitectura, describe en una issue el problema, las alternativas y sus consecuencias antes de escribir código.

## Repositorio

GitHub es el único remoto: el código, las issues y las pull requests viven en [`candeladavila/AURA`](https://github.com/candeladavila/AURA).

```bash
git remote -v   # origin  https://github.com/candeladavila/AURA.git
```

## Flujo de trabajo

1. **Abre una issue**
   Describe el trabajo con la plantilla de tarea o de bug antes de empezar, salvo que sea un cambio menor. Indica los requisitos del DGR que cubre (`RF-XX`, `RNF-XX`).

2. **Crea una rama desde `develop`**
   Parte siempre del `develop` más reciente y usa un nombre descriptivo con el tipo de cambio (`feat/...`, `fix/...`, `docs/...`).

   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feat/descripcion-corta
   ```

3. **Haz el cambio y commitéalo**
   Mantén el cambio centrado en la issue y sigue la [convención de commits](#convención-de-commits).

   ```bash
   git add <archivos>
   git commit -m "feat: mask AWS keys before sending the prompt"
   ```

4. **Pasa las comprobaciones**
   Ejecuta los [comandos de verificación](#comandos-de-verificación) antes de publicar.

5. **Sube la rama y abre una pull request contra `develop`**
   Rellena la plantilla, enlaza la issue (`Closes #N`) e indica la tarea de ClickUp y el revisor asignado. Si contribuyes desde fuera del equipo, no tienes tarea de ClickUp: deja esas líneas vacías y la persona titular de Coordinación de revisiones ([MAINTAINERS.md](MAINTAINERS.md#responsables-de-área)) te asignará un revisor. Antes de integrar, actualiza la rama con `develop` y comprueba que la CI pasa.

   ```bash
   git push -u origin feat/descripcion-corta
   ```

6. **Revisión y merge**
   El revisor asignado (a la tarea en ClickUp o, en una contribución externa, por Coordinación de revisiones) debe aprobar la pull request antes de integrarla en `develop`. El revisor siempre es una persona distinta de quien la ha escrito. Solo se integra con la CI en verde. Responde a los comentarios con commits nuevos en la misma rama. Una vez aprobada, haz merge en GitHub y borra la rama.

### Cambios menores

Para modificaciones muy puntuales, como correcciones ortográficas, actualización de comentarios o ajustes mínimos de formato o documentación, no es necesario crear una rama separada ni abrir una pull request. En estos casos, puedes hacer push directamente a la rama `develop`, siempre que se cumplan estrictamente estas dos condiciones:

- Debes realizar un `pull` previo para asegurar que tu entorno local está sincronizado con los últimos cambios.
- Los cambios no deben generar ningún conflicto de fusión (merge conflicts) con el código existente.

## Convención de commits

Los commits siguen [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/): un tipo, dos puntos y una descripción breve en inglés y en imperativo.

| Tipo | Uso |
| :--- | :--- |
| `feat` | Nueva funcionalidad |
| `fix` | Corrección de un error |
| `docs` | Documentación, requisitos o ADRs |
| `test` | Pruebas |
| `refactor` | Cambio de código que no altera el comportamiento |
| `chore` | Mantenimiento: dependencias, configuración, herramientas |

```text
fix: keep the masking map after the provider times out
```

## Documentación, requisitos y ADRs

- Escribe la documentación en español, en Markdown, con encabezados jerárquicos y enlaces relativos dentro del repositorio.
- Actualiza el README, la arquitectura o el changelog en la misma pull request que el cambio que les afecta. Los cambios relevantes se anotan en un [fragmento de changelog](#changelog), no directamente en el [CHANGELOG](CHANGELOG.md).
- El DGR es la referencia del alcance. Si un cambio añade, modifica o elimina un requisito, actualiza el DGR en la misma pull request y conserva los identificadores existentes: un requisito eliminado no libera su número.
- Mantén al día el [conocimiento por módulo](MAINTAINERS.md#conocimiento-por-módulo) de `MAINTAINERS.md` en la misma pull request:
  - Si cambias un módulo y, con tu pull request, llegas a 3 commits en él, añádete a «Lo conocen» (y quítate de «Relevo en formación» si estabas ahí).
  - Si creas un módulo nuevo, añade su fila con lo que hace, con tu nombre en «Lo conocen» y con quien revise la pull request en «Relevo en formación».
- Cuando una decisión afecte a la arquitectura, copia [`docs/adr/template.md`](docs/adr/template.md) a `docs/adr/NNN-slug.md`, donde `NNN` es el siguiente número libre de tres cifras y `slug` un resumen corto separado por guiones (por ejemplo `001-stack-backend.md`). Explica el contexto, las opciones consideradas, la decisión y sus consecuencias, y enlaza los requisitos relacionados.

### Changelog

Si varias pull requests añaden líneas en el mismo punto de `CHANGELOG.md`, la segunda que se integra entra en conflicto. Para evitarlo, cada pull request deja su entrada en un archivo propio dentro de [`changelog.d/`](changelog.d/) y no toca `CHANGELOG.md`. Como ningún archivo lo comparten dos ramas, no hay conflictos.

- **Nombre:** el de tu rama, cambiando `/` por `-`, seguido del grupo de [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) en minúsculas: `added`, `changed`, `deprecated`, `removed`, `fixed` o `security`. Por ejemplo, la rama `feat/164-recuperar-contrasena` crea `changelog.d/feat-164-recuperar-contrasena.added.md`.
- **Contenido:** la entrada o entradas tal como irán en el changelog, en una lista de Markdown y sin encabezados.

  ```markdown
  - HU13-T02 (#164). Recuperación de contraseña con un código de un solo uso que caduca a los 30 minutos (RF-04, RNF-02).
  ```

- Si el cambio cae en varios grupos, crea un fragmento por grupo (`...added.md` y `...fixed.md`).
- Si en la revisión cambia la entrada, edita el mismo fragmento.
- Los [cambios menores](#cambios-menores) que se suben directamente a `develop` suelen no necesitar entrada; si la necesitan, siguen la misma regla.

`CHANGELOG.md` solo se edita al [publicar una versión](#publicar-una-versión), cuando los fragmentos se pasan a él de una vez.

## Issues

- Usa la plantilla de bug para defectos verificables y la de tarea para todo lo demás.
- Referencia los requisitos del DGR afectados.
- No incluyas nunca credenciales, API Keys, tokens, datos personales ni otra información sensible. Esto incluye los secretos de ejemplo de las pruebas de enmascaramiento: usa valores inventados.

## Revisión

Antes de pedir revisión, comprueba que el cambio se limita a la issue, que las comprobaciones pasan, que los enlaces funcionan y que no contradice el DGR ni ningún ADR. Quien revisa comprueba lo mismo y, además, que la documentación sigue describiendo el código.

## Reglas específicas del proyecto

### Ramas

| Rama | Propósito |
| :--- | :--- |
| `main` | Solo contiene versiones finales publicadas. Únicamente recibe cambios desde `develop`, mediante una pull request, al publicar una versión. Nunca se abre una pull request de una rama de trabajo contra `main`. |
| `develop` | Rama de desarrollo. Contiene solo cambios que funcionan: recibe las ramas de trabajo mediante pull requests aprobadas por el revisor asignado y con la CI en verde, y los [cambios menores](#cambios-menores) por push directo. |

### Publicar una versión

1. Comprueba que `develop` tiene todo lo que entra en la versión y que la CI pasa.
2. En una rama desde `develop`, prepara el [changelog](CHANGELOG.md) e intégralo en `develop` como cualquier otro cambio:
   1. Copia el contenido de cada fragmento de [`changelog.d/`](changelog.d/) a su grupo de `Unreleased`, según el sufijo del nombre (`.added.md` va a `Added`, etc.), y borra los fragmentos. No borres `changelog.d/README.md`.
   2. Renombra `Unreleased` con la versión ([Semantic Versioning](https://semver.org/lang/es/)) y la fecha, añade encima una sección `Unreleased` vacía y actualiza los enlaces del final.

   Mientras esta rama esté abierta, no se integran otras pull requests con fragmentos: si no, sus entradas quedarían en `changelog.d/` para la versión siguiente.
3. Abre una pull request de `develop` a `main` con el título `chore: release vX.Y.Z`. Tras la aprobación, haz merge sin borrar `develop`.
4. Etiqueta el merge en `main` con la versión:

   ```bash
   git checkout main
   git pull origin main
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```

### Comandos de verificación

```bash
npm ci              # instala las dependencias fijadas
npm run typecheck   # comprueba los tipos del código y de las pruebas
npm test            # ejecuta las pruebas unitarias con Vitest
npm run check       # comprueba tipos y pruebas
npm run compile     # compila la extensión en out/
npm run test:integration  # compila y prueba la extensión dentro de VS Code real
```

Solo hace falta Node.js 20 o superior. Las pruebas unitarias no arrancan VS Code.

El backend de cuentas es un paquete propio ([ADR-010](docs/adr/010-paquete-propio-backend.md)). Si cambias algo en `backend/`, verifícalo también allí:

```bash
cd backend
npm ci && npm run check && npm run build
```

`npm run test:integration` descarga VS Code (la versión mínima que admite la extensión) en `.vscode-test/`, que no se versiona, y ejecuta las pruebas de `src/test/integration/` con la extensión cargada. Necesita Node.js 22 o superior, conexión para la primera descarga y una pantalla: en Linux sin entorno gráfico, ejecútalo con xvfb (`xvfb-run -a npm run test:integration`); en Windows y macOS, directamente. Funciona aunque la ruta del repositorio tenga espacios.
