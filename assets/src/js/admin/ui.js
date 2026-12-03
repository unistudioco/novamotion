/**
 * The admin screens' building blocks, shared by NovaMotion → Settings and by
 * any add-on page under the NovaMotion menu (NovaMotion Pro's Licence screen):
 * the icon set, the toast, and the card / row / field markup. Everything here
 * reaches add-ons through `window.novaMotion.admin` (admin-kit.js), and the
 * settings screen builds on the same object, so the two cannot drift.
 *
 * The markup helpers return HTML strings for Alpine to run. They expect an
 * Alpine scope with `values` (what the fields edit) and `errors` (a message
 * per field key), as the settings screen has. Text passed in is HTML: escape
 * anything that is not trusted markup with `ui.esc()`.
 */
import { __ } from '../lib/i18n.js';

/** Escape for HTML text and attribute values: translations are not trusted markup. */
export const esc = ( text ) => String( text ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ).replace( /"/g, '&quot;' ).replace( /'/g, '&#039;' );

/** Small icons for the toast and its close button (stroke, drawn here, no icon font). */
const ICONS = {
	check: '<path d="M4 12.5l5 5L20 6.5"/>',
	x: '<path d="M6 6l12 12M18 6L6 18"/>',
	info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
};

/**
 * An icon as an inline SVG string. An unknown name draws the "info" icon
 * rather than the word "undefined".
 *
 * @param {string} name `check`, `x` or `info`.
 * @param {number} size Pixels.
 */
export const icon = ( name, size = 16 ) => `<svg class="nm-ic" style="--nm-is:${ Number( size ) || 16 }px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ ICONS[ name ] || ICONS.info }</svg>`;

/** What each icon says about a toast: it picks the toast's colour. */
const KINDS = { check: 'success', x: 'error', info: 'info' };

/** How long a success or info toast stays; an error stays until it is dismissed. */
const TOAST_MS = 6000;

let host = null;
let current = null;
let timer = 0;

/**
 * The toast area: a live region at the bottom of the window. It is made once
 * (the kit makes it when the page is ready, through mountToasts(), so screen
 * readers already watch it when the first message arrives). It goes inside the first `.nm-admin` (the body, when the
 * screen's styles were enqueued with SettingsPage::enqueue_styles()), which
 * is what scopes its styles.
 */
function area() {
	if ( ! host || ! host.isConnected ) {
		host = document.createElement( 'div' );
		host.className = 'nm-toasts';
		host.setAttribute( 'role', 'status' );
		host.setAttribute( 'aria-live', 'polite' );
		host.setAttribute( 'aria-atomic', 'true' );
		( document.querySelector( '.nm-admin' ) || document.body ).appendChild( host );
	}
	return host;
}

/** Make the toast area now, so the live region exists before the first toast. */
export const mountToasts = () => { area(); };

/** Take the showing toast away. */
function dismiss() {
	window.clearTimeout( timer );
	if ( current ) {
		current.remove();
		current = null;
	}
}

/**
 * Show a toast. One at a time: a new one replaces the one showing, as on the
 * settings screen. Success and info go away on their own; an error stays
 * until the user closes it. The message is text, never markup.
 *
 * @param {string}            message What to say.
 * @param {string}            name    The icon: `check` (success), `x` (error) or `info`.
 * @param {{details?: string[]}} options One extra line per detail, under the message.
 * @return {Function} Takes this toast away.
 */
export function toast( message, name = 'info', options = {} ) {
	dismiss();
	const kind = KINDS[ name ] || 'info';

	const box = document.createElement( 'div' );
	box.className = `nm-toast nm-toast--${ kind }`;

	const mark = document.createElement( 'span' );
	mark.innerHTML = icon( KINDS[ name ] ? name : 'info' );

	const body = document.createElement( 'div' );
	const text = document.createElement( 'span' );
	text.textContent = String( message );
	body.appendChild( text );
	const details = ( options.details || [] ).filter( Boolean );
	if ( details.length ) {
		const list = document.createElement( 'ul' );
		for ( const line of details ) {
			const item = document.createElement( 'li' );
			item.textContent = String( line );
			list.appendChild( item );
		}
		body.appendChild( list );
	}

	const close = document.createElement( 'button' );
	close.type = 'button';
	close.className = 'nm-toast__x';
	close.setAttribute( 'aria-label', __( 'Dismiss', 'novamotion' ) );
	close.innerHTML = icon( 'x', 14 );
	close.addEventListener( 'click', dismiss );

	box.append( mark, body, close );
	area().appendChild( box );
	current = box;
	if ( 'error' !== kind ) {
		timer = window.setTimeout( dismiss, TOAST_MS );
	}
	return () => {
		if ( current === box ) {
			dismiss();
		}
	};
}

/** A row: label and help on the left, the control on the right. */
const row = ( key, label, help, control ) => `
		<div class="nm-srow">
			<div class="nm-srow-l">
				<label class="nm-slabel" for="nm-${ key }">${ label }</label>
				<p class="nm-shelp" id="nm-${ key }-help">${ help }</p>
			</div>
			<div class="nm-srow-c">
				${ control }
				<p class="nm-serr" role="alert" x-show="errors.${ key }" x-text="errors.${ key }"></p>
			</div>
		</div>`;

/** A switch row: a real checkbox (role switch), so keyboard and screen readers work. */
const switchRow = ( key, label, help ) => row( key, label, help, `
				<span class="nm-switch">
					<input type="checkbox" role="switch" id="nm-${ key }" x-model="values.${ key }" aria-describedby="nm-${ key }-help">
					<span class="nm-switch__track" aria-hidden="true"></span>
				</span>` );

/** A number row. */
const numberRow = ( key, label, help, attrs, unit = '' ) => row( key, label, help, `
				<div class="nm-unit">
					<input type="number" class="nm-input" id="nm-${ key }" x-model="values.${ key }" ${ attrs } aria-describedby="nm-${ key }-help" :aria-invalid="errors.${ key } ? 'true' : 'false'">
					${ unit ? `<span>${ unit }</span>` : '' }
				</div>` );

/**
 * A card: its title and intro, an optional action at the right of the title
 * (the settings screen puts its quiet "Reset to defaults" button there) and
 * its rows.
 */
const card = ( id, title, intro, rows, action = '' ) => `
	<section class="nm-scard" id="nm-section-${ id }" aria-labelledby="nm-s-${ id }">
		<div class="nm-scard-h">
			<div>
				<h3 id="nm-s-${ id }">${ title }</h3>
				<p class="nm-scard-intro">${ intro }</p>
			</div>${ action }
		</div>${ rows }
	</section>`;

export const ui = Object.freeze( { esc, card, row, switchRow, numberRow } );
