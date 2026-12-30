# Logs registro de métricas

> Los tiempos se estimaron después de terminar las tareas y son aproximados. La fuente y el desglose figuran en [TG02](TG02-indicadores-sprint1.md).

# Métricas globales
## **Tareas Completadas por Sprint (KPI 1)**

Valor del KPI, al último día de cada Sprint:

| Sprint | Tareas completadas | Valor | Valoración | Plan completo |
| ---| ---| ---| ---| --- |
| 1 (22/11) | 14 de 20 | **70,0 %** | Requiere atención | 28/11 (20 de 20) |
| 2 (06/12) | 16 de 28 | **57,1 %** | Crítico | 12/12 (28 de 28) |
| 3 (cierre el 18/12, dos días antes del fin) | 35 de 35 | **100 %** | Aceptable | 18/12 (35 de 35) |

Seguimiento:

| Día | Valor |
| ---| --- |
| 13/11 (Sprint 1) | 30,0 % (6 de 20) |
| 20/11 | 70,0 % (14 de 20) |
| 22/11 (fin del Sprint 1) | **70,0 % (14 de 20)**. [Cierre TG04](TG04-cierre-sprint1.md#kpi-1--tareas-completadas) |
| 27/11 | 80,0 % (16 de 20) |
| 28/11 | 100 % (20 de 20) |
| 04/12 (Sprint 2) | 32,1 % (9 de 28) |
| 06/12 (fin del Sprint 2) | **57,1 % (16 de 28)**. [Cierre TG04](TG04-cierre-sprint2.md#2-entregas-por-historia-y-aceptación) |
| 08/12 | 85,7 % (24 de 28) |
| 12/12 | 100 % (28 de 28) |
| 13/12 (mitad del Sprint 3) | 68,6 % (24 de 35) |
| 17/12 | 94,3 % (33 de 35) |
| 18/12 (cierre del Sprint 3) | **100 % (35 de 35)**. [Cierre TG04](TG04-cierre-sprint3.md#2-kpi-1--tareas-completadas) |

Las fechas del Sprint 1 son las de ClickUp recogidas en TG02 y las de los Sprints 2 y 3, las de cierre de las issues en GitHub (hora de Madrid). En el Sprint 1 muchas issues se cerraron después de terminar la tarea: con las fechas de GitHub, el 22/11 solo constarían 2 de 20.

## **Grado de Cumplimiento de Historias de Usuario (sustituido el 19/12/2026)**

Se conserva como histórico. Desde esa fecha, el KPI 1 se mide por tareas.

| Día | Valor |
| ---| --- |
| 13/11 | 33 % (1 de 3). Proyección: 67 % |
| 20/11 | 67 % (2 de 3) |
| 22/11 | 67 % (2 de 3): crítico, HU09-T01 se integró el 25/11 |
| 27/11 | 100 % (3 de 3) |
| 06/12/2026 (Sprint 2) | **16,7 % (1 de 6)** acreditado por criterios al corte reconstruido. Fecha oficial y aceptación formal pendientes de confirmar en ClickUp. [Cierre TG04](TG04-cierre-sprint2.md#2-entregas-por-historia-y-aceptación). |
| 18/12/2026 (Sprint 3) | **100 % (7 de 7)**: todas las tareas cerradas y criterios cubiertos por revisión o evidencia. Falta marcar los criterios en las issues. [Cierre TG04](TG04-cierre-sprint3.md#2-kpi-1--tareas-completadas). |

## **Índice de Avance de Tareas en HUs de Alto Riesgo**

| Día | Valor |
| ---| --- |
| 10/11 | 0 % (0 de 5) |
| 13/11 | 40 % (2 de 5): en el umbral de alerta |
| 17/11 | 80 % (4 de 5) |
| 20/11 | 100 % (5 de 5) |

## **Desviación del Esfuerzo de Planificación**

| Día | Valor |
| ---| --- |
| 13/11 | +5,6 % |
| 20/11 | +4,8 % |
| 27/11 | +5,5 % |
| 28/11 (cierre, 20 tareas) | +6,2 % ([TG04](TG04-cierre-sprint1.md)) |
| 06/12/2026 (Sprint 2) | **Desviación observada pendiente** de horas registradas. Estimación de **+5,5 %** para las 16 tareas integradas (34,5 h previstas y 36,40 h aproximadas con el factor de TG02). [Cierre TG04](TG04-cierre-sprint2.md#3-esfuerzo-bloqueos-y-desviaciones) · [TG02](TG02-indicadores-sprint2.md#4-indicador-3-desviación-del-esfuerzo). |
| 18/12/2026 (Sprint 3) | **+17,0 %** (67,5 h estimadas, 79 h reales): requiere atención. Solo desarrollo, +14,4 %. [Cierre TG04](TG04-cierre-sprint3.md#3-kpi-3--desviación-del-esfuerzo). |
| 18/12/2026 (Sprint 2, observado) | **+14,6 %** (65 h estimadas, 74,5 h reales en las 28 tareas de P5): aceptable. Solo desarrollo, +16,4 %. HU12 llega al +24,0 % y requiere actuación. Sustituye a la estimación del 06/12. [KPI 3 observado](TG04-kpi3-observado-sprint2.md). |

# Métricas locales
## Tasa de Superación de Pruebas Críticas de Privacidad y Routing

| Día | Valor |
| ---| --- |
| 28/11 | Privacidad **100 % (24 de 24)** en HU03-T04 y HU03-T05, sin fallos críticos. Enrutamiento, clasificación y optimización sin datos. [Informe TG03](TG03-auditoria-calidad-seguridad-sprint1.md). |
| 09/12 | Sprint 2. Privacidad **100 % (27 de 27)** en HU05-T06, HU10-T05 y HU12-T03, sin fallos críticos. Enrutamiento, clasificación y optimización **100 % (16 de 16)** con entradas controladas; sin datos válidos de precisión con modelos reales. [Informe TG03](TG03-auditoria-calidad-seguridad-sprint2.md). |
| 18/12 | Sprint 3. Privacidad **100 % (69 de 69)** en HU06-T06, HU08-T10, HU11-T06 y los casos de privacidad de HU04 y HU13, sin fallos críticos. Enrutamiento, clasificación y optimización sin datos: la corrección #130 de HU12 solo cubre la portabilidad de rutas y no mide las decisiones de enrutamiento. [Informe TG03](TG03-auditoria-calidad-seguridad-sprint3.md). |

## **Tiempo de Ciclo y Bloqueo de Tareas con Dependencias**

| Día | Valor |
| ---| --- |
| 13/11 | Ciclo medio 2,7 d; bloqueo máximo 36 h |
| 20/11 | Ciclo medio 3,1 d; bloqueo máximo 44 h |
| 27/11 | Ciclo medio 3,7 d; bloqueo máximo 44 h (HU09-T01 cerró el 25/11, sin desglosar) |

## **Índice de Equilibrio de Carga del Equipo**

| Día | Valor |
| ---| --- |
| 9/11 (plan) | 85 %-90 % por persona; equipo 87,5 % |
| 22/11 (real aprox.) | 85 %-95 % por persona; equipo 90,8 % |
