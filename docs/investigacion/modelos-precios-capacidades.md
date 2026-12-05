# Investigación: modelos del catálogo, precios y capacidades

Consulta: 5 de diciembre de 2026. Alcance: identificadores de `src/providers/providersService.ts` para la issue #76. Los precios siguientes corresponden a las API directas de cada proveedor, en dólares estadounidenses por millón de tokens, para entrada de texto no cacheada y salida en modalidad estándar de pago. No incluyen impuestos, almacenamiento de caché, herramientas, descuentos por lotes ni otros cargos. Las tarifas y la disponibilidad pueden cambiar; no sustituyen una comprobación en el momento de uso.

| Identificador | Entrada USD/1 M | Salida USD/1 M | Límites y modalidades | Fuente oficial |
| --- | ---: | ---: | --- | --- |
| `gpt-4.1` | 2 | 8 | Contexto 1.047.576; salida máxima 32.768 tokens. Entrada de texto e imagen; salida de texto. | [Ficha GPT-4.1](https://developers.openai.com/api/docs/models/gpt-4.1) |
| `gpt-4.1-mini` | 0,40 | 1,60 | Contexto 1.047.576; salida máxima 32.768 tokens. Entrada de texto e imagen; salida de texto. | [Ficha GPT-4.1 mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini) |
| `claude-sonnet-5` | 2 | 10 | Contexto 1 millón; salida máxima 128.000 tokens. Entrada de texto e imagen; salida de texto. | [Modelos de Claude](https://platform.claude.com/docs/en/models/overview), [precios de Claude](https://platform.claude.com/docs/en/about-claude/pricing) |
| `claude-haiku-4-5-20251001` | 1 | 5 | Contexto 200.000; salida máxima 64.000 tokens. Entrada de texto e imagen; salida de texto. | [Modelos de Claude e identificadores](https://platform.claude.com/docs/en/about-claude/models/whats-new-claude-4-5), [precios de Claude](https://platform.claude.com/docs/en/about-claude/pricing) |
| `gemini-3.6-flash` | 0,75 | 3,75 | Límite de entrada 1.048.576; salida máxima 65.536 tokens. Entrada de texto, imagen, vídeo, audio y PDF; salida de texto. | [Ficha Gemini 3.6 Flash](https://aistudio.google.com/docs/models/gemini-3.6-flash), [tarifas Gemini](https://aistudio.google.com/docs/pricing#gemini-3.6-flash) |
| `gemini-3.5-flash-lite` | 0,30 | 2,50 | Límite de entrada 1.048.576; salida máxima 65.536 tokens. Entrada de texto, imagen, vídeo, audio y PDF; salida de texto. | [Ficha Gemini 3.5 Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite), [tarifas Gemini](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite) |

## Matices para implementar o actualizar tarifas

- Las fichas de OpenAI marcan ambos GPT-4.1 como **obsoletos**. Eso no permite inferir por sí solo que estén retirados ni que funcionen para una cuenta concreta. Las mismas fichas indican soporte para llamada a funciones y salidas estructuradas.
- Google indica que los precios estándar de Gemini 3.6 Flash serán 1,50 USD de entrada y 7,50 USD de salida por millón de tokens desde el 1 de enero de 2027; las cifras de la tabla son las anunciadas hasta el 31 de diciembre de 2026. La salida de Gemini incluye los tokens de pensamiento facturables. [Fuente](https://aistudio.google.com/docs/pricing#gemini-3.6-flash).
- La [página de precios de Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) afirma que 2/10 para Sonnet 5 es la tarifa estándar y que el aumento previsto a 3/15 no tendrá lugar. Una [página de comparación anterior](https://platform.claude.com/docs/en/about-claude/models/whats-new-claude-4-5) aún muestra 3/15 y describe 2/10 como una promoción hasta agosto de 2026. Se prioriza la página específica de precios, que explica explícitamente el cambio; conviene verificar antes de aplicar la tarifa.
- Los límites de Gemini se expresan como máximo de entrada y de salida; los de OpenAI y Claude se presentan como ventana de contexto y máximo de salida. No son necesariamente magnitudes intercambiables.
- Las cifras describen modalidades y prestaciones publicadas por los proveedores, no demuestran que AURA ya las soporte ni que una API Key o región concretas tengan acceso. No se ha hecho ninguna petición autenticada a las API.
