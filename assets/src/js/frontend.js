/**
 * NovaMotion — the frontend entry.
 *
 * Sets up `window.novaMotion` (api.js), then starts every motion on the page
 * once the document is parsed. Module scripts run in order before
 * DOMContentLoaded, so an extension enqueued after this one (NovaMotion Pro)
 * has registered its types and Timeline extensions by then.
 *
 * Enqueued only on pages that use motion (Elementor\Module, Q-013).
 */
import '../css/frontend.css';
import { novaMotion, emit } from './api.js';

function start() {
	novaMotion.engine.init();
	emit( 'ready' );
}

if ( 'loading' === document.readyState ) {
	document.addEventListener( 'DOMContentLoaded', start, { once: true } );
} else {
	start();
}
