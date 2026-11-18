# AURA — Referencias visuales del Sprint 1

Borradores estáticos para la skill `ui-from-image`. 26 estados funcionales y 4 referencias de composición. No son capturas de la extensión implementada. El logo es provisional; los proveedores y mensajes son datos ficticios.

## Regla prioritaria: tema de VS Code

Las imágenes son autoridad para estructura, proporciones, orden, densidad, jerarquía y componentes, **no para copiar colores RGB**. Si la regla de coincidencia de color de `ui-from-image` entra en conflicto con el tema de VS Code, prevalece la adaptación al tema. No hardcodear los colores de los ejemplos.

- Fondo panel: `--vscode-sideBar-background`; editor: `--vscode-editor-background`.
- Texto: `--vscode-foreground`, `--vscode-descriptionForeground`.
- Bordes: `--vscode-sideBar-border`, `--vscode-panel-border`, `--vscode-input-border`, `--vscode-contrastBorder`.
- Campos: `--vscode-input-background`, `--vscode-input-foreground`, `--vscode-input-placeholderForeground`.
- Hover y selección: `--vscode-list-hoverBackground`, `--vscode-list-activeSelectionBackground`, `--vscode-list-activeSelectionForeground`.
- Foco: `--vscode-focusBorder`.
- Errores/avisos: `--vscode-errorForeground`, `--vscode-editorWarning-foreground`; éxito: `--vscode-testing-iconPassed`.
- Tipografía: `--vscode-font-family`, `--vscode-font-size`, `--vscode-font-weight`; código: `--vscode-editor-font-family`.
- Acento verde AURA provisional: ajustar al contraste; si no es accesible usar el color del tema (`--vscode-button-background` / `--vscode-button-foreground`).
- Actualizar automáticamente al cambiar el tema, incluyendo temas personalizados y alto contraste.
- Panel izquierdo: Inicio, Proveedores, Historial. Pestañas pasan a desplegable según ancho disponible del contenedor (no ancho de ventana). Chat derecho, una conversación activa. No suplantar chrome de VS Code desde la webview.
- Codicons en implementación; pictogramas de los PNG son aproximaciones.
- Referencias de panel: 400 × 850 CSS px (PNG 800 × 1700). Composición: 1440 × 900 CSS px (PNG 2880 × 1800). Estrecho: 270 × 850 CSS px. Los paneles deben desplazarse de forma independiente.
- No usar secretos reales en referencias, registros o historial; el estado de restauración es conceptual y no muestra ningún secreto.
- Las vistas de inicio, feedback de enmascaramiento y selección básica de proveedor son decisiones UX; no introducen el Modo Auto, optimización, auditoría avanzada, ni cuentas.

## Índice

- `01-inicio/V01-primera-instalacion.png`
- `01-inicio/V02-inicio-configurado.png`
- `02-chat/V03-sin-proveedor.png`
- `02-chat/V04-chat-vacio.png`
- `02-chat/V05-conversacion-activa.png`
- `02-chat/V06-procesando.png`
- `02-chat/V07-error-reintento.png`
- `02-chat/V08-historial-vacio.png`
- `02-chat/V09-historial.png`
- `02-chat/V10-conversacion-recuperada.png`
- `03-seguridad/V11-enmascaramiento.png`
- `03-seguridad/V12-respuesta-restaurada.png`
- `04-proveedores/V13-listado-vacio.png`
- `04-proveedores/V14-listado.png`
- `04-proveedores/V15-carga.png`
- `04-proveedores/V16-error.png`
- `04-proveedores/V17-alta.png`
- `04-proveedores/V18-edicion.png`
- `04-proveedores/V19-validacion.png`
- `04-proveedores/V20-confirmar-eliminar.png`
- `04-proveedores/V21-guardado.png`
- `04-proveedores/V22-eliminado.png`
- `04-proveedores/V23-comprobando-conexion.png`
- `04-proveedores/V24-conexion-exitosa.png`
- `04-proveedores/V25-api-key-invalida.png`
- `04-proveedores/V26-error-red.png`

## Composición y temas

- `00-composicion/inicio-dark.png`
- `00-composicion/inicio-light.png`
- `00-composicion/inicio-sage.png` (ejemplo de tema personalizado)
- `00-composicion/inicio-estrecho.png`

## Instrucción para Codex

