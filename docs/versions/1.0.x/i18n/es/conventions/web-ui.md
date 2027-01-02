---
title: La web app
icon: phosphor-duotone:chat-circle-text
summary: La web app generada - trece páginas, chat con streaming, rutinas, vault, logs y copias de seguridad.
description: La web app generada: un menú a la izquierda y trece páginas (chat, conversaciones, rutinas, registro, conectores, memoria, vault, ajustes, agente, gateways, logs, acceso, datos y copias), streaming, aprobaciones y un almacén SQLite.
tags: [conventions, gateways, web-ui]
---

# La web app

Una entrada `gateways/*.bx` con `exposes: "webui"` envía una web app completa para el agente: un menú a la izquierda con [trece páginas](#las-páginas), un chat con streaming, razonamiento y llamadas de tool, aprobaciones human-in-the-loop, temática por visitante, y un almacén SQLite real detrás.

Vive bajo [gateways/](gateways/index.md) porque ahí es donde se declaran las exposiciones, pero es un subsistema por derecho propio, que es por lo que tiene su propia página.

<video controls preload="metadata" poster="/assets/video/web-trailer-poster.png" style="max-width:100%">
  <source src="/assets/video/web-trailer.mp4" type="video/mp4">
  <source src="/assets/video/web-trailer.webm" type="video/webm">
  <track kind="captions" src="/assets/video/web-trailer.vtt" srclang="en" label="English" default>
</video>

*Poco más de tres minutos por toda la web app, con narración en inglés. Las respuestas vienen de un modelo de demostración con guion. Los subtítulos están activados.*

```javascript
// gateways/chat.bx
class {
	function configure() {
		return {
			exposes     : "webui",
			path        : "/chat",
			apiKeyEnvVar: "CHAT_UI_API_KEY"   // opcional - ver Asegurando la API
		};
	}
}
```

Eso instala la app web en `<path>`: un módulo de ColdBox (`bxagentsui`) con sus propios handlers, rutas, layouts y vistas, copiado en la app generada. La app es cliente de la [API del agente](agent-bx.md#la-ruta-de-agente-siempre-activa) en `/__bxagents`, la misma que usan el chat de terminal y los gateways, así que no hay una segunda API bajo `<path>`. La API del agente debe seguir activa (`agentApi.enabled: false` con una entrada `webui` es un error de build).

![La interfaz web de chat generada: una barra lateral de conversaciones, un transcript de varios turnos, y un encabezado/compositor con marca](../assets/webui-chat-light.png)

La captura de pantalla anterior muestra la web app que distribuye este repositorio, con la marca de [`examples/webui-agent`](https://github.com/ortus-boxlang/bx-agents/tree/development/examples/webui-agent) (su propia configuración de `theme`/`title`/`icon`) y poblada con contenido de conversación de ejemplo para ilustrarla; `bxAgents build && bxAgents serve` en ese ejemplo la reproduce de verdad.

La app está escrita con [Alpine.js](https://alpinejs.dev) y Sass y se compila con Vite en la carpeta `ui/` de este repositorio, y el build va **dentro del módulo** pero no se confirma: `./gradlew shadowJar` lo genera (necesita Node 24 además de Java), así que el módulo instalado ya lo trae, `bxAgents build` nunca ejecuta `npm install`/`npm run build`, y un proyecto generado nunca necesita Node ni npm instalados en absoluto. El build escribe la configuración del módulo (ruta, marca, tema, archivos de extensiones) en `config/bxagentsui.json` de la app generada. Sus scripts y estilos se sirven desde `/modules/bxagentsui/includes` y no carga nada de un CDN. Para cambiar la app misma, ver [Trabajar en la app web](#trabajar-en-la-app-web).

Esa restricción es sobre el build, no sobre el alcance. La página es un cliente completo: barra lateral de conversación, streaming con razonamiento y llamadas de tool, aprobaciones, compactación, temática del lado del servidor. Lo que realmente todavía falta se lista bajo [What is not here yet](#what-is-not-here-yet).

La página habla con la API del agente en `/__bxagents` vía `POST /__bxagents/stream` (`Accept: text/event-stream`), usando `fetch()` + un lector manual de `ReadableStream` - no el `EventSource` del navegador, que no puede hacer `POST` ni configurar cabeceras personalizadas, ambas necesarias aquí.

!!! warning
    **`toAi()` reenvía cada chunk de bx-ai textualmente - no lo envuelve.** La [documentación de AI Routing](https://coldbox.ortusbooks.com/the-basics/routing/routing-dsl/ai-routing) de ColdBox muestra el stream como líneas `data: {"token":"..."}`, pero su propio código fuente (`Router.cfc`, la subruta de stream de `toAi()`) hace `emitter.send( chunk, "chunk" )` - así que cada frame lleva el **envelope normalizado completo de bx-ai**:

    ```text
    event: chunk
    data: {"object":"chat.completion.chunk","choices":[{"delta":{"role":"assistant","content":"Ray","reasoning":"...","tool_calls":[...]}}]}

    event: done
    data: [DONE]
    ```

    No hay ninguna clave `token` en ninguna parte. Un cliente escrito contra esa página de documentación - incluyendo la propia primera versión de esta interfaz - lee `undefined` y no renderiza nada en absoluto. Lee `choices[0].delta.content` en su lugar.

Porque llega el envelope completo, **el razonamiento y las llamadas de tool ya están en el cable** sin necesidad de un endpoint extra: `delta.reasoning` (normalizado a través de cada proveedor por bx-ai) se renderiza como una franja colapsada de "Pensando", y `delta.tool_calls` como chips colapsados por llamada. Los argumentos de llamada de tool se transmiten como fragmentos JSON parciales indexados por `index`, así que la página acumula por índice en lugar de asumir que cualquier chunk único contiene una llamada completa.

## Las páginas

Cada página tiene un **menú a la izquierda** y una **cabecera**. El menú tiene dos grupos, y cada página es una dirección propia bajo `<path>`, así que puedes guardarla como marcador: `<path>/` es el chat, y luego `<path>/conversations`, `<path>/routines`, `<path>/logs/gateways?q=slack`, `<path>/access/people`, etc. Una pestaña o un filtro que importa también se guarda en la dirección. Una dirección bajo `<path>` que no es ninguna página responde `404`.

| Grupo | Páginas | Quién la ve |
|---|---|---|
| Main | Chat, Conversations, Routines, Registry, Connectors, Memory, Vault, Settings | todos los que pueden iniciar sesión |
| Admin | Agent, Gateways, Logs, Access, Data and backups | solo los [admins](#usuarios-e-inicio-de-sesión) |

Un miembro nunca ve el grupo Admin: una página Admin responde `403` a un miembro con sesión iniciada, y la API rechaza igualmente las rutas que hay detrás. El menú muestra solo las páginas que esta persona puede usar, según las capacidades que informa `GET /agent`. Se pliega a iconos (se recuerda en el navegador) y en un teléfono pasa a ser un cajón. La cabecera lleva el icono y el título del agente, un interruptor de claro u oscuro, y **Password** (un agente sin cuentas) o quién inició sesión y **Sign out**. Las extensiones pueden añadir cosas a la página Chat con [slots](extensions.md#la-página-web-slots-y-web).

![La página Chat: el menú de la izquierda con los grupos Main y Admin, una conversación con una llamada a una tool y una respuesta con formato, la cabecera con el interruptor de claro u oscuro y quién inició sesión, y el selector de modelo y el anillo de contexto en la barra sobre la conversación](../assets/webui/webui-chat.png)

![La misma página en modo oscuro](../assets/webui/webui-chat-dark.png)

### Chat y Talk to

La página de aterrizaje. La barra lateral de conversaciones muestra 25 a la vez con un cuadro de filtro y un botón **Show more**, y el transcript hace streaming de la respuesta con razonamiento, llamadas de tool y aprobaciones. La barra sobre la conversación lleva los selectores **Talk to** y de modelo, el anillo de contexto, las etiquetas de estado de las extensiones y los botones **Fork**, **Export** y **Compact**. El menú **Talk to** lista el agente principal y cada [sub-agente](subagents.md). Elige uno y el siguiente mensaje va directamente a él; un banner dice con quién hablas, una conversación pertenece al agente con el que empezó y cada agente guarda su propia memoria. En el chat de terminal es `/agent`.

![Talk to con el sub-agente researcher elegido y el banner que lo indica](../assets/webui/webui-talk-to.png)

### Conversations

Todas las conversaciones que puedes ver, en una tabla: título, agente, origen (página web, terminal, un gateway, una rutina), número de mensajes y última actividad. Busca en los títulos, filtra por agente y origen (cada chip muestra su cuenta), por fechas, y pagina la lista. Una fila se abre, renombra, bifurca, exporta como Markdown o borra. Un admin puede pasar de **Mine** a **Everyone** y filtrar también por propietario.

![La página Conversations: filtros, chips de agente y una tabla de 30 conversaciones](../assets/webui/webui-conversations.png)

### Routines

Cuando las [rutinas](routines.md) están activadas. La tabla muestra el estado de cada rutina en palabras, su planificación en palabras con la forma almacenada, la próxima y la última ejecución y adónde va su respuesta. En cada fila hay **Run now**, **Pause**, **Resume**, **Edit**, **Reports**, la conversación propia de la rutina y **Delete**; **New routine** abre el editor, que te lee la planificación en palabras antes de guardar. Los informes son los archivos que guardó una ejecución; se pueden leer, borrar uno a uno o limpiar por antigüedad (con un recuento antes).

![La página Routines: tres rutinas, una en pausa, con la planificación en palabras y la próxima ejecución](../assets/webui/webui-routines.png)

![Los informes de una rutina, con un informe abierto](../assets/webui/webui-routine-reports.png)

### Registry

Lo que puede usar el agente, en tres pestañas. **Tools** lista cada tool agrupada por su origen y marca las que preguntan antes. **Skills** lista cada skill con su nivel (instalada, distribuida con el agente o guardada por el propio agente) y un botón **Read** que abre su `SKILL.md`. **Volumes** lista las carpetas que el agente puede leer o escribir, por nombre y modo, nunca por ruta.

![La página Registry en la pestaña Tools](../assets/webui/webui-registry.png)

![Una skill abierta en el lector](../assets/webui/webui-registry-skills.png)

### Connectors

Los [connectors](connectors.md) que ofrece el agente, como tarjetas, con pestañas **All**, **Connected**, **Needs attention** e **In Agent.yml** (los servicios escritos bajo `mcpServers`), cada una en su dirección (`<path>/connectors/connected`). **Connect** pide un token o inicia un inicio de sesión, y muestra antes el riesgo de los connectors de riesgo medio o alto. **Tools** abre un cajón para activar o desactivar herramientas sueltas. Cada persona conecta su propia cuenta; solo un admin puede conectar un programa local como Git.

![La página Connectors](../assets/webui/connectors.png)

### Memory

Tres cosas que recuerda el agente. **About you** guarda tus notas. **About the agent** guarda las notas compartidas que el agente toma sobre su propio trabajo, iguales para todos los que lo usan. **Conversation memory** muestra lo que guarda la memoria de cada conversación y la borra, para una conversación o para todas (todas es solo para admins), conservando las conversaciones. Cada lista de notas muestra cuánto se ha llenado y unos tokens aproximados que añade a cada conversación.

![La página Memory con tus notas, las notas del agente y la memoria de conversación](../assets/webui/webui-memory.png)

### Vault

Los secretos que puede usar el agente, por nombre, propósito y los hosts a los que puede ir cada uno. Un valor se escribe una vez en un cuadro oculto, se sella en la base de datos y no se vuelve a mostrar. Tus secretos y los del agente se listan por separado, y un admin ve además el estado de la clave y una lista **Activity** de uso reciente. Consulta [vault](vault.md).

![La página Vault: secretos por nombre, propósito y hosts, y la lista de actividad](../assets/webui/webui-vault.png)

### Agent

Para admins. **Composition** dibuja cómo está montado el agente: qué llega a él (gateways, la API, schedules), el agente principal y sus sub-agentes con sus tools y skills, y a qué se conecta (modelos, servidores MCP, vault, volúmenes), con las tools que preguntan antes marcadas. **Files** muestra los archivos de definición del proyecto en solo lectura; una clave que parece un secreto se muestra como asteriscos. **Usage** muestra tokens por día y por modelo cuando `usage: true` está activado.

![La página Agent, pestaña Composition](../assets/webui/webui-agent.png)

![La misma página en modo oscuro](../assets/webui/webui-agent-dark.png)

![La pestaña Files](../assets/webui/webui-agent-files.png)

![La pestaña Usage](../assets/webui/webui-agent-usage.png)

### Gateways

Para admins. Cada [gateway](gateways/index.md) con su estado (connected, stopped, failing o not registered), cuáles de sus credenciales están definidas (los nombres, nunca un valor), cuándo tuvo su última conversación, su último error y los chats con los que ha hablado. **Reconnect** detiene y arranca un gateway en el sitio, para que corregir una credencial no exija reiniciar la app. Un turno que ya esté en marcha no se cancela. **Open log** lleva a las líneas de ese gateway en la página Logs.

![La página Gateways](../assets/webui/webui-gateways.png)

### Logs

Para admins. Una pestaña por cada uno de los cinco logs (agent, gateways, routines, heartbeat, API), cada una con una etiqueta roja cuando registró errores desde que arrancó la app, un filtro de nivel, un cuadro de búsqueda, un número de líneas y un interruptor **Live**. Con Live activo, cada línea nueva aparece en cuanto el agente la escribe (con `GET /logs/stream` y los mismos filtros). El stream se vuelve a abrir cuando el servidor lo cierra (a los diez minutos) o se corta, y un servidor sin esa ruta se lee cada 5 segundos; la línea bajo el log dice cuál. La pestaña y la búsqueda van en la dirección (`<path>/logs/gateways?q=slack`). Un log nunca contiene secretos. Los mismos logs están en la terminal con `bxAgents logs --follow` y `bxAgents logs --ui`.

![La página Logs](../assets/webui/webui-logs.png)

### Access

Para admins. **Tokens** crea y revoca [tokens de acceso](agent-bx.md#tokens-de-acceso-para-un-agente-desplegado) con nombre (el secreto se muestra una vez) con alcance `chat` o `admin` y una caducidad opcional. **People** lista las cuentas de inicio de sesión y deja convertir una en admin o miembro; el último admin no puede degradarse.

![La página Access, pestaña Tokens](../assets/webui/webui-access.png)

![La pestaña People](../assets/webui/webui-access-people.png)

### Data and backups

Para admins. Dónde guarda todo el agente (el [directorio de datos](data.md)) y cuánto ocupa cada parte, los volúmenes y dónde está cada uno, y las copias de seguridad: **Make a backup**, **Download** una o **Restore** una. Una restauración se aplica la próxima vez que arranca la app, y lo que había se conserva como `before-restore`.

![La página Data and backups](../assets/webui/webui-data.png)

### Settings

**Appearance** (modo, color de acento, tamaño de texto, densidad), **Model** (qué perfil responde, cuando el gateway lista `profiles`), **Account** (un enlace a la página Connectors y, con cuentas, **Sign out**), datos del **Server** y, para admins, las **Extensions** que cargó la app.

![La página Settings](../assets/webui/webui-settings.png)

![La página Settings en modo oscuro](../assets/webui/webui-settings-dark.png)

### Móvil y accesibilidad

En un teléfono el menú pasa a ser un cajón, la cabecera cede espacio y una tabla se convierte en lista. La página está pensada para usarse sin ratón: primero un enlace para saltar al contenido, el anillo de foco siempre visible, objetivos de al menos 44 por 44 píxeles, la página actual marcada con `aria-current`, el estado dicho con palabras e iconos además de color, contraste de texto de al menos 4,5 a 1, `prefers-reduced-motion` detiene toda animación y transición, los diálogos atrapan el foco y lo devuelven, y una fila de pestañas es una sola parada de Tab que se recorre con las flechas, Inicio y Fin. Cada página se revisa con [axe-core](https://github.com/dequelabs/axe-core) como admin y como miembro, en claro y oscuro, en escritorio y teléfono, con sus diálogos abiertos, contra WCAG 2.2 AA; un hallazgo grave o crítico hace fallar el build.

::: columns
::: column
![Chat a 390 por 844](../assets/webui/webui-chat-mobile.png)
:::
::: column
![El menú como cajón a 390 por 844](../assets/webui/webui-drawer-mobile.png)
:::
:::

## Recorrido

<video controls preload="metadata" poster="/assets/video/web-trailer-poster.png" style="max-width:100%">
  <source src="/assets/video/web-trailer.mp4" type="video/mp4">
  <source src="/assets/video/web-trailer.webm" type="video/webm">
  <track kind="captions" src="/assets/video/web-trailer.vtt" srclang="en" label="English" default>
</video>

Tres minutos y medio por toda la aplicación web: el chat en directo con tarjetas de herramienta y una aprobación, hablar con un subagente, las conversaciones, las rutinas, el registro, la memoria, la bóveda, y después las páginas de administración (agente, gateways, registros, acceso, datos y copias), el modo oscuro y el diseño de móvil, y lo mismo desde la terminal y la API. La voz es [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) (modelo Apache 2.0), y las respuestas de la página vienen de un modelo de demostración con guion, así que son fijas. Los subtítulos están activados.

| | |
|---|---|
| ![Inicio de sesión con las cuentas declaradas en `users`](../assets/webui/login.png) **Inicio de sesión.** Las cuentas vienen de [`users`](#usuarios-e-inicio-de-sesión). | ![Un chat con sesión iniciada, con el selector de modelo, el anillo de contexto y los botones Fork, Export y Compact sobre la conversación](../assets/webui/webui-chat.png) **La barra del chat.** Botones de icono con ayuda emergente. El selector aparece cuando la entrada lista [`profiles`](#elegir-el-modelo). |
| ![Una respuesta en streaming con lista numerada y negritas](../assets/webui/markdown-list.png) **Streaming.** Las respuestas muestran Markdown según llegan. | ![El perfil planner elegido en el selector, y la respuesta con el nombre de su modelo](../assets/webui/model-picker.png) **Selector de modelo.** La elección se envía con cada mensaje, en la misma conversación. |
| ![Una llamada a una herramienta mostrada como bloque abierto sobre la respuesta](../assets/webui/tool-call.png) **Herramientas.** Cada llamada muestra su nombre y argumentos. | ![La barra lateral con dos chats guardados](../assets/webui/webui-conversations.png) **Conversaciones.** Guardadas por cuenta, y siguen ahí tras recargar. |
| ![El panel Notes con una nota en About you](../assets/webui/webui-memory.png) **Notas.** Lo que el agente debe recordar, con el tamaño que añade. | ![La página en tema oscuro con el acento de la entrada del gateway](../assets/webui/dark-theme.png) **Tema.** Claro u oscuro, recordado, con tu acento de `theme`. |
| ![El panel de contexto con lo que llena la ventana del modelo](../assets/webui/context-panel.png) **Contexto.** El anillo se llena según crece la conversación; pulsa para ver el desglose. | ![El menú de comandos al escribir una barra](../assets/webui/commands-menu.png) **Comandos.** Escribe `/` para ver el menú. |
| ![La conversación vacía con el mensaje de bienvenida y tres botones de sugerencia](../assets/webui/empty-suggestions.png) **Sugerencias.** Una conversación vacía puede ofrecer `suggestions` que se envían con un clic. | ![Un bloque de código con su lenguaje y un botón Copy](../assets/webui/markdown-list.png) **Código.** Cada bloque muestra su lenguaje y copia el código mismo. |
| ![La cabecera: el título del agente, el interruptor de claro u oscuro, y quién inició sesión con Sign out](../assets/webui/settings-menu.png) **Cabecera.** El interruptor de claro u oscuro, y Password o Sign out. | ![La tarjeta Apariencia con modo, colores de acento, tamaño de texto y densidad](../assets/webui/appearance.png) **Apariencia.** Modo, acento, tamaño de texto y densidad, guardados en este navegador. |
| ![El panel de tokens de acceso con un token nuevo mostrado una vez](../assets/webui/webui-access.png) **Tokens de acceso.** En la página Access, un admin crea y revoca tokens con nombre; el secreto se muestra una vez. | |

## Cómo se ve realmente un turno de streaming

```mermaid
sequenceDiagram
    autonumber
    participant B as navegador (la app web)
    participant H as handlers/AgentApi.bx
    participant A as el agente
    participant D as el almacén compartido (SQLite)

    B->>H: POST /__bxagents/stream, Accept: text/event-stream
    H->>D: resuelve la conversación para esta sesión
    H->>A: agent.stream( ... )
    H-->>B: event: thread - el threadId, enviado ANTES del primer chunk
    loop por cada chunk que emite bx-ai
        A-->>H: un envelope normalizado completo de bx-ai
        H-->>B: event: chunk - choices[0].delta.content / .reasoning / .tool_calls
    end
    H->>D: persiste el turno
    H-->>B: event: done - [DONE]
```

El evento `thread` va primero porque una cabecera de respuesta no puede leerse antes de que el cuerpo empiece a llegar, y la página necesita ese `threadId` para poder hacer `POST /cancel` a mitad de turno.

## La API que llama la página

La app no tiene una API propia. Bajo `<path>` solo responde sus páginas, el formulario de inicio de sesión y el cierre de sesión, y los archivos de las carpetas `web/` de las extensiones (`<path>/ext/<nombre>/<archivo>`, ver [extensiones](extensions.md#archivos-en-web)). Todo lo demás que hace pasa por las rutas de la API del agente, documentadas en [La ruta del agente siempre activa](agent-bx.md#la-ruta-de-agente-siempre-activa): turnos (`/stream`, `/cancel`, `/steer`, `/resume`, `/pending`), conversaciones (`/sessions`, `/history`, `/clear`, `/compact`, `/export`), `/preferences`, `/notes`, `/commands` y `/command`, y las rutas de capacidades (`/agent`, `/context`, `/status`, `/slots`, `/profiles`, `/tools`). Todo lo que la página puede hacer, un script puede hacerlo con las mismas llamadas.

Cada llamada lleva tres cabeceras:

| Cabecera | Para qué |
| --- | --- |
| `x-bxagents-source: web` | Marca las conversaciones que inicia la página, para que el filtro `?source=` de la API (`GET /__bxagents/sessions?source=web`) las distinga de las de la terminal y los gateways |
| `x-bxagents-token` | La contraseña escrita en el formulario **Password** (se abre con el botón de la llave de la cabecera, o solo cuando el servidor responde `401`), cuando hay una (ver [Proteger la API](#proteger-la-api)) |
| `x-bxagents-csrf: 1` | Se envía en cada petición. Una petición hecha con la cookie de sesión que cambia algo debe llevarla, para que otro sitio no pueda hacer que tu navegador lo haga |

La identidad es la de la API: sin `users` la página es el único usuario abierto `local`, compartido con el chat de terminal de esa máquina, y con `users` es la cuenta que inició sesión.

### Comandos con barra

Escribe `/` en la caja de mensaje, o pulsa el botón del rayo, y aparece un menú de comandos (flechas, `Tab` para completar, `Esc` para cerrar). Un comando que añade una [extensión](extensions.md#comandos) muestra el nombre de la extensión como distintivo. Son los mismos comandos que en [el chat de la terminal](../cli-reference.md#los-mismos-comandos-en-la-pagina-web-y-en-las-apps-de-chat): `/help`, `/new`, `/tools`, `/sessions`, `/resume`, `/clear`, `/compact`, `/model`, `/info`, `/context`, `/remember`, `/notes`, `/name`, `/fork` y `/export`. Al pulsar Enter la línea se ejecuta en el servidor con `POST /command` y se dibuja la respuesta: texto, una tabla o botones para elegir. `/new`, `/resume` y `/fork` llevan la página a la conversación que nombran, `/clear` recarga la transcripción, y `/export [archivo] [--format=md|html]` entrega la conversación al navegador para guardarla (los botones **Fork** y **Export** sobre la conversación ejecutan `/fork` y `/export`).

La respuesta son datos, así que cualquier cliente puede usarla:

```json
{ "success": true, "conversationId": "...",
  "blocks": [ { "type": "table", "layout": "keyvalue", "rows": [ [ "Agent", "helper" ] ] } ],
  "effects": [ { "type": "conversation", "id": "..." } ] }
```

Los bloques son `text`, `table`, `choose` (opciones, cada una con la línea de comando que ejecuta), `transcript` y `file` (`{ name, mime, text }`, que la página guarda); los efectos dicen qué le pasó a la conversación (`reset`, `conversation`). `/info` omite dónde está el archivo de la base de datos. Un comando que solo tiene sentido en tu propia máquina (`/copy`, `/save`, `/profile`) no se ofrece, y un servidor nunca cambia el modelo del agente compartido: la página elige un perfil por mensaje.

`threadId` es autoritativo del servidor: tomado del request cuando se suministra, acuñado de lo contrario, y siempre reflejado de vuelta - como una cabecera de respuesta `X-Thread-Id` en `/invoke` y `/batch`, y como un evento SSE `thread` enviado *antes del primer chunk* en `/stream` (una cabecera no puede leerse antes de que el cuerpo empiece a llegar). Ese es el mismo contrato que adoptó el propio `toAi()` de ColdBox 8.1, así que un cliente escrito contra uno funciona contra el otro.

!!! warning
    **Detener debe pasar por `/cancel`, no solo un fetch abortado.** Abortar el request HTTP solo detiene la escucha del navegador - el servidor sigue ejecutando el turno, llamando tools y gastando tokens. La página por lo tanto envía un `threadId` con cada turno y lo publica a `/cancel` antes de abortar, así `agent.cancelRun()` puede señalar la ejecución en su siguiente checkpoint.

`/clear` y `/compact` ambos tienen cuidado con el scope. `/clear` pasa por el propio `clear( userId, conversationId )` de cada memoria en lugar de `AiAgent.clearMemory()`, que no toma argumentos y borraría el historial de cada visitante; `/compact` pasa por `summarize( config, userId, conversationId )` por la misma razón. La compactación reemplaza los mensajes más antiguos de esta conversación con un resumen escrito por IA y mantiene los pocos más recientes, sin tocar nada fuera del par `(userId, conversationId)` del llamador.

!!! info
    **`/compact` necesita un modelo de resumen, y reporta si tiene uno.** `summarize()` es un no-op silencioso a menos que la memoria tenga *tanto* `summaryProvider` como `summaryModel` configurados, y también cuando la conversación ya está en o por debajo de `keepRecent`. Ninguno de los dos es un error, así que `/compact` devuelve `{ compacted, before, after }` y deja que el llamador vea por sí mismo, y `capabilities.compact` de `GET /agent` reporta si hay configurado un modelo de resumen en absoluto - así que una página puede ocultar un botón que no haría nada en lugar de parecer rota.

    Solo `keepRecent` se toma del request. `summarize()` también honra los overrides `model`/`provider`, pero aceptarlos aquí permitiría a cualquier visitante apuntar una llamada de resumen a un proveedor y modelo de su elección con tus credenciales - la propia configuración de la memoria decide eso en su lugar.

```yaml
# Agent.yml - lo que hace funcional a /compact
memory:
  type: cache
  summaryProvider: openai
  summaryModel: gpt-4o-mini
  summaryThreshold: 10
```

## Elegir el modelo

Por defecto la página habla con el modelo propio del agente y no ofrece elección. Lista [perfiles](models.md#perfiles) en la entrada y la página Chat tendrá un selector de modelo:

```javascript
// gateways/chat.bx
return { exposes : "webui", path : "/chat", profiles : [ "fast", "planner" ] };
```

- `GET /profiles` devuelve solo los perfiles listados: nombre, descripción, proveedor, modelo y cuál es el predeterminado. Nunca una clave.
- La página envía la elección con cada mensaje como `options.profile` y la recuerda en el navegador. "Default model" no envía ninguna.
- Una petición que nombra un perfil que no está en la lista es un `400`, lo declare o no `Agent.yml`. Un perfil es un modelo que paga tu servidor, así que el navegador nunca elige uno que no ofreciste. Sin lista, todo `options.profile` se rechaza.
- Cada nombre debe ser un perfil que `Agent.yml` declara, o `default`. Las entradas de la web UI comparten un único handler, así que entradas que listan perfiles distintos son un error de build.
- Una entrada `agent` (una ruta `toAi()`) reenvía los `params` y `options` del propio llamante, así que no tiene lista que ofrecer. La [ruta siempre activa](agent-bx.md#agentapi) tiene la suya: `agentApi.profiles`.

## Usuarios e inicio de sesión

Por defecto la interfaz web **no tiene cuentas ni compuerta** - está abierta, y cada visitante es anónimo. Esa es la experiencia de cero ceremonia de `bxAgents serve`, y **no** es una postura de despliegue. Declarar `users` en una entrada `webui` activa una compuerta real de inicio de sesión respaldada por [cbauth](https://forgebox.io/view/cbauth) y el mismo almacén SQLite que usa todo lo demás.

### Sin cuentas, la interfaz es un espacio de trabajo compartido

No hay identidad por visitante, a propósito. Cada visitante a una interfaz web sin cuentas lee y escribe las **mismas** conversaciones, preferencias y memoria de agente - quien pueda alcanzar la página ve todo en ella.

Ese es el punto de ejecutar sin cuentas en lugar de un descuido: una interfaz abierta es una única herramienta compartida (un laptop, una máquina interna de confianza), no un servicio multi-tenant. Darle a cada navegador su propia porción solo fragmentaría un espacio de trabajo en copias por navegador que nadie pidió, y cualquier id del lado del cliente que hiciera la fragmentación sería falsificable de todos modos.

!!! warning
    **Una interfaz abierta no tiene privacidad entre visitantes.** Cualquiera que pueda alcanzar la URL ve cada conversación en ella, y puede continuar o eliminar cualquiera de ellas. Si eso no es lo que quieres - en cualquier lugar donde la página sea alcanzable por más que las personas que deberían ver los transcripts - declara `users`.

```javascript
// gateways/chatUi.bx
users : [
    { username: "ada",   passwordEnvVar: "ACME_ADA_PASSWORD", displayName: "Ada Lovelace" },
    { username: "grace", passwordHash: "pbkdf2$210000$...",   displayName: "Grace Hopper" }
]
```

### Las contraseñas nunca se escriben en configuración

Una cuenta nombra la **variable de entorno** que contiene su contraseña (`passwordEnvVar`), o lleva un valor **ya hasheado** (`passwordHash`). Una clave `password` literal es un error de build, no una advertencia - ignorarla silenciosamente te dejaría creyendo que habías configurado una contraseña cuando solo habías commiteado una.

Un `passwordHash` es seguro de commitear precisamente porque no puede revertirse. Genera uno con el mismo hasher que usa la app:

```text
bxAgents hash-password --password="<tu-contraseña>"
```

!!! danger
    **Hasheado, no encriptado.** La encriptación es reversible, y un archivo de base de datos robado casi siempre viaja con lo que sea que pudiera desencriptarlo - así que un esquema reversible convierte una fuga de archivo en las contraseñas de todos los usuarios, incluyendo cualquiera que hayan reutilizado en otro lugar. Las contraseñas aquí pasan por PBKDF2-HMAC-SHA256 con una sal aleatoria por usuario y nunca son recuperables de la base de datos. (BoxLang no envía ningún BIF de bcrypt o argon2; PBKDF2 es la primitiva más fuerte disponible sin añadir una dependencia.)

    El conteo de iteraciones se almacena *dentro* de cada hash (`pbkdf2$<iterations>$<salt>$<digest>`), así que puede elevarse después sin invalidar nada ya almacenado.

### Qué cambia el inicio de sesión

Todo lo delimitado por usuario se re-indexa a la cuenta real. La API del agente lee la cuenta que inició sesión desde cbsecurity (que envuelve cbauth) en un solo lugar (`models/api/Authenticator`), y la memoria del agente, el índice de conversaciones, las preferencias y la propiedad de ejecuciones pendientes se indexan por el id que entrega.

Las cuentas también cierran la API: con `users`, una petición a `/__bxagents` necesita la cookie de sesión o un token, diga lo que diga `agentApi.access`. Una página con cuentas nunca debe estar delante de una API que cualquiera pueda llamar. Un visitante sin sesión es enviado al formulario de inicio de sesión en `<path>/login.html`, y una llamada rechazada más tarde (la sesión terminó) lleva la página allí también. Cerrar sesión es `<path>/logout`. Sin cuentas, ambas direcciones responden `404`.

Lee cbsecurity en lugar del ajuste `identifierProvider` de ColdBox deliberadamente: un closure declarado en el struct de configuración `coldbox` nunca llega a `configSettings` - verificado en un arranque real, tanto en la forma literal documentada como como asignación posterior - así que cualquier cosa que dependiera de ese ajuste estaba silenciosamente obteniendo un id de sesión en su lugar.

La diferencia práctica: las conversaciones y preferencias siguen a la persona a través de navegadores y dispositivos, y limpiar cookies ya no crea un "usuario" completamente nuevo.

| | Sin `users` | Con `users` |
|---|---|---|
| Identidad | Un espacio de trabajo compartido | La cuenta con sesión iniciada |
| Conversaciones visibles para | Cualquiera que pueda alcanzar la interfaz | Solo su propietario |
| Sigue a la persona a través de navegadores/dispositivos | n/a - nada es por persona | Sí |
| Alcanzable sin iniciar sesión | Todo | Solo el formulario de inicio de sesión |

### Ciclo de vida

Las cuentas se reconcilian desde la configuración en cada arranque, en este orden: `ChatDb` migra el esquema, el seeder escribe cuentas, luego la compuerta de inicio de sesión empieza a aplicarse.

- **Añadir** un usuario a la configuración lo crea.
- **Cambiar** su contraseña la actualiza. El seeder rehashea solo cuando la contraseña configurada ya no coincide con lo almacenado, así que una contraseña sin cambios cuesta una verificación en lugar de un hash nuevo.
- **Eliminarlo** de la configuración **desactiva** la cuenta en lugar de eliminarla. Sus conversaciones referencian su id, así que eliminar la fila huerfanaría ese historial en lugar de revocar el acceso. Ya no pueden iniciar sesión; sus datos permanecen intactos y regresan si la cuenta se restaura.
- Un `passwordEnvVar` cuya variable está **sin configurar** omite esa cuenta por completo y registra una advertencia en `webui-auth`. Esto falla cerrado a propósito - crear la cuenta con una contraseña vacía sería mucho peor que que no existiera.

### Qué no es esto

Esto es un roster fijo de cuentas provisionadas por el operador, no un sistema de gestión de usuarios. No hay auto-registro, ni restablecimiento de contraseña, ni roles o permisos, ni límite de tasa o de gasto por usuario. Si necesitas identidad federada en su lugar, edita `resolveUserId()` en el handler generado para devolver tu propio principal autenticado - el resto de la interfaz web ni sabe ni le importa de dónde vino el id.

## Human-in-the-loop

Cuando el agente se pausa para aprobación, el stream emite un chunk `middleware_stop` que no lleva detalle. La página por lo tanto pregunta a `GET /pending?threadId=` qué se está solicitando, lo renderiza con **Aprobar** / **Rechazar**, y responde vía `POST /resume` - que transmite la *continuación del mismo turno*, así que el resultado aterriza en la conversación en lugar de comenzar una nueva.

`decidedBy` se rellena desde la sesión del lado del servidor, nunca desde el cuerpo del request: quién aprobó algo es exactamente el tipo de afirmación que un llamador no debería poder hacer sobre sí mismo.

!!! warning
    **Una ejecución suspendida pertenece a la sesión que la inició, y ambas rutas lo aplican.** Derivar `decidedBy` del lado del servidor solo evita que un llamador mienta sobre *quién* decidió - por sí solo no hace nada sobre *de quién es la ejecución* que están decidiendo. A diferencia de cualquier otra acción, `/pending` y `/resume` se direccionan por `threadId` en lugar de por conversación, así que sin una comprobación de propiedad, un visitante que tenga el `threadId` de otra persona podría leer sus llamadas de tool pendientes y sus argumentos, y aprobar o rechazar en su nombre.

    El propietario no necesita contabilidad extra: el handler estampa el `userId` derivado de la sesión en las opciones de la ejecución, y el agente checkpointea esas opciones junto con la suspensión - así que el estado guardado ya sabe a quién pertenece. `/pending` responde como si nada estuviera pendiente cuando el llamador no es el propietario, así que no puede usarse para sondear si un `threadId` existe en absoluto; `/resume` se niega con un `403`.

## Historial y recarga

El transcript vive en el DOM; la conversación vive en la memoria del agente. Sin rehidratación una recarga muestra una pantalla vacía mientras el agente sigue recordando todo - así que la página se vería en blanco y luego respondería preguntas de seguimiento sobre mensajes que el usuario no puede ver. Al cargar, la página por lo tanto llama a `GET /__bxagents/history` y reproduce los mensajes almacenados (markdown y todo), recayendo en el mensaje de bienvenida cuando la conversación está vacía o el fetch falla.

**New** inicia un `conversationId` nuevo. No elimina nada - la conversación previa permanece en el servidor bajo su propio id y aparece en la barra lateral, que es para lo que existe la tabla de conversaciones.

## Lo que hace la página

La página Chat es un cliente de chat real, no una carcasa de demostración. La app lee `GET /agent` **primero** y se moldea a las capacidades que el servidor reporta, así que un control solo aparece donde existe la capacidad.

| Área | Comportamiento |
| --- | --- |
| **Barra lateral de conversación** | Lista las conversaciones de este visitante más recientes primero, con conteos de mensajes. Cambia, renombra, elimina, o inicia una nueva con **New chat**. Los títulos se renderizan a través de `textContent` - un título es lo que el usuario escribió primero, así que nunca se analiza como markup |
| **Dirigir mientras se transmite** | El compositor permanece activo durante un turno. **Send** se convierte en **Steer**, y el mensaje se empalma en la ejecución ya en curso en lugar de iniciar una nueva |
| **Stop** | Publica `/cancel` *antes* de abortar el fetch, así que el servidor realmente deja de gastar tokens, luego mantiene lo que ya se transmitió |
| **Clear / Compact** | `/clear` vacía esta conversación; **Compact** aparece solo cuando hay un modelo de resumen configurado, y reporta lo que realmente hizo (`Compacted 12 messages down to 3`, o `Nothing to compact yet`) |
| **Razonamiento + llamadas de tool** | Divulgaciones colapsadas alimentadas desde `delta.reasoning` y `delta.tool_calls` en el mismo envelope |
| **Aprobaciones** | Una pausa human-in-the-loop renderiza una tarjeta de Aprobar/Rechazar desde `GET /pending`, respondida vía `/resume`, que transmite la continuación del mismo turno |
| **Tema** | El interruptor de claro u oscuro de la cabecera. Se guarda en este navegador (`localStorage`) y también como la preferencia `theme` |
| **Modelo** | El selector de modelo sobre la conversación nombra el modelo de cada perfil, cuando el gateway lista `profiles` |
| **Tamaño del contexto** | Un anillo sobre la conversación que se llena a medida que lo hace el contexto (ámbar desde el 70 por ciento, rojo desde el 90), desde `GET /context`, actualizado tras cada turno, comando, borrado, compactación, cambio de conversación y cambio en las notas. Púlsalo para ver el desglose: el total, cada parte con su proporción (prompt del sistema, definiciones de herramientas, notas, mensajes), las herramientas y un botón para compactar la conversación. El anillo se llena solo si el [`contextWindow`](models.md#lo-que-el-proyecto-sabe-de-un-modelo) del modelo está definido; sin él, el panel sigue mostrando los tamaños |
| **Adjuntos** | Un botón **Attach** (aparece cuando `GET /agent` informa `capabilities.attachments`) elige imágenes y archivos de texto; también puedes pegar una imagen o soltar archivos en la página. Unas fichas muestran lo que espera, cada una con su botón de quitar. Las imágenes van como `attachments` en base64 en la petición de stream, los archivos de texto se incluyen en el mensaje. Como máximo 4 imágenes de 5 MB; `GET /agent` informa también `vision`, y una imagen a un perfil sin ella se rechaza con el motivo |
| **Atajos** | Enter envía, Shift+Enter añade una línea. `?` solo (o `/keys`) los lista |

**La recuperación importa más de lo que suena.** La última conversación abierta se recuerda en `localStorage`, pero las conversaciones mismas viven en el servidor. Si ese id ya no existe - eliminado en otra pestaña, o un almacén nuevo - la página recae en la conversación restante más reciente en lugar de rehidratar hacia una pantalla vacía sin fila activa.

Las pantallas estrechas obtienen un layout real en lugar de uno exprimido: bajo `40rem` la barra lateral de conversaciones se superpone al transcript en lugar de robarle su ancho, el menú de la izquierda es un cajón, y se honra `prefers-reduced-motion`.

![La misma página en un viewport estrecho - el transcript conserva todo el ancho, la barra lateral se superpone en lugar de exprimirlo](../assets/webui-chat-mobile.png)

## El almacén SQLite

Cada proyecto `webui` obtiene una base de datos SQLite. No es opcional y no hay ningún flag para desactivarlo.

La razón es un vacío real, no una preferencia: **el `IAiMemory` de bx-ai no tiene ninguna API de enumeración.** Es un bucket por `(userId, conversationId)` - puedes leer, escribir y limpiar uno, pero nada en él responde *"qué conversaciones tiene este usuario."* Una lista de conversaciones, preferencias por usuario, y cualquier otra cosa relacional necesita almacenamiento real junto a la memoria, no dentro de ella.

| Pieza | Qué es |
| --- | --- |
| `bx-sqlite` | El driver JDBC, incluido con BxAgents como módulo anidado |
| [`qb`](https://github.com/coldbox-modules/qb) | QueryBuilder para las cuentas de inicio de sesión de `ChatDb` |
| `ChatStore` | En el módulo BxAgents, compartido con el chat de terminal. Posee las tablas y sus versiones, en SQL de SQLite simple |
| `models/ChatDb.bx` | Generado, solo las cuentas de inicio de sesión. Entrega query builders; su `migrate()` llama a `ChatStore` |
| Una sentencia de arranque en `Application.bx` | Generado. Construye `ChatDb` en el arranque para que la migración se ejecute entonces, no en cualquier request que toque primero la base de datos |

El datasource se registra en el clase base generada (`bxagents/Application.bx`) y la gramática se fija en `config/Coldbox.bx`:

```javascript
// Application.bx (generado)
this.datasources[ "bxagents" ] = {
	"driver"  : "sqlite",
	"database": databaseFile( "./data/chat.db" )   // BXAGENTS_DB, si no el chat.db de la carpeta de datos, si no esta ruta
}
this.datasource = "bxagents"   // NO this.defaultDatasource - ver abajo

// config/Coldbox.bx (generado)
qb : {
	defaultGrammar : "SQLiteGrammar@qb",
	defaultOptions : { datasource : "bxagents" }
}
```

Ambos son opcionales de sobreescribir, por entrada:

| Clave | Qué hace | Por defecto |
| --- | --- | --- |
| `database.datasource` | El nombre del datasource de ColdBox | `bxagents` |
| `database.path` | El archivo de base de datos de recurso, relativo a la raíz de la app. Se usa solo cuando `BXAGENTS_DB` no está definida y el agente no tiene nombre con el que hacer una carpeta de datos | `./data/chat.db` |

Un `database.path` absoluto **falla el build**: se resuelve con `expandPath()` dentro de la app generada, así que una ruta absoluta escapa silenciosamente del directorio de la app y rompe un despliegue de `.bxa` empaquetado.

**Un solo archivo para el chat web y el chat de terminal.** `bxAgents serve` arranca la app con la variable de entorno `BXAGENTS_DB` apuntando al `chat.db` de la carpeta de datos del agente (`~/.bxagents/<nombre del agente>/chat.db` por defecto, o donde digan `BXAGENTS_HOME` o `data.home`), y `bxAgents chat` abre el mismo archivo. La app generada usa `BXAGENTS_DB` cuando está definida. Si no, como en una app desplegada, le pregunta ella misma a la carpeta de datos, así que el archivo está en el mismo sitio. `database.path` es solo el recurso para un agente sin nombre. Para guardar el archivo en otro lugar, por ejemplo en un volumen montado, define `BXAGENTS_DB` o `BXAGENTS_HOME`. Un proyecto nuevo no tiene una carpeta `data/` propia. El archivo está en modo WAL, así que el chat de terminal y un servidor en marcha pueden usarlo a la vez.

**El esquema está versionado y es solo-hacia-adelante.** `ChatStore.migrate()` (que llama `ChatDb.migrate()`) registra lo que ha aplicado en una tabla `bxagents_schema_version` y solo aplica lo que es más nuevo, así que arrancar contra un almacén existente es un no-op. v1 crea `conversations` y `preferences`; v2 añade `users`. Evolúcionalo añadiendo un paso a la lista de migraciones del almacén - nunca editando una migración que ya se envió, porque **SQLite no puede modificar ni eliminar una columna**. Una base de datos creada por una versión anterior de la app generada se reconoce y se deja como está.

!!! warning
    **Dos cosas aquí son contraintuitivas, y ambas se establecieron por las malas contra un arranque real de ColdBox en lugar de leerse en una página de documentación.**

    **El ajuste de datasource por defecto es `this.datasource`, no `this.defaultDatasource`.** La clave de registro es plural (`this.datasources[ "name" ]`), así que el valor por defecto singular se lee como si debiera coincidir - y BoxLang acepta `this.defaultDatasource` silenciosamente y no hace nada con él. El fallo que produce nombra el mismísimo datasource que estás intentando seleccionar (`No default datasource defined in the application or globally or in the query options. Registered datasources are: [bxagents]`), lo cual se lee como un mecanismo de selección roto en lugar de un ajuste mal escrito.

    **Nombra el datasource en cada builder de qb; no dependas de `moduleSettings.qb.defaultOptions`.** El `ModuleConfig.cfc` propio de qb mapea `QueryBuilder@qb` con `.initArg( name = "defaultOptions", value = settings.defaultOptions )` en `onLoad()`, así que el ajuste *parece* cubrirte. No llegó en un arranque real - el datasource estaba registrado y el builder todavía tenía opciones vacías. `ChatDb.query()` por lo tanto llama a `.mergeDefaultOptions( { datasource : static.DATASOURCE } )` en cada builder que entrega.

    El bloque `moduleSettings.qb` todavía se genera - es correcto para cualquier otro uso de qb en la app - pero el almacén generado no depende de él.

    Si extiendes `ChatDb`, nombra el datasource en lo que añadas.

    Una más, sin cambios: el datasource debe ser un datasource **nombrado**, nunca un struct inline - el propio `appendSqlComments()` de qb tipa ese argumento como `string`, así que un struct lanza antes de que corra cualquier SQL.

El almacén es SQLite. Las lecturas y escrituras de `ChatDb` pasan por qb, pero las tablas las crea `ChatStore` con SQL de SQLite, así que otra base de datos más adelante significa un nuevo `ChatStore`, no solo un cambio de gramática.

## Conversaciones y preferencias

Estas son para lo que existe el almacén SQLite, y ambas están delimitadas por el mismo `userId` derivado del servidor que todo lo demás.

**Conversaciones.** Cada turno a través de `/invoke`, `/stream` o `/batch` se registra a sí mismo contra el índice: la fila se crea en el primer uso, `updatedAt` se mueve, y el primer mensaje de usuario se convierte en el título (colapsado a una línea, truncado a 60 caracteres) a menos que ya haya uno configurado - así que un renombrado nunca se deshace silenciosamente por el siguiente turno. `messageCount` es un **contador de visualización**, incrementado en dos por turno; un turno que muere a mitad de camino puede dejarlo uno más alto, y `/clear` lo reinicia. La propia memoria del agente sigue siendo la autoridad sobre lo que realmente se dijo.

`/conversations/delete` elimina la fila de índice *y* limpia los mensajes del agente para esa conversación. Eliminar solo la fila dejaría la conversación invisible mientras aún se sienta en el contexto del modelo en el momento en que alguien reutilizara el id.

!!! warning
    **Por qué `touchConversation()` no es un upsert de qb.** Un upsert apunta solo a la clave primaria, así que un llamador que adivinara el `conversationId` de otro visitante haría que su propio `userId` se escribiera en esa fila y tomara la conversación. El almacén lee primero y se niega cuando la fila pertenece a alguien más. `setPreference()` *sí* hace upsert, y de forma segura - su objetivo es la clave compuesta `(userId, prefKey)`, así que la propia identidad del llamador es parte de lo que coincide.

**Preferencias.** Del lado del servidor en lugar de `localStorage`, así que siguen a la identidad en lugar del navegador. Con `users` declarados, las preferencias de una persona la siguen a través de navegadores y dispositivos.

## Branding y temática

La entrada necesita solo `exposes` y `path`. Todas las demás claves son opcionales. Estas no tienen que ver con el aspecto y se describen en otras partes de esta página:

| Clave | Qué hace |
| --- | --- |
| `exposes` | `"webui"`. |
| `path` | Dónde se sirve la página, por ejemplo `/chat`. Segmentos simples desde la raíz, único entre las entradas de `gateways/`, y no bajo la ruta de la API del agente. |
| `apiKeyEnvVar` | El nombre de la variable que guarda el secreto compartido de la API, ver [Proteger la API](#proteger-la-api). |
| `users` | Cuentas con nombre, ver [Usuarios e inicio de sesión](#usuarios-e-inicio-de-sesión). |
| `profiles` | Los perfiles que las personas pueden elegir, ver [Elegir el modelo](#elegir-el-modelo). |
| `database` | `{ datasource, path }`, ver [El almacén SQLite](#el-almacén-sqlite). |

Estas claves dan marca a la página:

| Clave | Qué hace |
| --- | --- |
| `title` | Título del navegador y encabezado del header |
| `subtitle` | Línea pequeña bajo el encabezado |
| `icon` | Un emoji (renderizado en un favicon inline-SVG **y** el header) o una URL/ruta de imagen (`/logo.svg`, `https://…`, `data:image/…`). Con ninguno, el encabezado muestra un robot. O `phosphor:<nombre>` para un icono del conjunto de la propia página (`phosphor:lightning`, `phosphor:robot`, `phosphor:chat-circle-text`, ...), usado en la cabecera y la pestaña; un nombre que el conjunto no tiene se muestra como texto. |
| `welcome` | Mensaje de estado vacío mostrado antes del primer turno |
| `suggestions` | Hasta cuatro textos cortos mostrados como botones bajo el mensaje de bienvenida en una conversación vacía. Un clic lo envía. |
| `placeholder` | Placeholder del input del compositor |
| `footer` | Nota pequeña bajo el compositor - descargos de responsabilidad, enlaces |
| `showReasoning` | Muestra la franja de "Thinking". Por defecto `true` |
| `showToolCalls` | Muestra chips de llamada de tool. Por defecto `true` |
| `theme` | Tokens de diseño - ver abajo |
| `themeFile` | Ruta a un override de CSS, relativo a la raíz del proyecto. Por defecto `resources/webui/theme.css` |

`theme` se mapea directamente sobre las propiedades personalizadas de CSS de la página: `accent`, `accentFg`, `bg`, `fg`, `muted`, `border`, `surface`, `inputBg`, `bubbleUser`, `bubbleUserFg`, `bubbleAssistant`, `bubbleAssistantFg`, `bubbleError`, `reasoningFg`, `reasoningBg`, `toolFg`, `toolBg`, `radius`, `radiusSm`, `font`, `fontMono`, `fontSize`, `maxWidth`. Un bloque anidado `theme.dark` sobreescribe cualquiera de los mismos tokens para el modo oscuro. Un token desconocido **falla el build** en lugar de ser silenciosamente ignorado, así que un typo sale a la superficie de inmediato en lugar de dejarte preguntándote por qué tu color de marca nunca apareció.

![La misma página y conversación con el interruptor Theme cambiado a oscuro - los tokens accent/accentFg de theme.dark se trasladan, el resto es el mismo CSS generado](../assets/webui-chat-dark.png)

```javascript
// gateways/chat.bx
theme: {
	accent : "0f766e",
	radius : "10px",
	font   : "Inter, system-ui, sans-serif",
	dark   : { accent : "rgb(45, 212, 191)" }
}
```

!!! info
    **Escribe colores hex desnudos, sin almohadilla inicial.** BoxLang comienza la interpolación de cadenas en `#` tanto en cadenas de comillas simples **como** dobles, así que un color hex literal en una configuración `.bx` es un error de análisis a menos que la almohadilla se duplique - una trampa que nadie recuerda. El generador la vuelve a añadir por ti, así que `"0f766e"` simplemente funciona. `rgb()`, `hsl()` y los colores nombrados no necesitan nada especial de cualquier manera.

Para cualquier cosa que los tokens no cubran - fuentes personalizadas, layout, reglas por elemento - coloca un `resources/webui/theme.css` en el proyecto. Se incrusta **al final** en el `<style>` de la página, así que le gana tanto a los valores por defecto enviados como a los tokens de `theme`; y siendo un archivo `.css` real, el hex `#rrggbb` ordinario funciona ahí normalmente. (Un `</style` literal en ese archivo falla el build, ya que terminaría prematuramente el bloque de estilo de la página.)


## Proteger la API

!!! warning
    **`apiKeyEnvVar` es un secreto compartido, no un sistema de inicio de sesión.** Es lo mismo que `agentApi.tokenEnvVar` de la API del agente (si ambos están, gana el nombre de `Agent.yml`). Sin configurar, la API está abierta (bien en tu propia máquina, no para un despliegue público; `serve` avisa cuando una API abierta escucha en todas las interfaces). Configúralo, y cada llamada a `/__bxagents` debe llevar una cabecera `x-bxagents-token` que coincida, comparada en tiempo constante. **Las páginas de la app (`<path>/`) no están protegidas por él**, porque la navegación de página simple de un navegador no puede enviar una cabecera personalizada; la página lo pide en un diálogo **Password**. Se abre solo la primera vez que una llamada se rechaza con `401` (una vez por carga de página, con "The server refused the password, or asks for one."), y en cualquier momento con el botón de la llave de la cabecera. **Save** guarda la contraseña en `localStorage` y vuelve a cargar la página; desde entonces se envía en cada llamada. **Forget it** la quita. Para varias personas usa [tokens emitidos](agent-bx.md#tokens-de-acceso-para-un-agente-desplegado) o `users`.

## Ajustes y apariencia

La cabecera lleva el icono y el título del agente, un interruptor de claro u oscuro, y **Password** o **Sign out**. Lo que actúa sobre una conversación (los selectores **Talk to** y de modelo, el anillo de contexto, **Fork**, **Export** y **Compact**) está en la barra sobre ella en la página Chat, y cada otra página está en el menú de la izquierda.

La tarjeta **Appearance** de la página **Settings** es donde cada visitante elige, solo para este navegador:

| Ajuste | Opciones |
|---|---|
| Modo | Sistema, Claro u Oscuro (la misma elección que el interruptor de la cabecera) |
| Color de acento | El acento del propio gateway (la muestra **Default**), ocho colores predefinidos o cualquier valor hexadecimal. El panel muestra el contraste del texto de los botones y avisa por debajo de 4,5 : 1 |
| Tamaño de texto | Pequeño, Medio o Grande |
| Densidad | Cómoda o Compacta |

La elección se guarda en el navegador (`localStorage`, clave `bxagents_webui_appearance`) y **Reset to defaults** la borra. Nunca cambia lo que el operador escribió en `theme`: eso sigue siendo el punto de partida de todos. Un acento elegido también ajusta `--accent-fg` a blanco o casi negro, el que se lea mejor, y los tintes y el brillo de foco lo siguen. Los estilos de extensiones que usan las variables de la página (`--accent`, `--accent-fg`, `--accent-soft`, `--accent-ink`, `--ring`, `--bg`, `--fg`, `--muted`, `--border`, `--surface` y las demás, ver [extensiones](extensions.md#temas)) siguen también la elección del visitante.

## Identidad de conversación

**Cada memoria que un agente mantiene está indexada por `(userId, conversationId)`** - y un agente puede mantener varias a la vez (`memories` de `AiAgent` es un array; `loadMemoryMessages()` itera sobre todas ellas con el mismo par). `AiAgent.run()`/`.stream()` recaen en `""` para ambos cuando nada los suministra, así que la identidad del lado del servidor tiene que salir de algún sitio.

La API del agente la suministra en cada ruta de turno (`invoke`, `stream`, `events`, `batch`):

- **Sin `users` y una API abierta:** el único usuario `local`, como se describe en [Usuarios e inicio de sesión](#usuarios-e-inicio-de-sesión).
- **Un secreto compartido:** `admin`. **Un token emitido:** el nombre del token.
- **Con `users` declarados:** el id de la cuenta con sesión iniciada, leído de cbsecurity (que envuelve a cbauth). Una petición sin sesión se rechaza con un `401`.

En ambos casos el id se deriva en el servidor y nunca se toma del cuerpo de la petición, así que un llamador no puede hacerse pasar por otro. `conversationId` todavía viene del cliente, y eso es deliberado: distingue varias conversaciones pertenecientes a la *misma* identidad - es lo que rota el botón **New**. No es el límite de aislamiento; el `userId` lo es.

Un proyecto con una exposición `webui` también obtiene la **gestión de sesión activada** en el `Application.bx` generado - `this.sessionManagement = true`, `this.setClientCookies = true`, un `sessionTimeout` de 60 minutos - porque el inicio de sesión se apoya en la sesión. Ahí las cookies son fundamentales: sin cookie, sin sesión. Un proyecto sin `webui` mantiene las sesiones desactivadas - una app solo de API/gateway no tiene navegador que rastrear, y una sesión ahí es overhead más una cookie que nadie pidió.

!!! info
    **¿Por qué no `toAi()`?** El `toAi()` de ColdBox 8.1 deja que **un `userId` suministrado por el llamador gane** sobre el derivado del servidor, y el middleware de rutas de ColdBox no alcanza sus rutas. El handler propio de la API del agente deriva la identidad únicamente del lado del servidor, nunca mira `body.userId`, y está detrás de una sola compuerta.

Ningún tipo de memoria se fuerza. Elige uno (o varios) por agente con una clave `memory` en `Agent.yml`, la misma forma que `checkpointer`:

```yaml
# Agent.yml
memory:
  type: cache
  maxMessages: 50
```

## Renderizado de respuesta

Las respuestas del asistente se renderizan a través de un subconjunto de markdown deliberadamente pequeño: código con fence e inline, negrita/cursiva, enlaces, listas de viñetas y numeradas, encabezados. Se aplica **escape-primero**: el texto del modelo se escapa a HTML antes de que se introduzca una sola etiqueta, así que ninguna salida del modelo puede convertirse en markup en vivo, y los hrefs de enlace están en lista blanca a `http(s)`/`mailto` así que una URL `javascript:` nunca se convierte en un anchor en absoluto.

!!! info
    El compositor es un `textarea` - **Enter** envía, **Shift+Enter** añade una línea nueva, y crece hasta unas seis líneas antes de hacer scroll. Un turno en curso puede detenerse con **Stop** (un `AbortController`), que mantiene lo que ya se transmitió en lugar de descartarlo. El transcript solo hace auto-scroll cuando ya estás en la parte inferior, así que desplazarte hacia arriba para releer algo a mitad de stream no te jala de vuelta hacia abajo.

## Notas

Cuando el agente tiene un bloque [`notes`](agent-yaml.md#notas), la página **Memory** del menú (`<path>/memory`) muestra dos listas, *About you* y *About the agent*, cuánto llena cada una (caracteres del límite y unos tokens aproximados que añade a cada conversación) y las notas con sus id. Añadir, editar en el sitio y quitar funcionan con tus propias notas. La página y el chat de terminal comparten la misma base de datos, así que una nota añadida en uno aparece en el otro.

- *About you* pertenece a la misma identidad que tus conversaciones: tu cuenta con [`users`](#usuarios-e-inicio-de-sesión), o el espacio compartido sin cuentas.
- *About the agent* la comparte todo el que usa el agente, sea cual sea el agente o la persona que habla. Cualquiera puede añadir o editar una; quitar una (o vaciar la lista) requiere un admin, y `/notes/remove` responde `403` a los demás.
- Sin bloque `notes` el menú no tiene página Memory y las rutas responden `404`: `capabilities.notes` de `GET /agent` lo indica.

La página Memory tiene además **Conversation memory**: los mensajes que guarda la memoria del agente para cada conversación. **Clear** olvida los mensajes de una conversación y conserva la conversación; un admin puede borrar todas las conversaciones o las de un agente (`POST /memory/clear`, `/clear` en la terminal, `bxAgents sessions clear`).

## Conexiones, código y qué falta

Cuando una entrada de `mcpServers` tiene [`oauth`](connect.md), la página [Connectors](#connectors) tiene una pestaña **In Agent.yml** (`<path>/connectors/agent`; solo aparece entonces, y `capabilities.connections` de `GET /agent` lo indica): una fila por servicio con *Connect* o *Disconnect*. La página nunca ve un token.

![Los servicios de Agent.yml con el correo conectado](../assets/webui/connections.png)

Las respuestas del asistente se renderizan como Markdown completo; cada bloque de código muestra su lenguaje y copia el código con el botón **Copy**.

![Un bloque de código con la etiqueta de lenguaje y el botón Copy](../assets/webui/code-block.png)

## Trabajar en la app web

El código de la app está en este repositorio: el módulo en `src/main/bx/bxagentsui` (handlers, rutas, layouts, vistas y parciales) y los scripts y estilos en `ui/resources/assets` (componentes y stores de Alpine.js, Sass). `ui/README.md` dice cómo arrancarla y `ui/AGENTS.md` lista sus convenciones y piezas.

```bash
cd ui
npm install
npm run dev     # un agente de desarrollo, un modelo con guion y el servidor de Vite: edita, guarda, míralo
npm run build   # compila solo la app web, en src/main/bx/bxagentsui/includes/build (no se confirma; ./gradlew shadowJar también lo hace)
npm run e2e     # las pruebas de navegador (Playwright)
```

El agente de desarrollo está en http://127.0.0.1:8780/chat (`ada` o `bob`, contraseña `demo-password`). Un agente compilado recibe el build con el que se distribuyó el módulo, así que un cambio en un script o un estilo le llega cuando se ejecuta `./gradlew shadowJar` (compila antes la app web). Compilar este repositorio necesita Java y Node 24. [Trabajar en la app web](../guides/ui-development.md) es la guía completa: la estructura, las convenciones, añadir una página, los linters y las pruebas.

## What is not here yet

La página está completa contra su propia API: cada ruta que necesita existe y se ejercita. Estos son los vacíos:

| Falta | Nota |
| --- | --- |
| Reintentar / regenerar | Un turno fallido tiene que reenviarse a mano |
| Editar y reenviar | No se puede editar un mensaje ya enviado |
| Búsqueda en la memoria | Buscar en la memoria de conversaciones pasadas está previsto; la página Memory lo dice |
