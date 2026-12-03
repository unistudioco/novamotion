/**
 * The conflicts explainer, in Elementor's own panel: what the conflict rule
 * skips on the selected element, and why.
 *
 * When two layers want one property at once, the higher one keeps it and
 * the other is skipped on the page (Elementor\Conflicts). Each NovaMotion tab
 * ends with an empty slot (`nm_warn_entrance`, `nm_warn_interaction`,
 * `nm_warn_scroll`, Elementor\Module); this fills it with what is skipped
 * there, and marks the tabs: a dot on a tab with something set, amber when
 * something in it is skipped.
 *
 * The rule is the one the canvas writes its attributes with
 * (attributes/conflicts.js, the mirror of Conflicts.php), on the settings
 * PHP would read (attributes/settings.js), from the tables PHP prints
 * (`novaMotion.config.vocab`). So what is explained is what the page does.
 *
 * Elementor redraws a section's controls whenever it opens, so the work runs
 * when the element's settings change AND when the panel's markup changes,
 * and writes only what differs.
 *
 * `novaMotion.conflicts` is the extension point (editor.js publishes it):
 *
 *   register( ( settings, resolved, isContainer ) => resolved )
 *       a layer of an extension's own: the JavaScript twin of the
 *       `novamotion_conflict_rules` filter. The canvas reads the same rules
 *       (canvas/bridge.js), so register once, in the editor's window.
 *   effectValues( ( values, layer, settings ) => values )
 *       the values of an element's Entrance ('entrance') or Hover/Click
 *       ('interaction') effect, for an extension that lets the buyer adjust
 *       them: the JavaScript twin of the `novamotion_effect_values` filter.
 *       Return the whole set (the Vocabulary fields: opacity, x, y, scale,
 *       rotate, rotate_x, rotate_y, skew_x, skew_y, blur, clip, origin_x,
 *       origin_y); a field that is unknown or the wrong kind keeps the
 *       preset's value. The canvas reads the same functions
 *       (canvas/bridge.js), so register once, in the editor's window.
 *       Returns a function that removes it again.
 *   warn( ( settings, resolved, isContainer ) => ( { entrance: [], interaction: [], scroll: [] } ) )
 *       lines of its own; a line is plain text, or { template, args } with
 *       `%1$s`-style placeholders whose args are shown in bold
 *   inUse( ( settings, isContainer ) => ( { scroll: true } ) )
 *       mark a tab as in use
 *   label( layer, name )   the name a layer is called by in the lines
 *   rules()                the registered rules
 *   effectValueHooks()     the registered effect values functions
 *   explain( container )   { warnings, inUse } for an element
 *
 * Rewritten from ns-framework assets/dist/js/motion-panel.js (@62ac893),
 * resolve(), warnings(), inUse(), paint() and open(), against the free rule:
 * Sticky is the only pin. Customize placeholders, "Customize follows the
 * effect", Scroll Keyframes recipes and every Pro layer are NovaMotion Pro's,
 * which adds them through the points above.
 */
import { __ } from '../lib/i18n.js';
import { entranceProps, interactionValues, loopProps, loopType, resolve } from '../attributes/conflicts.js';
import { props } from '../attributes/vocabulary.js';
import { props as scrollFxProps } from '../attributes/scroll-effects.js';
import { displaySettings, isContainer as containerIs } from '../attributes/settings.js';

const TABS = [ 'entrance', 'interaction', 'scroll' ];

const rules = [];
const effectHooks = [];
const warners = [];
const users = [];
const labels = {};

const isFn = ( f ) => 'function' === typeof f;
const vocab = () => window.novaMotion?.config?.vocab || null;

/** The words for a layer and for a property, translated here. */
function layerName( key ) {
	const own = {
		sticky: __( 'Sticky', 'novamotion' ),
		magnet: __( 'Magnetic', 'novamotion' ),
		track: __( 'Mouse Follow', 'novamotion' ),
		tilt: __( '3D Tilt', 'novamotion' ),
		interaction: __( 'Hover / Click', 'novamotion' ),
		scroll_fx: __( 'Scroll Effects', 'novamotion' ),
		loop: __( 'Loop', 'novamotion' ),
		entrance: __( 'the Entrance', 'novamotion' ),
		velocity_skew: __( 'Scroll Speed', 'novamotion' ),
	};
	return labels[ key ] || own[ key ] || String( key );
}

