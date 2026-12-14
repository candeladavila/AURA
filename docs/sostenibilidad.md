# Sostenibilidad de AURA

Este documento recoge cómo se vigila la salud del proyecto y cómo se financia. Las reglas de decisión están en la [gobernanza](../GOVERNANCE.md).

## Indicadores de deterioro

La persona titular de Coordinación de revisiones ([MAINTAINERS.md](../MAINTAINERS.md#responsables-de-área)) revisa estos indicadores en cada retrospectiva de sprint. Cuando uno se cumple, se abre una issue con el plan para corregirlo y una persona responsable. Si sigue cumpliéndose en la retrospectiva siguiente, se trata como punto propio en la reunión de sprint.

| # | Indicador | Umbral | Cómo se mide |
| :--- | :--- | :--- | :--- |
| 1 | Pull requests sin revisar | Alguna sin primera revisión tras más de 5 días laborables | `gh pr list --search "draft:false review:none created:<$(date -d '7 days ago' +%F)"` (5 días laborables ≈ 7 naturales) |
| 2 | Preguntas sin respuesta | Alguna issue `question` sin respuesta tras más de 3 días laborables | `gh issue list --label question --json number,author,comments,createdAt --jq '.[] \| select(.createdAt < (now - 5*86400 \| todate)) \| select(([.comments[].author.login] - [.author.login]) \| length == 0) \| .number'` (sin comentarios de nadie más que su autor; 3 días laborables ≈ 5 naturales) |
| 3 | CI rota | `develop` en rojo durante más de 24 horas | `gh run list --branch develop` |
| 4 | Conocimiento concentrado | Algún módulo con una sola persona que lo conozca | [Conocimiento por módulo](../MAINTAINERS.md#conocimiento-por-módulo) |
| 5 | Actividad concentrada | Más del 50 % de los commits del último mes son de una sola persona | `git shortlog -sn --no-merges --since="1 month ago" origin/develop` |
| 6 | Releases paradas | Un sprint completo sin publicar ninguna versión | `git tag --sort=-creatordate` |
| 7 | Dependencias vulnerables | Una vulnerabilidad alta o crítica sin resolver durante más de 2 semanas | `npm audit --audit-level=high`, en la raíz y en `backend/` |

## Modelo de negocio

AURA sigue un modelo **open core**: todo el código es abierto bajo [Apache-2.0](../LICENSE) y la extensión funciona completa en local, sin pagar. Lo que se cobra es el servicio que una empresa no quiere montar ni operar por sí misma.

| Plan | Precio | Qué incluye |
| :--- | :--- | :--- |
| **Comunidad** | Gratis | La extensión completa: enmascaramiento de secretos, optimización de prompts, enrutamiento de modelos e historial local. Soporte en issues. |
| **Teams** | ~6 € por usuario y mes | Backend de cuentas alojado y operado por el proyecto, políticas de secretos compartidas por el equipo, informes de detecciones agregados y soporte con respuesta en 1 día laborable. |
| **Enterprise** | A medida | Despliegue del backend en la infraestructura del cliente, contrato de soporte y formación. |

### Por qué este modelo

- **No rompe la promesa de privacidad.** La detección y el enmascaramiento de secretos se hacen siempre en local, en todos los planes. Lo que se paga es la parte que ya es un servicio, el backend de cuentas, que nunca recibe secretos ni prompts: los informes de Teams se construyen con recuentos de detecciones, no con su contenido.
- **Encaja con la arquitectura.** La separación entre la extensión y el backend ([ADR-002](adr/002-arquitectura-cliente-servidor.md), [ADR-010](adr/010-paquete-propio-backend.md)) ya marca dónde termina lo gratuito y empieza el servicio.
- **El código sigue siendo abierto.** Como el backend también es Apache-2.0, cualquiera puede alojarlo por su cuenta. El valor de Teams y Enterprise está en no tener que hacerlo y en el soporte con plazo garantizado.

### Qué nunca será de pago

- La detección y el enmascaramiento de secretos.
- Las correcciones de seguridad.
- Cualquier funcionalidad que hoy funcione en local.

### A qué se destinan los ingresos

A pagar la infraestructura del servicio alojado y el tiempo de los mantenedores en las tareas que menos se ven: revisión, documentación, releases y soporte.
