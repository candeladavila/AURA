# Modelo Tropos unificado

Transcripción del diagrama «01.1 Tropos Analysis Diagram» de Visual Paradigm. Los rectángulos representan actores y los óvalos, casos de uso. Las líneas continuas indican asociaciones y las flechas discontinuas, relaciones de inclusión.

```mermaid
flowchart LR
    n0(["Gestionar modelos"])
    n1(["Mejorar el prompt"])
    n2(["Integración en Visual Studio Code"])
    n3(["UI intuitivo"])
    n4(["Usabilidad"])
    n5(["Optimizar el output de cada prompt"])
    n6(["Proteger información sensible"])
    n7(["Optimizar costes"])
    n8(["Generar reporte de secretos encontrados"])
    n9["Desarrollador"]
    n10["Atacante externo"]
    n11(["Anonimizar y reemplazar localmente la información sensible antes de cualquier envío externo"])
    n12(["Extraer información sensible de los Prompts"])
    n13(["Detectar y anonimizar información sensible localmente"])
    n28(["Selección manual del modelo"])
    n29(["Selección automática del modelo mediante enrutamiento"])
    n9 --- n8
    n6 --- n9
    n9 --- n7
    n9 --- n5
    n9 --- n4
    n13 -.-> n8
    n13 -.-> n6
    n10 --- n12
    n12 --- n6
    n11 --- n12
    n1 -.-> n5
    n0 -.-> n5
    n2 -.-> n4
    n3 -.-> n4
    n0 --- n28
    n0 --- n29
    n29 --- n7
```
