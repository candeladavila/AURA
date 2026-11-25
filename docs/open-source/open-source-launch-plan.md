# P9 · Plan integrado de apertura

Propuesta; no autoriza cambiar la visibilidad ni publicar versiones.

## Acuerdo propuesto

Núcleo completo abierto, Apache-2.0, comité de tres mantenedores y servicios opcionales. Primera versión para desarrolladores, sin cuentas, optimización ni enrutado automático.

Detalle: [estrategia](open-source-strategy.md), [técnica](technical-readiness.md), [comunidad](community-readiness.md) y [gobernanza](governance-and-sustainability.md).

## Roadmap

| Momento | Acción | Responsable |
| --- | --- | --- |
| Antes de abrir | Auditar historial y referencias; tratar hallazgos y vulnerabilidades críticas. | B |
| Antes de abrir | Confirmar derechos, aplicar licencia y avisos; completar README, contribución, conducta y reporte privado. | C |
| Antes de abrir | Designar comité, administradores y suplentes; validar alcance. | D + A |
| Primera publicación | Tras cerrar bloqueos: revisión independiente, CI verde y VSIX probado. Publicar versión inicial mediante PR de `develop` a `main`, etiqueta y release, según CONTRIBUTING; abrir repositorio. | Comité + B |
| Primera publicación | Documentación, tres issues iniciales y anuncio con límites. Issues para soporte; Discussions para debate. | A + C |
| Después | Triage semanal, revisión de PRs y dependencias; releases por `develop` → `main`; evaluación mensual. | Mantenedores rotatorios |

A-D son los equipos de P9: asignar personas antes de ejecutar. Sin fecha fija; los bloqueos determinan la apertura.

## Cuatro indicadores de salud

| Indicador | Problema | Actuación |
| --- | --- | --- |
| Primera respuesta humana: mediana >7 días | Desatención | Rotar triage y reducir trabajo abierto. |
| Una persona aporta >70 % de PRs integradas en 90 días | Dependencia | Formar suplentes y repartir módulos. |
| Ninguna primera PR integrada en 60 días tras difusión | Onboarding difícil | Mejorar guía y acompañar primeras PRs. |
| Más de 30 días sin revisar dependencias | Mantenimiento insuficiente | Reservar turno y atender alertas. |

## Cierre

- **¿Preparado hoy?** No: faltan licencia, auditoría completa, flujo integrado y responsables.
- **Principal riesgo:** exponer secretos históricos y perder confianza.
- **Primera tarea mañana:** auditar historial y las dos alertas críticas.
- **Posible fracaso:** abandono, promesas excesivas o contribuciones sin respuesta.
