# <img src="docs/imagenes/aura.svg" width="44" height="44" align="absmiddle" alt=""> AURA

**Anonimizador Universal y Router de APIs** es una extensión de Visual Studio Code para consultar modelos de IA sin salir del editor. Antes de enviar una consulta, AURA detecta y sustituye localmente las credenciales que reconoce. Puedes comparar el texto original con el optimizado y consultar el historial de peticiones.

[Entrega de prácticas](#entrega-de-prácticas) · [Puesta en marcha](#puesta-en-marcha) · [Arquitectura](docs/architecture.md) · [Versión 1.0.0](CHANGELOG.md)

![AURA en VS Code antes de configurar un proveedor. A la izquierda aparecen las suscripciones y a la derecha, el chat.](docs/imagenes/aura-vscode.png)

## Puesta en marcha

Necesitas **VS Code 1.95 o superior** y **Node.js 20 o superior**. Desde la raíz del repositorio, instala las dependencias con `npm ci`.

1. Abre el proyecto en VS Code. En **Ejecutar y depurar**, selecciona **Ejecutar AURA (VS Code 1.106+)** o **Ejecutar AURA (compatibilidad 1.95-1.105)** según tu versión. Pulsa **F5** para compilar y abrir la extensión en otra ventana.
2. Pulsa el icono de AURA. Puedes **continuar sin cuenta**. Para registrarte, recuperar la contraseña o consultar incidencias, sigue la [guía del backend local](docs/backend/api-cuentas.md#arrancar-el-backend-en-local).
3. En **Proveedores**, añade una clave de OpenAI, Anthropic, Gemini, Groq o DeepSeek y comprueba la conexión. También puedes [vincular una suscripción compatible de ChatGPT](docs/adr/018-chatgpt-con-oauth-local.md). El consumo de las API se factura por separado.
4. Abre **AURA: Abrir chat** desde la paleta de comandos, selecciona el proveedor y el modelo y escribe tu consulta. Para probarlo sin datos sensibles, pregunta «¿Qué diferencia hay entre `map` y `filter` en TypeScript?».

## Funciones y privacidad

- **Chat y optimización.** El chat admite Markdown, bloques de código y reintentos. Puedes comparar el prompt original con la [versión optimizada](docs/hu05-estrategia-optimizacion.md).
- **Selección de modelo.** El [enrutamiento automático](docs/adr/012-enrutador-multinivel-experimental.md) es experimental. Por defecto, Auto conserva la selección manual. Para probar la clasificación local, activa `aura.routing.experimental`. Si ningún nivel decide, se mantiene el modelo elegido.
- **Secretos e historial.** El historial local guarda texto enmascarado. Las claves y los mapas para recuperar los valores originales se protegen en [SecretStorage](docs/adr/005-deteccion-y-enmascarado-de-secretos.md). Con sesión iniciada, el backend registra el tipo y la fecha de cada [incidencia](docs/adr/015-incidencias-en-el-backend.md), sin el valor detectado. Revisa el contenido antes de enviarlo porque la [detección por patrones](docs/patrones-de-secretos.md) tiene límites.
- **Consumo.** Puedes comparar el [gasto mensual de OpenAI y Anthropic](docs/adr/017-presupuesto-mensual-proveedores.md) con un presupuesto local. Los avisos de saldo, límites y cuotas dependen de los datos disponibles para cada proveedor y cuenta.

## Entrega de prácticas

Gestión de Proyectos Software · Universidad de Málaga · Grupo 23 · Curso 2026–2027

| Práctica | Entrega e informes |
| --- | --- |
| Fase inicial | [Propuestas](docs/practicas/inicio/propuestas.md) · [Redacción de la idea](docs/practicas/inicio/redaccion-idea.md) · [RFP (PDF)](docs/practicas/inicio/RFP.pdf) |
| P1 y P2 · Tropos y ConOps | [Modelo individual](docs/practicas/inicio/tropos-individual.md) · [Modelo unificado](docs/practicas/inicio/tropos-unificado.md) · [ConOps v1.1 (Word)](docs/practicas/inicio/ConOps-v1.1.docx) |
| P3 · Requisitos, trazabilidad y priorización | [Backlog de ClickUp exportado](docs/sprints/A.U.R.A.%20Sprints%20%26%20Metrics-20261201185852.md) · [Requisitos iniciales](docs/practicas/p03/requisitos-iniciales.md) · [Requisitos finales](docs/Documento%20General%20de%20Requisitos.md) |
| P4 · Planificación | [Capacidad, estimaciones, reparto y dependencias](docs/sprints/P4%20-%20Primer%20Sprint.md) · [Planes e informes de los tres sprints](docs/sprints/) |
| P5 · Indicadores | [KPIs y métricas](docs/practicas/p05/metricas-kpi.md) · [Mediciones y desviaciones](docs/sprints/#indicadores) |
| P6 · Transformación en proyecto ágil | [Scrum, prácticas XP y acuerdos de equipo](docs/practicas/p06/proyecto-agil.md) · [Reuniones](docs/meetings/) |
| P3–P6 · Planificación completa del grupo | [Índice de documentos e informes](docs/sprints/README.md#planificación-conjunta) |
| P7 y P8 | El listado del Campus Virtual no indica un guion ni una entrega específica. |
| P9 · Código abierto | [Plan de apertura](docs/practicas/p09/open-source-launch-plan.md) · [Informes técnicos, comunidad y gobernanza](docs/practicas/p09/) |
| P10 · Desarrollo con IA en grupo | [Informe y comparación de experimentos](docs/practicas/p10/README.md) · [Diagramas](docs/practicas/p10/diagramas/) |
| P11 · Integración de IA | [Integración de un modelo a través de Groq](docs/practicas/p11/Practica11.md) |
| Cierre | [Informe final del proyecto](docs/sprints/TG04-cierre-sprint3.md) · [Presentación definitiva (PowerPoint)](docs/practicas/presentacion/final.pptx) |

Las copias de Drive en [docs/practicas/](docs/practicas/) usan identificadores de equipo en lugar de nombres. En [docs/sprints/](docs/sprints/), los archivos P4, P5 y P6 son los planes de los sprints 1, 2 y 3, respectivamente.

## Tecnologías

| Componente | Herramientas |
| --- | --- |
| Extensión y chat<br><img src="docs/imagenes/devicon/vscode.svg" alt="VS Code" width="28" height="28"> <img src="docs/imagenes/devicon/typescript.svg" alt="TypeScript" width="28" height="28"> <img src="docs/imagenes/devicon/nodejs.svg" alt="Node.js" width="28" height="28"> | TypeScript, Node.js, API de VS Code, vistas nativas y webviews |
| Datos locales<br><img src="docs/imagenes/devicon/sqlite.svg" alt="SQLite" width="28" height="28"> <img src="docs/imagenes/devicon/wasm.svg" alt="WebAssembly" width="28" height="28"> | SQLite en WebAssembly con sql.js y SecretStorage de VS Code |
| Procesamiento local<br><img src="docs/imagenes/devicon/huggingface.svg" alt="Hugging Face" width="28" height="28"> <img src="docs/imagenes/devicon/ollama.svg" alt="Ollama" width="28" height="28"> | gpt-tokenizer, Hugging Face Tokenizers, ONNX Runtime, MiniLM multilingüe, KNN y Ollama opcional |
| [Backend de cuentas e incidencias](docs/backend/api-cuentas.md)<br><img src="docs/imagenes/devicon/fastify.svg" alt="Fastify" width="28" height="28"> <img src="docs/imagenes/devicon/postgresql.svg" alt="PostgreSQL" width="28" height="28"> <img src="docs/imagenes/devicon/docker.svg" alt="Docker" width="28" height="28"> | Fastify, PostgreSQL 16, Argon2id, HTTPS con mkcert, Docker Compose, Nodemailer y Mailpit |
| Pruebas e integración continua<br><img src="docs/imagenes/devicon/vitest.svg" alt="Vitest" width="28" height="28"> <img src="docs/imagenes/devicon/githubactions.svg" alt="GitHub Actions" width="28" height="28"> | Vitest, pg-mem, @vscode/test-electron y GitHub Actions |

## Desarrollo y verificación

Desde la raíz, tras instalar las dependencias:

```bash
npm run check             # Tipos y pruebas unitarias
npm run build:variants    # Compila las variantes legacy y modern en dist/extension-variants/
npm run test:integration  # Requiere Node.js 22+ y descarga VS Code 1.95
```

El backend es un paquete independiente. En `backend/`, ejecuta `npm ci`, `npm run check` y `npm run build`. Consulta la [guía de contribución](CONTRIBUTING.md) para el flujo de trabajo y las [decisiones de arquitectura](docs/adr/) para el diseño técnico.

[Soporte](SUPPORT.md) · [Seguridad](SECURITY.md) · [Código de conducta](CODE_OF_CONDUCT.md) · [Gobernanza](GOVERNANCE.md) · [Mantenedores](MAINTAINERS.md) · [Sostenibilidad](docs/sostenibilidad.md)

## Licencia

[Apache 2.0](LICENSE) · [Avisos de copyright](NOTICE) · [Iconos de Devicon](docs/imagenes/devicon/LICENSE)
