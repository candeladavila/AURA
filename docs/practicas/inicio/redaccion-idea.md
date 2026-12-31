# A.U.R.A. — Redacción de la idea (RFP)

## **1\. Contexto y problema**

El uso de modelos de lenguaje se ha generalizado tanto entre particulares como en organizaciones para tareas de generación de contenido, análisis de documentos, programación o extracción de información. Paralelamente, ha aumentado el número de modelos y proveedores disponibles, cada uno con distintas capacidades, costes y límites de uso.

Esta variedad dificulta gestionar de forma eficiente los recursos disponibles. El usuario debe decidir qué modelo utilizar para cada petición, lo que puede provocar que tareas sencillas consuman recursos de modelos más costosos de lo necesario o que tareas complejas se asignen a modelos que no ofrecen resultados adecuados. Esta gestión se complica aún más cuando se utilizan simultáneamente varios proveedores y se quiere optimizar el consumo de tokens.

La calidad de los prompts también influye directamente en el aprovechamiento de estos recursos. Una petición ambigua o mal estructurada puede generar respuestas poco satisfactorias y requerir varios intentos, aumentando innecesariamente el consumo. Una mejora previa del prompt permitiría obtener mejores resultados y reducir estas consultas adicionales.

Por último, existe un problema de privacidad cuando las peticiones contienen información personal, confidencial o sensible. En ámbitos como la sanidad, la investigación o los Recursos Humanos, enviar esta información directamente a servicios externos puede entrar en conflicto con los requisitos de protección de datos o las políticas de la organización. La anonimización manual supone una alternativa, pero requiere tiempo y puede dar lugar a errores.

En conclusión, existe la necesidad de una solución que unifique el acceso a distintos modelos de IA y permita utilizarlos de forma más eficiente, controlada y segura. Para ello, se busca optimizar la selección y el consumo de los modelos disponibles, mejorar la calidad de los prompts antes de procesarlos y proteger automáticamente la información sensible cuando sea necesario.

## **2\. Objetivos**

Desarrollar un sistema intermediario (proxy) de procesamiento de lenguaje natural que permita a las empresas utilizar LLMs comerciales sin vulnerar la privacidad de los datos. El sistema debe anonimizar los datos sensibles localmente, optimizar los prompts automáticamente y decidir dinámicamente a que API externa enviar la petición para optimizar costes y rendimiento según el tipo de tarea.

## **3\. Alcance esperado**

### **3.1. In scope**

* **Módulo de anonimización local**: Implementación y despliegue de un modelo de IA en local capaz de detectar y enmascarar entidades nombradas e información sensible(nombres, DNI, datos de salud, salarios) en el texto de entrada. Éste guardará las relaciones entre identidad anónima y real en una base de datos temporal para el módulo de desanonimización.

* **Módulo de desanonimización**: Capacidad para restaurar las entidades originales en la respuesta devuelta por el LLM externo antes de presentarla de vuelta al usuario.

* **Módulo de optimización de prompts**: Sistema automático que reformule y reestructure la entrada del usuario para maximizar la calidad de la respuesta generada por los LLMs.

* **Router de prompts**: Sistema de enrutamiento dinámico que analice el tipo de tarea solicitada y envíe la petición a la API externa más adecuada (Claude, Google Gemini, ChatGPT, etcétera) basándose en una serie de parámetros preestablecidos: coste por token, tamaño de ventana de contexto, palabras clave entre otros.

* **Interfaz de usuario y API**: Desarrollo de una interfaz web básica para el usuario final y una API RESTful para integración con otras herramientas internas.

### **3.2. Out of scope**

* Entrenamiento desde cero de modelos fundacionales (se utilizarán modelos open-source pre-entrenados).

* Despliegue local de los modelos de propósito general (Claude, Gemini, etc. seguirán consumiéndose vía API externa).

### **3.3. Supuestos y restricciones**

* La parte de anonimización debe ejecutarse de forma 100% aislada en el cliente sin poder acceder a internet de forma no controlada.

* Se debe cumplir sin excepciones el RGPD. Ningún dato sin anonimizar debe abandonar la red local bajo ninguna circunstancia.

* El aprendizaje se realizará en servidores locales con GPU pero la solución final debe tener un bajo consumo de VRAM para controlar los costes.

* Al estar desplegado en una red local aislada, las actualizaciones deberán poder realizarse de forma *offline* sin requerir conexión a internet en el momento de la instalación.

