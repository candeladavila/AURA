# TG02 - Recopilación de tiempos y control del flujo interno (Sprint 1)

Issue: #20 · Sprint 1 (9/11 - 22/11/2026) · Calculado el 27/11/2026.

Resultados para los indicadores 2, 3, 5 y 6 y la proyección del indicador 1. El indicador 4 lo calcula TG03.

## 1. Fechas y bloqueos

Tiempo de ciclo en días laborables entre inicio y fin. Bloqueo en horas. «Habilitadora» indica si otras tareas del plan dependen de ella.

| Tarea | Resp. | Inicio | Fin | Ciclo (d) | Bloqueo (h) | Causa del bloqueo | Habilitadora |
|-------|-------|:------:|:---:|:---------:|:-----------:|-------------------|:------------:|
| HU02-T01 Comunicación | Fernando | 9/11 | 12/11 | 3 | 0 | | Sí (HU02-T03, HU09-T05) |
| HU02-T02 Persistencia de chats | Miguel | 9/11 | 12/11 | 3 | 20 | Decidir cómo proteger los prompts guardados (acta 12/11) | No |
| HU02-T03 Pruebas de envío | Candela | 10/11 | 13/11 | 3 | 36 | Espera a HU02-T01 | No |
| HU03-T01 Patrones | Gonzalo | 9/11 | 11/11 | 2 | 0 | | Sí (HU03-T02) |
| HU03-T02 Detección | José Carlos | 10/11 | 13/11 | 3 | 24 | Espera a los patrones de HU03-T01 | Sí (HU03-T03, T04, T05) |
| HU03-T03 Mapeo | Carlos | 10/11 | 16/11 | 4 | 30 | Espera al marcador real de HU03-T02 (acta 12/11) | Sí (HU03-T04) |
| HU03-T04 Pruebas enmascarado | Gonzalo | 16/11 | 18/11 | 2 | 0 | | No |
| HU03-T05 Pruebas con dataset | Carlos | 13/11 | 17/11 | 2 | 0 | | No |
| HU09-T01 Diseño almacenamiento | Ignacio | 10/11 | 25/11 | 11 | no desglosado | PR integrada el 25/11, tras el fin del sprint (ClickUp) | Sí (HU09-T03, T04) |
| HU09-T02 Diseño de la UI | José Javier | 9/11 | 11/11 | 2 | 0 | | Sí (HU09-T07) |
| HU09-T03 Backend CRUD | José Carlos | 11/11 | 17/11 | 4 | 20 | Concretar edición y borrado con el diseño de almacenamiento (acta 12/11) | Sí (HU09-T06, T07) |
| HU09-T04 Cifrado y almacenamiento | Ignacio | 13/11 | 18/11 | 3 | 12 | Acordar primero el modelo (acta 12/11) | Sí (HU09-T06) |
| HU09-T05 Conectividad | Candela | 13/11 | 19/11 | 4 | 24 | Esperar la recuperación segura de la clave (HU09-T04) | Sí (HU09-T06) |
| HU09-T06 Pruebas de proveedores | Fernando | 17/11 | 20/11 | 3 | 44 | Espera a CRUD, cifrado y conectividad (acta 12/11) | No |
| HU09-T07 UI de gestión | José Javier | 11/11 | 19/11 | 6 | 36 | Espera al backend CRUD (acta 12/11) | No |

## 2. Indicador 1: Grado de cumplimiento de HUs

Comprometidas: HU02, HU03 y HU09 (plan P4). Umbrales: ≥ 85 % aceptable, 70-84 % requiere atención, < 70 % crítico.

| Día | HUs completadas | Valor |
|-----|-----------------|-------|
| Vie 13/11 (mitad de sprint) | 1 de 3 (HU02) | 33 %. **Proyección: 67 %**, con HU02 y HU03 encaminadas y HU09 con 6 de 7 tareas pendientes |
| Vie 20/11 | 2 de 3 (HU02 y HU03) | 67 % |
| Dom 22/11 (fin de sprint) | 2 de 3 | **67 % (crítico)** |
| Mié 25/11 | 3 de 3 (HU09-T01 integrada) | 100 % |
| Vie 27/11 | 3 de 3 (cierre en ClickUp) | 100 % |

Al terminar el sprint HU09 no estaba completa, porque HU09-T01 se integró el 25/11. Las tres HUs constan como cerradas en ClickUp el 27/11.

## 3. Indicador 2: Avance en HUs de alto riesgo

De las HUs comprometidas, solo HU03 es de alto riesgo («muy arriesgado»); HU02 y HU09 están clasificadas como poco arriesgadas. Son 5 tareas. La clasificación sale de la priorización escrita en la descripción de cada HU (`Resumen Sprint 1`); el campo personalizado `Priorización` está obsoleto y no se usa.