function propName( prop ) {
	const own = {
		x: __( 'horizontal position', 'novamotion' ),
		y: __( 'vertical position', 'novamotion' ),
		scale: __( 'scale', 'novamotion' ),
		rotation: __( 'rotation', 'novamotion' ),
		rotationX: __( '3D rotation', 'novamotion' ),
		rotationY: __( '3D rotation', 'novamotion' ),
		skew: __( 'skew', 'novamotion' ),
		opacity: __( 'opacity', 'novamotion' ),
		filter: __( 'blur', 'novamotion' ),
		clipPath: __( 'clip', 'novamotion' ),
	};
	return own[ prop ] || String( prop );
}

/** "scale, rotation and skew". */
function propNames( list ) {
	const seen = [];
	list.forEach( ( p ) => {
		const name = propName( p );
		if ( ! seen.includes( name ) ) seen.push( name );
	} );
	if ( seen.length < 2 ) return seen.join( '' );
	/* translators: joins the other items of a list: "scale, rotation and skew". */
	const comma = __( ', ', 'novamotion' );
	/* translators: joins the last two items of a list: "scale, rotation and skew". */
	const and = __( ' and ', 'novamotion' );
	return seen.slice( 0, -1 ).join( comma ) + and + seen[ seen.length - 1 ];
}

// ── The lines ───────────────────────────────────────────────────────────────

/** A line whose args are shown in bold, except those wrapped as { plain }. */
const line = ( template, ...args ) => ( { template, args } );
const plain = ( text ) => ( { plain: String( text ) } );

/** One layer skipped, wholly or in part, by another. */
function skippedLine( layer, info ) {
	let template;
	if ( info.whole ) {
		/* translators: 1: the layer that is skipped, e.g. Loop. 2: the layer that keeps the property, e.g. Hover / Click. 3: what is shared, e.g. "vertical position". */
		template = __( '%1$s is skipped here: %2$s already drives its %3$s.', 'novamotion' );
	} else {
		/* translators: 1: the layer that is partly skipped, e.g. Loop. 2: the layer that keeps the property. 3: what is shared, e.g. "vertical position". */
		template = __( '%1$s is partly skipped: %2$s already drives its %3$s.', 'novamotion' );
	}
	return line( template, layerName( layer ), layerName( info.by ), plain( propNames( info.lost ) ) );
}

/**
 * What each skipped layer lost, who keeps it, and whether nothing of the
 * layer is left (the explainer's view of Conflicts::resolve()'s `skip`).
 */
function skipInfo( v, s, r ) {
	const all = {
		magnet: Object.values( v.mouse.magnet || {} ),
		track: Object.values( v.mouse.track || {} ),
		tilt: Object.values( v.mouse.tilt || {} ),
		interaction: props( v, interactionValues( v, s, effectHooks ) ),
		scroll_fx: scrollFxProps( v, s ),
		loop: loopProps( v, s ),
		entrance: entranceProps( v, s, effectHooks ),
	};
	const out = {};
	Object.keys( r.skip || {} ).forEach( ( layer ) => {
		const lost = Object.values( r.skip[ layer ] || {} ).map( String );
		if ( ! lost.length ) return;
		out[ layer ] = {
			lost,
			by: ( r.blocked && r.blocked[ lost[ 0 ] ] ) || r.pin || '',
			// The Entrance only ever loses what a pin or Scroll Effects hold; the rest still plays.
			whole: 'entrance' !== layer && !! all[ layer ] && lost.length >= all[ layer ].length,
		};
	} );
	return out;
}

