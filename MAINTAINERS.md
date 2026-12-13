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

Cada módulo tiene al menos dos personas que lo conocen y pueden revisarlo, mantenerlo y explicarlo. Si un módulo se queda con una sola, se nombra otra (ver [salida de un mantenedor](GOVERNANCE.md#salida-de-un-mantenedor-y-relevo-del-conocimiento)).

Quien cambia un módulo en el que no aparece se añade a su fila, y quien crea un módulo nuevo añade su fila con su nombre y el de quien revisa la pull request, como explica la [guía de contribución](CONTRIBUTING.md#documentación-requisitos-y-adrs).

| Módulo | Qué hace | Personas |
| :--- | :--- | :--- |
| [`src/masking/`](src/masking/) | Detección y enmascaramiento de secretos | Carlos, Gonzalo, José Carlos |
| [`src/optimization/`](src/optimization/) | Optimización de prompts | Carlos, Gonzalo |
| [`src/routing/`](src/routing/) | Enrutamiento al modelo adecuado | Carlos, José Javier |
| [`src/providers/`](src/providers/) | Proveedores de IA y modelos | José Javier, Candela, José Carlos |
| [`src/chat/`](src/chat/) | Vista de chat | Fernando, Candela, José Javier |
| [`src/history/`](src/history/) | Historial y auditoría | José Javier, José Carlos, Gonzalo |
| [`src/persistence/`](src/persistence/) | Base de datos local | José Carlos, Miguel, Carlos |
| [`src/credentials/`](src/credentials/) | Almacenamiento cifrado de credenciales | Ignacio, Miguel |
| [`src/account/`](src/account/) | Cuenta de usuario en la extensión | Ignacio, Carlos, Gonzalo |
| [`backend/`](backend/) | Backend de cuentas | Ignacio, Miguel, Gonzalo |

## Mantenedores eméritos

Personas que han dejado de participar activamente. No votan ni tienen permiso de escritura, pero se reconoce su trabajo y se les puede consultar.

Todavía no hay mantenedores eméritos. Cuando los haya, se apuntan aquí con su nombre, su usuario de GitHub y la fecha en que pasaron a eméritos.
