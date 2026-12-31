# Práctica P6

*Transformación en proyecto ágil*

Proyecto: A.U.R.A

Grupo 23

Fecha: 28/10/2026

Este documento define cómo organizaremos y desarrollaremos A.U.R.A. mediante Scrum y las prácticas XP seleccionadas, y cómo evaluaremos el proceso tras uno o dos Sprints.

## **1 Proceso Scrum**

### **1.1 Contexto y configuración de los Sprints**

Duración del Sprint: 2 semanas. Cada persona tiene unas 10 h de capacidad por Sprint. En una semana no daría tiempo a completar una historia con TDD, revisión e integración; en dos sí se cierran historias completas.

Disponibilidad y capacidad por persona: cada integrante comunica sus horas disponibles 24 h antes del Planning, descontando clases y exámenes, y se planifica como máximo el 90 % (acuerdo de trabajo).

Primer Sprint: del 09/11 al 22/11.

Product Goal (Objetivo del Producto): Desarrollar una extensión para VS Code que actúe como intermediario inteligente y seguro frente a proveedores de IA, garantizando la privacidad del código mediante el enmascaramiento local de secretos y optimizando el consumo de recursos.

Sprint Goal (Objetivo del Primer Sprint): Lograr un flujo extremo a extremo verificable donde el desarrollador pueda configurar sus proveedores de IA con credenciales cifradas (HU09), detectar y ocultar automáticamente secretos en su código (HU03) y enviar prompts persistiendo la conversación localmente de forma segura (HU02).

Las responsabilidades están definidas en la siguiente tabla. En caso de una responsabilidad no recogida se actualizará esta tabla.

### **1.2 Roles y responsabilidades**

| Responsabilidad | Persona y funciones | Continuidad y límites |
| :---- | :---- | :---- |
| Product Owner | M1. Ordena el Product Backlog y aclara valor y prioridades. | En caso de ausencia del Product Owner, se deciden directamente en conjunto de forma democrática. |
| Scrum Master | M2. Facilita el Sprint Planning, el Scrum Meeting y la Review, y ayuda a eliminar bloqueos. | En caso de ausencia del Scrum Master, se deciden directamente en conjunto de forma democrática. |
| Developers | Todos los integrantes. Desarrollan las tareas asignadas y registran su progreso y cumplimiento de criterios de aceptación. | Se contribuirá al proyecto mediante pull request, de forma que el conocimiento será compartido y, la validación del código será realizada por alguien distinto a quien lo produce. |
| Partes interesadas | Al no haber clientes ni usuarios a los que preguntar, los intereses de las partes interesadas serán simulados entre todos los integrantes, y el Product Owner se encarga de registrarlas y gestionarlas. | En caso de ausencia del Product Owner, las dudas se consultarán y registrarán en conjunto. |

M1 y M2 también son Developers, así que su capacidad de desarrollo se reduce para cubrir sus funciones. Cuando el PO sea autor de una historia, sus criterios de aceptación los valida otro integrante.

La resolución de dudas sobre los requisitos se hace en un foro común, de esa manera nos validamos los unos a otros sin generar dependencias de una sola persona.

### **1.3 Eventos y reuniones**

| Evento | Cuándo y quién | Finalidad y resultado |
| :---- | :---- | :---- |
| Sprint Planning | El primer día de cada Sprint, todo el equipo, máx. 2 h. | Acordar Sprint Goal, seleccionar trabajo según capacidad y descomponerlo en tareas. |
| Scrum Meeting diario | De lunes a viernes, de 10:00 a 10:15, en Discord. Participan todos los Developers (incluidos PO y SM) y el Scrum Master lo facilita. | Cada Developer cuenta qué hizo para el Sprint Goal, qué hará hoy y qué le bloquea. El resultado es el plan del día actualizado en ClickUp y cada bloqueo con una persona que ayuda. |
| Sprint Review | Al final del Sprint, entre todos los participantes. Dura máx. 2h. | Demostrar en VS Code las historias terminadas, revisar las métricas y actualizar el Product Backlog con el feedback.  |
| Retrospectiva | Al final de cada Sprint, justo después de la Sprint Review (últimos 30 min), todo el equipo. | Revisar los indicadores del apartado 6 y acordar como máximo dos mejoras del proceso, cada una con su responsable. |
| Refinamiento u otras reuniones | No se realizará | Las historias se preparan al inicio del Sprint Planning.  |

