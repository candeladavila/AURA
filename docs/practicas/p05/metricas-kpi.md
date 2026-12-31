# P5 — KPIs y métricas

## **1\. Catálogo de Métricas y KPIs (Globales y Locales)**

Se han seleccionado 6 indicadores (cumpliendo la restricción de entre 4 y 8 indicadores del guión), estructurados en niveles Globales (evalúan el estado general del Sprint/Proyecto) y Locales (evalúan tareas específicas, flujos críticos de seguridad o miembros del equipo), cubriendo las dimensiones de progreso, planificación, calidad, flujo de trabajo y equipo.

Nota de alcance: los indicadores se definen para todo el proyecto. En el Sprint 1 (HU02, HU03 y HU09; P4) solo se miden las tareas de esas HUs; por ejemplo, el KPI 4 se calcula sobre HU03-T04 y HU03-T05. Las demás tareas citadas como ejemplo (HU05, HU06, HU10, HU11, HU12) se incorporarán en Sprints posteriores.

### **1.1. Indicadores Globales (Nivel Proyecto / Iteración)**

#### **1\. Grado de Cumplimiento de Historias de Usuario (KPI \- Progreso / Entrega)**

Clasificación: KPI Global \| Métrica Externa (y de control interno de entrega).

Nombre y propósito: porcentaje de HUs comprometidas que se entregan al final de cada Sprint. Mide la capacidad del equipo para entregar valor funcional completo y verificable en cada iteración. Por ejemplo, que el envío de prompts (HU02) o el enmascaramiento (HU03) estén totalmente operativos para el usuario.

Definición y método de cálculo:

Cumplimiento de HUs (%) \= (HUs en estado “Completado” al final del Sprint / Total de HUs comprometidas en el Sprint) × 100

* Unidad de medida: porcentaje (%).
* Datos necesarios en ClickUp: estado de cada HU al cierre de la iteración y comprobación de que todas sus subtareas y criterios de aceptación están cerrados.

Frecuencia: Al finalizar cada iteración (Sprint Review), con una proyección a mitad de Sprint (TG02).

Responsable: Product Owner (M1).

Criterio de interpretación:

* ≥ 85 %: aceptable. Se cumple el objetivo de entrega.
* Entre 70 % y 84 %: requiere atención. Se analiza qué tareas impidieron cerrar las HUs pendientes, que pasan al siguiente Sprint con prioridad.
* \< 70 %: crítico. Indica sobrecarga en la planificación. Se reduce el compromiso del siguiente Sprint y se recalibran las estimaciones con los datos del KPI 3\.

Cuando un Sprint tiene pocas HUs comprometidas, el porcentaje da saltos grandes. Por ejemplo, el Sprint 1 tiene 3 HUs y el indicador solo puede valer 0 %, 33 %, 67 % o 100 %. En esos casos los umbrales se interpretan por número de HUs:

* Todas completadas: aceptable.
* Falta una: requiere atención.
* Faltan dos o más: crítico.

#### **2\. Índice de Avance de Tareas Críticas (Métrica \- Progreso)**

Clasificación: Métrica Global \| Interna y Externa.

Nombre y propósito: progreso técnico del núcleo crítico. Medir solo el porcentaje total de tareas completadas puede ser engañoso si el equipo avanza únicamente en tareas sencillas de interfaz. Este indicador mide el avance real sobre las HUs del Sprint clasificadas como “Muy arriesgado” en la priorización del Backlog, que concentran el riesgo técnico del proyecto. Algunos ejemplos del Backlog son HU03 (enmascaramiento) o HU12 (enrutamiento automático).

Definición y método de cálculo:

Avance Crítico (%) \= (Horas estimadas de las tareas completadas de HUs “Muy arriesgadas” / Horas estimadas totales de las tareas de HUs “Muy arriesgadas” del Sprint) × 100

Se mide en horas y no en número de tareas para que una tarea corta no pese lo mismo que una larga.

* Unidad de medida: porcentaje (%).
* Datos necesarios en ClickUp: etiqueta de riesgo de cada HU, Time Estimate y estado de sus tareas.

Frecuencia: Semanal (viernes, en TG02), con una proyección adicional a mitad de Sprint.

Responsable: Scrum Master (M2).

Criterio de interpretación:

* El porcentaje debe crecer de forma aproximadamente proporcional al tiempo transcurrido del Sprint.
* Si a mitad del Sprint el avance crítico es inferior al 40 %, se activa una alerta por cuello de botella técnico y se aplican las reglas 1 o 2 del apartado 4.2.

#### **3\. Desviación del Esfuerzo de Planificación (KPI \- Planificación)**

Clasificación: KPI Global \| Interna (con proyección externa sobre fechas de hito).

Nombre y propósito: precisión en la estimación del esfuerzo. Permite comprobar si las horas estimadas se ajustan a la realidad, sobre todo en las tareas de mayor incertidumbre del Sprint 1, como la integración con la API del proveedor (HU02-T01) o el cifrado de credenciales (HU09-T04), y calibrar así las siguientes iteraciones.

Definición y método de cálculo:

Desviación de Esfuerzo (%) \= ((Horas Reales Invertidas − Horas Estimadas) / Horas Estimadas) × 100

* Unidad de medida: Porcentaje (%) de desviación (complementado con la diferencia neta en horas).
* Datos necesarios en ClickUp: Campos nativos Time Estimate (Tiempo estimado) y Time Tracked (Tiempo registrado) en todas las tareas y subtareas.

Frecuencia: Semanal.

Responsable: Scrum Master (M2).

Criterio de interpretación:

* Entre −15% y \+15%: Aceptable (margen normal de variación en desarrollo software).
* Entre \+15 % y \+20 %, o por debajo de −15 %: requiere atención. Se revisan las tareas desviadas y se recalibran las estimaciones del siguiente Sprint.
* Más de \+20%: Requiere actuación. Se aplica la regla 2 del apartado 4.2.

### **1.2. Indicadores Locales (Nivel Tarea / Flujo / Calidad Técnica)**

#### **4\. Tasa de Superación de Pruebas Críticas de Privacidad y Routing (KPI \- Calidad)**

Clasificación: KPI Local (aplicado a tareas de verificación) \| Externa e Interna.

Nombre y propósito: Efectividad de los controles de no-filtración de secretos y enrutamiento. En este proyecto, un fallo en HU03 (enmascarar información sensible), HU10 (alertas de vulnerabilidades) o HU11 (no mostrar datos sensibles reales en el historial) invalida el producto por completo. Evalúa el éxito de las tareas específicas de testing (HU03-T04/T05, HU06-T06, HU10-T05, HU11-T05, HU12).

Definición y método de cálculo:

Efectividad de Pruebas (%) \= (Casos de prueba superados sin fugas de credenciales en logs/prompts / Total de casos de prueba ejecutados en el dataset de validación) × 100

* Unidad de medida: Porcentaje (%) y conteo absoluto de defectos críticos abiertos.
* Datos necesarios en ClickUp: Checklist de casos de prueba dentro de las tareas de testing y registro de bugs vinculados.

Frecuencia: Continua (al cerrar cada tarea de pruebas) y revisión consolidada semanal.

Responsable: Responsable de calidad (M8).

Criterio de interpretación:

* Para pruebas de privacidad y enmascaramiento (HU03, HU10, HU11): Exigencia estricta del 100% (0 fugas de secretos permitidas). Cualquier valor inferior al 100% bloquea el cierre de la Historia de Usuario.
* Para pruebas de optimización y clasificación de consultas (HU05-T06, HU12): Aceptable ≥ 90% de precisión.

#### **5\. Tiempo de Ciclo y Bloqueo en Tareas con Dependencia (Métrica \- Flujo de Trabajo)**

Clasificación: Métrica Local (nivel tarea) \| Interna.

Nombre y propósito: Agilidad de flujo y detección de atascos en cadenas de dependencia. El backlog presenta dependencias secuenciales críticas: por ejemplo, HU10-T02 ("Generar el informe a partir de la salida de HU03") depende de terminar HU03, y los niveles de IA de HU12 (T02, T03, T04) dependen del módulo Proxy (T01).

Definición y método de cálculo:

Tiempo de Ciclo (Cycle Time) \= Fecha/Hora de paso a "Completado" − Fecha/Hora de paso a "En Curso"

Tiempo de Bloqueo \= Suma de las horas que la tarea permanece en “Necesita ayuda”. El tiempo en “En revisión” se mide aparte como espera de revisión, porque una tarea en revisión no está bloqueada.

