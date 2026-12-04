/**
 * The `data-nm-*` attributes an element gets from its settings — what
 * src/Elementor/Module.php::apply_attributes() and its three tabs write at
 * render, rebuilt in JavaScript for the editor canvas, where Elementor draws
 * the page itself and that render hook never runs.
 *
 * Same input, same output: for the same settings, attributes( … ) returns
 * exactly the attributes PHP writes on the page (tests/editor/run.mjs,
 * "Parity", checks it on the dev site case by case). The tables come from
 * PHP (Vocabulary::export(), the mobile query); the composing below mirrors
 *
 *   EntranceTab::apply()     data-nm-motion / -split, -timeline, -loop
 *   Draw::apply()            data-nm-draw (SVG Draw; Live Preview gates it like the Entrance)
 *   InteractionTab::apply()  data-nm-trigger, -trigger-anim, the
 *                            nm-reveal-hidden class, data-nm-mouse
 *   ScrollTab::apply()       data-nm-scroll (Scroll Effects), data-nm-sticky,
 *                            data-nm-velocity-skew
 *
 * — keep them in step. `canvas: true` is the canvas's version: the
 * "Live Preview in Editor" switch applies (Module::previews()), and an
 * entrance plays at once instead of waiting for the scroll or a page intro,
 * so nothing you edit is left hidden below the fold (the source canvas did
 * the same). Everything else is the page's, the device gate included.
 */
import { has, isNumeric, join, number, safe, toFloat, toInt, toText, trim, withMedia } from './php.js';
import { ease, literal, loopUndirected, motionVars, presetEase } from './vocabulary.js';
import { entranceValues, interactionValues, loopProps, loopType, loopWave, resolve } from './conflicts.js';
import { value as scrollEffectsValue } from './scroll-effects.js';
import { value as drawValue } from './draw.js';

/** Remove what a layer lost from a set of vars (skew is both skews). */
function without( vars, lost ) {
	( Array.isArray( lost ) ? lost : Object.values( lost || {} ) ).forEach( ( prop ) => {
		( 'skew' === prop ? [ 'skewX', 'skewY' ] : [ toText( prop ) ] ).forEach( ( key ) => delete vars[ key ] );
	} );
}

/** What a layer lost, as a list — PHP's `(array) ( $resolved['skip'][ $layer ] ?? array() )`. */
const lostOf = ( resolved, layer ) => {
	const lost = resolved.skip?.[ layer ] ?? [];
	if ( Array.isArray( lost ) ) return lost;
	return lost && 'object' === typeof lost ? Object.values( lost ) : [ lost ];
};

// ── Entrance tab ────────────────────────────────────────────────────────────

/** EntranceTab::entrance_vars(). */
function entranceVars( vocab, s, resolved, effects ) {
	const state = motionVars( vocab, entranceValues( vocab, s, effects ) );
	const lost = lostOf( resolved, 'entrance' );
	without( state.vars, lost );
	without( state.to, lost );
	return state;
}

/** EntranceTab::entrance_ease(). */
function entranceEase( vocab, s ) {
	const own = ease( vocab, toText( s.nm_ease ?? '' ) );
	return '' === own ? presetEase( vocab, toText( s.nm_effect ?? '' ) ) : own;
}