Usa `skills/ui-from-image/SKILL.md` con las referencias de la vista correspondiente y este README. Implementa solo el contenido de la extensión. Valida diferentes anchos de panel y temas claro, oscuro, personalizado y alto contraste. Mantén la estructura de las imágenes sin copiar su paleta fija.

## Prototipos de alta fidelidad (prioridad y límites)

Los cuatro PNG de `05-alta-fidelidad/` complementan las 30 maquetas iniciales. Son conceptuales, no capturas reales de una implementación. Usar estos PNG para la estética general y los V01–V26 para cubrir los estados funcionales. Ante discrepancias, este documento y las decisiones siguientes prevalecen sobre cualquier PNG.

- `05-alta-fidelidad/01-inicio-configurado.png`: V02, composición general.
- `05-alta-fidelidad/02-primera-instalacion.png`: V01 y V03.
- `05-alta-fidelidad/03-chat-activo.png`: V05 y aviso de V11.
- `05-alta-fidelidad/04-gestion-de-proveedores.png`: V14 y V18.

### Decisiones del Grill Me

1. Estética minimalista tecnológica e integración nativa en VS Code; panel de gestión izquierdo y chat derecho; editor central libre para el código.
2. Inicio mixto: primero todos los proveedores en una tarjeta común, con resultado de su última comprobación (no monitorización permanente); después hasta cinco conversaciones recientes con título y última actividad, sin una tarjeta por conversación.
3. Acciones integradas en las cabeceras de cada sección: añadir proveedor, nuevo chat; acceso contextual al historial completo. No duplicar botones en footer, aunque aparezcan en los prototipos de alta fidelidad.
4. Pestañas Inicio, Proveedores, Historial; sustituir por desplegable cuando no quepan en el propio panel, conservando selección y navegación por teclado. Usar consultas de contenedor o medición del espacio disponible; no escalar toda la UI.
5. Logo y nombre compactos durante uso normal. Primera instalación con logo protagonista y tres pasos inline: configurar proveedor, comprobar conexión, iniciar conversación. No introducir un asistente obligatorio de múltiples pantallas. Logo final pendiente: símbolo abstracto monocromático, simple, radial/fluido, sin obligación de incluir una A; los símbolos de los PNG son provisionales.
6. Heredar tipografía, tamaño y preferencias del editor; monoespaciada para código. Espaciado 4/8/12/16/24 px como guía, bordes sutiles, sin sombras decorativas. Codicons monocromáticos; marcas de proveedor opcionales si hay activos adecuados.
7. Verde corporativo como acento, adaptado a contraste; todos los demás colores vinculados al tema activo, con cambios en vivo y soporte de alto contraste. No copiar el verde de fondo del ejemplo como paleta fija. El color no debe ser el único indicador de estado.
8. Escudo discreto con tooltip sobre el enmascaramiento local, no etiqueta de garantía de seguridad absoluta. Chat con aviso desplegable contextual cuando se detecten coincidencias; mostrar solo tipo, cantidad y marcadores sin valores originales. No añadir escaneo de archivos ni auditoría avanzada por lo que pueda sugerir una imagen.
9. Una conversación activa, cambiar desde inicio/historial recupera el contenido local. Historial completo: título, proveedor, última actividad y acciones respaldadas por el alcance. Usuario en burbuja discreta, IA sobre fondo nativo, bloques de código; selector básico de proveedor en el compositor. No asumir acciones de edición de archivos, adjuntos ni selector avanzado de modelos por los iconos ilustrativos.
10. HU02/HU03/HU09: errores de red y autenticación diferenciados, reintento, credenciales siempre enmascaradas en gestión, persistencia segura. No mostrar control para revelar la clave guardada. Los campos precisos del formulario deberán ajustarse al contrato de almacenamiento aprobado y no al ejemplo ficticio de la imagen.

### Control de calidad y alcance

Estas 34 imágenes cubren el inventario como referencias: 26 estados, 4 composiciones y 4 prototipos de mayor fidelidad. No significa que todos los estados estén aprobados a alta fidelidad ni que se haya implementado o probado la extensión. Verificar los estados y la adaptación real a temas en VS Code. No imitar las barras, terminal, menús o marcas de otras extensiones del IDE. Las fechas, nombres, conversaciones, código y estados de conexión son ilustrativos. La interfaz debe usar datos reales en ejecución. No añadir funciones fuera del Sprint 1. No aplicar las reglas de anchura de una web de 1900 px de la skill al panel lateral; comprobar dimensiones efectivas del panel, con desplazamiento independiente, sin recortes ni desbordamientos.
