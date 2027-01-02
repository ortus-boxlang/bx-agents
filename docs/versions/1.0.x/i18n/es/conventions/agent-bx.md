---
title: Agent.bx
icon: phosphor-duotone:robot
summary: "La opción avanzada - una clase que extiende el propio AiAgent de bx-ai, para definiciones que necesitan código."
description: "La opción avanzada - una clase que extiende el propio AiAgent de bx-ai, para definiciones que necesitan código."
tags: [conventions, configuration]
---

# Agent.bx

!!! info "La mayoría de los agentes usan Agent.yml"
    La forma predeterminada de definir un agente es un [`Agent.yml`](agent-yaml.md) sencillo. Recurre a `Agent.bx` cuando la definición misma necesita código: hooks, instrucciones dinámicas, tools registradas en código, un método sobreescrito o `detectEnvironment()`. Una carpeta contiene una u otra, nunca ambas. Las secciones sobre [el slug de modelo](#the-model-slug), [overrides de entorno](#overrides-de-entorno), [semántica de fusión](#semántica-de-fusión) y [la ruta de agente siempre activa](#la-ruta-de-agente-siempre-activa) de más abajo aplican a ambas.

`Agent.bx` es la forma avanzada de definir un agente. Un proyecto BxAgents necesita un `Agent.yml` **o** un `Agent.bx`. **Extiende el propio [`AiAgent`](https://ai.ortusbooks.com/main-components/agents/class-based-agents) de bx-ai**, así que *es* el agente - el build lo instancia en lugar de reconstruir uno a partir de un struct de configuración, así que lo que escribes es lo que se ejecuta. Hereda y añade lo que necesites: helpers privados, métodos sobreescritos, tools registradas en código. Porque es una clase real en lugar de un descriptor que devuelve un struct, un IDE puede introspeccionarla como cualquier otra clase de BoxLang - ir a la definición, autocompletar en métodos heredados, todo.

```javascript
class extends="bxModules.bxai.models.runnables.AiAgent" {

	function init() {
		super.init(
			name        : "my-agent",
			description : "A helpful assistant",
			instructions: "You are a helpful assistant.",
			model       : aiModel( provider: "openai", params: { model: "gpt-5" } )
		)
		return this
	}

}
```

`bxAgents new --class` genera el andamiaje exactamente con esta forma (sin `--class`, `new` genera un `Agent.yml`). `instructions.md` es opcional - configura `instructions` directamente en `super.init()`, o coloca el archivo junto a `Agent.bx` y deja que el build lo conecte por ti (ver la tabla abajo).

## Lo que el build agrega encima de la clase

> **La regla:** una convención declarada explícitamente gana; de lo contrario, la clase manda.

Así que un agente que configura todo en su propio `init()` no obtiene nada impuesto, mientras que uno que configura lo mínimo indispensable aún adquiere las convenciones que no especificó. Todo lo de abajo es **opcional** - declara un `configure()` que devuelva cualquiera de estas claves para sobreescribir lo que la clase misma configuró, o la carpeta de convención `instructions.md`/`tools/`/`subagents/` correspondiente:

| Declaras | El build emite | Si no lo declaras |
|---|---|---|
| `instructions.md` | `withInstructions( fileRead( ... ) )` | las propias instrucciones de la clase permanecen |
| `model` en `configure()` | `setModel( aiModel( ... ) )` | el propio modelo de la clase permanece |
| `name` / `description` en `configure()` | `setName()` / `setDescription()` | los propios de la clase permanecen |
| `memory` en `configure()` | `setMemory( ... )` | la propia de la clase permanece |
| la carpeta `tools/` | `withTools( ... )` con las tools de esa carpeta | siempre - `withTools()` **agrega** en bx-ai en lugar de reemplazar, así que las tools que tu clase registró ella misma se mantienen y las `tools/` propias del agente se añaden |
| `tools` / `toolOptions` en `configure()` | `withTools( ... )` con cada `item@module` / `*@module` listado, creadas con las opciones del módulo | sin tools de módulos; ver [Tools](agent-yaml.md#tools) y [Opciones de tools](agent-yaml.md#opciones-de-tools) |
| `subAgents` en la clase, o `subagents/` en disco | `addSubAgent( ... )` por cada hijo | agregado de la misma forma |
| `checkpointer` en `configure()` | `withCheckpointer( ... )` | **inyectado de todos modos** si la clase no configuró ninguno - ver abajo |

!!! info
    El checkpointer es lo único que el build rellena sin que se le pida. Un agente alcanzable desde un gateway sin checkpointer tiene *silenciosamente* roto el human-in-the-loop, así que una clase que no configuró ninguno aún recibe el valor por defecto `cache`. Una clase que configura el suyo propio se deja intacta.

!!! warning
    Deliberadamente **no** implementado comparando tu instancia contra los valores `DEFAULT_AGENT_*` de bx-ai. "¿El autor quiso decir esto, o es simplemente el valor por defecto?" no tiene respuesta, y un autor que genuinamente quería el nombre por defecto lo encontraría silenciosamente reemplazado. La presencia de una declaración externa es un hecho; la intención detrás de un valor por defecto no lo es.

La clase se copia a la app generada en `agent/classes/` y se instancia allí por su propia ruta de archivo absoluta (nunca una búsqueda relativa que dependería de un mapeo registrado), exactamente como se copian `tools/`, `skills/` y `mcp/` - así que un `.bxa` empaquetado la lleva consigo, y `chat`/`invoke`/`serve` todos la instancian de la misma manera, esté o no arrancado un contenedor ColdBox real.

## `configure()` (opcional) - sobreescribiendo lo que la clase configuró

Un método `configure()` es completamente opcional. Declárarlo solo para sobreescribir campos específicos desde fuera de la clase - útil para mantener valores específicos de despliegue (un modelo diferente por entorno, digamos) fuera del propio cuerpo de la clase:

```javascript
class extends="bxModules.bxai.models.runnables.AiAgent" {

	function init() {
		super.init(
			name  : "with-mcp-servers-agent",
			model : aiModel( provider: "openai", params: { model: "gpt-5" } )
		)
		return this
	}

	function configure() {
		return {
			mcpServers : [
				"https://example.com/mcp",
				{ url : "https://other.com/mcp", name : "other" }
			]
		};
	}

}
```

| Campo | Tipo | Notas |
|---|---|---|
| `name` | string | También se convierte en la clave de binding de `config/WireBox.bx` de este agente en tiempo de build (`getInstance( name )`) - ver [schedules/](schedules.md) - así que debe ser único en todo el proyecto (raíz + cada subagente); `build` falla si dos agentes comparten un nombre. |
| `model` | string | Un slug `provider/model` o un nombre de proveedor sin más. Un `profile` (ver [Modelos y perfiles](models.md)) puede sustituirlo. Ver abajo. |
| `description` | string | Opcional. |
| `subAgents` | array de strings | Nombres de carpetas hermanas bajo el `subagents/` del proyecto raíz. Ver [subagents/](subagents.md). |
| `mcpServers` | array | Servidores MCP remotos - cada entrada es una cadena URL o `{ url, name }`. Ver [mcp/](mcp.md). |
| `security` | struct | Reenviado textualmente a los ajustes del módulo `bxai` de la app generada; el propio `SecurityDirector` de bx-ai lo convierte en middleware de guardarraíles. Solo passthrough - BxAgents no tiene convención propia de guardarraíles. |
| `memory` | string o struct | La memoria de conversación del agente. Una cadena bare es una abreviatura para el tipo (`"cache"`); un struct es `{ type, ...config }` y se pasa textualmente a `aiMemory()` - por ejemplo, `{ type: "cache", maxMessages: 50 }`, o con `summaryProvider`/`summaryModel`/`summaryThreshold` para hacer funcional el `/compact` de la interfaz web. Se aplica por nodo, así que un subagente puede declarar el suyo propio. |
| `checkpointer` | struct | `{ type: "cache"\|"file"\|"jdbc", ...config }`. Por defecto `{ type: "cache" }` si se omite. Siempre se aplica - sin uno, los flujos de aprobación human-in-the-loop a través de cualquier gateway que no sea `cli` fallan por completo. |
| `gatewaySession` | struct | `{ policy, maxQueueDepth, attachments, commands }`, todos opcionales (por defecto `"queue"` / `50` / `true`). Solo significativo si el proyecto tiene al menos una entrada de [gateway](gateways/index.md#3-push-style-gateways-type-telegram--slack--discord--email--whatsapp-cloud--teams--twilio--github--signal-and-friends) de estilo push - controla la política del `GatewaySession` generado para un segundo mensaje entrante que llega en un hilo que ya tiene un turno en curso. `policy` debe ser uno de `reject`/`queue`/`steer`/`interrupt`. |
| `agentApi` | struct | `{ enabled, access, tokenEnvVar, tokens, profiles, path, allowedIPs, rateLimit, manageTokens }`, todos opcionales. Controla la ruta de agente siempre activa, en `/__bxagents` salvo que `path` la mueva. Consulta [La ruta de agente siempre activa](#la-ruta-de-agente-siempre-activa) más abajo. |
| `tools`, `toolOptions` | array, struct | Tools de módulos y sus opciones. Ver [Tools](agent-yaml.md#tools) y [Opciones de tools](agent-yaml.md#opciones-de-tools). |
| `provider`, `params`, `options`, `providers`, `profiles`, `defaultProfile`, `profile`, `contextWindow`, `vision`, `embeddings`, `speech`, `transcription`, `image` | varios | Los ajustes del modelo, con la misma forma y las mismas comprobaciones que en [`Agent.yml`](agent-yaml.md). Un subagente no puede definir `params`, `options`, `providers`, `profiles`, `defaultProfile` ni las cuatro capacidades: se aplican a toda la app y pertenecen a la raíz. Ver [Modelos y perfiles](models.md). |
| `notes` | struct | Notas breves que guarda el agente. Ver [Notas](agent-yaml.md#notas). |
| `usage` | booleano | Registra lo que usó cada llamada al modelo. Solo en la raíz. Ver [`usage`](agent-yaml.md#ajustes). |
| `tui` | struct | Cómo se ve el chat de terminal. Solo en la raíz. Ver [`tui`](agent-yaml.md#ajustes). |
| `extensions` | struct | Valores para las [extensiones](extensions.md) del proyecto. Solo en la raíz. |
| cualquier otra clave | cualquiera | Fusionada y disponible en el struct de configuración resuelto, pero no interpretada por BxAgents mismo. |

## The model slug

`model` es la propia convención de BxAgents - bx-ai mismo toma `provider` y `model` como dos argumentos separados de `aiModel()`. BxAgents divide el slug **solo en la primera `/`**, así que un proveedor que él mismo contiene una barra (como el `openrouter/anthropic/claude-x` de OpenRouter) todavía se analiza correctamente:

| Valor de `model` | proveedor | modelo |
|---|---|---|
| `openai/gpt-5` | `openai` | `gpt-5` |
| `openrouter/anthropic/claude-x` | `openrouter` | `anthropic/claude-x` |
| `mock/mock-model` | `mock` | `mock-model` |

Si `model` no tiene ninguna `/` en absoluto, debe ser un nombre de proveedor central conocido (el modelo por defecto del proveedor) - la validación rechaza cualquier otra cosa. Los proveedores centrales reconocidos son: `bedrock`, `cartesia`, `claude`, `cloudflare`, `cohere`, `deepseek`, `docker`, `elevenlabs`, `gemini`, `grok`, `groq`, `huggingface`, `minimax`, `mistral`, `mock`, `ollama`, `openai`, `openai-compatible`, `openrouter`, `perplexity`, `voyage` (mantenidos sincronizados con los propios `CORE_PROVIDERS` de bx-ai). `mock` es un proveedor real, útil para pruebas y CI - nunca hace una llamada de red.

Esta convención de división de slug es por la que pasa un `model` de tipo string declarado en `configure()` - el propio argumento `model` de `super.init()` en cambio toma directamente una instancia real de `AiModel` (`aiModel( provider: "...", params: { model: "..." } )`), ya que la clase ya habla la propia API de bx-ai.

## Overrides de entorno

`Agent.bx` puede declarar un método nombrado según un entorno (por ejemplo, `production()`, `development()`, o cualquier nombre personalizado) que devuelve un struct de overrides - esto funciona tanto si la clase declara también un `configure()` como si no:

```javascript
class extends="bxModules.bxai.models.runnables.AiAgent" {

	function init() {
		super.init(
			name        : "override-agent",
			description : "An agent with an environment override",
			model       : aiModel( provider: "openai", params: { model: "gpt-5" } )
		)
		return this
	}

	function production() {
		return {
			model : "openai/gpt-5-mini"
		};
	}

}
```

El entorno activo se resuelve con esta precedencia (mayor gana):

1. Flag de CLI `--environment` (`bxAgents build --environment=production`)
2. El propio método `detectEnvironment()` de `Agent.bx`, si lo declara
3. Variable de entorno `BX_AGENTS_ENV`
4. `"development"` (por defecto)

### `detectEnvironment()`

Para todo lo que el primer y el tercer nivel no puedan expresar, `Agent.bx` puede declarar un método `detectEnvironment()` y decidir por sí mismo. Lo que devuelva se toma como nombre de entorno literalmente:

```javascript
class extends="bxModules.bxai.models.runnables.AiAgent" {

	function init() {
		super.init( name : "my-agent", model : aiModel( provider : "openai", params : { model : "gpt-5" } ) )
		return this
	}

	function detectEnvironment() {
		return fileExists( expandPath( "/.production-marker" ) ) ? "production" : "development";
	}

}
```

Esto refleja la propia convención de nivel 1 de ColdBox (una config que declara `detectEnvironment()` toma su valor de retorno literalmente), con dos diferencias deliberadas, ambas porque esto se ejecuta en tiempo de **build**:

- Un flag `--environment` explícito **prevalece** sobre `detectEnvironment()` aquí, mientras que ColdBox pone su propio método de detección primero. Un flag que alguien escribió es la declaración de intención más específica disponible.
- El *otro* nivel de detección de ColdBox - un struct `environments` de regexes comparadas contra `CGI.HTTP_HOST` - **no** está soportado. No puede funcionar aquí: el build corre en un proceso CLI sin host HTTP, así que solo describiría la máquina que construye (un runner de CI resolvería `development` para un build de producción).

Devolver una cadena vacía, o algo que no sea una cadena, significa "sin opinión" y cae al siguiente nivel - así un proyecto que calcula su entorno a partir de algo ausente en esta máquina degrada al valor por defecto en vez de fallar el build. Un `detectEnvironment()` que **lanza** es otra cosa: eso es un bug real en el código del propio proyecto, y `build` falla y lo dice.

Esta es una decisión únicamente de **tiempo de build**, distinta de la propia detección de entorno de runtime de ColdBox (la app generada lee `getSetting("environment")` por sí misma, según la convención `environments` de ColdBox) - esta precedencia solo decide qué método de override `environment()` en `Agent.bx`, y qué archivos `boxlang-{env}.json`/`miniserver-{env}.json`, aplica el pipeline de build.

Si no existe ningún método que coincida con el entorno activo, no se aplica ningún override.

## Semántica de fusión

El orden de resolución completo (de menor a mayor precedencia) es:

1. `configure()` (opcional)
2. el método de override de entorno coincidente, si existe
3. `boxlang.json`
4. `boxlang-{environment}.json`
5. `miniserver.json`
6. `miniserver-{environment}.json`

Las claves de struct se fusionan **recursivamente** - un struct anidado en una fuente de mayor precedencia solo sobreescribe las claves que realmente configura, dejando intactas las claves hermanas de una fuente de menor precedencia. Los arrays y todos los valores escalares se **reemplazan completos**, nunca se agregan ni concatenan.

`boxlang.json`/`boxlang-{env}.json`/`miniserver.json`/`miniserver-{env}.json` son todos archivos JSON opcionales en la raíz del proyecto, útiles para configuración que es más fácil de expresar como datos que como código BoxLang (por ejemplo, valores por defecto de modelo):

```json
// boxlang.json
{
	"modelDefaults": { "temperature": 0.7, "maxTokens": 1000 }
}
```

```json
// boxlang-production.json
{
	"modelDefaults": { "temperature": 0.2 }
}
```

Construir con `--environment=production` aquí produce `modelDefaults: { temperature: 0.2, maxTokens: 1000 }` - la fusión recursiva mantuvo `maxTokens` del archivo base ya que `boxlang-production.json` nunca lo mencionó.

!!! warning
    Los secretos (claves de API, tokens) nunca son leídos ni fusionados por BxAgents en tiempo de build - permanecen externos (una variable de entorno del SO, `.env`, un gestor de secretos de plataforma) y son resueltos en vivo por el propio bx-ai en tiempo de ejecución. Ver [Despliegue y secretos](../deployment-and-secrets.md).

## La ruta de agente siempre activa

Todo proyecto construido expone su agente raíz sobre HTTP en una ruta reservada fija, declare o no entradas de [`gateways/`](gateways/index.md):

```text
POST /__bxagents/invoke
POST /__bxagents/stream    # SSE
POST /__bxagents/batch
GET  /__bxagents/info
```

Responden con la forma que da el terminador `toAi()` de ColdBox, pero son rutas del handler propio de la API del agente, así que el mismo [ajuste de acceso](#agentapi) las cubre a ellas y a todas las demás. (El middleware de rutas de ColdBox no alcanza las rutas de `toAi()`, por eso no se usan.) La ruta existe para que el tooling de este módulo siempre tenga una dirección con la que hablar - es la entrada de servicio, no la API pública de tu proyecto. La superficie pública propia de un proyecto va en `gateways/`, en las rutas que elijas.

Una ruta a la que se llega con un verbo que no acepta (un `GET` a `/invoke`) responde `405` con el cuerpo JSON de siempre, `{ "success": false, "error": "...", "code": "method_not_allowed" }`, no una página de error.

### Control de ejecución

Junto a esas cuatro, un handler generado (`handlers/AgentApi.bx`) sirve lo que un cliente de chat necesita para
controlar una ejecución. Es lo que usan `chat --server` y `chat --connect`:

```text
POST /__bxagents/events    # SSE: como /stream, más frames tool y suspended. El cuerpo puede llevar
                           # attachments: [ { name, mime, data (base64) } ], hasta 4 imágenes de 5 MB
POST /__bxagents/cancel    # { threadId, reason? }
POST /__bxagents/steer     # { threadId, input }
GET  /__bxagents/pending   # ?threadId=
POST /__bxagents/resume    # { threadId, decision } -> SSE, como /events
GET  /__bxagents/tools
GET  /__bxagents/profiles   # los perfiles que un cliente puede pedir
GET  /__bxagents/agent    # name, model, what it can do
GET  /__bxagents/sessions   # las conversaciones recientes de quien llama (?source=terminal para las que empezaron ahí; ?all=1 lista las de todos, con de quién es cada una, para un admin)
POST /__bxagents/sessions   # { title? } empieza una: { conversationId }
POST /__bxagents/sessions/rename   # { conversationId, title } pone nombre a una
POST /__bxagents/sessions/fork     # { conversationId, title? } copia una, mensajes incluidos
POST /__bxagents/sessions/delete   # { conversationId } su fila y los mensajes del agente para ella
GET  /__bxagents/export    # ?conversationId=&format=md|html la conversación como archivo para guardar
GET  /__bxagents/whoami    # quién cree el servidor que es quien llama: { id, name, scope, source, agent }
GET  /__bxagents/preferences          # lo que quien llama ha puesto: { preferences : { clave : valor } }
POST /__bxagents/preferences/set      # { key, value }
POST /__bxagents/preferences/delete   # { key }
GET  /__bxagents/history    # ?conversationId= lo que se dijo en una
POST /__bxagents/clear      # { conversationId } olvida sus mensajes
POST /__bxagents/compact    # { conversationId } resume los mensajes antiguos
POST /__bxagents/ping       # { profile? } prueba un modelo con una pregunta diminuta: { ok, model, ms, reply } o { ok : false, model, reason }
GET  /__bxagents/commands   # los comandos con barra que quien llama puede ejecutar, [ { name, hint } ]
GET  /__bxagents/context    # ?conversationId= tamaño estimado del contexto: partes, herramientas más grandes, total, parte de la ventana
POST /__bxagents/command    # { line : "/info", conversationId? } ejecuta uno, responde { blocks, effects, conversationId }
GET  /__bxagents/notes    # las notas de quien llama y las del agente, con cuánto llenan
POST /__bxagents/notes    # { scope : "user" | "agent", text }
POST /__bxagents/notes/update   # { scope, id, text }
POST /__bxagents/notes/remove   # { scope, id }
```

`/events` envía los frames de `/stream` (`thread` primero, `chunk` por cada trozo de la respuesta, `done` al final)
y añade:

| Frame | Datos |
|---|---|
| `tool` | `{ id, name, arguments, status, ms }`, una vez con `status: "running"` y otra con `"ok"` y el tiempo que tardó |
| `suspended` | `{ threadId, pendingActions : [ { toolName, toolArgs } ] }` cuando la ejecución espera una decisión humana |
| `error` | `{ message }` |

`cancel` detiene la ejecución en su siguiente punto de control (antes de la siguiente llamada al modelo o a una tool, no a mitad de un token). `steer` inserta un mensaje en una ejecución en curso. `resume` acepta `approve`, `approve_session` o `reject` y transmite el resto del turno. Una ejecución pertenece a quien la inició: `pending` responde "nada pendiente" y `resume` responde `403` a cualquier otro.

Envía un `conversationId` con `/events` para guardar el turno en una conversación: el servidor la lista a nombre de quien llama (el nombre del token usado, o `local` en una ruta abierta) y la memoria del agente guarda sus mensajes con el mismo id. `sessions`, `history`, `clear` y `compact` trabajan solo con las conversaciones de quien llama; el id de otra persona da `404`, igual que uno que no existe. Responden `404` cuando el servidor no tiene base de datos de chat compartida, y `compact` informa `available: false` cuando la memoria del agente no tiene modelo de resumen.

Las rutas `notes` responden `404` en un agente sin bloque [`notes`](agent-yaml.md#notas). Cada quien lee y cambia sus propias notas de usuario (el propietario es el nombre del token que usó, o `local` en una ruta abierta) y las del agente. Cualquiera puede añadir a ambos alcances o editar una nota; quitar una nota del agente requiere un token `admin` (si no, `403`), porque cambia lo que sabe el agente de todos los usuarios.

Estas rutas están detrás de la misma compuerta `x-bxagents-token` que las otras cuatro (un token ausente o incorrecto es un `401`), y `agentApi.enabled: false` las elimina todas.

### Respuestas, errores y quién llama

Toda respuesta es JSON con `success`. Un fallo es `{ "success": false, "error": "texto para personas", "code": "codigo_maquina" }` con el estado que significa el código:

| Estado | Códigos |
|---|---|
| 400 | `bad_request`, `bad_profile`, `bad_attachment` |
| 401 | `unauthorized` |
| 403 | `forbidden`, `csrf`, `not_your_run` |
| 404 | `not_found`, `no_notes` |
| 409 | `busy`, `conflict` |
| 429 | `rate_limited` |
| 500 | `internal` |

En una ruta abierta, todos son el único usuario `local`, en cualquier superficie, así que el chat del terminal, la página web y un script comparten conversaciones y notas. Quien llama puede decir qué superficie es con la cabecera `x-bxagents-source` (`web`, `terminal` o cualquier nombre simple en minúsculas; `api` si no envía ninguna). La lista de conversaciones lo registra: `GET /__bxagents/sessions` devuelve un `source` por conversación, y `?source=terminal` lista solo esas. Las conversaciones hechas antes de que se registrara tienen el origen en blanco.

Como la ruta está reservada, `build` **rechaza** cualquier entrada de `gateways/` cuyo `path` sea `/__bxagents` o cuelgue por debajo. Dos rutas en un mismo punto de montaje son un conflicto real: una eclipsaría silenciosamente a la otra, y la tuya sería la que nunca responde.

### `agentApi`

`configure()` puede devolver un struct `agentApi` para controlarla:

| Clave | Tipo | Notas |
|---|---|---|
| `enabled` | boolean | Por defecto `true`. Ponlo a `false` para omitir la ruta por completo - para un build que va a un sitio donde no tiene por qué existir. |
| `access` | `open` o `token` | Si quien llama debe demostrar quién es. Si se omite, sigue a las dos claves siguientes: un `tokenEnvVar` o `tokens: true` significa `token`, nada significa `open`. `open` con alguna de ellas, o `token` sin ninguna, es un error de build. |
| `tokenEnvVar` | string | El **nombre** de una variable de entorno que contiene un secreto compartido. Cuando está puesto, cada ruta exige una cabecera de petición `x-bxagents-token` coincidente. |
| `tokens` | boolean | Por defecto `false`. `true` acepta además los [tokens de acceso](#tokens-de-acceso-para-un-agente-desplegado) hechos con `bxAgents token create`. |
| `path` | texto | Por defecto `/__bxagents`. Dónde se sirve toda la API, p. ej. `/agent-api`: una ruta con raíz y segmentos simples (letras, dígitos, `_`, `-`, `~`). Todo lo que esta página llama `/__bxagents` significa esta ruta. Una entrada de `gateways/` no puede estar sobre ella. La página web, `serve` y `chat --server` la siguen solos; `chat --connect` a un servidor que la movió necesita `--api-path=/agent-api`. |
| `allowedIPs` | lista | Por defecto ninguna (cualquiera). Las direcciones y redes que pueden llamar, p. ej. `[ "10.0.0.0/8", "203.0.113.7", "::1" ]`. Es el middleware de ruta `AllowedIPs` de cbSecurity delante de cada ruta, así que cualquier otra dirección recibe `403` (`{ "error": true, "messages": [ "Your IP address is not allowed" ] }`) antes de mirar ningún token. Comprueba la dirección de la conexión, nunca una cabecera `X-Forwarded-For` que elige el cliente; detrás de un proxy inverso todos tienen la dirección del proxy salvo que configures `middleware.trustedProxies` de cbSecurity. `/health` sigue abierto. |
| `rateLimit` | struct | Por defecto ninguno. `{ requests, perSeconds }`: como máximo `requests` llamadas desde una misma dirección en cada ventana de `perSeconds` segundos. Es el middleware de ruta `Throttle` de cbSecurity, un solo contador para toda la API, guardado en CacheBox. Pasarse responde `429` con una cabecera `Retry-After`; cada respuesta lleva `X-RateLimit-Limit` y `X-RateLimit-Remaining`. |
| `manageTokens` | boolean | Por defecto `false`. `true` permite a un admin crear, listar y revocar [tokens de acceso](#tokens-de-acceso-para-un-agente-desplegado) por la API (`GET`/`POST /__bxagents/tokens`, `POST /__bxagents/tokens/revoke`) y en la [página Access](web-ui.md#access) de la app web. Son tokens de servicio; las personas con [cuenta](web-ui.md#cuentas) crean los suyos sin esto. Requiere `tokens: true` y una API con token; un token `chat` recibe `403`. El secreto de un token nuevo solo está en la respuesta de la creación. Desactivado, los tokens de servicio se crean solo con `bxAgents token create`. |
| `profiles` | lista | Por defecto ninguno. Los [perfiles](models.md#perfiles) que un cliente puede pedir con `options.profile` en `/events`, y lo que lista `GET /__bxagents/profiles` (nunca una clave). Cualquier otro perfil es un `400`, así que un llamante no puede elegir un modelo que no ofreciste. `chat --connect` usa esta lista para `/profile`. Cada nombre debe estar declarado en `Agent.yml`, o ser `default`. |

```javascript
function configure() {
	return {
		name     : "my-agent",
		model    : "openai/gpt-5",
		agentApi : {
			tokenEnvVar : "BXAGENTS_API_TOKEN"
		}
	};
}
```

Como esto viene de `configure()`, se puede acotar por entorno con un [override de entorno](#overrides-de-entorno) como cualquier otra clave - así un proyecto puede dejar la ruta abierta en local y exigir un token en producción:

```javascript
function production() {
	return {
		agentApi : { tokenEnvVar : "BXAGENTS_API_TOKEN" }
	};
}
```

### Detener y dirigir una ejecución

`POST /cancel` y `POST /steer` reciben el `threadId` del primer frame del stream de la ejecución. Una ejecución pertenece a quien la inició: el servidor entrega a bx-ai un id acotado a quien llama (`u:<usuario>:<threadId>`), así que el `threadId` de otro usuario no alcanza nada, y un id de hilo que no está corriendo para ti recibe `cancelled: false` (o `steered: false`). No hay excepción para administradores. Reanudar una ejecución en pausa es distinto: solo puede hacerlo quien la inició (`POST /resume`); cualquier otro recibe `403` con `code: "not_your_run"`.

### Abierta o con token

`access: open` (el valor por defecto cuando nada más está puesto) no pregunta nada a nadie: todos son el único usuario `local`. Está pensada para tu propia máquina. Cuando a `serve` se le dice que escuche en una dirección que otras máquinas pueden alcanzar (`--host=0.0.0.0`, por ejemplo) y la API está abierta, imprime un aviso al arrancar:

```text
WARNING: the agent API is open and this server listens on every network interface (port 8080). Anyone who can reach it can chat with the agent, use its tools and read its conversations. Set agentApi.access to token ...
```

`access: token` pone cada ruta de la API tras una sola comprobación, hecha antes de que corra ninguna acción, por middleware de rutas de ColdBox. Eso incluye `invoke`, `stream`, `batch` e `info`, y las mismas cuatro rutas de cualquier [gateway que exponga el agente](gateways/index.md) (`exposes: "agent"`), que siguen este único interruptor. Una petición que no lleva ni el secreto compartido ni un token emitido recibe `401` y nunca llega al agente.

La verja **falla cerrada**: si la variable nombrada está sin definir o vacía en tiempo de ejecución, no coincide nada - nunca degenera en comparar `""` con `""` y dejar pasar a todo el mundo. Una petición sin un token válido recibe un `401` con un pequeño cuerpo JSON, y nunca llega al agente.

!!! warning
    `tokenEnvVar` nombra una **variable**, nunca el secreto en sí. `build` rechaza un valor que no sea un nombre válido de variable de entorno, precisamente para que aquí no se pueda commitear un token literal por error. Solo el nombre de la variable llega al código generado.

![La página Access de la web app: la lista de tokens y el formulario que crea un token](../assets/webui/webui-access.png)

### Tokens de acceso para un agente desplegado

Un secreto compartido (`tokenEnvVar`) basta para un solo llamador. Para dejar entrar a varias personas o máquinas, cada una con un nombre que puedes revocar, activa los tokens emitidos:

```yaml
# Agent.yml
agentApi:
  tokens: true
```

Hazlos donde está la base de datos del agente: en el servidor, o en el proyecto antes de empaquetarlo.

```bash
bxAgents token create --name=laptop --expires=90d
bxAgents token create --name=ci --scope=admin
bxAgents token list
bxAgents token revoke --name=laptop
```

- Un token se muestra **una vez**, al crearlo. Solo se guarda su SHA-256, así que un archivo de base de datos robado no sirve para llamar al agente.
- El llamador lo envía en la cabecera `x-bxagents-token`, o lo hace `bxAgents chat --connect=<url> --token=<token>` (o `BXAGENTS_TOKEN`).
- El nombre es quien llama. Una ejecución pertenece al token que la inició, y un token no puede responder la aprobación pendiente de otro. El alcance (scope) es `chat` o `admin`.
- Revocar surte efecto en la siguiente petición, sin reiniciar. Un token también puede caducar (`--expires=90d`, `12h`, `2w` o una fecha).
- Con `tokens: true` y sin `tokenEnvVar`, un servidor que aún no tiene tokens rechaza a todos. Con ambos, el secreto compartido funciona como un token `admin`, así se puede llegar a un despliegue nuevo antes de que exista el primer token.
- Los tokens viven en la [base de datos de chat compartida](web-ui.md#el-almacén-sqlite) (`chat.db` en la carpeta de datos del agente, `~/.bxagents/<nombre del agente>/` por defecto). Ejecuta `token` en el proyecto, o en un servidor desplegado con `BXAGENTS_DB` apuntando al archivo que usa la app.

Pon HTTPS delante de cualquier servidor al que viaje un token: un token por HTTP simple se puede leer en la red.

!!! info
    La ruta queda ligada al host en el que escuche el [miniserver](../cli-reference.md#serve) - `127.0.0.1` por defecto, así que nada es alcanzable fuera de la máquina salvo que la expongas deliberadamente. `tokenEnvVar` es lo que importa en cuanto lo hagas, y para cualquier artefacto `.bxa` construido que despliegues.