/** EntranceTab::reveal_value(). */
function revealValue( vocab, s, resolved, isSplit, canvas, effects ) {
	if ( 'none' === toText( s.nm_effect ?? 'fade-up' ) ) return '';

	const state = entranceVars( vocab, s, resolved, effects );
	const parts = [ 'from: ' + literal( state.vars ) ];

	if ( Object.keys( state.to ).length ) parts.push( 'to: ' + literal( state.to ) );

	// The canvas plays it at once: no scroll trigger, no wait for an intro.
	if ( ! canvas ) {
		if ( 'intro' === ( s.nm_starts ?? 'view' ) ) {
			parts.push( 'intro: true' );
		} else {
			parts.push( 'scroll: true' );
			const plays = toText( s.nm_plays ?? 'once' );
			if ( 'every' === plays ) parts.push( "toggleActions: 'restart none restart none'" );
			else if ( 'reverse' === plays ) parts.push( "toggleActions: 'play reverse play reverse'" );
		}
	}

	parts.push( 'duration: ' + number( toFloat( s.nm_duration ?? 0.8 ) ) );

	const delay = toFloat( s.nm_delay ?? 0 );
	if ( delay > 0 ) parts.push( 'delay: ' + number( delay ) );

	const curve = entranceEase( vocab, s );
	if ( '' !== curve ) parts.push( "ease: '" + curve + "'" );

	if ( isSplit ) {
		parts.push( "splitType: '" + safe( s.nm_split_by ?? 'words,lines' ) + "'" );
		const mask = toText( s.nm_split_mask ?? '' );
		if ( [ 'lines', 'words', 'chars' ].includes( mask ) ) parts.push( "mask: '" + mask + "'" );
	} else {
		const selector = trim( s.nm_selector ?? '' );
		if ( '' !== selector ) parts.push( "selector: '" + safe( selector ) + "'" );
	}

	if ( 'yes' === ( s.nm_stagger ?? '' ) ) parts.push( 'stagger: ' + number( toFloat( s.nm_stagger_duration ?? 0.12 ) ) );

	const position = trim( s.nm_position ?? '' );
	if ( '' !== position ) parts.push( "position: '" + safe( position ) + "'" );

	return join( parts );
}

/** EntranceTab::timeline_value(). */
function timelineValue( s, triggers = [] ) {
	const parts = [];
	const trigger = toText( s.nm_timeline_trigger ?? 'autoplay' );
	// A trigger an extension brought (NovaMotion Pro's On Scroll…): its own fields.
	const own = [];
	triggers.forEach( ( fn ) => {
		try {
			const text = toText( fn( trigger, s ) ).trim();
			if ( text ) own.push( text.replace( /;+\s*$/, '' ) );
		} catch ( error ) {
			// eslint-disable-next-line no-console
			console.error( 'NovaMotion: a canvas timeline trigger hook failed', error );
		}
	} );
	const repeat = toInt( s.nm_timeline_repeat ?? 0 );
	const yoyo = 'yes' === ( s.nm_timeline_yoyo ?? '' );

	if ( 0 !== repeat ) {
		parts.push( 'repeat: ' + repeat );

		const hold = toFloat( s.nm_timeline_hold ?? 0 );
		const fade = toFloat( s.nm_timeline_fade ?? 0 );
		if ( hold > 0 ) parts.push( 'hold: ' + number( Math.min( 30, hold ) ) );
		if ( fade > 0 && ! yoyo ) parts.push( 'fade: ' + number( Math.min( 5, fade ) ) );

		const gap = toFloat( s.nm_timeline_gap ?? 0 );
		if ( gap > 0 ) parts.push( 'repeatDelay: ' + number( Math.min( 30, gap ) ) );
	}

	if ( yoyo ) parts.push( 'yoyo: true' );

	const delay = toFloat( s.nm_timeline_delay ?? 0 );
	if ( delay > 0 ) parts.push( 'delay: ' + number( delay ) );

	const reduced = toText( s.nm_timeline_reduced ?? '' );
	if ( [ 'fade', 'play' ].includes( reduced ) ) parts.push( "reduced: '" + reduced + "'" );

	if ( 'visible' === trigger ) {
		parts.push( 'visible: true' );
		if ( 'first' === ( s.nm_timeline_replay ?? '' ) ) parts.push( "replay: 'first'" );
	}

	parts.push( ...own );

	// With a trigger of an extension's, the Timeline does not autoplay (free's default).
	return '' === join( parts ) ? 'autoplay: true;' : join( parts );
}