## **4\. Requisitos**

### **4.1. Requisitos funcionales**

* El sistema debe admitir entrada de texto libre y archivos de texto (.txt, .md).

* El anonimizador debe identificar al menos: nombres propios, direcciones, números de teléfono, correos electrónicos, documentos de identificación (DNI/NIE), números de cuenta bancaria.

* El sistema debe mantener un diccionario temporal de mapeo en memoria durante la sesión para reconstruir la respuesta del LLM externo.

* La interfaz debe exponer un panel de configuración para establecer pesos y reglas de selección de APIs basadas en: coste máximo, latencia esperada y especialización del modelo.

* El sistema debe registrar métricas de uso, tokens consumidos por API y logs de auditoría (sin registrar los datos originales sin anonimizar).

### **4.2. Requisitos no funcionales**

* Latencia: El proceso completo de anonimización local, optimización y enrutamiento debe añadir un máximo de 1.5 segundos al tiempo total de respuesta.

* Privacidad: Los datos mapeados en el módulo de re-identificación deben ser eliminados de la memoria volátil inmediatamente tras entregar la respuesta al usuario.

* Tolerancia a fallos: El multiplexor debe incorporar lógica de reintentos si el LLM primario seleccionado devuelve un error o excede límites de uso.

* Tests: El código debe incluir cobertura de pruebas unitarias y de integración superior al 80%.

* Extensibilidad: La adición de un nuevo proveedor de IA comercial o modelo debe resolverse únicamente modificando un archivo de configuración declarativa (YAML/JSON) sin requerir reescritura de código.

## **5\. Entregables**

1. Repositorio de código fuente en un sistema de control de versiones adecuado.

2. Contenedores Docker y scripts de orquestación (Docker Compose / Kubernetes yaml) para el despliegue del sistema.

3. Modelo de IA local para anonimización (pesos del modelo) optimizado para la infraestructura de producción.

4. Documentación técnica de la arquitectura y guía de despliegue del sistema.

5. Manual de usuario para la interfaz web y documentación de la API.

6. Informe de métricas (F1-score, Recall, Precisión, etc.) del modelo de anonimización sobre un conjunto de datos de validación.

## **6\. Plazos e hitos**

El proyecto se desarrollará entre septiembre y diciembre de 2026\. El trabajo se organizará de forma incremental, de manera que los distintos módulos se puedan desarrollar y validar de forma progresiva antes de la integración final.

* Hito 1 \- Definición y diseño del proyecto (hasta el 5 de octubre)
  Definición de los requisitos funcionales y no funcionales, estudio de viabilidad y diseño de la arquitectura del sistema. En esta fase se concretarán los tres componentes principales (anonimización, mejora de prompts y gestión eficiente de los modelos) y los mecanismos de comunicación.
* Hito 2 \- Planificación y prototipo inicial (hasta el 29 de octubre)
  Planificación detallada del desarrollo y construcción de una primera versión funcional para poder validar las principales decisiones técnicas del proyecto. Se realizará también una primera integración de los componentes básicos y comprobar la viabilidad del flujo completo de una petición.
* Hito 3 \- Primer versión integrada (hasta el 19 de noviembre)
  Desarrollo de una versión funcional que integre los módulos. Esta versión tiene que permitir ya la anonimización y restauración de la información definida como sensible, mejorar los prompts y la redirección de las peticiones según los criterios definidos con anterioridad.
* Hito 4 \- Evaluación y mejora del sistema (hasta el 26 noviembre)
  Evaluación preliminar de la solución mediante métricas establecidas. Esta versión debería permitir ya analizar la efectividad de la anonimización, mejora obtenida de los prompts y el sistema de enrutamiento.
* Hito 5 \- Versión final y entrega (hasta el 20 de diciembre)
  Versión definitiva, resolución de los errores detectados durante las pruebas y elaboración de la documentación final.


## **7\. Criterios de evaluación de propuestas**

