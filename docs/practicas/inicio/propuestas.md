# Propuestas iniciales

Las marcas de votación se muestran agrupadas por símbolo para conservar el recuento sin identificar a los votantes.

## M6
**Propuesta 1 :** asistente que diagnostica y reescribe prompts de código para hacerlos más precisos antes de enviarlos a un asistente de IA, con una rúbrica de calidad del sistema y un mecanismo de evaluación (tasa de tests superados con prompt original vs. mejorado) para medir el valor real. ✅ 8

**Propuesta 2:** sistema de apoyo a la decisión (nunca sustituyendo al criterio humano) que puntúa el riesgo/urgencia de casos judiciales para ayudar a priorizar cuáles revisar antes, con trazabilidad y explicabilidad obligatorias, y un alcance que excluye explícitamente decisiones automatizadas y variables sensibles como input. ✅ 2

## M1
**Propuesta 1: Sistema Antifraude y Prevención de Scalping**
Opción con un enfoque orientado a la arquitectura de datos, el procesamiento masivo y el impacto social (protección del consumidor). ❌ 2

- *Contexto y Problema:* En la venta de entradas para eventos de alta demanda, los bots de reventa (scalping) acaparan el mercado en segundos, perjudicando a los usuarios reales y creando mercados negros. Los filtros web tradicionales (como los captchas) ya no son suficientes.

- *Objetivos y Alcance Esperado:* Crear un motor de análisis de datos en tiempo real que ingeste y evalúe los flujos de peticiones de compra para detectar anomalías y bloquear transacciones automatizadas antes del pago.

- *Aspectos Clave y Características Diferenciales:*
  * Se basará en el procesamiento distribuido (apoyado en tecnologías como PySpark y bases de datos documentales como MongoDB) para manejar picos masivos de tráfico.
  * Diferencial: Explicabilidad avanzada. Cuando el sistema bloquea una compra, genera un reporte detallado del porqué (ej. "velocidad de navegación imposible para un humano" o "múltiples peticiones distribuidas compartiendo el mismo patrón de navegación").

- *Requisitos:*
  * Arquitectura escalable para ingesta de datos en tiempo real.
  * Reglas heurísticas y estadísticas de detección de bots.
  * Dashboard de monitorización para los administradores del evento.

- *Alcance y Restricciones:*
  * Restricción: No se desarrollará la pasarela de pago ni la web de venta frontal; el proyecto asume que esos sistemas ya existen y el entregable es el motor de validación intermedio (backend/datos).

- *Entregables (Hitos):* Diseño de la arquitectura de datos, pipeline de procesamiento y detección, API de integración, y un test de carga simulando un ataque de bots frente a usuarios reales.

**Propuesta 2: Auditor Automatizado de Vulnerabilidades en Código IA**
Opción muy técnica que se centra en el ciclo de vida del desarrollo seguro (DevSecOps). ✅ 3

- *Contexto y Problema:* Los desarrolladores están adoptando asistentes de IA que generan código funcional pero, a menudo, inseguro (especialmente en lenguajes como C). El problema es que una revisión manual suele pasar por alto fallos sutiles de gestión de memoria inyectados por la IA.

- *Objetivos y Alcance Esperado:* Desarrollar un sistema de análisis estático integrado en el flujo de integración continua (CI/CD) que intercepte y analice específicamente las porciones de código generadas por IA antes de que lleguen a producción.

- *Aspectos Clave y Características Diferenciales:*
  * No es un simple linter de calidad de código. Buscará patrones de ataque ofensivos clásicos que la IA suele reproducir: vulnerabilidades de format string, desbordamientos de búfer y código susceptible a manipulación de la pila (ROP).
  * Diferencial: Trazabilidad. El sistema no solo detecta el fallo, sino que etiqueta si el autor original de ese bloque fue un humano o un asistente de IA.

- *Requisitos:*
  * Módulo de integración con repositorios (ej. Git hooks).
  * Motor de análisis estático enfocado en C/C++.
  * Panel de métricas (porcentaje de código IA rechazado por seguridad).

- *Alcance y Restricciones:*
  * Restricción: No se evaluará la lógica de negocio, solo vulnerabilidades de seguridad a nivel de memoria y ejecución. Se limitará a uno o dos lenguajes de programación para acotar el proyecto.

- *Entregables (Hitos):* Especificación de requisitos, arquitectura del pipeline de CI/CD, motor de detección de vulnerabilidades, y un informe de validación con fragmentos de código IA vulnerables conocidos.