Para que el Scrum Meeting no se convierta en una reunión de informes, los Developers hablan entre ellos y no al Scrum Master o al PO, se habla de avances hacia el Sprint Goal y no de horas trabajadas, y se repasa el tablero de ClickUp en pantalla compartida. Cualquier tema que necesite más de 2 minutos se resuelve justo después, solo entre los implicados.

### **1.4 Artefactos y compromisos**

| Elemento | Cómo se mantiene y verifica |
| :---- | :---- |
| Product Backlog y Product Goal | En ClickUp. El PO ordena por riesgo, valor y esfuerzo. Cada elemento recoge ID, HU, descripción, criterios de aceptación y subtareas. Revisión: al final de cada sprint. |
| Sprint Backlog y Sprint Goal | Los Developers seleccionan trabajo en Planning según capacidad y objetivo. Tablero: El de ClickUp. Actualización: por cada subtarea. |
| Incremento y Definition of Done | Cada historia integrada en develop que cumple la Definition of Done del apartado 1.5 constituye parte del incremento. Se verifica en la Sprint Review mediante una demostración de la extensión en VS Code y las evidencias de pruebas y revisión registradas en ClickUp. |

### **1.5 Definition of Done y principios Scrum**

Un elemento está terminado si cumple sus criterios de aceptación, sus pruebas unitarias y de integración pasan, ha recibido revisión de código, está integrado, no introduce defectos conocidos que impidan su uso, tiene actualizada la documentación necesaria y no expone ningún dato sensible fuera del mapeo protegido (base de datos, logs o prompts enviados a proveedores externos).

## **2 Matriz de prácticas XP**

Decisión: Sí \= adoptar; No \= no adoptar.

| Práctica | Decisión | Justificación concreta | Aplicación y frecuencia | Beneficio esperado | Evidencia de evaluación |
| :---- | :---- | :---- | :---- | :---- | :---- |
| 1 Planificación incremental | No | Ya usamos la planificación de Sprints  | Alternativa: Planificación mediante Sprint Planning cada dos semanas, revisando el Sprint Backlog según capacidad y prioridades. | Adaptación de la planificación a la capacidad del equipo en cada Sprint. | En la Retrospectiva del Sprint 2 se revisará el cumplimiento del Sprint Goal, con evidencias de ClickUp. |
| 2 Pequeñas versiones | No | No hay necesidad de entregas frecuentes | Alternativa: Un incremento funcional validado al final de cada Sprint (dos semanas) en develop. | Entregas funcionales regulares sin aumentar la carga de publicación. | Revisar fallos de integración por Sprint; si superan el 10 %, valorar versiones internas semanales. |
| 3 Diseño simple | Sí | El diseño simple es imprescindible para la escalabilidad y mantenimiento del proyecto | El diseño es parte del desarrollo por lo que se aplica con cada decisión tomada | Mayor mantenibilidad del software | Observaciones de complejidad innecesaria o código no usado en las revisiones de PR. |
| 4 TDD  | Sí | Garantiza el correcto funcionamiento del código constantemente | Prueba antes del código; comprobar fallo; mínimo código; refactorizar. Es tarea de todos los desarrolladores. No se cambia código que no esté probado. | Mayor legibilidad del código (leer los tests te permite saber cómo funciona el código y cómo está diseñado) | Registro Red–Green–Refactor asociado a las tareas que muestren la prueba fallida inicial, su paso tras implementar la funcionalidad y las pruebas satisfactorias después. |
| 5 Refactorización | Sí | Mejora la legibilidad y mantenimiento del código | En el paso Refactor de cada ciclo TDD y cuando el revisor lo pida en la PR, siempre con todas las pruebas en verde. | De nuevo mayor legibilidad y mantenibilidad | Pull requests con registro del código mejorado —por ejemplo, eliminación de duplicación o simplificación de métodos— y pruebas satisfactorias antes y después de la refactorización. |
| 6 Pair Programming | No | No compensa por disponibilidad de horarios. | Alternativa: Trabajo individual con revisión cruzada obligatoria por PR y apoyo puntual en pareja tras 24 h de bloqueo. | Flexibilidad horaria y resolución colaborativa de problemas críticos. | Medir el tiempo de bloqueo en ClickUp; si supera las 48 h en tareas críticas, valorar pair programming fijo. |