* Unidad de medida: Horas / Días laborables.
* Datos necesarios en ClickUp: Registro automático de actividad (transiciones de estado) de cada tarea en el tablero Kanban.

Frecuencia: Semanal (viernes, en TG02). Los bloqueos se detectan a diario en el Scrum Meeting.

Responsable: Scrum Master (M2).

Criterio de interpretación:

* Aceptable: Tiempo de ciclo ≤ 3 días por tarea estándar; tiempo de bloqueo inferior a 24 horas.
* Requiere actuación: Si una tarea habilitadora (ej. HU03-T02 o HU12-T01) supera las 48 horas bloqueada, se interviene creando mocks (interfaces simuladas) para no detener el resto del desarrollo.

#### **6\. Índice de Equilibrio de Carga del Equipo (Métrica \- Equipo)**

Clasificación: Métrica Local (nivel miembro del equipo) \| Interna.

Nombre y propósito: Distribución equitativa del esfuerzo pendiente. Previene que los integrantes asignados a algoritmos complejos de IA/Embeddings (HU12) o criptografía/seguridad (HU03, HU09) sufran sobrecarga mientras otros miembros finalizan antes tareas de menor complejidad (como el CRUD de modificación de cuenta en HU08).

Definición y método de cálculo:

Ratio de Carga Individual (%) \= (Horas estimadas de tareas pendientes asignadas al miembro X / Capacidad horaria que le queda al miembro X en el Sprint, al inicio la de P4) × 100

* Unidad de medida: Porcentaje de ocupación (%) y número de tareas en curso simultáneas (WIP).
* Datos necesarios en ClickUp: Campo Assignee (Responsable), Time Estimate de tareas no completadas y capacidad por Sprint definida en la planificación (P4).

Frecuencia: Semanal (viernes, en TG02), para redistribuir la carga de la semana siguiente.

Responsable: Scrum Master (M2); el Product Owner decide la redistribución.

Criterio de interpretación:

* Aceptable: todos los miembros entre el 50% y el 90% de su capacidad. El 90% es el tope del Acuerdo de trabajo (P6) y deja margen para revisiones de PR e imprevistos.
* Desviación: si un miembro supera el 90% mientras otro está por debajo del 50%, se redistribuyen subtareas de realización de pruebas unitarias o documentación. Si un miembro supera el 90% aunque nadie esté por debajo del 50%, el Product Owner saca del Sprint el trabajo de menor prioridad (Acuerdo de trabajo, P6).

## **2\. Clasificación y Justificación: Métricas Internas vs. Externas**

Siguiendo el apartado 3.2 del guión, se distingue la audiencia objetivo, el nivel de agregación y las decisiones que impulsa cada grupo de indicadores.

### **Métricas Externas**

Audiencia: Clientes, Stakeholders, Profesorado (partes interesadas simuladas por el equipo y gestionadas por el Product Owner, según P6).

Indicadores asignados:

1. Cumplimiento de HUs (KPI).
2. Avance de HUs Críticas (Vista agregada por Hito).
3. Superación de Pruebas de Seguridad (KPI).

Necesidades de información:

Conocer de forma transparente si el proyecto cumplirá los plazos, si las funcionalidades de mayor valor de negocio (enmascaramiento de secretos, envío de prompts y ahorro de costes por enrutamiento de IA) están operativas, y tener garantías de que la extensión no filtra código confidencial.

Decisiones que facilita:

Validar entregas de la iteración, aprobar posibles reajustes de alcance (ej. simplificar la interfaz de HU09 dentro del Sprint 1 o decidir qué HUs del Product Backlog entran en el Sprint 2\) y certificar la fiabilidad del sistema.

### **Métricas Internas**

Audiencia: Equipo de Desarrollo, Scrum Master, Product Owner y responsable de calidad.

Indicadores asignados:

1. Avance de Tareas Críticas (Vista detallada por subtarea).
2. Desviación del Esfuerzo (KPI).
3. Tiempo de Ciclo y Bloqueo.
4. Equilibrio de Carga del Equipo.

Necesidades de información:

Identificar fricciones técnicas diarias (ej. dificultades integrando el modelo LLM local de nivel 2 en HU12 o diseñando expresiones regulares en HU03), detectar errores de estimación horaria y vigilar la saturación de los programadores.