/** EntranceTab::loop_extra_parts(). */
function loopExtraParts( vocab, s, key, wave ) {
	const parts = [];
	const clamped = ( name, max ) => Math.max( 0, Math.min( max, toFloat( s[ name ] ?? 0 ) ) );

	if ( 'yes' === ( s.nm_loop_reverse ?? '' ) && ! loopUndirected( vocab, key ) ) parts.push( 'reverse: true' );

	[ [ 'gap', 'nm_loop_gap', 60 ], [ 'offset', 'nm_loop_offset', 30 ] ].forEach( ( [ part, name, max ] ) => {
		const value = clamped( name, max );
		if ( value > 0 ) parts.push( part + ': ' + number( value ) );
	} );

	if ( 'yes' === ( s.nm_loop_random ?? '' ) ) parts.push( 'random: true' );
	if ( 'yes' === ( s.nm_loop_organic ?? '' ) && 'shimmer' !== key ) parts.push( 'organic: true' );

	const h = { left: '0%', center: '50%', right: '100%' };
	const v = { top: '0%', center: '50%', bottom: '100%' };
	const x = toText( s.nm_loop_origin_x ?? '' );
	const y = toText( s.nm_loop_origin_y ?? '' );

	if ( has( h, x ) ) parts.push( "originX: '" + h[ x ] + "'" );
	if ( has( v, y ) ) parts.push( "originY: '" + v[ y ] + "'" );

	const play = toText( s.nm_loop_play ?? '' );
	if ( [ 'hover', 'hover-pause' ].includes( play ) ) parts.push( "play: '" + play + "'" );

	if ( wave ) parts.push( 'wave: ' + number( clamped( 'nm_loop_wave_delay', 10 ) ) );

	return parts;
}

/** EntranceTab::loop_value(). */
function loopValue( vocab, s, resolved, canvas ) {
	const key = loopType( vocab, s );
	if ( '' === key ) return '';

	const wave = loopWave( vocab, s );
	const lost = lostOf( resolved, 'loop' ).map( toText );
	const moved = loopProps( vocab, s ).filter( ( p ) => ! lost.includes( p ) );

	if ( ! wave && ! moved.length ) return '';

	let amount = s.nm_loop_amount ?? { size: 5 };
	amount = amount && 'object' === typeof amount && ! Array.isArray( amount ) ? toFloat( amount.size ?? 5 ) : toFloat( amount );

	const parts = [
		"type: '" + key + "'",
		'duration: ' + number( Math.max( 0.2, toFloat( s.nm_loop_duration ?? 4 ) ) ),
		'amount: ' + number( Math.max( 1, Math.min( 10, amount ) ) ),
	];

	const count = toInt( s.nm_loop_count ?? 0 );
	if ( count > 0 ) parts.push( 'count: ' + Math.min( 100, count ) );

	if ( lost.length ) parts.push( "skip: '" + lost.join( ',' ) + "'" );

	parts.push( ...loopExtraParts( vocab, s, key, wave ) );

	const type = toText( s.nm_type ?? '' );
	const starts = toText( s.nm_starts ?? 'view' );

	if ( [ 'reveal', 'split' ].includes( type ) && 'stage' !== starts && 'none' !== ( s.nm_effect ?? '' ) ) {
		parts.push( 'after: ' + number( Math.max( 0, toFloat( s.nm_delay ?? 0 ) ) + toFloat( s.nm_duration ?? 0.8 ) ) );
		// The canvas plays the entrance at once, so the loop does not wait either.
		if ( 'intro' === starts && ! canvas ) parts.push( 'intro: true' );
	}

	return join( parts );
}

/** EntranceTab::apply(). */
function entranceTab( vocab, s, resolved, media, canvas, effects, triggers ) {
	const attrs = {};
	const type = toText( s.nm_type ?? '' );
	const starts = toText( s.nm_starts ?? 'view' );

	if ( [ 'reveal', 'split' ].includes( type ) ) {
		// An item start is played by the extension's host, which writes its own attributes.
		if ( 'stage' !== starts ) {
			const value = revealValue( vocab, s, resolved, 'split' === type, canvas, effects );
			if ( '' !== value ) attrs[ 'split' === type ? 'data-nm-split' : 'data-nm-motion' ] = withMedia( value, media );
		}
	} else if ( 'timeline' === type ) {
		attrs[ 'data-nm-timeline' ] = withMedia( timelineValue( s, triggers ), media );
	}

	const looped = loopValue( vocab, s, resolved, canvas );
	if ( '' !== looped ) attrs[ 'data-nm-loop' ] = withMedia( looped, media );

	return attrs;
}