## **2 Matriz de prácticas XP continuación**

Decisión: Sí \= adoptar; No \= no adoptar.

| Práctica | Decisión | Justificación concreta | Aplicación y frecuencia | Beneficio esperado | Evidencia de evaluación |
| :---- | :---- | :---- | :---- | :---- | :---- |
| 7 Integración continua | Sí | Aunque se aplica TDD en local, integrar cambios de 8 desarrolladores manualmente genera riesgo de regresiones entre módulos, automatizar la ejecución en el repositorio evita fallos al unificar ramas | Cada tarea se desarrolla en una rama propia que sale de develop y se integra mediante PR al terminarla. GitHub Actions ejecuta las pruebas en cada PR a develop y a main, y no se integra si alguna falla. Además, otro integrante revisa la PR. | Detección temprana de conflictos y disponibilidad de una versión del código siempre funcional y desplegable.  | Mediante los logs de las pull requests abiertas y cerradas. |
| 8 Cliente miembro del equipo | No | No hay cliente directo con el que comunicarse. | Alternativa: El PO (M1) representa los intereses de usuarios y el equipo simula escenarios reales de desarrollo en VS Code. | Validación del producto desde la perspectiva del desarrollador sin requerir un cliente integrado. | Revisar la decisión en cada Sprint Review con feedback del profesorado registrado en ClickUp. |
| 9 Test de cliente | Sí | Se busca validar todas las historias de usuario y crear un producto de calidad. | Al terminar cada historia, el PO comprueba en la extensión cada criterio de aceptación como lo haría un usuario. | Un producto que se acerque más a lo que busca el cliente. | Resultado de cada criterio registrado en la HU de ClickUp.  |
| 10 Estándares de codificación | Sí | Establecer unos estándares aumenta la calidad del código. | Las convenciones estarán en un archivo .md del repositorio. Se deben seguir en todo momento. | Clean code | Uso de herramientas como SonarQube. Revisión con agentes. |
| 11 Propiedad colectiva del código | Sí | Dependencias de autoría. Si el autor está ausente, el equipo puede quedar bloqueado | Código accesible, mantenible, formato común. Revisión cruzada por otros miembros para difundir el conocimiento | Evitar bugs sutiles, cuellos de botella (bus factor) y mejorar la calidad del código. | Revisiones de código. |
| 12 Paso sostenible | Sí | Necesitamos adaptar el trabajo a la capacidad de cada integrante. | Las tareas de cada Sprint se asignan al principio en función de la capacidad del integrante. | Evitar sobrecarga. | Comparar carga acordada frente a la carga final. |

**Relación con Scrum:** las prácticas XP no añaden reuniones.

* La planificación se hace en el Sprint Planning.
* TDD, refactorización, integración continua y estándares forman parte del flujo de cada tarea (apartado 3\) y de la Definition of Done.
* El test de cliente se hace al cerrar cada historia y se muestra en la Sprint Review.
* El paso sostenible se controla con el tope del 90 % del acuerdo de trabajo.

## **3 Flujo de desarrollo y calidad**

