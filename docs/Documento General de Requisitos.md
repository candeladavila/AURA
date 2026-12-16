## **Índice de Requisitos**

1. **Requisitos Funcionales (RF)**  
   * **1.1. Gestión de Usuarios, Autenticación y Cuenta** (`RF-01` a `RF-05`)  
   * **1.2. Configuración de Proveedores y Selección de Modelos** (`RF-06` a `RF-08`)  
   * **1.3. Interacción con IA y Optimización de Prompts** (`RF-09` a `RF-10`)  
   * **1.4. Seguridad, Enmascaramiento de Secretos y Alertas** (`RF-11` a `RF-13`)  
   * **1.5. Auditoría, Registro e Historial** (`RF-14` a `RF-15`)  
2. **Requisitos No Funcionales (RNF)**  
   * **2.1. Seguridad y Privacidad de Datos** (`RNF-01` a `RNF-06` y `RNF-13`)  
   * **2.2. Arquitectura, Almacenamiento e Integración** (`RNF-07` a `RNF-09`)  
   * **2.3. Usabilidad e Interfaz (UI/UX)** (`RNF-10` a `RNF-11`)  
   * **2.4. Eficiencia y Optimización de Recursos** (`RNF-12`)  
3. **Matriz de Trazabilidad e Incidencias Detectadas**

## **1\. Especificación de Requisitos Funcionales (RF)**

### **1.1. Gestión de Usuarios, Autenticación y Cuenta**

* **RF-01: Registro de usuario** *(Origen: HU01)* El sistema deberá permitir el registro de nuevos usuarios almacenando su información de perfil y credenciales de acceso en la base de datos de usuarios.  
* **RF-02: Inicio y cierre de sesión** *(Origen: HU01)* El sistema deberá permitir a los usuarios registrados iniciar sesión verificando sus credenciales y cerrar su sesión activa, manteniendo el vínculo con su perfil y sus sesiones de IA.  
* **RF-03: Modificación de datos de la cuenta** *(Origen: HU08)* El sistema deberá permitir al usuario autenticado consultar sus datos actuales y modificar su nombre, apellidos, correo electrónico y contraseña, notificando mediante mensajes de éxito o error el resultado de la operación.  
* **RF-04: Recuperación de contraseña** *(Origen: HU13)* El sistema deberá proporcionar un flujo de recuperación de credenciales mediante un endpoint específico y el envío de un correo electrónico al usuario en caso de pérdida de contraseña.  
* **RF-05: Eliminación y desvinculación de cuenta** *(Origen: HU06)* El sistema deberá permitir al usuario solicitar la baja de su cuenta tras validar su identidad/sesión, procediendo a eliminar sus credenciales y a eliminar o anonimizar sus chats y datos asociados.

### **1.2. Configuración de Proveedores y Selección de Modelos**

* **RF-06: Gestión CRUD de proveedores de IA** *(Origen: HU09)* El sistema deberá permitir al usuario añadir, consultar, modificar y eliminar la configuración y suscripciones de sus proveedores de IA (incluyendo API Keys), validando los campos y comprobando la conectividad con el proveedor configurado.  

  Para los proveedores con un informe de costes compatible, podrá consultar el gasto mensual publicado de la organización o de una API key identificada por el proveedor y compararlo con un presupuesto explícito del mismo ámbito y moneda. Las credenciales opcionales de facturación se guardarán cifradas y separadas de las claves de chat.
