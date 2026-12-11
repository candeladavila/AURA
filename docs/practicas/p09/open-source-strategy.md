# P9 · Estrategia de apertura

Propuesta · 25/11/2026 · [Tarea #41](https://github.com/candeladavila/AURA/issues/41).

## Objetivo y comunidad

Abrir AURA para auditar su protección local de secretos y mantenerla más allá de la asignatura. Buscamos desarrolladores de VS Code, especialistas en seguridad y colaboradores que aporten patrones y pruebas sintéticas.

## Alcance

- **Publicar:** núcleo completo de la extensión, adaptadores, tests y documentación técnica.
- **Excluir:** credenciales, chats reales, bases locales, datos personales y exportaciones internas. Revisar permisos del material docente, imágenes y skills de terceros antes de incluirlos.
- Cada usuario aporta su API Key y paga su proveedor.

## Madurez y barreras

Prototipo con envío HTTPS, detección y persistencia probados. Faltan chat integrado, gestión completa de proveedores, avisos de retención y empaquetado. Cuentas, optimización y enrutado automático quedan fuera de la primera versión.

El repositorio es privado y declara `UNLICENSED`. El README mezcla funciones previstas y disponibles; usarlo todavía exige conocer contratos internos.

## Tres prioridades

1. Auditar secretos, historial y dependencias.
2. Acordar Apache-2.0 y documentar un recorrido reproducible.
3. Repartir mantenimiento y preparar tres tareas iniciales.

**Riesgo:** prometer más de lo disponible. **Acción:** primera versión para desarrolladores, con alcance limitado y explícito.