| Etapa | Trabajo y condición para avanzar |
| :---- | :---- |
| 1 Historia preparada | El Product Owner aclara la necesidad y establece la prioridad según valor, riesgo y esfuerzo. Los Developers revisan los criterios de aceptación, dependencias y estimaciones. Las dudas se plantean en el foro común del equipo y se resuelven con el PO antes de comenzar. |
| 2 Tareas del Sprint | Descomponer cada historia en subtareas pequeñas de desarrollo y pruebas en ClickUp. Mantener trazabilidad entre requisitos, historias, criterios, tareas y pruebas mediante identificadores y enlaces. Asignar a cada tarea un responsable y un revisor diferente. |
| 3 Red | Escribir primero una prueba automatizada que represente el comportamiento esperado, ejecutarla y comprobar que falla porque la funcionalidad todavía no está implementada. Registrar el resultado del fallo en la tarea de ClickUp como evidencia del ciclo TDD. |
| 4 Green | Implementar el código mínimo necesario para superar la prueba. Ejecutar las pruebas unitarias y de integración relacionadas con el cambio, verificando que no se introducen errores. Si alguna prueba falla, corregir el código antes de continuar. |
| 5 Refactor | Mejorar la estructura, legibilidad y mantenibilidad del código sin modificar su comportamiento. Ejecutar nuevamente las pruebas para comprobar que siguen pasando. Repetir el ciclo Red-Green-Refactor para cada nueva funcionalidad. |
| 6 Revisión e integración | Abrir una pull request que será revisada por otro integrante del equipo. Integrar únicamente cuando se superen las pruebas unitarias y de integración, se resuelvan las observaciones del revisor y se respeten los estándares de codificación acordados. |
| 7 Incremento terminado | El PO valida los criterios de aceptación desde la perspectiva del usuario en el entorno de pruebas. Se comprueba la Definition of Done completa (apartado 1.5). Registrar la validación en ClickUp junto con el responsable y las evidencias. Si algún criterio falla, volver a la etapa correspondiente. |

### **3.1 Herramientas y evidencias**

**Pruebas unitarias:** Se realizarán pruebas automatizadas para verificar el comportamiento de las funcionalidades de A.U.R.A., especialmente los procesos de anonimización, optimización de consultas y selección de modelos. Se ejecutarán durante cada ciclo TDD y antes de solicitar la integración del código.

**Pruebas de integración:** Se comprobará la comunicación entre los distintos componentes del sistema, especialmente el procesamiento de las consultas y su envío a los proveedores de IA, verificando que se mantiene la confidencialidad de la información.

**Automatización:** Se utilizará GitHub Actions para ejecutar automáticamente las pruebas al abrir o actualizar una pull request a develop o main, impidiendo la integración de cambios que no superen las comprobaciones establecidas.

**Verificación de TDD:** Cada tarea de ClickUp incluirá evidencias de la prueba fallida inicial (Red), su ejecución satisfactoria tras implementar la funcionalidad (Green) y la comprobación posterior a la refactorización (Refactor). Estas evidencias podrán registrarse mediante resultados de ejecución y enlaces a commits o pull requests.

### **3.2 Ejemplo de trazabilidad en A.U.R.A.**

Historia HU03: Como desarrollador de software, quiero que el sistema detecte y oculte automáticamente las credenciales o datos sensibles que haya en mi código antes de enviarlo a la IA, para evitar la filtración accidental de datos sensibles. → Requisitos relacionados (RNF-01, RF-11 y RF-12) → Criterio de aceptación: Dado un fragmento de código que contiene credenciales, cuando A.U.R.A. procesa la consulta para enviarla a un proveedor externo, entonces debe detectar y sustituir localmente los datos sensibles por marcadores que no permitan inferir sus valores originales. → Tarea: HU03-T02 – Implementar módulo de detección de credenciales. → Prueba: test\_enmascaramiento\_credenciales, asociada a HU03-T04 – Crear pruebas del enmascarado. Verifica que las credenciales originales no aparecen en la consulta enviada. → Cambio: PR \#12 (referencia ilustrativa; rama feature/HU03-T02-deteccion-credenciales), asignada a M4 y revisión prevista por M5. → Validación: Comprobar que la prueba falla antes de implementar la funcionalidad y pasa después, que el código supera la revisión y que se cumplen los criterios de aceptación. Registrar el resultado y el enlace a la PR en ClickUp.

## **4 Acuerdo de trabajo del equipo**

Acuerdos vigentes desde 28/10/26, aceptados por todos los integrantes del equipo.

