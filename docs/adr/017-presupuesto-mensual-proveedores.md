# ADR-017: Gasto publicado y presupuesto local por organización o clave

## Estado

Aceptado con la implementación de la [issue #211](https://github.com/candeladavila/AURA/issues/211).

## Requisitos

RF-06, RNF-01, RNF-02, RNF-09, RNF-10 y RNF-11.

## Decisión

El gasto se lee de los [informes oficiales compatibles](../investigacion/gasto-mensual-proveedores.md) a petición del usuario. AURA muestra el mes en UTC y compara el coste publicado con un presupuesto local en USD del mismo ámbito. El usuario elige la organización de la credencial de facturación o una API key mediante su identificador oficial. El presupuesto sirve como referencia visual y el proveedor gestiona sus propios límites.

La credencial opcional de facturación se introduce en un diálogo nativo y se guarda con el presupuesto y, cuando se selecciona una API key, con su identificador en un registro por proveedor de `SecretStorage`. Este registro usa un espacio de nombres distinto del de las claves de chat. Al cambiar de credencial, de organización o de clave se pide un presupuesto para ese ámbito. Las peticiones salen del proceso de la extensión hacia el origen oficial del proveedor y rechazan redirecciones. En una consulta por clave solo se suman los cargos que el proveedor atribuye a ese identificador. La webview recibe únicamente el estado y, si existen, el gasto, el presupuesto, la moneda, el periodo y el ámbito. Esto mantiene las decisiones de los ADR-004, ADR-008 y ADR-014.

## Consecuencias

La ficha distingue un cero publicado de la ausencia de datos y muestra cuándo el gasto publicado supera el presupuesto. El informe de un proveedor puede llegar con retraso y su cobertura depende del tipo de facturación. La ficha indica el corte en días UTC cerrados del informe de organización de Anthropic. Los proveedores sin una integración compatible se muestran sin cifra. Eliminar un proveedor borra también su configuración local de facturación.
