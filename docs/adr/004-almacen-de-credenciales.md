# ADR-004: SecretStorage de VS Code para API Keys y mapeos

## Estado

Propuesto

## Requisitos relacionados

- RNF-02, RF-06
- RNF-01, RNF-13

## Contexto

Las API Keys de los proveedores y las credenciales deben guardarse cifradas y mostrarse enmascaradas (RNF-02). Si las ciframos nosotros en SQLite, necesitamos una clave maestra y hay que guardarla en algún sitio: es el mismo problema que queremos resolver. VS Code ofrece `SecretStorage`, que delega en el llavero del sistema operativo.

RNF-02 dice «cifrada en la base de datos». Este ADR lo interpreta como «cifrada en reposo por un mecanismo seguro del sistema», no necesariamente dentro de SQLite.

## Opciones consideradas

- **`SecretStorage` de VS Code**: el cifrado y la clave los gestiona el sistema operativo, sin clave maestra propia. Las claves quedan fuera de la base de datos y se enlazan por referencia. Depende del llavero de cada sistema.
- **Cifrado propio en SQLite con clave maestra**: cumple RNF-02 al pie de la letra, pero hay que custodiar la clave maestra, que acaba en disco junto a los datos cifrados o pidiendo una contraseña al usuario en cada arranque.
- **Texto plano en la configuración de VS Code**: queda descartado por incumplir RNF-02.

## Decisión

Las API Keys y cualquier otro secreto que AURA tenga que conservar (incluido el mapeo del ADR-005) se guardan con `SecretStorage`. SQLite solo guarda una referencia. La interfaz muestra las claves enmascaradas, con solo los últimos caracteres visibles (por ejemplo `sk-…a1b2`), y nunca se escriben en logs (RNF-01).

## Consecuencias

- No hay que diseñar ni custodiar un esquema de cifrado propio.
- Si el equipo prefiere cumplir RNF-02 al pie de la letra, hay que revisar este ADR antes de aceptarlo, o reformular el requisito.
- Si el llavero del sistema no está disponible (algunos entornos remotos o Linux sin servicio de llavero), la extensión debe avisar al usuario y no guardar las claves en claro.
- Borrar la cuenta o un chat debe borrar también las entradas correspondientes de `SecretStorage` (RF-05, RNF-06).
