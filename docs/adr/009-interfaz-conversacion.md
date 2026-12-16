# ADR-009: Webview para la conversación

## Estado

Sustituido por [ADR-016](016-markdown-conversacion.md).

## Requisitos relacionados

- RF-07, RF-09, RNF-01, RNF-09, RNF-10, RNF-11

## Contexto

La conversación debe mostrar prompts y respuestas en orden, informar de fallos y permitir reintentar. Las referencias de chat representan una conversación persistente con un campo de entrada. El ADR-008 reserva los componentes nativos para las vistas de gestión y exige una decisión propia para usar una webview.

## Opciones consideradas

- **Componentes nativos**: heredan accesibilidad y tema, pero no ofrecen un compositor y una conversación continua con respuestas formateadas en la misma vista.
- **Webview**: permite una conversación continua y un compositor, a cambio de mantener la accesibilidad, el tema y el aislamiento del contenido y de los mensajes.

## Decisión

La conversación usa una webview de VS Code. El proceso de la extensión conserva la configuración, las credenciales y el historial; la webview recibe únicamente los mensajes destinados a mostrarse y los estados del flujo. Los prompts se enmascaran localmente antes de enviarse al proveedor. La webview no recibe API Keys ni el mapeo de secretos.

Enter envía el prompt. Cmd+Enter en macOS y Ctrl+Enter en Windows y Linux insertan un salto de línea. El historial del chat usa la misma lista de conversaciones que Inicio y ofrece sus acciones con clic derecho o Mayús+F10. Renombrar cambia solo el título enmascarado y conserva la fecha de actividad. Eliminar requiere confirmación y borra la conversación, sus mensajes, las peticiones asociadas y su mapeo local de secretos.

El contenido de usuario y proveedor se representa como texto, sin ejecutarlo como HTML. La webview restringe sus recursos mediante una política de seguridad de contenido y usa los colores y la tipografía del tema de VS Code.

## Consecuencias

- La conversación puede presentar el estado de envío, el error y el reintento en el mismo lugar.
- Hay que verificar explícitamente teclado, lector de pantalla, temas y anchuras de panel.
- El aislamiento de la webview, la validación de mensajes y la ausencia de credenciales en ella requieren pruebas.
