# Gobernanza de AURA

AURA es una extensión de Visual Studio Code que hace de intermediario entre el desarrollador y los proveedores de IA: enmascara los secretos antes de que salgan del equipo, optimiza los prompts y enruta cada consulta al modelo más adecuado. Este documento explica quién decide en el proyecto y cómo.

- [Valores](#valores)
- [Mantenedores](#mantenedores)
- [Cómo se acepta un cambio](#cómo-se-acepta-un-cambio)
- [Resolución de desacuerdos](#resolución-de-desacuerdos)
- [Votaciones](#votaciones)
- [Llegar a mantenedor](#llegar-a-mantenedor)
- [Inactividad y retirada](#inactividad-y-retirada)
- [Salida de un mantenedor y relevo del conocimiento](#salida-de-un-mantenedor-y-relevo-del-conocimiento)
- [Reuniones](#reuniones)
- [Código de conducta](#código-de-conducta)
- [Seguridad](#seguridad)
- [Sostenibilidad](#sostenibilidad)
- [Modificar esta gobernanza](#modificar-esta-gobernanza)

## Valores

- **Apertura:** las decisiones se toman y se registran en espacios abiertos (issues, pull requests y actas en [`docs/meetings/`](docs/meetings/)), para que cualquiera pueda consultarlas después.
- **Equidad:** cualquier persona puede proponer cambios y opinar, y sus contribuciones se valoran por su contenido.
- **Privacidad primero:** ningún cambio puede hacer que un secreto interceptado salga del equipo del usuario ni aparezca en texto plano en logs, informes o historial. Esta regla prevalece sobre cualquier otra decisión.
- **Continuidad:** ninguna parte del proyecto debe depender de una sola persona.

## Mantenedores

Los mantenedores son las personas con permiso de escritura en el repositorio. Revisan y aprueban pull requests, triagean issues, votan las decisiones del proyecto y asumen las tareas que no se ven en el código: revisión, documentación, releases y soporte. Todos tienen los mismos derechos.

La lista de mantenedores, quién es responsable de cada área y quién conoce cada módulo está en [MAINTAINERS.md](MAINTAINERS.md).

Cada área tiene una persona **titular**, que responde de que el trabajo se haga, y una **suplente**, que la sustituye en ausencias y está al tanto de lo que hace:

| Área | Responsabilidad |
| :--- | :--- |
| **Coordinación de revisiones** | Cada pull request la revisa el revisor asignado a su tarea, que puede ser cualquier mantenedor. La persona titular de esta área no revisa todas, sino que se asegura de que ninguna se quede sin revisor ni sin revisar: asigna revisor a las pull requests que no lo tienen, en especial las de contribuidores externos, y revisa los [indicadores de deterioro](docs/sostenibilidad.md#indicadores-de-deterioro) en cada retrospectiva de sprint. |
| **Documentación** | Mantiene el README, la guía de contribución, el DGR y los ADRs al día con el código, y vigila que los cambios lleguen con su documentación. |
| **Releases** | Prepara el changelog, publica las versiones según [el procedimiento](CONTRIBUTING.md#publicar-una-versión) y decide qué entra en cada una. |
| **Soporte** | Responde las preguntas de los usuarios, atiende los reportes de seguridad y los del código de conducta. |

## Cómo se acepta un cambio

Un cambio se integra en `develop` cuando:

1. tiene la aprobación de **un mantenedor distinto de quien lo ha escrito**, y
2. la CI está en verde.

El proceso completo de ramas, commits y pull requests está en la [guía de contribución](CONTRIBUTING.md).

## Resolución de desacuerdos

Cuando hay un desacuerdo sobre un cambio o una decisión, se resuelve en este orden:

1. **Discusión:** se discute en la issue o la pull request durante un máximo de 72 horas. Si en ese plazo se llega a un acuerdo, el cambio sigue el proceso normal de [aceptación](#cómo-se-acepta-un-cambio).
2. **Reunión de sprint:** si alguien se opone y la discusión no llega a acuerdo, el tema se trata en la siguiente reunión de sprint.
3. **Votación:** si sigue sin haber acuerdo, se vota por mayoría simple de los mantenedores. **En caso de empate, se mantiene lo que había** y el cambio no se aplica.

## Votaciones

Votan los mantenedores activos; los mantenedores eméritos no votan.

| Decisión | Mayoría necesaria |
| :--- | :--- |
| Desacuerdo sobre un cambio | Mayoría simple; el empate mantiene lo que había |
| Incorporar un mantenedor | Mayoría simple |
| Retirar a un mantenedor | Mayoría simple, sin contar el voto de la persona afectada |
| Modificar esta gobernanza | Dos tercios de los mantenedores |

Las votaciones de desacuerdos se hacen en la reunión de sprint. Las demás se hacen en una issue abierta para ello, donde cada mantenedor deja su voto en un comentario; la votación se cierra a la semana o cuando hayan votado todos.

## Llegar a mantenedor

Cualquier contribuidor puede llegar a mantenedor si:

1. tiene al menos **5 pull requests integradas en los últimos 3 meses**,
2. un mantenedor propone su incorporación en una issue, y
3. la mayoría simple de los mantenedores la aprueba.

Al incorporarse, recibe permiso de escritura, se añade a [MAINTAINERS.md](MAINTAINERS.md) y se le asigna al menos un módulo que pasa a conocer.

## Inactividad y retirada

- **Inactividad:** un mantenedor que lleve **6 meses** sin contribuir ni revisar pasa a la lista de eméritos. También puede pedirlo él mismo en cualquier momento. Un emérito puede volver como mantenedor activo siguiendo el proceso de [llegar a mantenedor](#llegar-a-mantenedor).
- **Retirada:** un mantenedor puede ser retirado, por ejemplo por incumplir el [código de conducta](CODE_OF_CONDUCT.md), si lo aprueba la mayoría simple de los mantenedores sin contar su voto.

En ambos casos se le retira el permiso de escritura y se actualiza [MAINTAINERS.md](MAINTAINERS.md). Si era titular de un área, su suplente pasa a titular y se nombra un nuevo suplente.

## Salida de un mantenedor y relevo del conocimiento

Para que ningún módulo dependa de una sola persona, cada módulo debe tener al menos **dos personas que lo conocen**, apuntadas en [MAINTAINERS.md](MAINTAINERS.md#conocimiento-por-módulo). Un módulo con una sola persona es un [indicador de deterioro](docs/sostenibilidad.md#indicadores-de-deterioro) y se corrige asignándole un relevo en formación, que aprende el módulo revisando sus pull requests.

Cuando un mantenedor deja el proyecto:

1. Avisa con **dos semanas** de antelación.
2. Durante ese plazo, documenta en los ADRs y en la documentación de sus módulos lo que solo él sabe.
3. Su suplente pasa a titular del área, y se nombra un nuevo suplente.
4. En los módulos que conocía, si quedan con una sola persona, se les asigna un relevo en formación.
5. Se le retira el permiso de escritura y pasa a la lista de eméritos.

Si se va sin avisar, su suplente asume la titularidad de inmediato y los pasos 2 a 5 los hacen los demás mantenedores.

## Reuniones

El equipo se reúne al inicio y al final de cada sprint para planificar, revisar el trabajo y hacer la retrospectiva. Las decisiones se registran en [`docs/meetings/`](docs/meetings/) y, si afectan a una issue o pull request, se resumen también en ella.

## Código de conducta

Todas las personas que participan en el proyecto siguen el [código de conducta](CODE_OF_CONDUCT.md). Los reportes los atienden las personas responsables de Soporte; si el reporte se refiere a una de ellas, lo atiende la persona titular de Coordinación de revisiones. Quien esté implicado en un reporte no participa en su resolución.

## Seguridad

Las vulnerabilidades se reportan de forma privada, como explica la [política de seguridad](SECURITY.md). Las atienden las personas responsables de Soporte.

## Sostenibilidad

Los indicadores con los que se vigila la salud del proyecto y su modelo de negocio están en [sostenibilidad](docs/sostenibilidad.md).

## Modificar esta gobernanza

Este documento se modifica mediante una pull request que aprueben **dos tercios de los mantenedores**, en una votación abierta en una issue como se describe en [votaciones](#votaciones).