/** Every line, by tab — the free rule's, then the extensions'. */
function warningsFor( v, s, container ) {
	const r = resolve( v, s, container, rules, effectHooks );
	const skip = skipInfo( v, s, r );
	const out = { entrance: [], interaction: [], scroll: [] };
	const pinBy = r.pin ? layerName( r.pin ) : '';

	if ( skip.entrance ) {
		// Split by who holds it: a pin takes the position, Scroll Effects one property each.
		const heldBy = ( layer ) => skip.entrance.lost.filter( ( p ) => ( r.blocked?.[ p ] ?? '' ) === layer );
		const byFx = heldBy( 'scroll_fx' );
		const byPin = skip.entrance.lost.filter( ( p ) => ! byFx.includes( p ) );

		if ( byPin.length ) {
			/* translators: 1: the pinning effect, e.g. Sticky. 2: what is skipped, e.g. "vertical position and scale". */
			const template = __( '%1$s owns this element’s position, so the entrance skips its %2$s — fading and clipping still play. Put %1$s on the parent container to keep both.', 'novamotion' );
			const pinned = line( template, pinBy, plain( propNames( byPin ) ) );
			out.entrance.push( pinned );
			out.scroll.push( pinned );
		}

		if ( byFx.length ) {
			/* translators: 1: Scroll Effects. 2: what the Scroll Effect keeps, e.g. "opacity". */
			const template = __( '%1$s keeps this element’s %2$s while the page scrolls, so the entrance skips just that — its other motion still plays.', 'novamotion' );
			const kept = line( template, layerName( 'scroll_fx' ), plain( propNames( byFx ) ) );
			out.entrance.push( kept );
			out.scroll.push( kept );
		}
	}

	// A Scroll Effect that yields to a pin, Mouse or Hover / Click on the same property.
	if ( skip.scroll_fx ) out.scroll.push( skippedLine( 'scroll_fx', skip.scroll_fx ) );

	if ( skip.loop ) out.entrance.push( skippedLine( 'loop', skip.loop ) );

	// Elementor's own Entrance Animation (Motion Effects) on the same wrapper.
	const animation = container ? s.animation : s._animation;
	if ( s.nm_type && animation && 'none' !== animation ) {
		/* translators: %s: Elementor's "Entrance Animation" control, in Motion Effects. */
		const template = __( 'Elementor’s own %s (Motion Effects) is set too. Both animate the same wrapper — clear one of them.', 'novamotion' );
		out.entrance.push( line( template, __( 'Entrance Animation', 'novamotion' ) ) );
	}

	let mousePinned = false;

	[ 'magnet', 'track', 'tilt' ].forEach( ( m ) => {
		const info = skip[ m ];
		if ( ! info ) return;
		if ( 'track' === m && 'magnet' === info.by ) {
			/* translators: 1: Mouse Follow. 2: Magnetic. */
			const template = __( '%1$s and %2$s both move this element. Only %2$s runs.', 'novamotion' );
			out.interaction.push( line( template, layerName( 'track' ), layerName( 'magnet' ) ) );
		} else if ( r.pin && info.by === r.pin ) {
			mousePinned = true;
		} else {
			out.interaction.push( skippedLine( m, info ) );
		}
	} );

	if ( mousePinned ) {
		/* translators: %s: the pinning effect, e.g. Sticky. */
		const template = __( '%s owns this element’s position, so the Mouse effects are skipped. Put them on the widget inside.', 'novamotion' );
		const pinned = line( template, pinBy );
		out.interaction.push( pinned );
		out.scroll.push( pinned );
	}

	if ( skip.interaction ) {
		const hover = skippedLine( 'interaction', skip.interaction );
		if ( 'tilt' === skip.interaction.by && skip.interaction.lost.includes( 'scale' ) ) {
			hover.after = __( 'Use the 3D Tilt’s own Scale instead.', 'novamotion' );
		}
		out.interaction.push( hover );
	}

	if ( r.off?.velocity_skew ) {
		/* translators: %s: Scroll Speed. */
		const template = __( '%s is skipped: something else already skews this element.', 'novamotion' );
		out.scroll.push( line( template, layerName( 'velocity_skew' ) ) );
	}

	warners.forEach( ( fn ) => {
		try {
			const more = fn( s, r, container ) || {};
			TABS.forEach( ( tab ) => {
				( Array.isArray( more[ tab ] ) ? more[ tab ] : [] ).forEach( ( l ) => {
					if ( 'string' === typeof l ) out[ tab ].push( { text: l } );
					else if ( l && 'string' === typeof l.template ) out[ tab ].push( line( l.template, ...( Array.isArray( l.args ) ? l.args : [] ) ) );
				} );
			} );
		} catch ( error ) {
			// eslint-disable-next-line no-console
			console.error( 'NovaMotion: a conflicts warning failed', error );
		}
	} );

	return out;
}

/** Which tabs have something set — the free effects', then the extensions'. */
function inUseFor( v, s, container ) {
	const used = {
		entrance: !! ( s.nm_type || loopType( v, s ) || 'yes' === s.nm_draw ),
		interaction: !! ( s.nm_interaction || 'yes' === s.nm_mouse_track || 'yes' === s.nm_mouse_tilt || 'yes' === s.nm_mouse_magnet ),
		scroll: 'yes' === s.nm_sticky || 'yes' === s.nm_velocity_skew || scrollFxProps( v, s ).length > 0,
	};
	users.forEach( ( fn ) => {
		try {
			const more = fn( s, container ) || {};
			TABS.forEach( ( tab ) => {
				if ( more[ tab ] ) used[ tab ] = true;
			} );
		} catch ( error ) {
			// eslint-disable-next-line no-console
			console.error( 'NovaMotion: a conflicts inUse failed', error );
		}
	} );
	return used;
}

