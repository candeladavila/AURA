# ADR-017: Gasto publicado y presupuesto local por organización

## Estado

Aceptado con la implementación de la [issue #211](https://github.com/candeladavila/AURA/issues/211).

## Requisitos

RF-06, RNF-01, RNF-02, RNF-09, RNF-10 y RNF-11.

## Decisión

El gasto se lee de los [informes oficiales compatibles](../investigacion/gasto-mensual-proveedores.md) a petición del usuario. AURA muestra el mes en UTC y compara el coste publicado de la organización que corresponde a la credencial con un presupuesto local en USD. El presupuesto no aplica límites ni modifica los ajustes del proveedor.

La credencial opcional de facturación se introduce en un diálogo nativo y se guarda con el presupuesto en un registro por proveedor de `SecretStorage`, con un espacio de nombres distinto del de las claves de chat. Al sustituir la credencial se pide un presupuesto para la nueva organización. Las peticiones se dirigen desde el proceso de la extensión al origen oficial del proveedor y rechazan redirecciones. La webview recibe el estado y, si existen, el gasto, el presupuesto, la moneda, el periodo y el ámbito. Las claves y los mensajes de error del servicio remoto no forman parte del contrato de la vista. Esto mantiene las decisiones de los ADR-004, ADR-008 y ADR-014.

## Consecuencias

La ficha distingue un cero publicado de la ausencia de datos y muestra cuándo el gasto supera el presupuesto. El informe de un proveedor puede llegar con retraso y no siempre cubre todos sus tipos de facturación. Los proveedores sin una integración compatible se muestran sin cifra.
