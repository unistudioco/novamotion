/**
 * Motion settings → motion-kit parameters.
 *
 * PHP writes animations in a small language whose property names came from
 * the earlier engine (`rotation`, `rotationX`, `transformPerspective`…). This file is
 * the one place that translates them, so every Motion runtime on the kit
 * speaks the same way. Stored settings are untouched; this is output only.
 *
 * Defaults are the ones the earlier engine used for entrances: 0.75 s and
 * power2.out (buildTweenArgs), not the kit's global 0.4 s / out(4).
 */
import { ease, stagger as kitStagger } from '../kit/index.js';

/** Settings that time an animation rather than describe a pose. */
const TIMING = new Set( [ 'duration', 'ease', 'delay', 'stagger', 'staggerFrom', 'staggerEase', 'repeat', 'yoyo', 'repeatDelay', 'lazy', 'immediateRender', 'overwrite', 'clearProps', 'onComplete', 'onStart', 'onUpdate', 'paused' ] );

/** Pose names from the attribute language → the kit's names. */
export const RENAME = Object.freeze( {
    rotation: 'rotate',
    rotationX: 'rotateX',
    rotationY: 'rotateY',
    rotationZ: 'rotateZ',
    transformPerspective: 'perspective',
} );

/** Stagger origins: the attribute language → the kit's. */
const STAGGER_FROM = { start: 'first', center: 'center', edges: 'center', end: 'last', random: 'random' };

export const ENTRANCE_DEFAULTS = Object.freeze( { duration: 0.75, ease: 'power2.out' } );

/**
 * Split a vars object into pose properties (renamed) and timing settings.
 *
 * @param {Object} vars
 * @return {{ pose: Object, timing: Object }}
 */
export function splitVars( vars = {} ) {
    const pose = {}, timing = {};
    Object.entries( vars ).forEach( ( [ k, v ] ) => {
        if ( TIMING.has( k ) ) timing[ k ] = v;
        else if ( 'xPercent' === k ) pose.x = `${ v }%`;
        else if ( 'yPercent' === k ) pose.y = `${ v }%`;
        else pose[ RENAME[ k ] || k ] = v;
    } );
    return { pose, timing };
}

/**
 * Kit parameters for a from / to / fromTo animation described by `config`
 * (the parsed `data-nm-motion` value).
 *
 * @param {Object}  config  Parsed attribute.
 * @param {Element} element The animated element (for `x: 'horizontal'`).
 * @return {{ params: Object, drawing: Object, clips: boolean }}
 *         params:  for kit `to()` (autoplay off; the caller plays it)
 *         drawing: pivot / perspective to set before the animation
 *         clips:   the start pose clips (clip-path), so the end may hand the element back unclipped
 */
export function entranceParams( config, element ) {
    const from = splitVars( config.from );
    const to = splitVars( config.to );
    const timing = { ...from.timing, ...to.timing };

    const params = {
        duration: timing.duration ?? config.duration ?? ENTRANCE_DEFAULTS.duration,
        ease: ease( timing.ease ?? config.ease ?? ENTRANCE_DEFAULTS.ease ),
        autoplay: false,
    };

    // Pivot and 3D depth are set up front, never animated (see kit holdDrawing).
    const drawing = {};
    [ from.pose, to.pose ].forEach( ( pose ) => [ 'transformOrigin', 'perspective' ].forEach( ( k ) => {
        if ( k in pose ) {
            drawing[ k ] = pose[ k ];
            delete pose[ k ];
        }
    } ) );

    const horizontal = ( v ) => ( 'horizontal' === v || 'horizontal-reverse' === v
        ? () => ( element.scrollWidth - window.innerWidth ) * ( 'horizontal' === v ? -1 : 1 )
        : v );
    const keys = new Set( [ ...Object.keys( from.pose ), ...Object.keys( to.pose ) ] );
    keys.forEach( ( k ) => {
        const hasFrom = k in from.pose, hasTo = k in to.pose;
        if ( hasFrom && hasTo ) params[ k ] = { from: horizontal( from.pose[ k ] ), to: horizontal( to.pose[ k ] ) };
        else if ( hasFrom ) params[ k ] = { from: horizontal( from.pose[ k ] ) };
        else params[ k ] = horizontal( to.pose[ k ] );
    } );
    if ( keys.has( 'x' ) && /horizontal/.test( String( from.pose.x ?? to.pose.x ) ) && undefined === timing.ease && undefined === config.ease ) {
        params.ease = 'linear';
    }

    // Delay and stagger: one delay function when staggered.
    const each = timing.stagger ?? config.stagger;
    const delay = Number( timing.delay ?? config.delay ) || 0;
    if ( undefined !== each && null !== each ) {
        const order = timing.staggerFrom ?? config.staggerFrom;
        const spread = timing.staggerEase ?? config.staggerEase;
        const options = { start: delay, from: STAGGER_FROM[ order ] || 'first' };
        // Edges: the centre's order turned round, so the outer pieces lead.
        if ( 'edges' === order ) options.reversed = true;
        // A stagger easing spreads the starts along its curve instead of evenly.
        if ( spread ) options.ease = spread;
        params.delay = kitStagger( Number( each ) || 0, options );
    } else if ( delay ) {
        params.delay = delay;
    }

    return { params, drawing, clips: 'clipPath' in from.pose && 'clipPath' in to.pose };
}

/** Inline properties an entrance owns; cleared before it is (re)built. */
export const ENTRANCE_PROPS = [ 'opacity', 'transform', 'translate', 'rotate', 'scale', 'clip-path', 'filter' ];

/**
 * Remove what an earlier build wrote, so a rebuild starts from the element's
 * own styles (nothing of the motion left inline).
 *
 * @param {Element|Element[]} targets
 */
export function clearPose( targets ) {
    ( Array.isArray( targets ) ? targets : [ targets ] ).forEach( ( el ) => {
        if ( el?.style ) ENTRANCE_PROPS.forEach( ( p ) => el.style.removeProperty( p ) );
    } );
}

/**
 * An entrance's onRender that hands a `filter` or `clip-path` back as `none`
 * once the entrance has finished, when that is the element's own value and
 * the entrance only states where it starts. The kit interpolates numbers, so
 * on its own it would land on `blur(0px)` / the open clip shape — which still
 * filter or clip (a filter also makes the element the containing block of
 * its fixed descendants). Read the element's own value BEFORE its start pose
 * is written.
 *
 * @param {Object}            params  The entrance's kit parameters.
 * @param {Element|Element[]} targets
 * @return {?( anim: Object ) => void} null when nothing needs handing back.
 */
export function handBackNone( params, targets ) {
    const list = Array.isArray( targets ) ? targets : [ targets ];
    const first = list[ 0 ];
    if ( ! first?.style ) return null;
    const props = [ 'filter', 'clipPath' ].filter( ( k ) => {
        const v = params[ k ];
        return v && 'object' === typeof v && 'from' in v && ! ( 'to' in v ) && 'none' === getComputedStyle( first )[ k ];
    } );
    if ( ! props.length ) return null;
    const css = props.map( ( k ) => k.replace( /[A-Z]/g, ( m ) => `-${ m.toLowerCase() }` ) );
    return ( anim ) => {
        if ( anim.currentTime < anim.duration ) return;
        list.forEach( ( t ) => css.forEach( ( c ) => t.style?.removeProperty( c ) ) );
    };
}