## M4
**Propuesta 1:** asistente que revisa consultas a bases de datos creadas por IA en busca de instrucciones ineficientes o borrados peligrosos de información, mostrando dónde se encuentra la instrucción detectada como ineficiente o de borrado y sugiere una alternativa más eficiente, siempre requiriendo la validación final del usuario. ✅ 5

**Propuesta 2:** sistema de apoyo para detección de artículos que sean falsificaciones y evitar estafas. Se basaría en el análisis de las fotografías proporcionadas y daría una puntuación sobre cómo de seguro es que ese artículo sea original. ❌ 1

## M3
**Propuesta 1:** AsterIA es un sistema de gobernanza contextual para agentes de programación asistidos por inteligencia artificial. Su objetivo es añadir una capa intermedia entre el desarrollador, el proyecto y el agente de IA, de forma que las recomendaciones generadas no dependan únicamente de criterios técnicos, sino también del contexto y nivel de criticidad del proyect**o**. Así, un prototipo académico, una aplicación personal y un sistema en producción pueden recibir distintos niveles de exigencia aunque compartan tecnologías similares.

El sistema analiza automáticamente el repositorio para identificar su estructura, tecnologías, dependencias, configuración, documentación, uso de Docker o CI/CD y posibles riesgos de seguridad. Esta información se combina con el perfil definido por el usuario para generar políticas de gobernanza, una puntuación contextual e informes con hallazgos y recomendaciones priorizadas.

La primera implementación se plantea como una extensión de Visual Studio Code integrada con Gemini CLI. AsterIA realizará localmente las comprobaciones principales mediante reglas propias, mientras que Gemini se utilizará como apoyo para interpretar resultados, explicar problemas y proponer modificaciones. Las acciones que afecten al proyecto no se aplicarán automáticamente: el desarrollador podrá revisar los cambios propuestos y tendrá siempre la decisión final.

### Componentes principales

* Project Profile: define el contexto y nivel de criticidad del proyecto mediante perfiles predefinidos —por ejemplo, académico, prototipo o producción— o una descripción en lenguaje natural.
* Governance Policies: transforma ese perfil en reglas concretas, determinando qué aspectos deben comprobarse, su nivel de exigencia y qué acciones necesitan aprobación.
* Project Scanner: inspecciona el repositorio e identifica tecnologías, dependencias, configuración, Docker, CI/CD, documentación y otras características relevantes.
* Governance Engine: ejecuta las comprobaciones de seguridad, dependencias y configuración y genera los hallazgos correspondientes.
* Context & Scoring: construye una representación estructurada del proyecto y calcula una puntuación contextual, que mide su adecuación al perfil seleccionado en lugar de asignar una valoración absoluta.
* Reports & Project Memory: mantiene informes trazables y un histórico de análisis dentro de `.asteria`, permitiendo observar la evolución del proyecto.
* Panel de Visual Studio Code: centraliza el perfil activo, puntuación, riesgos detectados, recomendaciones e histórico, además de permitir solicitar la implementación asistida de determinadas mejoras.

En conjunto, la idea clave sería que AsterIA no sustituye ni al desarrollador ni al agente de IA: gobierna la interacción entre ambos, proporcionando al agente el contexto que necesita para que sus propuestas sean proporcionales, seguras y coherentes con las necesidades reales del proyecto.

 ✅ 5

## M8

**Propuesta 1:** Los usuarios suben fotos de una especie invasora (como cualquier avispa, mosquito, etc.) y del hábitat donde proliferan. Un modelo predice a qué especie pertenece y se almacena una red compuesta por las zonas más habitadas de cada especie. ✅ 1 🟨 1

**Propuesta 2:** Sistema de mejora del aprendizaje en el aula. Los usuarios (alumnos o profesores de una clase introducen sus soluciones a ejercicios). Un modelo de lenguaje analiza dicha solución y se hace disponible una serie de puntos previos que es necesario entender para facilitar la resolución del ejercicio sin desvelar la solución al completo. ✅ 1 ❌ 1

## M5

**Propuesta 1: Anonimizador de Datos Locales para Investigadores (y RRHH)**
Investigadores, médicos, o personal de Recursos Humanos a menudo quieren usar ChatGPT para resumir entrevistas, historiales o nóminas, pero no pueden por la Ley de Protección de Datos (RGPD), ya que prohibe subir datos sensibles a servidores de terceros. Eso es mentira, si se pide permiso se puede.Claro, pero pídele permiso a los 50 que entrevistas cada semana bro. Ya pero yo me referia a que la informacion puede seguir siendo sensible, tu te refieres a un anonimizador q esta bien en vd.

