# Changelog

Todos los cambios relevantes del proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto sigue [Semantic Versioning](https://semver.org/lang/es/).

<!-- Agrupa los cambios en Added, Changed, Deprecated, Removed, Fixed y Security, y deja solo los grupos con entradas. Al publicar una versión, renombra "Unreleased" con la versión y la fecha, añade encima una sección "Unreleased" vacía y actualiza los enlaces del final. -->

## [Unreleased]

### Added

- HU13-T02 (#164). Recuperación de contraseña: `POST /auth/password-reset/request` envía un código de un solo uso que caduca a los 30 minutos y responde igual esté o no registrado el correo, sin esperar al envío; `POST /auth/password-reset/confirm` fija la contraseña nueva con la política compartida y cierra todas las sesiones en una transacción. La migración `002` guarda solo el hash del código y lo borra con el usuario. Comando **AURA: Recuperar contraseña** en la extensión. Las rutas solo se registran con un envío de correo configurado, que llega con HU13-T03 (RF-04, RNF-02 y RNF-04).
- HU08-T06 (#150) y HU08-T07 (#151). `PUT /auth/me/password` cambia la contraseña del usuario de la sesión: exige la actual (`403` si no es correcta), aplica la política de 12 a 256 caracteres de `passwordPolicy.ts`, compartida con el registro y la recuperación, rechaza los campos de más, guarda el hash argon2id, actualiza `updated_at` y cierra las demás sesiones abiertas en la misma transacción. Ni la contraseña ni el hash aparecen en respuestas ni en logs (RF-03, RNF-02, RNF-04 y RNF-05).
- HU13-T01 (#163). Diseño de la recuperación de contraseña: flujo con un código de un solo uso que caduca a los 30 minutos, contrato de `POST /auth/password-reset/request` y `/confirm`, tabla prevista e interfaz de envío del correo en `docs/backend/api-cuentas.md`. ADR-013 (aceptado): el backend envía el correo por SMTP, con Mailpit en local (RF-04, RNF-02).
- HU08-T01 (#145): diseño del formulario de modificación de la cuenta con componentes nativos y contrato de `PATCH /auth/me` (nombre, apellidos y correo) y `PUT /auth/me/password` (contraseña actual, política de 12 a 256 caracteres compartida con el registro y HU13, y cierre de las demás sesiones), en `docs/ui/hu08-modificacion-cuenta.md` y `docs/backend/api-cuentas.md`. La API pasará a rechazar con `400` los campos de más en todas las rutas, también en el registro y el inicio de sesión. El DGR aclara que RNF-04 exige la complejidad de la contraseña por longitud (RF-03, RNF-04, RNF-05, RNF-10 y RNF-11).
- Planificación del Sprint 3 en `docs/sprints/P6 - Tercer Sprint.md`: historias HU04, HU06, HU08, HU11 y HU13, tareas pendientes de HU09 (T12 y T13) y #130 de HU12, con capacidad, esfuerzo, carga, revisores, dependencias y riesgos. El reparto agrupa las tareas dependientes en un mismo responsable y separa capas mediante contratos para reducir los bloqueos. Las tareas están en las issues #133 a #172 y #130.
- HU12-T03 (#78). Pruebas del modo Auto desde el controlador de conversación. Cubren la selección de pareja, el respaldo manual y el enmascarado antes de clasificar y enviar. Resultados de la suite controlada para el KPI 4 en `docs/sprints/HU12-T03-evidencia-enrutamiento.md` (RF-08, RNF-01 y RNF-12).

- HU12-T02 (#122). Nivel 1 del modo **Auto**: embeddings locales con MiniLM multilingüe sobre `onnxruntime-node` y KNN con las referencias del corpus v4, entre las reglas y el LLM local. El modelo se descarga la primera vez que se necesita, de la revisión fijada en el ADR-006, y se comprueba su SHA-256; mientras falta, el nivel se abstiene. En VS Code el pico de memoria es de 450 MB y el P95 de 8,8 ms por consulta. Con el ajuste experimental desactivado, **Auto** aparece desactivado con su motivo (RF-08, RNF-08 y RNF-12).
- ADR-012 (aceptado): activación experimental y opcional del enrutador multinivel, runtime nativo y descarga bajo demanda del modelo del nivel 1. Sustituye al ADR-006.
- HU12-T02 (#77). Modo **Auto** del chat con el enrutador de tres niveles: reglas (nivel 0), KNN sobre embeddings (nivel 1, sin runtime todavía) y LLM local con Ollama (nivel 2). Elige el modelo más barato de la gama que necesita cada categoría, indica en la conversación la pareja y el nivel, y el historial los registra. Como ningún nivel está validado, solo decide con el ajuste experimental `aura.routing.experimental`; sin él, usa el modelo elegido (RF-08, RNF-08, RNF-12 y RF-15).
- HU05-T04 (#65). La conversación muestra, entre la alerta de detecciones y la respuesta, un desplegable con el prompt original y el optimizado que se envió, o indica que se envió sin optimizar. Los dos salen del historial enmascarado, así que los secretos aparecen como marcadores. Diseño en `docs/ui/hu05-comparacion-prompts.md` (RF-10, RNF-01).
- HU12-T01 (#76): diseño del enrutador multinivel, tabla de costes y capacidades, y prototipo de clasificación medido. El ADR-006 elige MiniLM multilingüe para el diseño; la implementación del modo automático y la validación de sus umbrales corresponden a HU12-T02 (RF-08, RNF-08 y RNF-12).
- HU05-T05 (#66). El envío del chat optimiza el prompt enmascarado para la pareja elegida y manda al proveedor el resultado. Si el optimizador falla, envía el original enmascarado y avisa con O-01 junto a la respuesta. El historial guarda en `optimized_content` el prompt optimizado, también enmascarado, y en `optimized` si se optimizó; al reintentar se sustituyen. Una prueba de contrato cubre la interfaz de HU05-T02 (RF-10, RNF-01).
- HU05-T03 (#64): optimizador local de prompts (`optimizePrompt`) con las reglas de HU05-T01. Quita los espacios finales y las líneas vacías repetidas solo en la prosa, conserva el código, el Markdown estructurado y los marcadores, y solo acepta el resultado si el contador de la pareja confirma que tiene menos tokens. El contador usa `gpt-tokenizer`: exacto para OpenAI y estimación para el resto. ADR-011 pasa a aceptado (RF-10, RNF-01 y RNF-12).
- HU09-T11 (#87). Pruebas de los cinco proveedores con los módulos reales encadenados: alta, comprobación de conexión y envío de cada uno, y la clave fuera de resultados, errores, logs, `globalState`, cuerpos enviados e historial. Resultado para el KPI 4 en `docs/sprints/HU09-T11-evidencia-proveedores.md` (RF-06, RF-09, RNF-01 y RNF-02).
- HU09-T10 (#86). El selector del chat envía prompts enmascarados por HTTPS a OpenAI, Anthropic, Gemini, Groq y DeepSeek. Usa el modelo configurado y el protocolo del catálogo de HU09-T09 (#85). La clave del proveedor seleccionado se oculta en el historial y en el mensaje mostrado (RF-09, RNF-01 y RNF-03).
- HU09-T09 (#85). Groq y DeepSeek se incorporan al catálogo y la vista de gestión permite configurar y comprobar los cinco proveedores con las claves enmascaradas (RF-06, RNF-02 y RNF-10).
- HU09-T08 (#84): comprobación de conectividad para OpenAI, Anthropic, Gemini, Groq y DeepSeek con la autenticación de cada proveedor y errores sin claves. HU09-T09 (#85) incorpora Groq y DeepSeek a la vista (RF-06, RNF-01, RNF-02 y RNF-03).
- HU07-T03 (#70). Pruebas de integración en VS Code del flujo de elección manual con un proveedor simulado: la petición llega a la pareja elegida, un proveedor que deja de estar disponible se avisa sin enviar nada y lo enviado va enmascarado (RF-07, RNF-01, RNF-09).
- HU05-T02 (#63): diseño de la interfaz del optimizador de prompts (`optimizePrompt`), con sus resultados, el tratamiento de fallos (aviso O-01) y su posición en el envío, acordada con HU10-T04 y HU12-T02, en `docs/hu05-modulo-optimizacion.md` (RF-10, RNF-01 y RNF-12).
- HU10-T05 (#75). Pruebas del informe y la alerta de detecciones con el dataset sintético de HU03-T05: tipo y ubicación de cada detección y ausencia del valor original en el informe, la alerta, los logs y la petición. Resultado para el KPI 4 en `docs/sprints/HU10-T05-evidencia-informe.md` (RF-13, RNF-01).
- HU10-T04 (#74). La respuesta del chat llega acompañada de la alerta de detecciones cuando el prompt tenía secretos: resumen en singular o plural, tipo, línea y columna y marcador abreviado de cada uno, y fecha de recuperación, sin el valor original. Sin detecciones no aparece alerta. Las pruebas de la webview usan `happy-dom` (RF-13, RNF-01, RNF-11).
- HU05-T01 (#62): propuesta de estrategia de optimización local y medición de calidad y tokens, con ADR-011 propuesto (RF-10, RNF-01 y RNF-12).
- HU07-T02 (#69). Selector de modo, proveedor y modelo en el compositor de la conversación: lista los proveedores configurados con clave y dirección de chat, muestra en gris y con su motivo los que tienen la clave inválida, comprueba la pareja antes de cada envío y reintento sin perder el texto y recuerda la pareja de cada chat en `globalState`. El modo automático aparece desactivado hasta HU12, con su enganche preparado (RF-07, RNF-09, RNF-10).
- HU01-T03 (#61). Verificación de la sesión: `GET /auth/me` y el pre-handler `requireSession` rechazan tokens caducados, cerrados o inventados. En la extensión, comandos para crear cuenta, iniciar y cerrar sesión, con el token cifrado en `SecretStorage`, que se borra al cerrar sesión o al caducar (RF-02, RNF-02, RNF-05).
- P10 (#97): informe comparativo, modelos de seguridad y experimentos reproducibles sobre HU10-T02 (#72) en docs/practicas/p10.
- HU01-T02 (#60). API del backend de cuentas con registro, inicio y cierre de sesión: contraseñas con argon2id, tokens de 60 minutos de los que solo se guarda el SHA-256, el mismo error para correo inexistente y contraseña incorrecta, servidor solo por HTTPS y logs sin contraseñas, tokens ni detalles de PostgreSQL. Contrato en `docs/backend/api-cuentas.md` (RF-01, RF-02, RNF-02, RNF-03).
- ADR-010: el backend de cuentas es un paquete npm propio en `backend/`, verificado también por la CI.
- HU10-T02 (#72). Generación del informe a partir de las detecciones reales de HU03, con los metadatos de cada marcador y la fecha de recuperación (RF-13, RNF-01 y RNF-13).
- HU10-T03 (#73): diseño de la alerta de detecciones entre cada mensaje y su respuesta en la conversación, con el resumen, el tipo, la línea y columna y el marcador abreviado de cada secreto ocultado y la fecha de recuperación, sin el valor original (RF-13, RNF-11).
- HU07-T01 (#68): diseño del selector de modo, proveedor y modelo en el compositor de la conversación, con los estados sin proveedores y con proveedor no disponible, el formato de los mensajes entre la webview y la extensión y el enganche del modo automático.
- HU01-T01 (#59). Base de datos de usuarios del backend de cuentas: migración SQL de usuarios y sesiones, PostgreSQL local con Docker Compose y modelo ER en `docs/backend/modelo-er.md`. La base de datos solo admite hashes argon2id como contraseña y el correo es único sin distinguir mayúsculas. Las pruebas del esquema usan `pg-mem` (RF-01, RNF-02).
- HU10-T01 (#71): estructura del informe de detecciones que acompaña a la respuesta, con tipo, ubicación aproximada, marcador y fecha de recuperación, sin el valor del secreto ni fragmentos de él, en `docs/informe-de-detecciones.md` (RF-13, RNF-01 y RNF-13).
- Planificación del Sprint 2 en `docs/sprints/P5 - Segundo Sprint.md`: historias HU01, HU05, HU07, HU10 y HU12 y tareas pendientes de HU09 (cinco proveedores), con capacidad, esfuerzo, carga, revisores, dependencias y riesgos. Las tareas están en las issues #54 a #87.
- TG04 (#22): cierre del Sprint 1 e informe de estado externo, con lo entregado y pendiente, las desviaciones, los tiempos, los resultados de calidad y seguridad y los KPI 1 y 3.
- TG05 (#23): ConOps del Sprint 1 con trazabilidad a HU02, HU03 y HU09, condiciones verificables y dudas pendientes.
- HU02-T03 (#6). Comando «AURA: Abrir chat» para seleccionar un modelo de OpenAI configurado, enviar prompts enmascarados y mostrar respuestas o errores con reintento. Las pruebas usan un proveedor simulado; la vista de historial anterior todavía no está disponible (RF-07, RF-09, RF-11, RF-12 y RNF-01).
- ADR-009: webview para la conversación, con recursos restringidos y credenciales fuera de la vista.
- HU09-T07 (#18). Vista de gestión de proveedores de IA en la barra de actividad (contenedor AURA): lista con la clave enmascarada y el estado, estados vacío, carga y error, alta en tres pasos y edición con botón Atrás, eliminación con confirmación y prueba de conexión de un proveedor guardado. Solo ofrece OpenAI mientras la comprobación de conectividad no admita otros proveedores (RF-06, RNF-01, RNF-02, RNF-09, RNF-10 y RNF-11).
- Adaptador entre la comprobación de conectividad (HU09-T05) y el servicio de proveedores (HU09-T03), con prueba de contrato.
- Servicio de proveedores: operación `testConnection` para volver a comprobar la clave guardada y actualizar su estado y la fecha de la comprobación.
- Pruebas de integración en VS Code real con `@vscode/test-electron` (`npm run test:integration`).
- HU09-T03 (#14). Catálogo y CRUD de proveedores con validación de campos, configuración no sensible en `globalState` y lectura de claves enmascaradas mediante el contrato del almacén (RF-06, RNF-02).

- HU09-T05 (#16): comprobación de conectividad de proveedores compatibles con Bearer, con claves guardadas o temporales y resultados seguros; comando provisional de VS Code para OpenAI (RF-06, RNF-01 y RNF-03).
- P9 (#41): plan de preparación Open Source con estrategia, revisión técnica, colaboración, gobernanza y lanzamiento en `docs/open-source/`.

- HU03-T03 (#9). Mapeo de secretos cifrado por chat y aislado por petición. Al consultar el historial local se recupera el texto original durante 30 días desde la última actividad del chat (RF-12, RNF-01 y RNF-13).
- ADR-007: modelo de almacenamiento de proveedores y contrato del almacén de API Keys (HU09-T01).
- HU09-T04 (#15). Almacén de API Keys de proveedores sobre `SecretStorage` (`CredentialStore`), con validación de entradas, escrituras en serie, errores sin la clave y enmascarado con los 4 últimos caracteres (RF-06, RNF-01, RNF-02).
- HU03-T02 (#8). Detección local de credenciales en prompts y sustitución por marcadores, con conservación del texto fuera de las coincidencias (RF-11).

- HU02-T01 (#4). Envío de prompts enmascarados al proveedor mediante HTTPS y devolución de la respuesta al chat. Los errores de red y autenticación conservan mensajes fijos sin credenciales (RF-09, RNF-01 y RNF-03).

- Referencias visuales de inicio, chat y seguridad, con criterios de identidad y adaptación a los temas de VS Code.

- Documento General de Requisitos con los requisitos funcionales (RF-01 a RF-15) y no funcionales (RNF-01 a RNF-12).
- Catálogo de patrones de detección de secretos (RF-11) con ejemplos sintéticos de coincidencia y de descarte, y documentación de sus límites conocidos. Cubre claves de proveedores de IA (Anthropic, OpenAI y compatibles, OpenRouter, Google, Groq, xAI) y de herramientas de desarrollo (GitHub, GitLab, Docker Hub, Hugging Face, npm, PyPI, Stripe, Slack, AWS).
- Proyecto TypeScript con Vitest y los comandos `npm run typecheck`, `npm test` y `npm run check`.
- Documentación del proyecto: README, arquitectura, guía de contribución, instrucciones para agentes, plantilla de ADR y plantillas de issues y pull requests.
- Proyecto de la extensión en TypeScript (ADR-001) y módulo de persistencia local de chats sobre SQLite en WASM (ADR-003, RNF-07).
- Diseño de la UI de gestión de proveedores de IA (HU09-T02): lista, alta, edición, eliminación y prueba de conexión, con sus estados, mensajes, reglas de enmascarado y entornos verificados.
- ADR-008 (propuesto): componentes nativos de VS Code para las vistas de gestión de la extensión.

### Changed

- Pruebas de los cinco proveedores (HU09-T11): informan de todos los sitios donde se escapa una clave, vigilan también la clave rechazada y comprueban el destino de las peticiones que fallan por red. La evidencia aclara los entornos no verificados y enlaza la regla 4 del KPI 4.
- «AURA: Abrir chat» abre la conversación directamente, sin la lista previa de modelos: la pareja se elige en el compositor (HU07-T02).
- ADR-002 pasa a `Aceptado`: el backend de cuentas se despliega en local con Docker Compose.
- Instrucciones para agentes: proceso de desarrollo (TDD obligatorio, integración por `develop`, Definition of Done, trazabilidad con ClickUp y reglas de diseño) y reglas sobre el tratamiento local de secretos y el mapeo en memoria.
- Guía de contribución: las ramas de trabajo salen de `develop` y se integran en ella; `develop` contiene solo cambios que funcionan y `main` solo versiones finales, que llegan desde `develop` siguiendo el proceso de publicación de versiones.
- Los cambios menores (erratas, comentarios o ajustes mínimos de formato o documentación) se suben por push directo a `develop`, sin rama ni pull request, tras un `pull` previo y sin conflictos de fusión.
- Las pull requests las aprueba el revisor asignado a cada tarea, no solo Carlos o Ignacio.
- Plantilla de pull request: secciones de trazabilidad con ClickUp y de evidencia TDD.
- RNF-02: las API Keys se guardan cifradas en reposo en el almacén seguro del sistema operativo, no en la base de datos (ADR-004, ADR-007).
- ADR-001 (TypeScript sobre Node.js) y ADR-005 (detección local por patrones) pasan a `Aceptado`.
- ADR-008 (componentes nativos de VS Code para las vistas de gestión) pasa a `Aceptado`.

### Fixed

- #120. El optimizador analiza las líneas sin su terminador: un prompt con CRLF y una valla Markdown sin cerrar se envía íntegro con motivo `unsafe`, y la prosa con CRLF se optimiza como con LF, conservando los terminadores originales (RF-10, RNF-12, ADR-011).
- #112 (RNF-01). El chat oculta las claves de todos los proveedores configurados antes de enviar o guardar el prompt, aunque se elija otro proveedor. Si falla la lectura del almacén, el chat conserva el borrador o la petición pendiente.
- Las pruebas con proveedor simulado fallaban en Node.js 26 (#94): `undici` pasa de la versión 6 a la 7, cuyo `MockAgent` también lo usa el `fetch` de Node 26. La CI prueba además con Node 26.
- Las pruebas de integración (`npm run test:integration`) fallaban en Windows si la ruta del repositorio tenía espacios: `@vscode/test-electron` pasa a la versión 3, que lanza VS Code sin la consola de Windows. Ahora necesitan Node.js 22 o superior.
- La extensión no se activaba en VS Code: al resolver conflictos con `develop` (commit `e82fb10`), el módulo `vscode` pasó a cargarse con un `import()` dinámico, que no funciona dentro del editor. Ahora se carga con `require` (HU09-T07).

- HU03-T03 (#9, PR #37): los nuevos prompts también se enmascaran con los secretos conocidos del chat, asignando marcadores de la nueva petición aunque el valor repetido vaya pegado a otras letras. Se comprueba su ausencia en SQLite y en el cuerpo HTTP y la restauración aislada tras reabrir el historial (RF-11, RF-12 y RNF-01).

- HU03-T03 (#9, PR #37): las respuestas se enmascaran con los secretos conocidos de todo el chat sin ampliar la restauración entre peticiones. Las respuestas pendientes se rechazan si su mapeo se borró o caducó, también durante la lectura del almacén seguro (RF-12, RNF-01 y RNF-13).

### Removed

- `CODEOWNERS`, que obligaba a pedir revisión siempre a Carlos e Ignacio.

[Unreleased]: https://github.com/candeladavila/AURA/commits/develop