| Día | Tareas completadas | Valor |
|-----|--------------------|-------|
| Mar 10/11 | 0 de 5 | 0 % |
| Vie 13/11 (≈ 50 % del sprint) | 2 de 5 (T01, T02) | **40 %**, justo en el umbral de alerta (< 40 % activa la alerta) |
| Mar 17/11 | 4 de 5 (T01, T02, T03, T05) | 80 % |
| Vie 20/11 | 5 de 5 | 100 % |

## 4. Indicador 3: Desviación del esfuerzo

Margen aceptable: de −15 % a +15 %. Se calcula sobre las tareas terminadas a cada fecha, con los tiempos de la sección 2 de `TG01-auditoria-backlog.md`.

| Día | Estimado | Real aprox. | Valor |
|-----|:--------:|:-----------:|-------|
| Vie 13/11 (6 tareas terminadas) | 18 h | 19 h | +5,6 % |
| Vie 20/11 (14 tareas) | 42 h | 44 h | +4,8 % |
| Vie 27/11 (15 de desarrollo y TG01) | 45,5 h | 48 h | **+5,5 %** |

Las tareas por encima del +15 % son HU02-T01 (+17 %), HU09-T07 (+17 %) y TG01 (+33 %).

## 5. Indicador 5: Tiempo de ciclo y bloqueo

Ciclo ≤ 3 días aceptable. Bloqueo < 24 h aceptable, 24-48 h requiere seguimiento, > 48 h en tarea habilitadora requiere actuación.

| Día | Tareas terminadas | Ciclo medio | Bloqueo máximo |
|-----|:-----------------:|:-----------:|:--------------:|
| Vie 13/11 | 6 | 2,7 d | 36 h |
| Vie 20/11 | 14 | 3,1 d (10 de 14 con ciclo ≤ 3 d) | 44 h |
| Vie 27/11 | 15 | 3,7 d | 44 h (+ HU09-T01 sin desglosar) |

- Bloqueos de 24-48 h que requieren seguimiento: HU02-T03 (36 h), HU03-T02 (24 h), HU03-T03 (30 h), HU09-T05 (24 h), HU09-T06 (44 h) y HU09-T07 (36 h).
- Ninguna tarea habilitadora superó las 48 h de bloqueo, salvo HU09-T01, cuyo bloqueo no se ha podido desglosar.
- Ciclos por encima de 3 días: HU03-T03 (4), HU09-T03 (4), HU09-T05 (4), HU09-T07 (6) y HU09-T01 (11, la única que cerró fuera del sprint).
- La cadena HU03-T01 → T02 → T03 → T04 fue la que más tiempo acumuló esperando dependencias.

## 6. Indicador 6: Equilibrio de carga

Carga = esfuerzo asignado + 0,5 h por revisión, sobre la capacidad de cada persona. Rangos: 80-100 % aceptable, 101-115 % seguimiento, > 115 % sobrecarga, < 65 % infrautilización.

| Persona | Capacidad | Carga planificada (9/11) | Carga real aprox. (22/11) |
|---------|:---------:|:------------------------:|:-------------------------:|
| Miguel | 8 h | 7 h (88 %) | 7,5 h (94 %) |
| Gonzalo | 8 h | 7 h (88 %) | 7 h (88 %) |
| Carlos | 13 h | 11 h (85 %) | 11 h (85 %) |
| José Javier | 10 h | 8,5 h (85 %) | 9 h (90 %) |
| Ignacio | 9 h | 8 h (89 %) | 8,5 h (94 %) |
| Fernando | 8 h | 7 h (88 %) | 7,5 h (94 %) |
| José Carlos | 10 h | 9 h (90 %) | 9,5 h (95 %) |
| Candela | 10 h | 9 h (90 %) | 9 h (90 %) |
| **Equipo** | 76 h | 66,5 h (87,5 %) | 69 h (90,8 %) |

Todos los miembros quedan en el rango aceptable. En la carga real aproximada, las tareas de gestión abiertas (TG02-TG05) cuentan con su estimación, y 5 personas rozan o superan el 90 % del acuerdo de trabajo. No hay infrautilizados ni sobrecargados, así que no hace falta redistribuir.

## 7. Conclusiones y acciones

- La desviación de esfuerzo global es baja (+5,5 %); las estimaciones del plan fueron razonables.
- El punto débil fue el flujo: bloqueos de 24-44 h en seis tareas por dependencias de HU03 y de HU09, y HU09-T01 cerrada fuera del sprint, lo que dejó el cumplimiento de HUs en el 67 % al terminar.
- Acciones propuestas para el siguiente sprint:
  - Revisar las PR de tareas habilitadoras en menos de 24 h.
  - Usar mocks de las tareas habilitadoras cuando el bloqueo supere las 24 h.
