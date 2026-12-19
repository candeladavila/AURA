# ADR-014: Resumen visual de Inicio

## Estado

Aceptado

## Requisitos relacionados

RNF-09, RNF-10, RNF-11, RF-06, RNF-01 y RNF-02; issue #177.

## Contexto

Las referencias de Inicio describen una composición de navegación, marca, estados de proveedores y conversaciones recientes que no puede reproducirse con las listas nativas de VS Code. El ADR-008 exige componentes nativos para las vistas de gestión y permite una webview cuando los componentes nativos no representan el contenido, previa decisión específica.

## Decisión

El resumen de Inicio se representa mediante una webview en el contenedor AURA, con la estructura de las referencias y colores y tipografía del tema activo. Recibe el nombre y estado de cada proveedor y el identificador, título enmascarado y fecha de cada conversación. La navegación presenta la lista de proveedores en la webview; probar, editar y eliminar siguen usando los comandos y flujos nativos del ADR-008, igual que las acciones de cuenta; ninguna credencial se introduce ni se muestra en el HTML.

La vista usa política de seguridad de contenido, escapa los datos y únicamente puede solicitar acciones permitidas. Inicio muestra hasta cinco conversaciones recientes y «Mostrar más» abre la pestaña Historial, que lista las conversaciones guardadas. Ambas permiten abrirlas en el chat lateral y ofrecen renombrar y eliminar desde el menú contextual. El formulario y la confirmación usan los diálogos nativos de VS Code. Los títulos se enmascaran antes de guardarse y las vistas comparten los mismos datos. La vista nativa de peticiones conserva su acceso y sus filtros.

La vista nativa de proveedores se conserva registrada y oculta para mantener su implementación y sus comandos durante esta transición; no constituye un segundo acceso visible. Las operaciones de gestión se abren desde Inicio y siguen usando los flujos nativos. Las pruebas del árbol conservado cubren su implementación interna; las pruebas de Inicio comprueban además el contrato con esos comandos.

Continuar sin cuenta se recuerda entre reinicios. Configurar correctamente el primer proveedor desde la bienvenida también activa y guarda ese modo; cancelar el alta mantiene la bienvenida. Consultar el estado de sesión al abrir Inicio usa la misma validación local que los comandos de cuenta: si cambia el origen configurado, la sesión del origen anterior se elimina conforme al funcionamiento existente.

## Consecuencias

Se modifica parcialmente el alcance del ADR-008 para permitir esta vista de resumen; sus decisiones sobre credenciales y formularios siguen vigentes; la lista de proveedores se presenta en Inicio para evitar desplegables duplicados. La webview debe verificarse en diferentes anchos, temas y con teclado, y mantener sus estados sincronizados con los datos reales.
