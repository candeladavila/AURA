# ADR-016: Markdown seguro en la conversación

## Estado

Aceptado. Sustituye al [ADR-009](009-interfaz-conversacion.md).

## Requisitos relacionados

RF-07, RF-09, RNF-01, RNF-09, RNF-10 y RNF-11; issue #191.

## Contexto

El ADR-009 exige representar las respuestas únicamente como texto. Las respuestas de los proveedores incluyen código y formato Markdown que deben ser legibles sin otorgar confianza al contenido generado.

## Decisión

Se mantiene la webview aislada y con política de seguridad de contenido restrictiva del ADR-009. La extensión conserva credenciales, configuración e historial; la webview no recibe claves de API ni el mapeo de secretos. Los prompts se enmascaran localmente antes del envío.

Las respuestas admiten párrafos, encabezados, separadores, citas, listas, énfasis, enlaces HTTP y HTTPS, código en línea y bloques de código. El renderizador construye elementos DOM conocidos y nodos de texto, sin interpretar HTML del proveedor ni introducirlo con `innerHTML`. Los destinos de enlaces se comprueban y las URL con credenciales o esquemas distintos de HTTP y HTTPS se dejan como texto. Los mensajes del usuario siguen siendo texto. La presentación utiliza los colores y la tipografía del tema de VS Code.

No se añade ninguna dependencia: el alcance de formato es limitado y la creación explícita del DOM evita introducir un intérprete de HTML. Las construcciones Markdown no admitidas permanecen como texto, sin ejecutarse.

## Consecuencias

- El código largo debe permitir desplazamiento horizontal y mantener los saltos de línea.
- Deben comprobarse el teclado, el contraste, los temas y las anchuras del panel, además de los intentos de inyección y enlaces inseguros.
- La ampliación del formato requiere sus propias pruebas y una revisión de seguridad.