* **RF-07: Selección manual de proveedor/modelo de IA** *(Origen: HU07)* El chat deberá permitir al usuario seleccionar el modo manual y elegir tanto el proveedor disponible como el modelo que procesará sus interacciones.
* **RF-08: Enrutamiento y selección automática de modelo ("Modo Auto")** *(Origen: HU12 y HU14 — Propuesta de fusión)* El chat deberá permitir seleccionar el modo automático. En este modo, el sistema clasificará la consulta y elegirá el proveedor y modelo más adecuados entre los disponibles, según coste y capacidades, mediante una arquitectura de decisión multinivel (Nivel 0: reglas de selección de palabras; Nivel 1: embeddings \+ KNN; Nivel 2: modelo local LLM).
* **RF-16: Avisos de saldo y límites** El chat deberá avisar cuando el saldo disponible de la cuenta del proveedor sea bajo o se acerquen los límites de uso del modelo, siempre que el proveedor facilite información fiable; si no está disponible, deberá indicarlo sin presentar cifras supuestas.
* **RF-17: Acceso mediante suscripciones** El sistema deberá contemplar el uso de suscripciones existentes de ChatGPT, Claude y Gemini cuando un mecanismo oficial permita utilizar la cuota del plan en el chat de AURA. El uso del plan requiere el consentimiento de la cuenta elegible y una selección explícita en el chat. Al usar una API Key se informará antes del primer envío sobre las limitaciones, la cuenta o proyecto al que se atribuye el consumo y su facturación independiente. Los créditos de API reclamados en planes elegibles se aplican a través de la API Key de la cuenta o proyecto que los recibe. [Decisión por proveedor](investigacion/hu09-t13-suscripciones-proveedores.md).

### **1.3. Interacción con IA y Optimización de Prompts**

* **RF-09: Envío de prompts y recepción de respuestas** *(Origen: HU02 \- `869f9xg9c`)* El sistema deberá gestionar sesiones de chat, permitiendo al usuario enviar prompts al proveedor de IA seleccionado y recibir su respuesta, persistiendo las conversaciones localmente.  
* **RF-10: Optimización y comparación de prompts** *(Origen: HU05 y HU02)* El sistema deberá transformar y mejorar automáticamente el prompt del usuario antes de su envío para aumentar la eficiencia de la respuesta, permitiendo al usuario visualizar y comparar el prompt original frente al prompt optimizado.

### **1.4. Seguridad, Enmascaramiento de Secretos y Alertas**

* **RF-11: Detección y enmascaramiento automático de secretos** *(Origen: HU03)* El sistema deberá analizar el código o texto del usuario mediante patrones de detección para identificar credenciales o datos sensibles y ocultarlos automáticamente antes de enviar el prompt al proveedor de IA.  
* **RF-12: Mapeo interno y reversión de enmascarado** *(Origen: HU03)* El sistema deberá almacenar un mapeo interno temporal de los datos enmascarados para poder revertir la ocultación cuando sea necesario en el flujo de respuesta local.  
* **RF-13: Generación de alertas e informes de vulnerabilidades en código** *(Origen: HU10)* El sistema deberá adjuntar a la respuesta del LLM un informe/alerta dirigido al desarrollador cuando se detecten secretos o vulnerabilidades en el código enviado, detallando el tipo de vulnerabilidad, su ubicación aproximada y el enmascaramiento aplicado.

### **1.5. Auditoría, Registro e Historial**

* **RF-14: Registro de secretos interceptados** *(Origen: HU04)* El sistema deberá registrar las incidencias de secretos interceptados asociadas a su usuario. Cada usuario autenticado podrá ver sus propias incidencias con la fecha, la hora y el tipo de credencial detectada, y filtrarlas por fecha para monitorizar el nivel de riesgo.
* **RF-15: Historial y filtrado de peticiones del desarrollador** *(Origen: HU11)* El sistema deberá registrar automáticamente cada petición procesada (fecha, modelo empleado, consumo de tokens y resumen de detecciones) y ofrecer al usuario una vista ordenada cronológicamente con filtros por modelo/proveedor y por presencia de información sensible.

## **2\. Especificación de Requisitos No Funcionales (RNF)**

### **2.1. Seguridad y Privacidad de Datos**

