# ADR-004: SecretStorage de VS Code para API Keys y mapeos

## Estado

Aceptado. Los mapeos de chat se implementan en HU03-T03 (RNF-13, ADR-005) y las API Keys de proveedores en HU09-T04, según el ADR-007.

## Requisitos relacionados

- RNF-02, RF-06
- RNF-01, RNF-13

## Contexto

Las API Keys de los proveedores y las credenciales deben guardarse cifradas y mostrarse enmascaradas (RNF-02). Si las ciframos nosotros en SQLite, necesitamos una clave maestra y hay que guardarla en algún sitio: es el mismo problema que queremos resolver. VS Code ofrece `SecretStorage`, que delega en el llavero del sistema operativo.

La redacción original de RNF-02 exigía almacenar las credenciales y las API Keys «de forma cifrada en la base de datos». Este ADR propuso interpretar esa exigencia como cifrado en reposo mediante `SecretStorage`, fuera de SQLite; esa interpretación requería alinear el DGR antes de implementar las claves de proveedores.

La [PR #30](https://github.com/candeladavila/AURA/pull/30) (HU09-T01, commit `a7d0bb0`) ya actualizó RNF-02 en el DGR: las API Keys deben guardarse cifradas en reposo en el almacén seguro del sistema operativo. El [ADR-007](007-almacenamiento-de-proveedores.md) concreta su almacenamiento. HU03-T03 utiliza `SecretStorage` para los mapeos del chat, cubiertos por RNF-13 y el [ADR-005](005-deteccion-y-enmascarado-de-secretos.md); no implementa el almacenamiento de las claves de proveedores.

## Opciones consideradas

- **`SecretStorage` de VS Code**: el cifrado y la clave los gestiona el sistema operativo, sin clave maestra propia. Las claves quedan fuera de la base de datos y se enlazan por referencia. Depende del llavero de cada sistema.
- **Cifrado propio en SQLite con clave maestra**: cumplía la redacción original de RNF-02 al pie de la letra, pero hay que custodiar la clave maestra, que acaba en disco junto a los datos cifrados o pidiendo una contraseña al usuario en cada arranque.
- **Texto plano en la configuración de VS Code**: queda descartado por incumplir RNF-02.

## Decisión

Las API Keys y cualquier otro secreto que AURA tenga que conservar (incluido el mapeo del ADR-005) se guardan con `SecretStorage`. SQLite solo guarda una referencia. La interfaz muestra las claves enmascaradas, con solo los últimos caracteres visibles (por ejemplo `sk-…a1b2`), y nunca se escriben en logs (RNF-01).

## Consecuencias

- No hay que diseñar ni custodiar un esquema de cifrado propio.
- Si el llavero del sistema no está disponible (algunos entornos remotos o Linux sin servicio de llavero), la extensión debe avisar al usuario y no guardar las claves en claro.
- Borrar la cuenta o un chat debe borrar también las entradas correspondientes de `SecretStorage` (RF-05, RNF-06).