Decisiones que facilita:

Desacoplar tareas mediante mocks, aplicar pair programming en tareas atascadas, reasignar tareas de testing (T04, T05, T06) hacia miembros con menor carga y recalibrar las estimaciones de la siguiente iteración.

## **3\. Incorporación de las Métricas a la Planificación en ClickUp**

Para que las actividades de recopilación, cálculo y análisis no sean consideradas trabajo gratuito ni ajeno al proyecto, se aplican las siguientes actualizaciones en ClickUp.

### **3.1. Requisitos de Datos en las Tareas Existentes**

Se revisan las tareas del Sprint 1 (HU02, HU03 y HU09: 15 tareas y 44 h estimadas, según P4) y, al inicio de cada Sprint, las de las HUs que pasen del Product Backlog (13 HUs tras fusionar HU12 y HU14) al Sprint Backlog, para asegurar que disponen de:

* Responsable asignado (Assignee): Obligatorio en cada tarea y subtarea.
* Estimación de esfuerzo (Time Estimate): Expresado en horas en todas las tareas técnicas.
* Registro de tiempo (Time Tracked): Habilitado para que cada miembro registre el tiempo real invertido.
* Fechas previstas (Start Date y Due Date): Configuradas acorde a las dependencias del Sprint.
* Estados del tablero: Pendiente, Sprint Backlog, En curso, Necesita ayuda, Gestionando riesgos, En revisión y Completado.

### **3.2. Nuevas Tareas de Gestión y Control Añadidas al Sprint**

Se crea en ClickUp un bloque transversal de tareas de gestión (TG) \- Gestión, Seguimiento y Control de Métricas, cuyas horas se descuentan de la capacidad productiva disponible del equipo.

#### **TG01. Auditoría inicial del Backlog y configuración de campos**

Descripción y vinculación con métricas:

Fusionar HU12/HU14, completar HU01-T02.2, priorizar HU04 y verificar que todas las tareas tienen estimación horaria, fechas y responsable.

Responsable: Scrum Master (M2), con validación del Product Owner.

Esfuerzo estimado: 1,5 horas.

Periodicidad: Única (Inicio de Sprint).

#### **TG02. Recopilación de tiempos y control de flujo interno**

Descripción y vinculación con métricas:

Revisar el tablero de ClickUp, auditar horas registradas frente a estimadas y contabilizar tiempos de bloqueo en tareas críticas (HU03, HU12). Calcula los indicadores 2, 3, 5 y 6 y la proyección a mitad de Sprint del indicador 1\.

Responsable: Scrum Master (M2).

Esfuerzo estimado: 1 hora/semana (2 h en el Sprint 1).

Periodicidad: Semanal (Viernes).

#### **TG03. Auditoría de métricas de Calidad y Seguridad (QA)**

Descripción y vinculación con métricas:

Consolidar los resultados de las baterías de pruebas de enmascaramiento (HU03-T05, HU10-T05, HU11-T05) y enrutamiento (HU12). Calcula el KPI 4\.

Responsable: M8 (responsable de calidad).

Esfuerzo estimado: 1,5 horas/semana (3 h en el Sprint 1).

Periodicidad: Semanal (Viernes).

#### **TG04. Cierre de iteración e Informe de Estado Externo**

Descripción y vinculación con métricas:

Calcular los KPIs globales (KPI 1 y KPI 3), analizar desviaciones con el equipo y redactar el informe ejecutivo de seguimiento para clientes/stakeholders.

Responsable: Product Owner (M1).

Esfuerzo estimado: 2 horas.

Periodicidad: Fin de Iteración.

## **4\. Procedimiento de Seguimiento y Control de Proyecto**

El control del proyecto se ejecutará siguiendo un ciclo continuo de:

Medición → Comparación → Análisis → Acción Correctiva

### **4.1. Recopilación y Actualización de Datos**

Diariamente:

Cada miembro del equipo actualiza el estado de sus tareas en ClickUp en cuanto se produce un cambio (especialmente si pasa a estado Necesita Ayuda) e imputa en Time Tracked las horas reales trabajadas al finalizar su jornada.

Semanalmente (Viernes a primera hora):

