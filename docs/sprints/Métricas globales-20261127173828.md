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