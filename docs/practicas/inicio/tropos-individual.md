# Modelo Tropos individual

Transcripción del diagrama «01.1 Tropos Analysis Diagram» de Visual Paradigm. Los rectángulos representan actores y los óvalos, casos de uso. Las líneas continuas indican asociaciones y las flechas discontinuas, relaciones de inclusión.

```mermaid
flowchart LR
    n0(["Impedir el acceso a información sensible"])
    n1["Desarrollador"]
    n2(["Acceder a información sensible"])
    n3(["Detectar y enmascarar secretos"])
    n7(["Optimizar el consumo de tokens"])
    n9(["Garantizar cobertura de detección de secretos próxima al 100%"])
    n10["Agente malicioso"]
    n11(["Usabilidad"])
    n14(["Enrutar el prompt al modelo de IA más adecuado"])
    n15(["Mejorar el prompt"])
    n19(["Integración de IDEs"])
    n20(["UI Intuitiva"])
    n3 -.-> n0
    n1 --- n0
    n2 --- n0
    n1 --- n7
    n1 --- n11
    n10 --- n2
    n9 --- n2
    n15 -.-> n7
    n14 -.-> n7
    n20 -.-> n11
    n19 -.-> n11
```
