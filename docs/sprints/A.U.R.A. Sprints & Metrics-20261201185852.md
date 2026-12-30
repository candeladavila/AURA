# Resumen Sprints

Aquí tienes las 14 historias de **Sprint 1**, con su descripción y sus tareas (las subtareas van anidadas):

Private ([https://app.clickup.com/90122132274/t/869f9xck2](https://app.clickup.com/90122132274/t/869f9xck2))
Como usuario quiero poder registrarme, iniciar y cerrar sesión en el sistema para gestionar mi acceso y guardar información relacionada con mi perfil y mis sesiones con las I.A. _Priorización: Muy arriesgado, Valioso, Mucho esfuerzo_
*   T01 - Crear módulo de persistencia de datos de usuario
    *   T01.1 Diseñar modelo ER de la base de datos de usuarios
    *   T01.2 Implementar base de datos de usuarios
*   T02 - Crear módulo de gestión de usuarios
    *   T02.1 Implementar endpoint de usuarios
    *   T02.2 Verificar seguridad de _(el título está cortado)_
*   T03 - Crear un módulo de verificación de las credenciales

Private ([https://app.clickup.com/90122132274/t/869f9xg9c](https://app.clickup.com/90122132274/t/869f9xg9c))
Como usuario quiero enviar prompts a la IA para obtener su respuesta. _Priorización: Muy valioso, Esfuerzo normal, Poco arriesgado. Objetivos: Crear sesión, Redirigir prompt, Mejorar prompt_
*   T01 - Crear módulo de comunicación con proveedor de IA
    *   T01.1 Diseñar flujo de comunicación
    *   T01.2 Implementar seguridad en la comunicación
*   T02 - Crear módulo de persistencia de chats en local
    *   T02.1 Diseñar modelo ER de base de datos de chats
    *   T02.2 Implementar base de datos de chats
    *   T02.3 Implementar servicio de acceso a chats locales
*   T03 - Crear pruebas de envío y recepción

Private ([https://app.clickup.com/90122132274/t/869f9xmcu](https://app.clickup.com/90122132274/t/869f9xmcu))
Como desarrollador de software, quiero que el sistema detecte y oculte automáticamente las credenciales o datos sensibles que haya en mi código antes de enviarlo a la IA, para evitar la filtración accidental de datos sensibles. _Priorización: Muy arriesgado, Muy valioso, Mucho esfuerzo_
*   T01 - Diseñar patrones de detección de secretos
*   T02 - Implementar módulo de detección de credenciales
*   T03 - Guardar mapeo interno para revertir el enmascarado
*   T04 - Crear pruebas del enmascarado
*   T05 - Crear pruebas con un dataset de casos con y sin información sensible, y revisar que el original no aparece en logs ni en el marcador

Private ([https://app.clickup.com/90122132274/t/869f9xprb](https://app.clickup.com/90122132274/t/869f9xprb))
Como usuario, quiero visualizar un registro de los secretos interceptados (mostrando el tipo de credencial y el usuario, pero nunca el valor real del secreto), para monitorizar el nivel de riesgo. _(sin priorización)_
*   T01 - Módulo de envío de incidencias
*   T02 - Módulo de recepción de credenciales
*   T03 - Módulo de respuesta de credenciales

Private ([https://app.clickup.com/90122132274/t/869f9xr71](https://app.clickup.com/90122132274/t/869f9xr71))
Como usuario, quiero que me mejoren el prompt, para que la respuesta de la IA sea más eficiente. _Priorización: Muy arriesgado, Muy valioso, Mucho esfuerzo_
*   T01 - Definir estrategia de optimización de prompts
*   T02 - Diseñar módulo de optimización
*   T03 - Implementar transformación del prompt
*   T04 - Permitir comparar prompt original y optimizado
*   T05 - Integrar optimizador con el flujo de envío
*   T06 - Crear pruebas de optimización

Private ([https://app.clickup.com/90122132274/t/869f9xqt8](https://app.clickup.com/90122132274/t/869f9xqt8))
Como usuario quiero poder crear eliminar una cuenta para desvincular mis datos del sistema. _Priorización: Muy arriesgado, Poco esfuerzo, Valioso_
*   T01 - Implementar solicitud de eliminación de cuenta
*   T02 - Validar identidad/sesión del usuario
*   T03 - Eliminar o anonimizar datos asociados
*   T04 - Eliminar credenciales y datos de autenticación
*   T05 - Gestionar chats/datos relacionados
*   T06 - Crear pruebas de eliminación y consistencia

Private ([https://app.clickup.com/90122132274/t/869f9xykq](https://app.clickup.com/90122132274/t/869f9xykq))
Como usuario, quiero poder elegir manualmente los proveedores de IA que usará el sistema, para tener control sobre mis interacciones. _Priorización: Poco esfuerzo, Muy valioso, Arriesgado_
*   T01 - Diseño de la interfaz de selección en la extensión de VS Code
*   T02 - Implementación de la selección manual de modelos en la extensión
*   T03 - Pruebas de integración del flujo de elección manual

Private ([https://app.clickup.com/90122132274/t/869f9ygtq](https://app.clickup.com/90122132274/t/869f9ygtq))
Como usuario, quiero modificar mi cuenta para gestionar mis datos. _Priorización: Arriesgado, Poco valioso, Esfuerzo normal_
*   T01 - Diseñar formulario de modificación de cuenta
*   T02 - Implementar obtención de los datos actuales del usuario
*   T03 - Implementar modificación de nombre y apellidos
*   T04 - Implementar modificación del correo electrónico
*   T05 - Validar formato y unicidad del correo electrónico
*   T06 - Implementar modificación de contraseña
*   T07 - Validar contraseña actual y requisitos de la nueva contraseña
*   T08 - Persistir los cambios de la cuenta
*   T09 - Gestionar mensajes de éxito y error
*   T10 - Crear pruebas de modificación de cuenta

Private ([https://app.clickup.com/90122132274/t/869f9ygw7](https://app.clickup.com/90122132274/t/869f9ygw7))
Como usuario, quiero poder añadir, consultar, modificar y eliminar la configuración de mis proveedores de IA, para poder utilizar desde la plataforma los distintos servicios y suscripciones de IA de los que dispongo. _Priorización: Poco esfuerzo, Muy valioso, Poco arriesgado_
*   T01 - Análisis y diseño del modelo de almacenamiento seguro de credenciales y API Keys
*   T02 - Diseño de la UI en la extensión de VS Code para la gestión de proveedores
*   T03 - Implementación del backend para el CRUD de proveedores y validación de campos
*   T04 - Implementación del cifrado y enmascaramiento seguro de credenciales
*   T05 - Implementación de la validación de conectividad con los proveedores configurados
*   T06 - Pruebas unitarias e integración de la gestión de proveedores
*   T07 - Implementación de la UI de gestión de proveedores

Private ([https://app.clickup.com/90122132274/t/869f9yqjg](https://app.clickup.com/90122132274/t/869f9yqjg))
Como desarrollador, quiero recibir una alerta junto con la respuesta del LLM indicando las vulnerabilidades detectadas en mi código original, para poder corregirlas antes de continuar. _Priorización: Muy valioso, Poco arriesgado, Poco esfuerzo_
*   T01 - Definir estructura del informe (tipo, ubicación, enmascaramiento)
*   T02 - Generar el informe a partir de la salida de HU03
*   T03 - Diseñar formato de alerta (tipo + ubicación aproximada + enmascaramiento aplicado)
*   T04 - Integrar la alerta en la respuesta devuelta al desarrollador
*   T05 - Crear pruebas del informe (incluida la comprobación de que el original no aparece)

Private ([https://app.clickup.com/90122132274/t/869f9z4tm](https://app.clickup.com/90122132274/t/869f9z4tm))
Como desarrollador, quiero ver un historial de las peticiones que he enviado al sistema (con qué se enmascaró, qué modelo se usó y qué vulnerabilidades se detectaron), para poder revisar mi actividad pasada y auditar el comportamiento del sistema. _Priorización: Esfuerzo normal, Valioso, Poco arriesgado_
*   T01 - Diseñar modelo de datos del historial (fecha, modelo, tokens, resumen de lo detectado)
*   T02 - Implementar registro automático de cada petición procesada
*   T03 - Implementar vista del historial en la extensión de VS Code, ordenado por fecha
*   T04 - Implementar filtro por modelo/proveedor y por detección de información sensible
*   T05 - Asegurar que el historial no muestra datos sensibles reales, solo que fueron enmascarados
*   T06 - Crear pruebas del historial y sus filtros

Private ([https://app.clickup.com/90122132274/t/869fdr3pu](https://app.clickup.com/90122132274/t/869fdr3pu))
Como usuario, quiero recuperar mi contraseña si la pierdo, para poder acceder a mi cuenta. _Priorización: Mucho esfuerzo, Valioso, Muy arriesgado_
*   T01.1 Diseñar flujo de recuperación de contraseña
*   T01.2 Implementar endpoint de recuperación
*   T01.3 Implementar envío de correo para recuperación

Private ([https://app.clickup.com/90122132274/t/869fdtw7q](https://app.clickup.com/90122132274/t/869fdtw7q))
Como usuario, quiero que el sistema pueda escoger el modelo de IA automáticamente, para garantizar un menor consumo de recursos. _Priorización: Mucho esfuerzo, Muy valioso, Muy arriesgado_
*   T01 - Análisis y diseño del algoritmo de enrutamiento automático de modelos
*   T02 - Recopilar el coste y las capacidades de cada modelo soportado
*   T03 - Implementación de la lógica de decisión automática ("Auto")
*   T04 - Pruebas de lógica del sistema de selección automático
*   T05 - Prototipo de clasificación del tipo de consulta (Gestionando riesgos)

TAREAS DE GESTIÓN (Todos los Sprints)
Private ([https://app.clickup.com/90122132274/t/869fkpxzw](https://app.clickup.com/90122132274/t/869fkpxzw))
Revisar el catálogo de métricas e identificar qué dato necesita cada indicador y en qué campo de ClickUp está: estado, Time Estimate, Time Tracked, fechas, responsable y revisor. Comprobar que todas las HUs y tareas del Sprint tienen esos datos y avisar al equipo de los que falten para completarlos antes de empezar a medir.

Private ([https://app.clickup.com/90122132274/t/869fkpy0e](https://app.clickup.com/90122132274/t/869fkpy0e))
Cada viernes, extraer de ClickUp las horas registradas y estimadas y los tiempos en “Necesita ayuda” y “En revisión” de las tareas críticas. Calcular los indicadores 2, 3, 5 y 6 y, a mitad de Sprint, la proyección del indicador 1. Dejar los resultados visibles para el equipo antes del Scrum Meeting del viernes.

Private ([https://app.clickup.com/90122132274/t/869fkpy0r](https://app.clickup.com/90122132274/t/869fkpy0r))
Consolidar los resultados de las pruebas de enmascaramiento y seguridad del Sprint (en el Sprint 1: HU03-T04 y HU03-T05) y calcular el KPI 4. Si algún caso crítico no llega al 100 %, avisar de inmediato para aplicar la regla 4.

Private ([https://app.clickup.com/90122132274/t/869fkpytj](https://app.clickup.com/90122132274/t/869fkpytj))
El último día del Sprint, calcular el KPI 1 y el KPI 3, analizar las desviaciones con el equipo y redactar el informe de seguimiento para las partes interesadas. El informe se guarda como documento de ClickUp enlazado a esta tarea.

# Logs registro de métricas

# Métricas globales
## **Tareas Completadas por Sprint**

| Día | Valor |
| ---| --- |
|  |  |
|  |  |

## **Índice de Avance de Tareas en HUs de Alto Riesgo**

| Día | Valor |
| ---| --- |
|  |  |
|  |  |

## **Desviación del Esfuerzo de Planificación**

| Día | Valor |
| ---| --- |
|  |  |
|  |  |

# Métricas locales
## Tasa de Superación de Pruebas Críticas de Privacidad y Routing

| Día | Valor |
| ---| --- |
|  |  |
|  |  |

## **Tiempo de Ciclo y Bloqueo de Tareas con Dependencias**

| Día | Valor |
| ---| --- |
|  |  |
|  |  |

## **Índice de Equilibrio de Carga del Equipo**

| Día | Valor |
| ---| --- |
|  |  |
|  |  |

# Información métricas

Este documento contiene el enlace a páginas que tienen información sobre cada una de las métricas.

# Métricas globales

# **Tareas Completadas por Sprint (KPI 1 - Progreso / Entrega)**
**Descripción:** Esta métrica mide el porcentaje de tareas completadas respecto al total de tareas comprometidas en el plan del Sprint.
Su objetivo es determinar en qué medida el equipo cumple los compromisos de entrega de la planificación. Cuentan las tareas de desarrollo y las de gestión (TG); no cuentan las revisiones ni el trabajo añadido fuera del plan. Una tarea se considera completada cuando consta como terminada en la herramienta de seguimiento en la fecha de corte.

**Cálculo:** `tareas completadas ÷ tareas comprometidas × 100`

**Interpretación de resultados:**
*   **≥ 85% — Aceptable:** Se alcanza el objetivo de entrega establecido.
*   **70% – 84% — Requiere atención:** Existen tareas pendientes que pueden comprometer el cumplimiento del Sprint.
*   **< 70% — Crítico:** El nivel de cumplimiento es insuficiente y requiere revisar la planificación y el alcance de las tareas pendientes.

**Frecuencia de medición:** Al finalizar el Sprint, con una revisión intermedia de seguimiento. El valor del KPI es el del último día del Sprint; los cierres posteriores se anotan aparte.

**Cambio de definición (19/12/2026):** Sustituye al Grado de Cumplimiento de Historias de Usuario y conserva sus umbrales. Los tres Sprints se han recalculado con esta definición. Los informes TG02 mantienen el indicador 1 por historias, tal como se midió en su momento.

* * *
# **Índice de Avance de Tareas en HUs de Alto Riesgo (Métrica - Progreso)**
**Descripción:** Esta métrica mide el porcentaje de tareas completadas que pertenecen a Historias de Usuario clasificadas como de alto riesgo.
Su finalidad es comprobar que el desarrollo avanza sobre los componentes técnicamente más complejos del proyecto, evitando que el progreso general resulte engañoso por la finalización de tareas sencillas mientras las funcionalidades críticas permanecen pendientes.
En este proyecto, adquiere especial importancia en las historias relacionadas con la seguridad, el tratamiento de información sensible y el enrutamiento automático de modelos de inteligencia artificial.

**Cálculo:**
![](https://t90122132274.p.clickup-attachments.com/t90122132274/0497272f-7460-4ccb-a935-f3aeded6e257/image.png)

**Interpretación de resultados:** El avance debe mantener una evolución acorde con el tiempo transcurrido del Sprint.
Se establece una condición de alerta cuando, al alcanzar el **50% de la duración del Sprint**, el porcentaje de tareas críticas completadas es inferior al **40%**.
Esta situación puede indicar la existencia de bloqueos técnicos, dependencias sin resolver o dificultades en el desarrollo de los componentes principales.

**Frecuencia de medición:** Dos veces por semana.

* * *
# **Desviación del Esfuerzo de Planificación (KPI - Planificación)**
**Descripción:** Esta métrica mide la diferencia porcentual entre el esfuerzo estimado inicialmente para realizar las tareas y el esfuerzo real invertido durante su ejecución.
Su objetivo es evaluar la precisión de las estimaciones realizadas durante la planificación del Sprint e identificar posibles desviaciones en el consumo de recursos.
Los resultados permiten detectar tareas cuya complejidad haya sido subestimada, analizar las causas de los retrasos y mejorar las estimaciones de esfuerzo en futuras iteraciones.

**Cálculo:**
![](https://t90122132274.p.clickup-attachments.com/t90122132274/3653cc16-1a00-4403-9249-b8a6a85c3539/image.png)

**Interpretación de resultados:**
*   **Entre −15% y +15% — Aceptable:** La diferencia entre el esfuerzo previsto y el real se encuentra dentro del margen establecido.
*   **Superior a +20% — Requiere actuación:** Se ha invertido significativamente más esfuerzo del previsto y es necesario revisar las estimaciones y la distribución de recursos.
Los valores positivos indican que el esfuerzo real supera al estimado, mientras que los negativos indican que se han empleado menos horas de las previstas.

**Frecuencia de medición:** Semanal.

# Métricas locales

# Tasa de Superación de Pruebas Críticas de Privacidad y Routing (KPI - Calidad)
**Descripción:** Esta métrica mide el porcentaje de casos de prueba críticos superados correctamente en las funcionalidades relacionadas con privacidad, protección de información sensible y enrutamiento de consultas.
Su objetivo es verificar que los mecanismos de seguridad y routing cumplen los requisitos establecidos antes de considerar completadas las Historias de Usuario asociadas. En particular, permite detectar posibles fugas de credenciales o información sensible, así como errores en la clasificación y selección del modelo de inteligencia artificial.
Esta métrica resulta especialmente relevante en las tareas de verificación asociadas a las HU03, HU05, HU06, HU10, HU11 y HU14.

**Cálculo:**
![](https://t90122132274.p.clickup-attachments.com/t90122132274/02294283-496c-49f2-bd43-cd63e0eb1cdb/image.png)

**Interpretación de resultados:**
*   **Privacidad y protección de información sensible — 100% obligatorio:** No se admite ninguna fuga de credenciales o información sensible. Cualquier fallo impide cerrar la Historia de Usuario correspondiente.
*   **Routing, clasificación y optimización — ≥ 90% aceptable:** El comportamiento se considera suficientemente preciso.
*   **Routing, clasificación y optimización — < 90% requiere actuación:** Deben revisarse los criterios de clasificación, reglas de routing o implementación antes de considerar completada la funcionalidad.

**Frecuencia de medición:** Al finalizar cada tarea de pruebas, con una revisión consolidada semanal.

* * *

## **Tiempo de Ciclo y Bloqueo de Tareas con Dependencias (Métrica - Flujo de Trabajo)**
**Descripción:** Esta métrica mide el tiempo necesario para completar una tarea desde que comienza su ejecución y el tiempo durante el cual permanece detenida debido a bloqueos, revisiones o dependencias pendientes.
Su objetivo es detectar rápidamente cuellos de botella en el flujo de trabajo, especialmente en tareas que habilitan el desarrollo de otras funcionalidades. Esto resulta relevante en cadenas de dependencias como HU03 → HU10 o en las tareas de HU12 que dependen previamente de la implementación del módulo Proxy.
El seguimiento de estos tiempos permite intervenir antes de que un bloqueo local produzca retrasos en varias Historias de Usuario.

**Cálculo:**
![](https://t90122132274.p.clickup-attachments.com/t90122132274/c6dc3755-3137-43e8-8159-07e1e8fe2142/image.png)

**Interpretación de resultados:**
*   **Tiempo de ciclo ≤ 3 días — Aceptable:** La tarea avanza dentro del plazo esperado.
*   **Tiempo de bloqueo < 24 h — Aceptable:** El bloqueo puede resolverse sin comprometer significativamente el flujo del Sprint.
*   **Tiempo de bloqueo entre 24 y 48 h — Requiere seguimiento:** Debe analizarse la causa y valorar alternativas.
*   **Tiempo de bloqueo > 48 h en una tarea habilitadora — Requiere actuación:** Deben aplicarse medidas para evitar que la dependencia detenga otras tareas, como el uso temporal de mocks o interfaces simuladas.

**Frecuencia de medición:** Cada 48 horas.
Esto está especialmente alineado con la planificación del proyecto, que debe establecer explícitamente dependencias, recursos, tareas e hitos, y con el seguimiento continuo destinado a detectar desviaciones.

* * *
## **Índice de Equilibrio de Carga del Equipo (Métrica - Equipo)**
**Descripción:** Esta métrica mide el grado de ocupación de cada miembro del equipo comparando el esfuerzo pendiente de las tareas que tiene asignadas con su capacidad de trabajo disponible.
Su objetivo es detectar situaciones de sobrecarga o infrautilización y favorecer una distribución equilibrada del trabajo. Esto permite evitar que determinados integrantes acumulen tareas complejas o críticas mientras otros miembros disponen de capacidad libre.
La métrica resulta especialmente útil cuando existen tareas de elevada complejidad técnica, como las relacionadas con algoritmos de IA, embeddings, seguridad o criptografía.

**Cálculo:**
![](https://t90122132274.p.clickup-attachments.com/t90122132274/258b7540-2d2b-4afa-a499-f11e00ff5325/image.png)

**Interpretación de resultados:**
*   **80% – 100% — Aceptable:** La carga asignada se encuentra dentro del intervalo previsto.
*   **101% – 115% — Requiere seguimiento:** Existe una posible sobrecarga que debe observarse durante la semana.
*   **\> 115% — Sobrecarga:** Es necesario revisar la asignación de trabajo.
*   **< 65% — Infrautilización:** Existe capacidad disponible que puede utilizarse para apoyar otras tareas.
Cuando un miembro supere el **115%** de carga y otro se encuentre por debajo del **65%**, se redistribuirán, cuando sea posible, subtareas independientes como pruebas unitarias, documentación o tareas de apoyo que no requieran conocimientos específicos del módulo.

**Frecuencia de medición:** Semanal, al inicio de cada semana.

* * *