El Scrum Master (M2) y el responsable de calidad (M8) ejecutan las tareas planificadas TG02 y TG03, extrayendo las métricas de ClickUp y actualizando el cuadro de mando.

Establecimiento de línea base (Referencia inicial):

Al no disponer de datos históricos previos al Sprint 1, las estimaciones iniciales de horas (Time Estimate) de las 15 tareas del Sprint 1 (44 h repartidas entre HU02, HU03 y HU09) actuarán como línea base de referencia (Baseline). Los datos reales recopilados durante las dos primeras semanas servirán para calcular la velocidad real del equipo y planificar el Sprint 2 con el resto del Product Backlog (13 HUs).

### **4.2. Comparación, Comunicación y Reglas de Decisión (Acciones Correctivas)**

Cada viernes, después de TG02 y TG03, el Scrum Master presenta los indicadores en el Scrum Meeting. Si alguno supera su umbral, se aplican de forma vinculante las siguientes reglas de decisión.

#### **1\. Desviación en Flujo de Trabajo (Atasco en dependencias críticas \- Métrica 5\)**

Condición de disparo:

Una tarea base con dependencias aguas abajo (en el Sprint 1, HU03-T02, Módulo de detección de credenciales, de la que dependen HU03-T03, T04 y T05, o HU02-T01, de la que dependen HU02-T03 y HU09-T05) permanece bloqueada o sin avances durante más de 48 horas.

Acción correctiva:

Se aplica swarming (asignar a un segundo desarrollador de apoyo para resolver el bloqueo técnico) y se define inmediatamente un contrato de interfaz estático (mock JSON) para que las tareas dependientes puedan continuar su desarrollo en paralelo sin esperar al módulo real.

#### **2\. Desviación en Planificación y Esfuerzo (Riesgo de incumplimiento de entrega \- KPI 1 y KPI 3\)**

Condición de disparo:

A mitad de la iteración, la Desviación de Esfuerzo (KPI 3\) supera el \+20% y la proyección del KPI 1 indica que no se completarán las 3 HUs del Sprint 1 (con 3 HUs, quedar por debajo del 85% equivale a que falte al menos una).

Acción correctiva:

1\. La holgura del Sprint es reducida: P4 asigna 66,5 h de 76 h, y con el tope del 90 % del acuerdo de trabajo solo quedan unas 2 h libres. Una desviación superior al \+20 % (≈ 9 h) no se puede absorber sin sobrecargar al equipo, así que se pasa directamente al punto 2\.

2\. Si la holgura no basta, se comunica la desviación en el informe de seguimiento y el Product Owner renegocia el Sprint Backlog manteniendo el Sprint Goal: la interfaz de HU09 (HU09-T07) se reduce a una versión mínima y la interfaz completa pasa al Sprint 2\. Nunca se recortan las tareas de HU03 ni sus pruebas (regla 4 y KPI 4).

3\. Las HUs de menor prioridad del Product Backlog (HU08, poco valiosa, y HU13, mucho esfuerzo) quedan como últimas candidatas a entrar en el Sprint 2, para que el desvío no se arrastre.

#### **3\. Desviación en Carga del Equipo (Cuello de botella humano \- Métrica 6\)**

Condición de disparo:

Un desarrollador presenta una carga pendiente superior al 90% de su capacidad del Sprint mientras otro miembro está por debajo del 50%.

Acción correctiva:

El Product Owner reasigna inmediatamente las tareas de diseño y ejecución de pruebas (en el Sprint 1: HU02-T03, HU03-T04, HU03-T05 y HU09-T06) hacia los miembros con capacidad libre, dejando a los desarrolladores principales enfocados exclusivamente en la implementación de la lógica de negocio.

#### **4\. Desviación en Calidad y Privacidad (Fuga de datos sensibles \- KPI 4\)**

Condición de disparo:

El KPI 4 arroja un resultado inferior al 100% en las pruebas de seguridad porque algún caso del dataset (HU03-T05 o HU11-T05) expone credenciales en texto plano en los logs o en el prompt enviado al proveedor externo.

Acción correctiva:

Se bloquea de forma inmediata el paso a estado "Completado" de las historias afectadas, se abre una tarea de corrección de máxima prioridad (Hotfix) y se detiene el desarrollo de mejoras visuales en la extensión de VS Code hasta garantizar un 100% de efectividad en el enmascaramiento.
