# ADR-018: ChatGPT como proveedor mediante OAuth local

## Estado

Aceptado con la implementación de la [issue #228](https://github.com/candeladavila/AURA/issues/228). Cubre RF-17 y RNF-01, RNF-02 y RNF-09.

## Decisión

AURA usa [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source/sign-in) como aplicación pública de código abierto para ejecución local. El flujo abre el navegador de sistema y devuelve el código a un listener temporal en `127.0.0.1`. Usa PKCE S256, estado y nonce. La extensión valida la firma del ID token, el emisor, la audiencia, la vigencia, la identidad y el permiso específico de uso del plan antes de guardar la sesión.

La extensión admite una conexión activa. Guarda el identificador de instalación, el registro y las credenciales en el `SecretStorage` local de VS Code, con claves separadas de las de OpenAI Platform y de la cuenta de AURA. Las renovaciones se serializan. Al desconectar se borran las credenciales locales y se intenta revocar el token renovable en OpenAI. Si OpenAI no confirma la revocación, la extensión lo indica.

El catálogo se carga desde la API oficial con el token del plan. El selector usa las etiquetas publicadas y envía el identificador del modelo. La suscripción se selecciona de forma explícita en modo Manual. El chat envía el prompt enmascarado a Responses con `store: false`, sin habilitar herramientas, y exige un evento de finalización. Los recuentos de tokens se incorporan al historial del modo habitual. La conexión y el envío se ofrecen en el host local de una ventana de confianza.

## Consecuencias

El usuario autoriza la conexión y gestiona su cuota en ChatGPT. Las ventanas que muestra la ficha de solo lectura proceden de la cuenta de Codex y pueden corresponder a otro espacio o cuenta; el flujo de OAuth de AURA y el estado de Codex se mantienen independientes. La extensión muestra un aviso cuando el envío se restringe y ofrece acceso al panel oficial de uso.