El beneficio (Usabilidad): Un programa de escritorio que el usuario ejecuta en su propio ordenador. Pega el texto confidencial y la herramienta detecta y cambia los datos reales por etiquetas (ej. cambia "Juan Pérez" por "\[Sujeto\_1\]" y "Hospital de Málaga" por "\[Clínica\_A\]"). El usuario puede usar ese texto seguro en cualquier IA pública. Cuando la IA le devuelve el resumen, el programa hace el proceso inverso, restaurando los nombres reales de forma local.

Viabilidad (4 meses / 0€): Excelente. Podéis usar librerías de Reconocimiento de Entidades Nombradas (NER) Open Source y gratuitas como spaCy en Python. Al correr 100% en local en el equipo del usuario, el coste de servidores es cero y cumplís con la RGPD desde el diseño (Privacy by Design), lo cual es un puntazo enorme en Gestión de Proyectos.
 ✅ 7

**Propuesta 2: PathFinder o algo así**
Una aplicación que ofrezca atajos a la hora de ir de un sitio a otro andando que no muestre google maps. Registraría la ubicación de los usuarios, para aprender los caminos que suelen seguir, creando segmentos transitados usualmente que no sean calles (caminos de tierra, cesped, parques...). Así, cuando un usuario solicite de ir de un sitio a otro, tendrá en cuenta estos atajos de la ciudad. ✅ 1 🟨 1

## M2

**Propuesta 1:** Asistente de IA que te responda a cualquier duda académica con un diagrama y una rigurosa explicación matemática. ✅ 2 ❌ 1

**Propuesta 2:** Routers de Prompts, según la complejidad redirige el prompt a una IA u a otra, basándose en una serie de métricas de evaluación del prompt. Aprende por el feedback del usuario que valora positiva o negativamente la respuesta recibida, de forma que el modelo ajusta los prompts de ciertas métricas con una IA u otra.
 ✅ 6

## M7
Propuesta 1 : **VozSeguraAI**
Herramienta que analiza un audio grabado y estima si es una voz clonada por IA, explicando el motivo de la sospecha en lugar de dar solo un sí o un no. El usuario sube el audio por su cuenta; no escucha llamadas en directo.

## Selección de propuestas

## M6
**Propuesta 1:** asistente que diagnostica y reescribe prompts de código para hacerlos más precisos antes de enviarlos a un asistente de IA, con una rúbrica de calidad del sistema y un mecanismo de evaluación (tasa de tests superados con prompt original vs. mejorado) para medir el valor real.

## M5
**Propuesta 1: Anonimizador de Datos Locales para Investigadores (y RRHH)**
Investigadores, médicos, o personal de Recursos Humanos a menudo quieren usar ChatGPT para resumir entrevistas, historiales o nóminas, pero no pueden por la Ley de Protección de Datos (RGPD), ya que prohíbe subir datos sensibles a servidores de terceros.

## M3
**Propuesta 1:** AsterIA es un sistema de gobernanza contextual para agentes de programación asistidos por inteligencia artificial. Su objetivo es añadir una capa intermedia entre el desarrollador, el proyecto y el agente de IA, de forma que las recomendaciones generadas no dependan únicamente de criterios técnicos, sino también del contexto y nivel de criticidad del proyecto. Así, un prototipo académico, una aplicación personal y un sistema en producción pueden recibir distintos niveles de exigencia aunque compartan tecnologías similares.

## M4
**Propuesta 1:** asistente que revisa consultas a bases de datos creadas por IA en busca de instrucciones ineficientes o borrados peligrosos de información, mostrando dónde se encuentra la instrucción detectada como ineficiente o de borrado y sugiere una alternativa más eficiente, siempre requiriendo la validación final del usuario.

## M2
**Propuesta 2:** Routers de Prompts, según la complejidad redirige el prompt a una IA u a otra, basándose en una serie de métricas de evaluación del prompt. Aprende por el feedback del usuario que valora positiva o negativamente la respuesta recibida, de forma que el modelo ajusta los prompts de ciertas métricas con una IA u otra.

Comentarios profesor:

no se cual propuesta:

Aplicación que accede a la IA de forma privada. Dividir la consulta, y mandarla a varías IA, y luego anonimización automática, que cuando encuentre algo relevante, que lo pueda hacer una IA local, entrenada para borrar los dato personales, amonizarlos, y con otra IA configurada para consultas generales.