// ── SVG Draw ────────────────────────────────────────────────────────────────

/**
 * Draw::apply(). Same value in the canvas as on the page: an element in view
 * draws at once, and one scrolled to draws as it enters, as it will on the page.
 */
function drawTab( vocab, s, media ) {
	const value = drawValue( vocab, s );
	return '' === value ? {} : { 'data-nm-draw': withMedia( value, media ) };
}

// ── Interaction tab ─────────────────────────────────────────────────────────

/** InteractionTab::interaction_value(). */
function interactionValue( vocab, s, resolved, effects ) {
	const vars = motionVars( vocab, interactionValues( vocab, s, effects ) ).vars;

	// Hidden until triggered: the end state is fully visible.
	if ( 'yes' === ( s.nm_interaction_hidden ?? '' ) ) vars.opacity = 1;

	without( vars, lostOf( resolved, 'interaction' ) );

	if ( ! Object.keys( vars ).some( ( k ) => 'transformOrigin' !== k && 'transformPerspective' !== k ) ) return '';

	const parts = [ 'to: ' + literal( vars ), 'duration: ' + number( toFloat( s.nm_interaction_duration ?? 0.3 ) ) ];

	const curve = ease( vocab, toText( s.nm_interaction_ease ?? '' ) );
	if ( '' !== curve ) parts.push( "ease: '" + curve + "'" );

	const selector = trim( s.nm_interaction_selector ?? '' );
	if ( '' !== selector ) parts.push( "selector: '" + safe( selector ) + "'" );

	if ( 'parent' === ( s.nm_interaction_on ?? '' ) ) parts.push( "on: 'parent'" );

	return join( parts );
}

/** InteractionTab::mouse_value(). */
function mouseValue( s, resolved ) {
	const parts = [];
	const on = ( key ) => 'yes' === ( s[ 'nm_mouse_' + key ] ?? '' ) && null == resolved.skip?.[ key ];
	const value = ( key, fallback ) => ( isNumeric( s[ key ] ?? null ) ? toFloat( s[ key ] ) : fallback );
	const num = ( key, fallback ) => number( value( key, fallback ) );

	if ( on( 'track' ) ) {
		const rel = toText( s.nm_mouse_track_rel ?? 'parent' );
		parts.push(
			'track: true',
			'trackDir: ' + ( 'against' === ( s.nm_mouse_track_dir ?? 'with' ) ? 'against' : 'with' ),
			'trackStrength: ' + num( 'nm_mouse_track_strength', 24 ),
			'trackRel: ' + ( [ 'element', 'parent', 'page' ].includes( rel ) ? rel : 'parent' ),
			'trackSmooth: ' + num( 'nm_mouse_track_smooth', 0.6 )
		);
	}

	if ( on( 'tilt' ) ) {
		parts.push(
			'tilt: true',
			'tiltMax: ' + num( 'nm_mouse_tilt_max', 10 ),
			'tiltScale: ' + num( 'nm_mouse_tilt_scale', 1.03 ),
			'tiltSpeed: ' + number( value( 'nm_mouse_tilt_speed', 400 ) / 1000 ),
			'tiltGlare: ' + ( 'yes' === ( s.nm_mouse_tilt_glare ?? 'yes' ) ? 'true' : 'false' )
		);
		const depth = trim( s.nm_mouse_tilt_depth ?? '' );
		if ( '' !== depth ) parts.push( 'tiltDepth: ' + safe( depth ) );
	}

	if ( on( 'magnet' ) ) {
		parts.push( 'magnet: true', 'magnetStrength: ' + num( 'nm_mouse_magnet_strength', 0.4 ), 'magnetReach: ' + num( 'nm_mouse_magnet_reach', 60 ) );
	}

	return join( parts );
}

