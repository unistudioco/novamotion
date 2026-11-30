/**
 * NovaMotion — the frontend entry.
 *
 * Sets up `window.novaMotion` (api.js), then starts every motion on the page
 * once the document is parsed. Module scripts run in order before
 * DOMContentLoaded, so an extension enqueued after this one (NovaMotion Pro)
 * has registered its types and Timeline extensions by then.
 *
 * Enqueued on pages that use motion (Elementor\Module), on every page while
 * a site-wide feature — smooth scrolling, smooth anchor links — is on
 * (Site\SiteMotion), and in the Elementor editor's canvas
 * (Elementor\EditorAssets), where the canvas entry drives it instead.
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
	// In the editor canvas the page-wide start is skipped: there the canvas
	// entry re-initialises each element as Elementor renders it
	// (canvas/driver.js), so a motion never starts twice. The site-wide
	// features stay out too: a smooth scroll or a hijacked link would be in
	// the way of editing.
	if ( ! onEditorCanvas() ) {
		novaMotion.engine.init();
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
