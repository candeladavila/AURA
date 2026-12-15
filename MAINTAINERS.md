# Mantenedores de AURA

Estas son las personas que mantienen AURA. Cómo se llega a mantenedor, cómo se deja de serlo y qué decide cada uno está en la [gobernanza del proyecto](GOVERNANCE.md).

## Mantenedores activos

| Nombre | GitHub |
| :--- | :--- |
| Candela | [@candeladavila](https://github.com/candeladavila) |
| Carlos | [@carlosgg0](https://github.com/carlosgg0) |
| Fernando | [@fernan92005](https://github.com/fernan92005) |
| Gonzalo | [@GonzaloPDM](https://github.com/GonzaloPDM) |
| Ignacio | [@IgnacioUMA](https://github.com/IgnacioUMA) |
| José Carlos | [@joseC2209](https://github.com/joseC2209) |
| José Javier | [@josejavigb](https://github.com/josejavigb) |
| Miguel | [@migueel26](https://github.com/migueel26) |

## Responsables de área

Las tareas que no se ven en el código tienen una persona titular y una suplente. Qué incluye cada área está en la [gobernanza](GOVERNANCE.md#mantenedores).

| Área | Titular | Suplente |
| :--- | :--- | :--- |
| Coordinación de revisiones | Miguel | Candela |
| Documentación | Gonzalo | Ignacio |
| Releases | Carlos | José Javier |
| Soporte | Fernando | José Carlos |

## Conocimiento por módulo

Para que ningún módulo dependa de una sola persona, cada uno debe tener al menos dos personas en **Lo conocen**: quienes tienen al menos 3 commits integrados en `develop` en ese módulo. Mientras un módulo tenga una sola, se le asigna un **relevo en formación**, que aprende el módulo revisando sus pull requests y pasa a «Lo conocen» cuando llega a 3 commits en él. Un módulo con una sola persona en «Lo conocen» activa el [indicador de deterioro](docs/sostenibilidad.md#indicadores-de-deterioro) de conocimiento concentrado (ver también [salida de un mantenedor](GOVERNANCE.md#salida-de-un-mantenedor-y-relevo-del-conocimiento)).

Cómo se mantiene esta tabla al día al cambiar o crear un módulo está en la [guía de contribución](CONTRIBUTING.md#documentación-requisitos-y-adrs).

| Módulo | Qué hace | Lo conocen | Relevo en formación |
| :--- | :--- | :--- | :--- |
| [`src/masking/`](src/masking/) | Detección y enmascaramiento de secretos | Carlos, Gonzalo, José Carlos, Fernando | |
| [`src/optimization/`](src/optimization/) | Optimización de prompts | Carlos | Gonzalo |
| [`src/routing/`](src/routing/) | Enrutamiento al modelo adecuado | Carlos | José Javier |
| [`src/providers/`](src/providers/) | Proveedores de IA y modelos | José Javier, Candela, José Carlos, Fernando, Ignacio | |
| [`src/chat/`](src/chat/) | Vista de chat | Fernando, Candela, José Javier, Carlos, Miguel, José Carlos | |
| [`src/history/`](src/history/) | Historial y auditoría | José Javier, Gonzalo | José Carlos |
| [`src/persistence/`](src/persistence/) | Base de datos local | José Carlos, Miguel, Carlos | |
| [`src/credentials/`](src/credentials/) | Almacenamiento cifrado de credenciales | Ignacio | Miguel |
| [`src/account/`](src/account/) | Cuenta de usuario en la extensión | Ignacio, José Javier, Carlos, José Carlos | |
| [`backend/`](backend/) | Backend de cuentas | Ignacio, Miguel, Carlos, Gonzalo | |

## Mantenedores eméritos

Personas que han dejado de participar activamente. No votan ni tienen permiso de escritura, pero se reconoce su trabajo y se les puede consultar.

Todavía no hay mantenedores eméritos. Cuando los haya, se apuntan aquí con su nombre, su usuario de GitHub y la fecha en que pasaron a eméritos.
