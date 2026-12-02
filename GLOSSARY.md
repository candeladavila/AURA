# AURA

AURA es una extensión de VS Code que hace de intermediario entre el desarrollador y los proveedores de IA. Este glosario fija el vocabulario común del proyecto.

## Language

### Seguridad

**Secreto**:
Cualquier credencial o dato sensible detectado en un prompt o en código del usuario.
_Avoid_: Credencial, dato sensible, token (como término genérico)

**Enmascarado**:
Sustituir un secreto por un marcador antes de enviar el prompt al proveedor.
_Avoid_: Ofuscación, censura, redacción

**Marcador**:
El texto que ocupa el lugar de un secreto en el prompt enmascarado, por ejemplo `<SECRET_1>`.
_Avoid_: Placeholder, token

**Mapeo**:
La relación entre los marcadores de un chat y los valores reales de sus secretos. Permite mostrar el valor real al usuario y caduca a los 30 días sin actividad del chat.
_Avoid_: Diccionario, tabla de secretos

**Desenmascarado**:
Mostrar al usuario el valor real de un secreto en lugar de su marcador, usando el mapeo. Nunca ocurre antes de enviar el prompt.
_Avoid_: Revertir, descifrar

**Incidencia de secreto**:
El registro de un secreto interceptado en una petición: usuario y tipo de secreto, nunca su valor.
_Avoid_: Incidencia (sin más), alerta, leak

**Informe de vulnerabilidades**:
El aviso que acompaña a la respuesta cuando se detectan secretos o vulnerabilidades en el código enviado.
_Avoid_: Alerta de seguridad

### Interacción con la IA

**Prompt**:
El texto que el desarrollador escribe para el modelo.
_Avoid_: Consulta, mensaje (como sinónimo)

**Prompt optimizado**:
La versión del prompt mejorada por AURA antes de enviarla. Se conserva junto al prompt original para compararlos.
_Avoid_: Prompt mejorado, reescrito

**Petición**:
Un prompt procesado de principio a fin: enmascarado, optimizado, enrutado y enviado. Cada petición queda registrada en el historial.
_Avoid_: Request, llamada

**Chat**:
La conversación persistente entre el usuario y un modelo, formada por varias peticiones.
_Avoid_: Sesión de chat, conversación

**Sesión**:
El periodo autenticado de un usuario en el backend de cuentas, desde que inicia sesión hasta que la cierra o caduca. No tiene relación con los chats.
_Avoid_: Sesión de chat, login

**Proveedor**:
Un servicio de IA externo configurado por el usuario con su API Key.
_Avoid_: Vendor, servicio de IA

**Modelo**:
Un modelo concreto de un proveedor al que se envía una petición.
_Avoid_: LLM (cuando se habla de un proveedor externo)

**Modo auto**:
Funcionamiento en el que AURA elige proveedor y modelo según el tipo de consulta, el coste y las capacidades.
_Avoid_: Enrutamiento automático, auto-routing

**Nivel (del enrutador)**:
Cada una de las tres etapas encadenadas del modo auto: nivel 0 (reglas), nivel 1 (embeddings y KNN) y nivel 2 (LLM local).
_Avoid_: Capa, fase