/** InteractionTab::apply(). */
function interactionTab( vocab, s, resolved, media, effects ) {
	const attrs = {};
	const type = toText( s.nm_interaction ?? '' );

	if ( [ 'hover', 'click' ].includes( type ) ) {
		const value = interactionValue( vocab, s, resolved, effects );

		if ( '' !== value ) {
			attrs[ 'data-nm-trigger' ] = type;
			attrs[ 'data-nm-trigger-anim' ] = withMedia( value, media );

			if ( 'yes' === ( s.nm_interaction_hidden ?? '' ) ) {
				// "Turn off on mobile" (media): CSS hides it only while the interaction runs.
				attrs.class = [
					'nm-reveal-hidden',
					'yes' === ( s.nm_interaction_hidden_touch ?? '' ) ? 'nm-reveal-touch' : '',
					'' !== media ? 'nm-reveal-gated' : '',
				].filter( Boolean ).join( ' ' );
			}
		}
	}

	const mouse = mouseValue( s, resolved );
	if ( '' !== mouse ) attrs[ 'data-nm-mouse' ] = withMedia( mouse, media );

	return attrs;
}

// ── Scroll tab ──────────────────────────────────────────────────────────────

/** ScrollTab::sticky_value(). */
function stickyValue( s ) {
	const parts = [];

	const offset = toInt( s.nm_sticky_offset ?? 0 );
	if ( offset > 0 ) parts.push( 'offset: ' + offset );

	const up = s.nm_sticky_offset_up ?? '';
	if ( '' !== trim( up ) && isNumeric( up ) ) parts.push( 'offsetUp: ' + toInt( up ) );

	if ( 'selector' === ( s.nm_sticky_boundary ?? 'auto' ) ) {
		const boundary = trim( s.nm_sticky_boundary_selector ?? '' );
		if ( '' !== boundary ) {
			parts.push( "boundary: '" + safe( boundary ) + "'" );
			if ( 'top' === ( s.nm_sticky_boundary_end ?? 'bottom' ) ) parts.push( "boundaryEnd: 'top'" );
		}
	}

	parts.push( 'pinSpacing: ' + ( 'yes' === ( s.nm_sticky_pin_spacing ?? '' ) ? 'true' : 'false' ) );

	const z = trim( s.nm_sticky_zindex ?? '' );
	if ( '' !== z && isNumeric( z ) ) parts.push( 'zIndex: ' + toInt( z ) );

	if ( 'yes' === ( s.nm_sticky_markers ?? '' ) ) parts.push( 'markers: true' );

	return join( parts );
}

/**
 * ScrollTab::apply(). Scroll Effects are written only where they play
 * (`effects`, Module::previews()): Sticky and Velocity Skew always.
 */
function scrollTab( vocab, s, resolved, media, effects ) {
	const attrs = {};
	const off = resolved.off && 'object' === typeof resolved.off ? resolved.off : {};

	const scrollFx = effects ? scrollEffectsValue( vocab, s, resolved ) : '';
	if ( '' !== scrollFx ) attrs[ 'data-nm-scroll' ] = withMedia( scrollFx, media );

	if ( 'yes' === ( s.nm_sticky ?? '' ) && ! off.sticky ) attrs[ 'data-nm-sticky' ] = withMedia( stickyValue( s ), media );

	if ( 'yes' === ( s.nm_velocity_skew ?? '' ) && ! off.velocity_skew ) {
		const max = isNumeric( s.nm_velocity_skew_max ?? null ) ? toFloat( s.nm_velocity_skew_max ) : 8;
		attrs[ 'data-nm-velocity-skew' ] = withMedia( 'max: ' + number( Math.max( 1, Math.min( 30, max ) ) ) + ';', media );
	}

	return attrs;
}

// ── Module ──────────────────────────────────────────────────────────────────

/**
 * The query every motion of an element runs under ('' = everywhere), as
 * Module::media_query() works it out: "Turn off on mobile", then each
 * extension's answer in turn (NovaMotion Pro's Apply On), each given the
 * query so far and the settings. Like PHP's (string) cast, the answer is
 * text; an extension that throws is skipped, so the query stays as it was.
 *
 * @param {Object}     s            Display settings.
 * @param {string}     mobileQuery  Module::mobile_query().
 * @param {Function[]} mediaQueries Extensions' functions, in order.
 * @return {string}
 */
