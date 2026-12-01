/**
 * Calls to NovaMotion's REST API (novamotion/v1) with the wp_rest nonce.
 *
 * Every response is parsed as JSON before anything uses it; a body that is
 * not JSON is an error, never something to put in the page. Same approach as
 * NovaWork's lib/api.js.
 */
import { __ } from '../lib/i18n.js';

const boot = window.novaMotionSettings || {};

/**
 * Build a route URL. Works with pretty permalinks (/wp-json/novamotion/v1/)
 * and plain ones (?rest_route=/novamotion/v1/).
 *
 * @param {string} path Route path, e.g. "settings".
 */
function routeUrl( path ) {
	const url = new URL( boot.restUrl, window.location.href );
	if ( url.searchParams.has( 'rest_route' ) ) {
		url.searchParams.set( 'rest_route', url.searchParams.get( 'rest_route' ).replace( /\/?$/, '/' ) + path );
	} else {
		url.pathname = url.pathname.replace( /\/?$/, '/' ) + path;
	}
	// Answers (error messages) in the administrator's own language.
	url.searchParams.set( '_locale', 'user' );
	return url.toString();
}

/**
 * Send the settings. Resolves with every setting as stored; rejects with an
 * Error whose `fields` maps a setting name to what is wrong with it.
 *
 * @param {Object} body The full settings object.
 */
export async function saveSettings( body ) {
	let response;
	try {
		response = await fetch( routeUrl( 'settings' ), {
			method: 'POST',
			credentials: 'same-origin',
			headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-WP-Nonce': boot.nonce || '' },
			body: JSON.stringify( body ),
		} );
	} catch ( e ) {
		throw Object.assign( new Error( __( 'Could not reach the server. Check your connection and try again.', 'novamotion' ) ), { fields: {} } );
	}
	const text = await response.text();
	let data = null;
	try {
		data = text ? JSON.parse( text ) : null;
	} catch ( e ) {
		throw Object.assign( new Error( __( 'The server did not answer with JSON.', 'novamotion' ) ), { fields: {} } );
	}
	if ( ! response.ok ) {
		const params = ( data && data.data && data.data.params ) || {};
		throw Object.assign( new Error( ( data && data.message ) || __( 'The settings were not saved.', 'novamotion' ) ), { fields: params } );
	}
	return data;
}