| Ámbito | Acuerdo operativo |
| :---- | :---- |
| Comunicación | Canal habitual: Discord. Decisiones en comentarios de la tarea en ClickUp. Respuesta en 24 h  dentro de L-V de 10:00 a 22:00. Urgencias por mensaje directo al Scrum Master si hay alguien bloqueado o el Sprint Goal está en riesgo. |
| Ayuda y bloqueos | Tras 1 día sin avanzar, avisar en Discord con el problema y lo que se ha intentado. El Scrum Master coordina ayuda en 24 h. Escalado: si persiste 48 h, se trata en el siguiente Scrum Meeting y se reasigna o se divide la tarea. |
| Asignación y revisión | Tareas acordadas en el Planning por voluntariado y según capacidad (máximo 90 % de la capacidad de cada persona). Límite de trabajo simultáneo: 2 tareas por persona. Revisor distinto del autor y rotando. Plazo de revisión: 48 h. |
| Desacuerdos técnicos | Comparar opciones por cumplimiento de criterios de aceptación, simplicidad, esfuerzo y riesgo. Debate durante 24 h como máximo. Si no hay acuerdo: votación entre los Developers afectados. Registrar decisión y motivo en el Registro de decisiones de ClickUp. |
| Cambios de requisitos | El PO registra y ordena nuevas peticiones. Durante el Sprint, PO y Developers negocian el alcance sin poner en riesgo el Sprint Goal; registrar impacto y decisión en un comentario de la HU en ClickUp. |
| Disponibilidad y carga | Cada persona comunica sus horas y ausencias 24 h antes del Planning. Si se supera la capacidad, el PO saca del Sprint el trabajo de menor prioridad y se redistribuye. Evitar sobrecarga mediante el tope del 90 % y el límite de 2 tareas en curso. |
| Objetivo del Sprint en riesgo | Avisar al detectar una tarea clave bloqueada más de 24 h o más del 50 % del trabajo sin empezar a mitad de Sprint. Developers y PO revisan impacto, opciones y alcance en 24 h. Actualizar el Sprint Backlog y comunicarlo a todo el equipo. Si el objetivo queda obsoleto, el PO valora cancelar el Sprint. |

## **5 Simulación de un problema**

**Escenario elegido:** una prueba automatizada falla después de integrar los cambios de otro miembro.

**Situación en nuestro proyecto:** M2 integra en **develop** la base de datos de chats (HU02-T02). Poco antes, M5 había integrado las pruebas del enmascarado (HU03-T04). Una de ellas comprueba que el valor original de un dato sensible solo existe en el mapeo protegido (HU03-T03). Cada PR pasó la integración continua por separado, pero la siguiente PR a develop, la de M3 (HU02-T03, pruebas de envío y recepción), falla en esa prueba porque su flujo de envío pasa por la persistencia: el módulo de persistencia guarda el prompt antes de anonimizarlo, así que la base de datos contiene las API Keys del usuario. Mientras no se corrija, HU02 y HU03 no pueden cumplir la DoD y el Sprint Goal queda en riesgo.

**Respuesta inmediata:** M3 avisa en Discord. M2, M5 e M1 (PO) lo revisan después del Scrum Meeting. Se descarta modificar la prueba, porque representa un requisito de seguridad, y se revierte en develop el cambio de M2 para desbloquear al resto. Después, el PO decide que los chats se guarden siempre enmascarados y añade ese criterio de aceptación a HU02.

M2 corrige siguiendo TDD:

* **Red:** una prueba que guarda un chat con una API Key y comprueba que no aparece en la base de datos.
* **Green:** persistir el texto ya enmascarado.
* **Refactor:** un único punto del flujo, después de la anonimización, desde el que se guarda.

M2 abre una nueva PR a develop, que revisa M5.

**Artefactos actualizados:**

* En ClickUp, HU02-T02 vuelve a “En curso” y se crea la tarea HU02-T04 “Persistir solo el prompt enmascarado”, con su estimación.
* HU02 recibe el nuevo criterio de aceptación.
* Se añade una nueva prueba unitaria de persistencia.