function mediaQuery( s, mobileQuery, mediaQueries ) {
	let query = 'yes' === ( s.nm_mobile_off ?? '' ) ? toText( mobileQuery ) : '';
	( Array.isArray( mediaQueries ) ? mediaQueries : [] ).forEach( ( fn ) => {
		try {
			query = toText( fn( query, s ) );
		} catch ( error ) {
			// eslint-disable-next-line no-console
			console.error( 'NovaMotion: a canvas media query hook failed', error );
		}
	} );
	return query;
}

/**
 * What NovaMotion works out for an element before writing its attributes —
 * the fourth argument of `novamotion_resolve` (Module::apply_attributes()):
 * the conflict rule after the extensions' rules, the media query every
 * `media:` key carries ('' for none) after the extensions' media query
 * functions, and whether it is a Container.
 *
 * @param {Object} s       The element's display settings.
 * @param {Object} options The same as attributes()'s (vocab, container, mobileQuery, rules, effectValues, mediaQueries).
 * @return {{ resolved: { pin: string, off: Object, skip: Object, blocked: Object }, media: string, container: boolean }}
 */
export function context( s, { vocab, container = false, mobileQuery = '', rules = [], effectValues = [], mediaQueries = [] } = {} ) {
	return {
		resolved: resolve( vocab, s, container, rules, effectValues ),
		media: mediaQuery( s, mobileQuery, mediaQueries ),
		container: !! container,
	};
}

/**
 * An element's NovaMotion attributes, name => value — Module::apply_attributes()
 * before the `novamotion_resolve` filter (the canvas runs its extensions
 * after this: canvas/bridge.js).
 *
 * @param {Object}  s                     The element's display settings (attributes/settings.js).
 * @param {Object}  options
 * @param {Object}  options.vocab         Vocabulary::export().
 * @param {boolean} [options.container]   Whether the element is a Container.
 * @param {boolean} [options.canvas]      The editor canvas's version (see above).
 * @param {string}  [options.mobileQuery] Module::mobile_query(): what "Turn off on mobile" runs under.
 * @param {Function[]} [options.rules]    Extensions' conflict rules.
 * @param {Function[]} [options.effectValues] Extensions' effect values functions, in
 *                                       order: fn( values, layer, settings ) → values
 *                                       (the twin of `novamotion_effect_values`).
 * @param {Function[]} [options.mediaQueries] The canvas twins of the
 *                                       `novamotion_media_query` filter, in order:
 *                                       fn( query, settings ) → the query to use.
 * @param {Function[]} [options.timelineTriggers] Extensions' Timeline trigger functions,
 *                                       fn( trigger, settings ) → `key: value;` fields for
 *                                       `data-nm-timeline` ('' for none).
 * @param {Object}  [options.context]     What context() gave for these settings, so it
 *                                       is not worked out twice.
 * @return {Record<string, string>}
 */
export function attributes( s, { vocab, container = false, canvas = false, mobileQuery = '', rules = [], effectValues = [], mediaQueries = [], timelineTriggers = [], context: given = null } = {} ) {
	if ( ! vocab || ! s || 'object' !== typeof s ) return {};

	const { resolved, media } = given || context( s, { vocab, container, mobileQuery, rules, effectValues, mediaQueries } );
	// Module::previews(): the page always plays; the canvas while Live Preview is on.
	const preview = ! canvas || 'yes' === ( s.nm_editor_preview ?? 'yes' );

	return {
		...( preview ? entranceTab( vocab, s, resolved, media, canvas, effectValues, timelineTriggers ) : {} ),
		...( preview ? drawTab( vocab, s, media ) : {} ),
		...( preview ? interactionTab( vocab, s, resolved, media, effectValues ) : {} ),
		...scrollTab( vocab, s, resolved, media, preview ),
	};
}
