/**
 * The web app's one script, built by Vite: Alpine with its plugins, the stores, the shared magics and the components.
 * Order as in cbGenesis: plugins, stores, magics, components, then start.
 */
import Alpine from "alpinejs";
import focus from "@alpinejs/focus";
import persist from "@alpinejs/persist";

import { readConfig } from "./utils/config.js";
import { createApi } from "./utils/api.js";
import { streamEvents } from "./utils/sse.js";
import { moveTab } from "./utils/tabs.js";
import { renderMarkdown, listenForCodeCopy, useBoxLangWords } from "./utils/markdown.js";
import * as format from "./utils/format.js";
import { session } from "./stores/session.js";
import { theme } from "./stores/theme.js";
import { appearance } from "./stores/appearance.js";
import { nav } from "./stores/nav.js";
import { toast } from "./stores/toast.js";
import { confirm } from "./stores/confirm.js";
import { password } from "./stores/password.js";
import { createBxagents } from "./utils/extensions.js";
import { appShell } from "./components/app/AppShell.js";
import { kitPage } from "./components/kit/KitPage.js";
import { dataPage } from "./components/admin/DataPage.js";
import { activityPage } from "./components/admin/ActivityPage.js";
import { decisionsPage } from "./components/admin/DecisionsPage.js";
import { routerPanel } from "./components/admin/RouterPanel.js";
import { settingsPanel } from "./components/admin/SettingsPanel.js";
import { guardPanel, reviewPanel } from "./components/admin/GuardPanel.js";
import { auditPage } from "./components/admin/AuditPage.js";
import { logsPage } from "./components/admin/LogsPage.js";
import { gatewaysPage } from "./components/admin/GatewaysPage.js";
import { embedEditPage, embedsPage } from "./components/admin/EmbedsPage.js";
import { settingsPage } from "./components/settings/SettingsPage.js";
import { accessPage } from "./components/admin/AccessPage.js";
import { usersPage } from "./components/admin/UsersPage.js";
import { profilePage } from "./components/profile/ProfilePage.js";
import { registryPage } from "./components/registry/RegistryPage.js";
import { vaultPage } from "./components/vault/VaultPage.js";
import { conversationsPage } from "./components/conversations/ConversationsPage.js";
import { memoryPage } from "./components/memory/MemoryPage.js";
import { agentPage } from "./components/admin/AgentPage.js";
import { routinesPage } from "./components/routines/RoutinesPage.js";
import { connectorsPage } from "./components/connectors/ConnectorsPage.js";
import { chatPage } from "./components/chat/ChatPage.js";

// ============================================================
// Plugins
// ============================================================
Alpine.plugin( focus );
Alpine.plugin( persist );

// ============================================================
// Stores: who is signed in and what the agent offers, the theme, the menu, messages, the question dialog
// ============================================================
const config = readConfig();
// a refused call (401) asks for the password, once per page load
const refused = () => window.dispatchEvent( new CustomEvent( "bxagents:refused" ) );
const api = createApi( config.apiBase, undefined, refused );
Alpine.store( "session", session( config ) );
Alpine.store( "theme", theme( api ) );
Alpine.store( "appearance", appearance() );
Alpine.store( "nav", nav( Alpine ) );
Alpine.store( "toast", toast() );
Alpine.store( "confirm", confirm() );
Alpine.store( "password", password() );
// with accounts a refusal means the session ended: to the sign-in form; without, the password
window.addEventListener( "bxagents:refused", () => {
	if ( config.signIn && config.loginUrl ) {
		window.location.href = config.loginUrl;
		return;
	}
	Alpine.store( "password" ).ask( "The server refused the password, or asks for one." );
} );

// ============================================================
// Magics: what every component may use
//   $api.get( path ) / $api.post( path, body )   { ok, status, data, error }, never throws
//   $sse( path, { body, onEvent, signal } )       a stream of the agent API (POST /stream, /events, /resume)
//   $confirm( { title, body, danger } )           Promise<boolean>
//   $prompt( { title, label, value } )            Promise<string|null>, null on Cancel
//   $toast.success( text ) / $toast.error( text )
//   $md( text )                                   Markdown as safe HTML, the only input x-html takes
//   $fmt.stampText / dayText / bytesText / countLabel
//   $tabKeys( $event )                            the arrow, Home and End keys of a tab row
// ============================================================
Alpine.magic( "api", () => api );
Alpine.magic( "sse", () => ( path, options ) => streamEvents( api.url( path ), { ...options, headers: api.headers() } ) );
Alpine.magic( "confirm", () => question => Alpine.store( "confirm" ).ask( question ) );
Alpine.magic( "prompt", () => question => Alpine.store( "confirm" ).prompt( question ) );
Alpine.magic( "toast", () => Alpine.store( "toast" ) );
Alpine.magic( "md", () => renderMarkdown );
Alpine.magic( "fmt", () => format );
Alpine.magic( "tabKeys", () => moveTab );

// ============================================================
// Components
// ============================================================
Alpine.data( "appShell", appShell );
Alpine.data( "dataPage", dataPage );
Alpine.data( "activityPage", activityPage );
Alpine.data( "decisionsPage", decisionsPage );
Alpine.data( "routerPanel", routerPanel );
Alpine.data( "settingsPanel", settingsPanel );
Alpine.data( "guardPanel", guardPanel );
Alpine.data( "reviewPanel", reviewPanel );
Alpine.data( "auditPage", auditPage );
Alpine.data( "logsPage", logsPage );
Alpine.data( "gatewaysPage", gatewaysPage );
Alpine.data( "embedsPage", embedsPage );
Alpine.data( "embedEditPage", embedEditPage );
Alpine.data( "settingsPage", settingsPage );
Alpine.data( "accessPage", accessPage );
Alpine.data( "usersPage", usersPage );
Alpine.data( "profilePage", profilePage );
Alpine.data( "registryPage", registryPage );
Alpine.data( "vaultPage", vaultPage );
Alpine.data( "conversationsPage", conversationsPage );
Alpine.data( "memoryPage", memoryPage );
Alpine.data( "agentPage", agentPage );
Alpine.data( "routinesPage", routinesPage );
Alpine.data( "connectorsPage", connectorsPage );
Alpine.data( "chatPage", chatPage );
Alpine.data( "kitPage", kitPage );

window.Alpine = Alpine;
// what the extensions' scripts use: made now, before their deferred scripts run (utils/extensions.js)
window.bxagents = createBxagents( config.apiBase, document );
listenForCodeCopy( document );
// the BoxLang and CFML word lists the terminal uses, for coloured code (written by the generator, see WebAppModule)
try {
	const grammars = document.getElementById( "bxagents-grammars" );
	useBoxLangWords( grammars ? JSON.parse( grammars.textContent ) : {} );
} catch {
	// code is then shown uncoloured
}
Alpine.start();