**Prácticas aplicadas:** TDD, integración continua, revisión por PR y propiedad colectiva del código.

**Comprobación de la solución:** la PR pasa todas las pruebas, incluida la de M5 sin modificar. M1 comprueba desde la extensión que el chat guardado solo muestra valores enmascarados y, con la DoD cumplida, las historias pasan a “Completado”.

**Mejora preventiva:** la causa es que cada PR se probó contra una versión antigua de develop y que nadie definió qué datos recibe cada módulo. En la Sprint Review se acuerdan tres cambios:

* Toda rama debe actualizarse con develop y volver a pasar la integración continua antes de integrarse.
* En el Sprint Planning se define qué datos intercambian los módulos de historias distintas.
* El revisor de cada PR comprueba de forma explícita el criterio de seguridad de la DoD en los módulos que guardan o registran datos.

**Evaluación posterior:** tras uno o dos Sprints se revisará el indicador “Calidad de las integraciones” del plan de evaluación (objetivo: ≤ 10 % de integraciones que rompen develop).

## **6 Plan de evaluación del proceso**

Evaluaremos el proceso tras dos Sprints, en la Sprint Review y la retrospectiva del Sprint 2 (04/12/2026). El Scrum Master recogerá los datos del tablero de ClickUp, las ejecuciones de pruebas y las revisiones de las tareas. Indicadores: cuatro.

| Indicador propuesto | Medición y fuente | Objetivo y respuesta |
| :---- | :---- | :---- |
| Cumplimiento del objetivo del Sprint | Por Sprint: objetivo alcanzado sí/no y criterios satisfechos. Evidencia: Review y pruebas. Responsable: M1 (PO). | Esperamos alcanzar el objetivo en el Sprint 2 y cumplir al menos el 80 % de los criterios de aceptación comprometidos. Si no se logra: analizar la causa en la Sprint Review y reducir el alcance o bajar el tope de capacidad del 90 % al 80 %. |
| Aplicación de TDD | Tareas de desarrollo con evidencia Red, Green y Refactor / tareas a las que aplica TDD × 100\. Fuente: tareas y revisiones. Responsable: M2 (SM). | Umbral: 80 % en el Sprint 1 (primer contacto con la práctica) y 90 % en el Sprint 2\. Si falta evidencia: el revisor devuelve la tarea a “En curso” y el Scrum Master lo trata en el siguiente Scrum Meeting. |
| Tiempo de bloqueo | Horas de trabajo disponible desde aviso hasta desbloqueo; registrar inicio y fin. Fuente: tablero. Responsable: M2 (SM). | Límite: 48 h desde el aviso hasta el desbloqueo, con la ayuda en marcha en 24 h, como en el Acuerdo de trabajo. Si se supera: reforzar la ayuda con programación en pareja, redistribuir tareas o repartir el conocimiento crítico. |
| Calidad de las integraciones | Integraciones que provocan fallos de pruebas / integraciones realizadas × 100\. Fuente: ejecuciones y registro de incidencias. Responsable: un Developer, que rota cada Sprint. | Umbral: no más del 10 % de integraciones con fallos. Si se supera: añadir pruebas antes de integrar, exigir que pasen en local antes de aceptar la integración y actualizar la rama con develop antes de integrar. |

Para cualquier proporción sin casos aplicables, registraremos “no aplica”. No confundiremos ausencia de datos con un resultado favorable. Si añadimos o sustituimos un indicador, definiremos su fuente, frecuencia, responsable y decisión asociada.

### **6.1 Registro de inspección y adaptación**

| Sprint y fecha | Resultado observado | Mejora y seguimiento |
| :---- | :---- | :---- |
| Sprint 1: 09/11/2026 \- 22/11/2026 | Pendiente de ejecución del Sprint 1 (medición prevista al cierre del Sprint el 22/11/2026). | Se registrarán las desviaciones de los cuatro indicadores y las acciones acordadas al finalizar la Sprint Review. |
| Sprint 2: 23/11/2026 \- 06/12/2026  | Pendiente de ejecución del Sprint 2\. | Pendiente de ejecución del Sprint 2\. |