* **RNF-01: No exposición de secretos en texto plano (Zero-Leakage)** *(Origen: HU03, HU04, HU10, HU11)* El valor real u original de las credenciales o datos sensibles interceptados nunca deberá mostrarse ni almacenarse en texto plano en los logs del sistema, marcadores, informes de vulnerabilidades, registros de incidencias ni en el historial de peticiones.  
* **RNF-02: Almacenamiento seguro de API Keys y credenciales** *(Origen: HU01, HU09)* Las credenciales de acceso de los usuarios nunca deberán almacenarse en texto plano en la base de datos de usuarios. Las API Keys de los proveedores de IA deberán almacenarse cifradas en reposo en el almacén seguro del sistema operativo, nunca en texto plano ni en archivos de configuración, y mostrarse siempre enmascaradas en la interfaz de usuario.  
* **RNF-03: Seguridad en las comunicaciones** *(Origen: HU02)* Toda comunicación entre la plataforma/extensión y los proveedores externos de IA deberá realizarse a través de canales seguros y cifrados.  
* **RNF-04: Validación de políticas de contraseñas y unicidad de correo** *(Origen: HU08)* En la gestión de cuentas, el sistema deberá validar el formato estándar y la unicidad del correo electrónico en el sistema, así como exigir la verificación de la contraseña actual y el cumplimiento de requisitos de complejidad antes de permitir un cambio de contraseña. La complejidad se exige por longitud: la contraseña debe tener entre 12 y 256 caracteres, igual que en el registro.  
* **RNF-05: Verificación de sesión en operaciones críticas** *(Origen: HU01, HU06)* Toda operación sensible sobre la cuenta (especialmente la baja o eliminación de datos) requerirá la validación previa de la identidad y sesión activa del usuario.  
* **RNF-06: Consistencia e integridad en el borrado de datos** *(Origen: HU06)* El proceso de eliminación de cuenta deberá garantizar la consistencia referencial en la base de datos, asegurando que no queden credenciales activas ni datos personales huérfanos sin anonimizar.

* **RNF-13: Retención y aviso del mapeo de secretos** *(Origen: decisión de arquitectura ADR-005)* Si el mapeo entre marcadores y valores reales de los secretos se conserva para desenmascarar chats anteriores, deberá guardarse cifrado en el almacén seguro del sistema, borrarse a los 30 días de la última actividad del chat, al eliminar el chat y al eliminar la cuenta, y el usuario deberá ser informado de ello: en el informe que acompaña a la respuesta (fecha hasta la que el valor es recuperable), con un aviso la primera vez que se enmascara un secreto, y con una opción para borrar el mapeo de un chat de forma inmediata.

### **2.2. Arquitectura, Almacenamiento e Integración**

* **RNF-07: Persistencia local de sesiones de chat** *(Origen: HU02)* El historial de conversaciones/chats con la IA deberá contar con un módulo de persistencia en base de datos local accesible mediante un servicio dedicado.  
* **RNF-08: Arquitectura de proxy para enrutamiento** *(Origen: HU12)* La redirección de prompts deberá operar bajo una arquitectura modular de proxy capaz de encadenar evaluaciones por reglas (Nivel 0), modelos vectoriales KNN (Nivel 1\) y LLMs locales (Nivel 2).  
* **RNF-09: Integración nativa con Visual Studio Code** *(Origen: HU07, HU09, HU11)* Las funcionalidades de cara al desarrollador deberán integrarse y ejecutarse como una extensión dentro del entorno Visual Studio Code.

### **2.3. Usabilidad e Interfaz (UI/UX)**

* **RNF-10: Interfaz de gestión e historial en la extensión** *(Origen: HU07, HU09, HU11)* La extensión de VS Code deberá proporcionar vistas específicas e intuitivas para: selector manual de modelos, panel CRUD de proveedores y vista de historial de peticiones con controles de filtrado. El historial de conversaciones permitirá abrir, renombrar y eliminar chats guardados.
* **RNF-11: Feedback visual de operaciones** *(Origen: HU08, HU10)* El sistema deberá presentar notificaciones claras de éxito/error en formularios de usuario e integrar de forma legible las alertas de seguridad junto con las respuestas generadas por el LLM.

### **2.4. Eficiencia y Optimización de Recursos**

* **RNF-12: Eficiencia en el consumo de tokens y costes** *(Origen: HU05, HU12, HU14)* Los algoritmos de optimización de prompts y de enrutamiento automático deberán diseñarse con el objetivo medible de reducir el consumo de tokens y minimizar el coste computacional/económico por petición sin degradar la calidad de la respuesta.

