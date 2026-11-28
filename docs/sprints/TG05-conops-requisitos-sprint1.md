# TG05 — ConOps y requisitos verificables del Sprint 1

## Alcance y fuentes

Esta versión describe el uso previsto y las comprobaciones de las tres historias incluidas en la [planificación del Sprint 1](P4%20-%20Primer%20Sprint.md): [HU02](https://github.com/candeladavila/AURA/issues/1), [HU03](https://github.com/candeladavila/AURA/issues/2) y [HU09](https://github.com/candeladavila/AURA/issues/3). El [DGR](../Documento%20General%20de%20Requisitos.md) es la fuente de los identificadores y del alcance; las filas siguientes concretan cómo comprobarlos, sin añadir ni modificar requisitos. Una condición es un criterio de verificación, no una afirmación de que ya se cumpla. Usar únicamente datos y secretos ficticios en las comprobaciones.

## Contexto operativo

El desarrollador configura un proveedor desde la extensión de VS Code y comprueba su conexión. Al iniciar una conversación, elige un proveedor y un modelo configurados, escribe un prompt y recibe la respuesta o un error con opción de reintento. Antes de enviar el prompt, AURA detecta y enmascara localmente los secretos; conserva el mapeo protegido por petición para reconstruir el texto al mostrarlo. La conversación persiste en el equipo con sus contenidos enmascarados. El proveedor externo recibe el prompt enmascarado por un canal seguro.

## HU02 — Enviar prompt

Origen: [historia HU02](https://github.com/candeladavila/AURA/issues/1), [tarea de pruebas HU02-T03](https://github.com/candeladavila/AURA/issues/6).

| Identificador | Condición comprobable |
| --- | --- |
| RF-09 | Con un proveedor simulado configurado, enviar un prompt y comprobar que el proveedor lo recibe y que su respuesta aparece en la conversación. |
| RF-09 | Simular un fallo del proveedor: se muestra un error, no se muestra como respuesta de éxito el contenido del fallo y el usuario puede reintentar. |
| RF-09, RNF-07 | Guardar una conversación, cerrar y reabrir la extensión y comprobar que el historial recupera el orden y el contenido previsto. |
| RNF-03 | Comprobar que el envío usa HTTPS y que una dirección no segura se rechaza antes de transmitir el prompt o la credencial. |
| RNF-09 | Registrar el resultado de las pruebas en los entornos de VS Code soportados e indicar las pruebas no disponibles en iOS, Android y web, según pide la historia. |

**Dudas pendientes:** ¿cómo accederá el usuario a las conversaciones anteriores desde la vista? ¿Qué entornos de escritorio se han verificado efectivamente y quién registrará las pruebas no disponibles? Estas preguntas no sustituyen los criterios de la historia.

## HU03 — Enmascarar información sensible

Origen: [historia HU03](https://github.com/candeladavila/AURA/issues/2); decisiones de mapeo y retención en [ADR-005](../adr/005-deteccion-y-enmascarado-de-secretos.md).

| Identificador | Condición comprobable |
| --- | --- |
| RF-11 | Enviar texto con un secreto ficticio detectable a un proveedor simulado: recibe un marcador y no el valor original. |
| RF-11 | Procesar texto sin coincidencias y comprobar que permanece idéntico. |
| RF-12 | Con dos peticiones y mapeos distintos, comprobar que solo se restauran los marcadores de la petición correspondiente y que los desconocidos permanecen intactos. |
| RNF-01 | Inspeccionar el historial persistido y las salidas de diagnóstico de la prueba: no contienen el valor original del secreto ficticio. |
| RNF-13 | Con un reloj controlado, comprobar el borrado del mapeo tras 30 días de inactividad y al borrar el chat; comprobar también el aviso, la fecha de recuperación y la opción de borrado inmediato previstos en el DGR. |

**Dudas pendientes:** ¿qué cobertura y tasa de detección se consideran suficientes para los formatos no incluidos en el catálogo? ¿En qué tarea se integrarán los avisos y la opción de borrado inmediato exigidos por RNF-13? El borrado al eliminar la cuenta depende del flujo de cuenta, fuera de estas historias del sprint.

## HU09 — Configurar proveedores de IA

Origen: [historia HU09](https://github.com/candeladavila/AURA/issues/3); diseño de seguridad en [ADR-007](../adr/007-almacenamiento-de-proveedores.md) y vista en [ADR-008](../adr/008-componentes-nativos-para-vistas.md).

| Identificador | Condición comprobable |
| --- | --- |
| RF-06 | Crear una configuración válida, listarla, editarla y eliminarla desde la extensión; comprobar el resultado tras cada operación. |
| RF-06 | Con un proveedor simulado, comprobar que una conexión válida se informa como éxito y que el rechazo de credenciales y el fallo de red se presentan como errores diferenciados. |
| RNF-02 | Guardar una API Key ficticia y comprobar que la vista la muestra enmascarada y que no figura en texto plano en la configuración ordinaria; verificar el uso del almacén seguro del sistema. |
| RNF-09, RNF-10 | Abrir la gestión de proveedores dentro de VS Code y ejercitar sus acciones; registrar los entornos probados y las pruebas no disponibles en iOS, Android y web. |
| RNF-11 | Comprobar que la interfaz comunica al usuario el resultado de las operaciones y de la conexión mediante mensajes de éxito o error. |

**Dudas pendientes:** ¿cuándo se ampliará la comprobación de conexión a los proveedores adicionales del catálogo? ¿Quién verificará el almacenamiento seguro en los sistemas operativos soportados y registrará los resultados? El [diseño de proveedores](../ui/hu09-gestion-proveedores.md) recoge los límites y entornos de la implementación.

## Uso y seguimiento

Las condiciones se verifican mediante pruebas automatizadas o comprobaciones registradas en la tarea correspondiente. El resultado, el entorno y la evidencia deben quedar asociados a la historia o tarea; una celda de esta matriz no implica por sí sola que la funcionalidad esté terminada. Las dudas se mantienen junto a su historia hasta que el equipo registre una decisión.
