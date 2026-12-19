# ADR-008: Componentes nativos de VS Code para las vistas de gestión

## Estado

Aceptado. El [ADR-014](014-inicio-visual.md) modifica la presentación de proveedores: la lista y los accesos se muestran en la webview de Inicio, mientras los formularios, confirmaciones y operaciones siguen siendo nativos.

## Requisitos relacionados

- RNF-09, RNF-10, RNF-11
- RF-06, RNF-01, RNF-02

## Contexto

La extensión necesita vistas propias dentro de VS Code (RNF-09, RNF-10): la primera es la gestión de proveedores de IA de HU09 (RF-06), y después vendrán el selector de modelos y el historial. La vista de proveedores recibe API Keys, que nunca pueden mostrarse ni quedar en claro fuera de la operación que las usa (RNF-01, RNF-02 y ADR-004).

La Extension API ofrece dos formas de construir interfaz:

- **Componentes nativos:** `TreeView` en la barra lateral, `QuickPick` e `InputBox` (incluido el modo contraseña), diálogos modales, notificaciones, `withProgress` y mensajes de bienvenida de las vistas (`viewsWelcome`).
- **Webviews:** una página HTML aislada dentro del editor, que se comunica con la extensión mediante mensajes.

Hay que elegir antes de diseñar e implementar la vista de proveedores (HU09-T02 y HU09-T07), y conviene que el resto de vistas de gestión sigan el mismo criterio.

## Opciones consideradas

- **Componentes nativos (`TreeView` + `QuickPick` / `InputBox`)**: heredan el tema, el teclado, la accesibilidad y el aspecto del editor sin código propio. El modo contraseña de `InputBox` oculta la clave al escribirla, y la clave nunca sale del proceso de la extensión. Se prueban con dobles de la API de VS Code. A cambio, editar varios campos a la vez es menos cómodo: cada dato se pide en un paso, y los errores de validación se muestran campo a campo.
- **Webview con formulario**: permite un formulario completo con todos los estados en una pantalla. A cambio, exige HTML, CSS y JavaScript propios, una política de seguridad de contenido, paso de mensajes y adaptar los estilos a los temas a mano, porque el kit oficial de componentes para webviews ya no se mantiene. Además, la API Key tendría que cruzar al webview y vivir en su DOM, una superficie más que proteger. Es más difícil de probar y no cabe en la estimación de HU09-T07.
- **Híbrida (`TreeView` para la lista y webview para el formulario)**: mejora la edición, pero arrastra casi todo el coste y el riesgo del webview para una sola pantalla.

## Decisión

Las vistas de gestión de la extensión se construyen con componentes nativos de VS Code. La extensión añade un contenedor **AURA** a la barra de actividad, donde vive la vista de proveedores y donde se añadirán las siguientes vistas de gestión.

La gestión de proveedores usa un `TreeView` para la lista, `QuickPick` e `InputBox` en varios pasos para el alta y la edición, un diálogo modal para confirmar la eliminación, `withProgress` para los estados de carga, `viewsWelcome` para los estados vacío y de error, y notificaciones para los resultados. El diseño detallado está en [`docs/ui/hu09-gestion-proveedores.md`](../ui/hu09-gestion-proveedores.md).

Un webview solo se usa cuando el contenido no se puede representar con componentes nativos (por ejemplo, respuestas con formato o la comparación de prompts de RF-10), y esa decisión se registra en un ADR propio.

## Consecuencias

- La interfaz se adapta sola a los temas claro, oscuro y de alto contraste, y se puede usar entera con el teclado y con lector de pantalla.
- Las API Keys se escriben en un campo oculto y no entran en ningún HTML.
- El alta y la edición se hacen en varios pasos, y cada paso necesita un botón **Atrás** y conservar lo ya elegido.
- Las vistas de selector de modelos e historial (RNF-10) parten de este criterio. Si alguna necesita un webview, lo justifica en un ADR nuevo.
- Siguiendo la regla de los ADR, la pull request de HU09-T07 pasa este ADR a `Aceptado`.
