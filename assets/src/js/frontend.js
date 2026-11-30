/**
 * NovaMotion — the frontend entry.
 *
 * Sets up `window.novaMotion` (api.js), then starts every motion on the page
 * once the document is parsed. Module scripts run in order before
 * DOMContentLoaded, so an extension enqueued after this one (NovaMotion Pro)
 * has registered its types and Timeline extensions by then.
 *
 * Enqueued on pages that use motion (Elementor\Module), and on every page
 * while a site-wide feature — smooth scrolling, smooth anchor links — is on
 * (Site\SiteMotion).
 */
import '../css/frontend.css';
import { novaMotion, emit } from './api.js';
import { initSmoothScroll } from './site/smooth-scroll.js';
import { initAnchors } from './site/anchors.js';

/**
 * Whether this document is the Elementor editor's canvas. The iframe's id is
 * in the markup from the start; `elementor-editor-active` is added by the
 * editor later, so it alone is not enough this early.
 */
function onEditorCanvas() {
	return window.frameElement?.id === 'elementor-preview-iframe'
		|| !! document.body?.classList.contains( 'elementor-editor-active' );
}

function start() {
	novaMotion.engine.init();

	// The site-wide features stay out of the editor canvas: a smooth scroll
	// or a hijacked link there would be in the way of editing.
	if ( ! onEditorCanvas() ) {
		initSmoothScroll( novaMotion.config );
		if ( novaMotion.config.anchors?.enabled ) initAnchors( novaMotion.config.anchors );
	}

	emit( 'ready' );
}

if ( 'loading' === document.readyState ) {
	document.addEventListener( 'DOMContentLoaded', start, { once: true } );
} else {
	start();
}