| CRITERIO | PUNTUAR MÁS | PUNTUAR MENOS |
| :---- | :---- | :---- |
| **Cumplimiento de Privacidad y seguridad( 40 %)** | Garantizar que ningún dato sin anonimizar de la red local y declarar métricas objetivas verificables. | No da información de que la información haya sido anonimizada. |
| **Viabilidad técnica y arquitectura (20 %)** | Arquitectura del router y del anonimizador bien justificada, con plan concreto para cumplir latencia baja. | Arquitectura genérica que no aborda las restricciones específicas del proyecto  |
| **Experiencia del Usuario (20%)** | Interfaz intuitiva, modelos locales rápidos. | Sin experiencia relevante o solo teórica  |
| **Propuesta económica (10%)** | Coste desglosado (desarrollo \+ infraestructura) y coherente con el alcance  | Cifra global sin desglose o fuera de rango razonable  |
| **Cronograma y plan de ejecución (10%)** | Plazos realistas alineados con los hitos definidos, con recursos asignados  | Plazos genéricos u optimistas sin justificar  |

## **8\. Presupuesto y condiciones contractuales**

Haría falta un cliente para plantear las condiciones y presupuesto.

## **Request For Proposals (RFP)**

### **1\. Contexto y problema**

Los equipos de desarrollo de software utilizan asiduamente grandes modelos de lenguaje (LLMs) comerciales para generar, refactorizar o depurar código. Durante este proceso, es frecuente que los desarrolladores envíen inadvertidamente fragmentos de código o trazas de error que contienen información sensible codificada de forma rígida (hardcoded), como claves de API, contraseñas de bases de datos, tokens de acceso (JWT) o claves privadas. Esta práctica expone las credenciales de la infraestructura corporativa a servidores de terceros, generando brechas de seguridad críticas. Se requiere una solución tecnológica que mitigue este riesgo sin bloquear el acceso a las herramientas de IA.

### **2\. Objetivos**

Desarrollar un sistema intermediario (proxy/middleware) de DevSecOps que intercepte las peticiones dirigidas a LLMs externos. El sistema debe analizar el código y contexto introducido, detectar y enmascarar automáticamente credenciales o secretos reemplazándolos por variables de entorno o marcadores seguros, optimizar la instrucción (prompt) para la IA, y enrutar la petición al modelo más adecuado. Al devolver la respuesta, el sistema debe alertar al desarrollador sobre las vulnerabilidades detectadas en su código original.

### **3\. Alcance esperado**

#### **3.1. In scope**

* **Motor de detección y sanitización de secretos:** Módulo de análisis estático (basado en expresiones regulares, entropía y heurística) que identifique y elimine credenciales, reemplazándolas por identificadores seguros (ej. **\<SECRET\_API\_KEY\_1\>**).

* **Sistema de alerta de vulnerabilidades:** Módulo que genere un reporte adjunto a la respuesta de la IA, indicando al usuario qué tipo de secretos han sido detectados e interceptados en su petición original.

* **Módulo de optimización de prompts:** Sistema que reestructure el contexto y las instrucciones del usuario para mejorar la calidad del código generado por los LLMs.

* **Multiplexor de modelos (Router):** Lógica de enrutamiento dinámico que analice la petición y la envíe al modelo comercial más adecuado (ej. Claude, Gemini, OpenAI) según su capacidad de programación, coste y límites de uso.

* **API Proxy:** Interfaz de comunicación (API REST/GraphQL) compatible con integraciones de terceros (IDE plugins, terminales, interfaces web).

#### **3.2. Out of scope**

* Detección y enmascaramiento de datos personales (PII/PHI) o historiales médicos (se centra exclusivamente en credenciales de software y secretos).

* Corrección automática (auto-remediación) en los repositorios de código fuente originales o integración directa con los sistemas de control de versiones (Git) del usuario.

* Re-inyección de los secretos originales en el código devuelto por la IA (la IA debe devolver el código utilizando las variables sanitizadas para fomentar buenas prácticas).

#### **3.3. Supuestos y restricciones**

* El proxy debe desplegarse obligatoriamente en la infraestructura local (on-premise) o en la nube privada (VPC) del cliente.

* Los secretos originales nunca deben abandonar la red controlada bajo ninguna circunstancia, ni siquiera cifrados.

### **4\. Requisitos**

#### **4.1. Requisitos funcionales**

* **El motor de detección debe identificar, como mínimo:** credenciales de proveedores cloud (AWS, GCP, Azure), tokens de plataformas de desarrollo (GitHub, GitLab, NPM), formatos estándar (claves RSA/SSH, JWT) y contraseñas en cadenas de conexión de bases de datos.

* El sistema debe mantener una tabla de estado temporal en memoria (mapping) para conocer qué variables corresponden a qué secretos, con el único fin de generar la alerta al usuario.