/**
 * What the explainer shows for an element.
 *
 * @param {Object} container An Elementor container.
 * @return {{ warnings: Object, inUse: Object }|null}
 */
export function explain( container ) {
	const v = vocab();
	const s = displaySettings( container );
	if ( ! v || ! s ) return null;
	const isContainer = containerIs( container );
	return { warnings: warningsFor( v, s, isContainer ), inUse: inUseFor( v, s, isContainer ) };
}

// ── Painting ────────────────────────────────────────────────────────────────

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
const esc = ( text ) => String( text ).replace( /[&<>"']/g, ( c ) => ESC[ c ] );

/** A line as HTML: every piece escaped, the args in bold. */
function html( l ) {
	if ( 'string' === typeof l.text ) return esc( l.text );
	let i = 0;
	const body = esc( l.template ).replace( /%(?:(\d)\$)?s/g, ( m, n ) => {
		const arg = l.args[ n ? Number( n ) - 1 : i++ ];
		if ( undefined === arg ) return '';
		return arg && 'object' === typeof arg && 'plain' in arg ? esc( arg.plain ) : '<b>' + esc( arg ) + '</b>';
	} );
	return l.after ? body + ' ' + esc( l.after ) : body;
}

let current = null; // { container, settings, root, onChange }
let timer = null;

function paint() {
	timer = null;
	if ( ! current?.root ) return;

	const result = explain( current.container );
	if ( ! result ) return;

	TABS.forEach( ( tab ) => {
		const lines = result.warnings[ tab ];
		const markup = lines.map( ( l ) => '<p class="nm-warning">' + html( l ) + '</p>' ).join( '' );

		current.root.querySelectorAll( '[data-nm-warnings="' + tab + '"]' ).forEach( ( slot ) => {
			if ( slot.innerHTML !== markup ) slot.innerHTML = markup;
		} );

		current.root.querySelectorAll( '.elementor-control-nm_tab_' + tab ).forEach( ( head ) => {
			head.classList.toggle( 'nm-tab--clash', lines.length > 0 );
			head.classList.toggle( 'nm-tab--set', result.inUse[ tab ] && ! lines.length );
		} );
	} );
}

function schedule() {
	if ( ! timer ) timer = window.setTimeout( paint, 30 );
}

const observer = window.MutationObserver ? new window.MutationObserver( schedule ) : null;

/** Elementor opened an element's controls: follow that element. */
function open( panel, model ) {
	if ( current?.settings && current.onChange ) current.settings.off( 'change', current.onChange );
	observer?.disconnect();

	const settings = model?.get?.( 'settings' );
	const root = panel?.$el?.[ 0 ];
	const container = model && window.elementor?.getContainer?.( model.get( 'id' ) );

	if ( ! settings || ! root || ! container ) {
		current = null;
		return;
	}

	current = { container, settings, root, onChange: schedule };
	settings.on( 'change', schedule );
	observer?.observe( root, { childList: true, subtree: true } );
	schedule();
}

/** Start following Elementor's panel (editor.js, once Elementor has started). */
export function startConflicts() {
	window.elementor.hooks.addAction( 'panel/open_editor/widget', open );
	window.elementor.hooks.addAction( 'panel/open_editor/container', open );
}

/** `novaMotion.conflicts`. */
export const conflictsApi = {
	register( fn ) {
		if ( isFn( fn ) ) rules.push( fn );
		schedule();
	},
	effectValues( fn ) {
		if ( ! isFn( fn ) ) return () => {};
		effectHooks.push( fn );
		schedule();
		return () => {
			const at = effectHooks.indexOf( fn );
			if ( at > -1 ) effectHooks.splice( at, 1 );
			schedule();
		};
	},
	warn( fn ) {
		if ( isFn( fn ) ) warners.push( fn );
		schedule();
	},
	inUse( fn ) {
		if ( isFn( fn ) ) users.push( fn );
		schedule();
	},
	label( layer, name ) {
		if ( layer && name ) labels[ String( layer ) ] = String( name );
	},
	rules: () => rules.slice(),
	effectValueHooks: () => effectHooks.slice(),
	explain,
};
