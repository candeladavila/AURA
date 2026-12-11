# Práctica P10 · Informe de detecciones de AURA

Pedimos a una IA la misma funcionalidad dos veces: una solo con texto (**A**) y otra añadiendo nuestros modelos de seguridad (**B**). Las dos versiones funcionan y pasan sus pruebas, pero solo B descarta los datos sensibles que pudieran llegarle por error.

## Qué se pedía

HU10-T02 (#72) genera un informe local con lo que ha enmascarado HU03. Por cada secreto indica el tipo, la etiqueta, dónde empieza y el marcador que lo sustituye, además de la fecha límite para recuperar el chat (última actividad más 30 días, en UTC).

La regla principal es que el informe nunca incluya el secreto ni pistas sobre él: ni fragmentos, ni longitud, ni huella, ni contexto. Mostrar la alerta al usuario queda fuera de esta tarea.

El informe es un objeto en memoria, no un fichero, y tiene el mismo formato en A y en B. Convertido a JSON, queda así:

```json
{
  "requestId": "9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90",
  "recoverableUntil": "2027-01-01T15:30:00.000Z",
  "detections": [
    {
      "type": "aws-access-key-id",
      "typeLabel": "ID de clave de acceso de AWS",
      "location": { "line": 2, "column": 19 },
      "marker": "<SECRET_9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90_1>"
    }
  ]
}
```

Si no hay secretos, `detections` es una lista vacía. Cada campo se explica en [la estructura del informe](../../informe-de-detecciones.md).

## Modelos

| Modelo | Qué cuenta | Fuente |
| --- | --- | --- |
| [Secure Tropos](diagramas/secure-tropos.svg) | Quién participa, qué quiere cada uno y qué amenaza hay: alguien no autorizado que intenta deducir secretos leyendo el informe | [`secure-tropos.puml`](secure-tropos.puml) |
| [DSM](diagramas/dsm.svg) | Qué patrones protegen el informe y qué pruebas lo comprueban | [`dsm.puml`](dsm.puml), el `security-dsm.puml` del guion |

El Secure Tropos está dibujado con casos de uso porque el complemento no admite la notación de Tropos. El enmascarado de HU03 se modela como actor porque es un sistema externo al SUD. Su objetivo, que no aparece en el diagrama, es enmascarar los secretos antes de enviar el prompt.

El DSM usa dos patrones:

| Patrón | Objetivo | Dónde se aplica |
| --- | --- | --- |
| Proyección explícita de metadatos | Copiar solo los campos permitidos, aunque lleguen otros | Cualquier salida creada a partir de datos que conocen el secreto |
| Anotación en el punto de enmascarado | Que cada entrada corresponda a un secreto enmascarado de verdad | Cualquier componente que deba explicar una transformación sin guardar el valor original |

**Visual Paradigm.** Importamos los dos diagramas en la versión 17, con PlantUML v1.0.0. Para el Secure Tropos hizo falta una [variante compatible](exportaciones-vp/secure-tropos-compatible.puml), con las categorías en las etiquetas en lugar de en estereotipos. Ese es el fichero que importamos; el que exportó el complemento es [`secure_tropos_compatible.puml`](exportaciones-vp/secure_tropos_compatible.puml). Al exportar, cinco flechas perdieron la dirección, así que B recibió los PlantUML originales. El proyecto VPP no está en el repositorio porque contiene metadatos de la máquina.

## Resultados

Usamos dos sesiones independientes de Codex CLI, con la misma configuración y el mismo commit de partida. Estos son el [prompt de A](prompt-A.txt) y el [prompt de B](prompt-B.txt).

| Aspecto | A · Solo texto | B · Con modelos |
| --- | --- | --- |
| Funcionalidad | Completa | Completa, con la producción de metadatos y el informe separados |
| Código ejecutable | Sí: 413 pruebas unitarias y 10 de integración | Sí: 417 pruebas unitarias y 10 de integración |
| Pruebas nuevas | 2 | 6 |
| Requisitos funcionales probados | Orden, solapamiento, ubicación, marcador, informe vacío y fecha | Los mismos, más empate entre patrones, marcadores preexistentes y fecha con desfase horario |
| Seguridad probada | Solo con datos normales | También con campos inesperados |
| Casos negativos y ataques | Solo el texto sin secretos | Además, una entrada con datos sensibles ficticios |
| Patrones del DSM | Cumple la anotación, no la proyección | Cumple los dos |
| Correcciones manuales | 0 | 0 |
| Problemas detectados | Conserva campos extra y define los 30 días aparte del historial | No prueba el rechazo de un tipo de detección desconocido; tests guardados con BOM |

Los resultados de [A](experimento-A/resultados.txt) y [B](experimento-B/resultados.txt) incluyen un extracto de la ejecución original en Windows y la salida completa de una revalidación en Linux, con los mismos totales. Las pruebas de integración validan la extensión existente; el informe se comprueba en las unitarias y de contrato.

### ¿Son fiables las pruebas?

Las de A dan una **falsa confianza**. Pasan todas, pero si añadimos a la entrada un valor secreto ficticio y su contexto, A los deja en el informe y B los elimina ([comparación](comparacion-metadatos.txt)). Esto no significa que A filtre secretos hoy: su productor normal no envía esos campos. El riesgo aparece si algún día cambia.

Las de B sí detectan el problema: al quitar la proyección en una copia temporal, la prueba correspondiente falla.

## Análisis

1. **Influencia del contexto.** Ambas versiones cumplen lo pedido. Con los modelos, la IA separó mejor las responsabilidades y probó cada parte.
2. **Conocimiento de seguridad.** B filtra los datos al crear el informe. No lo descubrió sola: el DSM ya pedía esa proyección y su prueba.
3. **Pruebas.** B tiene cuatro más, pero lo importante es que prueba qué pasa cuando llegan datos que no deberían.
4. **Secure Tropos.** Hace visible al atacante, y la prueba negativa de B encaja con esa amenaza. Al dar los dos modelos juntos, no sabemos cuánto aportó cada uno.
5. **Calidad.** Preferimos B: resiste mejor los cambios y comparte con el historial el plazo de 30 días.
6. **Interpretación y limitaciones.** B convirtió en pruebas todo lo que pedía el DSM y no vimos relaciones malinterpretadas. Añadió por su cuenta la prueba de marcadores preexistentes y el rechazo de tipos desconocidos. Aun así, la comparación tiene límites:
   - Solo hay una ejecución de cada experimento.
   - No podemos acreditar que ambas sesiones usaran el mismo modelo de IA, como exige el guion.
   - El prompt de B también pedía pruebas negativas, así que la mejora puede no deberse solo a los modelos.
7. **Valoración.** Los modelos ayudaron a convertir «que no se filtren secretos» en algo que una prueba puede comprobar.

## Conclusiones

Modelar mereció la pena sobre todo porque nos obligó a concretar la seguridad antes de pedir el código. La IA siguió bien esas indicaciones, pero el resultado depende de lo bueno que sea el modelo. A cambio, hay que dedicar tiempo a modelar y a pelearse con las limitaciones del complemento.

Con un solo intento por experimento, esto es un indicio, no una demostración. Para confirmarlo habría que repetirlo varias veces y probar por separado cada modelo y la petición de pruebas negativas.

## Cómo reproducirlo

1. Extrae dos copias limpias del [commit base](https://github.com/candeladavila/AURA/tree/2c9c3672651d518771c79cf6cae8ea68f6e3af5f).
2. Copia sobre su `src/` el de [experimento-A](experimento-A/) en una y el de [experimento-B](experimento-B/) en la otra.
3. En cada copia, ejecuta `npm ci`, `npm run check` y `npm run test:integration` con Node.js 22 o 24. Con Node.js 26 fallan 33 pruebas de red ajenas a esta tarea.
4. Desde esta carpeta, ejecuta `node comparar-metadatos.cjs <copia-A> <copia-B>`. La salida debe coincidir con [`comparacion-metadatos.txt`](comparacion-metadatos.txt).