* El reporte de vulnerabilidades debe especificar la categoría del secreto encontrado (ej. "AWS Access Key") y su posición aproximada, sin mostrar el secreto en texto plano.

* El multiplexor debe exponer reglas configurables para priorizar velocidad, coste o capacidad de razonamiento lógico en función del tamaño y complejidad del código enviado.

#### **4.2. Requisitos no funcionales**

* **Rendimiento (Latencia):** El proceso de escaneo de secretos, sustitución, optimización y enrutamiento debe añadir un máximo de 800 ms de latencia a la petición.

* **Precisión (Falsos Positivos/Negativos):** El escáner de secretos debe tener una tasa de falsos negativos cercana al 0% y mantener los falsos positivos por debajo del 5% para evitar alterar código legítimo (ej. hashes de validación que no son secretos).

* **Seguridad y Aislamiento:** El sistema no debe almacenar en bases de datos, ni volcar en los registros (logs), los secretos detectados en texto plano. En los logs solo debe registrarse el evento de detección ("Se interceptó un AWS Token del usuario X").

* **Tolerancia a fallos:** El enrutador debe implementar políticas de reintento y conmutación por error (fall-back) entre diferentes proveedores de IA de forma transparente para el usuario.

* **Escalabilidad:** Debe soportar un alto rendimiento de peticiones concurrentes y ser desplegable mediante orquestadores de contenedores (Kubernetes).

### **5\. Entregables**

1. Repositorio de código fuente del intermediario completo (motor de escaneo, optimizador, router y API).

2. Conjunto de reglas y heurísticas configurables utilizadas para la detección de secretos, permitiendo la adición de expresiones regulares personalizadas por el cliente.

3. Archivos de despliegue de infraestructura como código (Docker Compose, manifiestos Helm/Kubernetes).

4. Documentación técnica completa: arquitectura del sistema, diagrama de flujo de datos, especificación de la API (OpenAPI/Swagger) y guía de configuración del router.

5. Suite de pruebas automatizadas con un dataset de validación que contenga fragmentos de código con secretos ofuscados para probar el motor de detección.

6. Sistema básico de monitorización y registro de eventos compatible con sistemas SIEM.

### **6\. Plazos e hitos**

* **Hito 1 (Mes 1):** Diseño de arquitectura y selección/desarrollo del motor central de escaneo de secretos y sanitización.

* **Hito 2 (Mes 2):** Despliegue de la Prueba de Concepto (PoC) del Proxy interceptando tráfico, sanitizando secretos y devolviendo el reporte de vulnerabilidad (utilizando un solo LLM externo).

* **Hito 3 (Mes 3):** Integración del módulo de optimización de prompts y del multiplexor dinámico para múltiples proveedores (Claude, Gemini, etc.).

* **Hito 4 (Mes 4):** Despliegue en entorno de pre-producción (Staging), pruebas de estrés (carga/latencia) y ajuste fino para reducir falsos positivos en el escáner.

* **Hito 5 (Mes 5):** Puesta en producción, entrega de repositorios, documentación técnica y capacitación al equipo de plataforma/seguridad.

### **7\. Criterios de evaluación de propuestas**

* **Eficacia técnica del motor de sanitización (35%):** Metodología propuesta para la detección de secretos en código (uso de herramientas estándar del mercado vs. desarrollos propios) y estrategias para minimizar falsos positivos/negativos.

* **Experiencia del proveedor (25%):** Proyectos demostrables en el ámbito DevSecOps, proxies de red, seguridad de aplicaciones y orquestación de LLMs.

* **Arquitectura y rendimiento (20%):** Diseño del proxy para asegurar una latencia mínima y escalabilidad horizontal.

* **Propuesta económica y cronograma (20%):** Realismo en la planificación temporal y desglose económico del proyecto.

### **8\. Presupuesto y condiciones contractuales**

* **Modelo de contratación:** Precio cerrado (Fixed Price) sujeto a la consecución de los hitos establecidos.

* **Propiedad intelectual:** El cliente retiene la propiedad absoluta sobre el código desarrollado, las configuraciones y los datos de telemetría.

* **Acuerdo de nivel de servicio (SLA):** Periodo de garantía de 3 meses tras la salida a producción (Hito 5\) para resolución de incidencias sin coste adicional.

* **Acuerdos de confidencialidad:** Obligatoriedad de firma de NDA por parte del proveedor y sus trabajadores para acceder a los entornos de pre-producción del cliente.
