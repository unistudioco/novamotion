/**
 * NovaMotion — Scroll Effects (Scroll tab → Scroll Effects).
 *
 *   data-nm-scroll="y: up 4 0 100; fade: in 4 20 80; relative: page;"
 *
 * Each row is `row: direction speed from to`. Rows: y (up|down), x (left|right),
 * fade and blur (in|out|in-out|out-in), rot (cw|ccw), scale (up|down|up-down|
 * down-up). speed is 0-10; from 0-99 and to 1-100 are percentages of the
 * viewport height. An optional `relative: page;` measures progress over the
 * whole document instead of the element's pass through the viewport. Unknown
 * rows, directions and keys (a Pro `keyframes:` key, `media:`) are ignored here.
 *
 * One element, ONE kit scene: a single paused timeline holds every row and the
 * scene scrubs it (`scrub` below) as the page scrolls. Nothing of ours runs per
 * frame. The scene seeks its first frame when it is created, so an element
 * starts at the pose its scroll position says (no flash, and a page opened
 * already scrolled is right at once).
 *
 * Progress p and the range
 * ------------------------
 * Viewport mode: p runs 0 -> 1 over the element's whole pass, from its top
 * entering at the viewport's bottom (0) to its bottom leaving at the top (1).
 * A row's `from`/`to` are positions in the viewport as a % of its height: the
 * row starts when the element's top reaches the line `100 - from` % down the
 * viewport (0 = the bottom edge) and ends when the element's bottom reaches the
 * line `100 - to` % down (100 = the top edge). 0..100 is the whole pass.
 * Before its range a row holds its first pose, after it its last. Page mode:
 * p is the document's scroll fraction and from/to are fractions of it.
 * The viewport height is read on every refresh, never once.
 *
 * Shapes: valueAt( row, dir, speed, q, vh ) is the ONE source of every value,
 * for the runtime and the tests; q is the row's own progress 0..1 and every
 * shape is piecewise linear with its break at q = 0.5 (rest), so the timeline
 * is built from valueAt() at q = 0, 0.5 and 1.
 *
 *   y, x     total travel T = speed x PX_PER_STEP px (not relative to the
 *            viewport), centred on rest (q = 0.5 is where layout puts the
 *            element). up/left: the element drifts up/left faster than the
 *            page: +T/2 -> -T/2. down/right: -T/2 -> +T/2.
 *   rot      D = speed x DEG_PER_STEP degrees in total, centred. cw: -D/2 -> +D/2.
 *   scale    a = speed x SCALE_PER_STEP.
 *            up      1 - a/2 -> 1 + a/2 (grows through the pass, 1 at rest)
 *            down    1 + a/2 -> 1 - a/2
 *            up-down 1 - a -> 1 -> 1 - a  (grows to rest, then shrinks: like fade in-out)
 *            down-up 1 + a -> 1 -> 1 + a
 *            (the value swings by a in every shape)
 *   fade     level = speed (0-10), d = level x FADE_PER_LEVEL, opacity:
 *            in      1 - d -> 1        out     1 -> 1 - d
 *            in-out  1 - d -> 1 -> 1 - d (fully visible at rest)
 *            out-in  1 -> 1 - d -> 1     (dips in the middle; it cannot also rest at 1)
 *   blur     b = speed x BLUR_PX_PER_LEVEL px, the same four shapes with
 *            in = b -> 0 (comes into focus), out = 0 -> b,
 *            in-out b -> 0 -> b (sharp at rest), out-in 0 -> b -> 0.
 *
 * Transforms go through the kit (translateX/Y, rotate, scale on the element's
 * one transform), opacity and filter are their own properties.
 *
 * The strengths match Elementor Pro 4.2.0's Scrolling Effects, per speed step
 * over the element's whole pass through the viewport (D-47): 100 px of travel,
 * 100 deg of rotation, 0.1 of scale, 0.1 of opacity per fade level and 1 px
 * per blur level. Two differences remain on purpose: a row's own Range
 * Start/End runs the full strength inside that range (Elementor Pro clamps the
 * pass, so a narrower range moves less), and Blur's level stops at 10
 * (Elementor Pro allows 15).
 *
 * Frontend and Preview only (the editor canvas runs it only under Live
 * Preview, D-45, decided where the engine registers it). Off for visitors who
 * prefer less motion: nothing is created and no style is written.
 *
 * Loaded only on a page that has `data-nm-scroll` (engine/index.js imports it
 * when the first one turns up), so other pages never download it.
 */
import { timeline, scene, whenMedia, clamp } from '../kit/index.js';
import { parseModuleAttr } from './dsl.js';
import { killTransition, eachSafely } from './dom.js';

// ── constants (one block: the strength of every row) ────────────────────────
export const PX_PER_STEP = 100;   // px of travel in total per speed step (x and y)
export const DEG_PER_STEP = 100;  // degrees of rotation in total per speed step
export const SCALE_PER_STEP = 0.1; // scale swing per speed step, the same in every shape
export const BLUR_PX_PER_LEVEL = 1; // blur px per level
export const FADE_PER_LEVEL = 0.1;  // opacity lost per level
const SCRUB = 0.4; // the scene's smoothing seconds

/** Row -> its allowed directions (the first is the default). */
const ROWS = {
    y: [ 'up', 'down' ],
    x: [ 'left', 'right' ],
    fade: [ 'in', 'out', 'in-out', 'out-in' ],
    blur: [ 'in', 'out', 'in-out', 'out-in' ],
    rot: [ 'cw', 'ccw' ],
    scale: [ 'up', 'down', 'up-down', 'down-up' ],
};

/** The property each row drives, and how a value is written. */
const PROP = {
    y: [ 'translateY', ( v ) => `${ v }px` ],
    x: [ 'translateX', ( v ) => `${ v }px` ],
    rot: [ 'rotate', ( v ) => `${ v }deg` ],
    scale: [ 'scale', ( v ) => v ],
    fade: [ 'opacity', ( v ) => v ],
    blur: [ 'filter', ( v ) => `blur(${ v }px)` ],
};

/**
 * Read the rows of a parsed `data-nm-scroll` attribute.
 *
 * @param {Object} cfg parseModuleAttr() of the attribute.
 * @return {Array<{ row: string, dir: string, speed: number, from: number, to: number }>}
 */
export function parseRows( cfg ) {
    const rows = [];
    Object.keys( ROWS ).forEach( ( row ) => {
        const value = cfg?.[ row ];
        if ( 'string' !== typeof value ) return;
        const [ dir, speed, from, to ] = value.trim().split( /\s+/ );
        if ( ! ROWS[ row ].includes( dir ) ) return;
        const num = ( n, min, max, fallback ) => ( Number.isFinite( parseFloat( n ) ) ? clamp( parseFloat( n ), min, max ) : fallback );
        const start = num( from, 0, 99, 0 );
        rows.push( {
            row,
            dir,
            speed: num( speed, 0, 10, 4 ),
            from: start,
            to: Math.max( num( to, 1, 100, 100 ), Math.min( 100, start + 1 ) ),
        } );
    } );
    return rows;
}

/**
 * The value of a row at its own progress q (0..1): px for y and x, degrees
 * for rot, a factor for scale, opacity for fade, px for blur.
 *
 * @param {string} row   y | x | rot | scale | fade | blur
 * @param {string} dir   One of the row's directions.
 * @param {number} speed 0-10 (the level for fade and blur).
 * @param {number} q     0..1
 * @param {number} vh    Viewport height in px (no row's value depends on it now; kept for the signature).
 * @return {number}
 */
export function valueAt( row, dir, speed, q, vh ) {
    const t = clamp( q, 0, 1 );
    // -1 at q = 0, 0 at rest (q = 0.5), +1 at q = 1.
    const c = ( t - 0.5 ) * 2;
    // 1 at the ends, 0 at rest.
    const ends = Math.abs( c );
    switch ( row ) {
        case 'y':
            return ( 'up' === dir ? -1 : 1 ) * c * ( speed * PX_PER_STEP ) / 2;
        case 'x':
            return ( 'left' === dir ? -1 : 1 ) * c * ( speed * PX_PER_STEP ) / 2;
        case 'rot':
            return ( 'cw' === dir ? 1 : -1 ) * c * ( speed * DEG_PER_STEP ) / 2;
        case 'scale': {
            const a = speed * SCALE_PER_STEP;
            if ( 'up' === dir ) return 1 + c * a / 2;
            if ( 'down' === dir ) return 1 - c * a / 2;
            return 'up-down' === dir ? 1 - ends * a : 1 + ends * a;
        }
        case 'fade': {
            const d = speed * FADE_PER_LEVEL;
            if ( 'in' === dir ) return 1 - d * ( 1 - t );
            if ( 'out' === dir ) return 1 - d * t;
            // in-out: full at rest, dim at both ends; out-in: full at both ends, dim in the middle.
            return 'in-out' === dir ? 1 - d * ends : 1 - d * ( 1 - ends );
        }
        case 'blur': {
            const b = speed * BLUR_PX_PER_LEVEL;
            if ( 'in' === dir ) return b * ( 1 - t );
            if ( 'out' === dir ) return b * t;
            return 'in-out' === dir ? b * ends : b * ( 1 - ends );
        }
        default:
            return 0;
    }
}

/**
 * One row as timeline segments across the element's progress P (0..1): hold
 * the first pose until the row's range starts, run its shape, hold the last.
 * [ { at, length, from, to } ] in P, values straight from valueAt().
 */
function segments( r, p0, p1, vh ) {
    const v = ( q ) => valueAt( r.row, r.dir, r.speed, q, vh );
    const span = p1 - p0;
    const mid = p0 + span / 2;
    const line = ( v0, v1, a, b ) => b - a > 1e-6 && { at: a, length: b - a, from: v0, to: v1 };
    // The shape bends at rest only when the middle is off the straight line.
    const bends = Math.abs( v( 0.5 ) - ( v( 0 ) + v( 1 ) ) / 2 ) > 1e-9;
    return [
        line( v( 0 ), v( 0 ), 0, p0 ),
        ...( bends ? [ line( v( 0 ), v( 0.5 ), p0, mid ), line( v( 0.5 ), v( 1 ), mid, p1 ) ] : [ line( v( 0 ), v( 1 ), p0, p1 ) ] ),
        line( v( 1 ), v( 1 ), p1, 1 ),
    ].filter( Boolean );
}

/** Where each row's range sits in the element's progress P (see the header). */
function rangeInP( r, page, h, vh ) {
    if ( page ) return [ r.from / 100, r.to / 100 ];
    const pass = vh + h;
    const p0 = ( r.from / 100 * vh ) / pass;
    const p1 = 1 - ( ( 100 - r.to ) / 100 * vh ) / pass;
    return [ p0, Math.max( p1, p0 + 0.001 ) ];
}

/** The paused timeline of every row, one duration-1 animation. */
function build( el, rows, page, h, vh ) {
    const tl = timeline( { autoplay: false, defaults: { ease: 'linear' } } );
    rows.forEach( ( r ) => {
        const [ prop, write ] = PROP[ r.row ];
        const [ p0, p1 ] = rangeInP( r, page, h, vh );
        segments( r, p0, p1, vh ).forEach( ( s ) => {
            tl.add( el, { [ prop ]: [ write( s.from ), write( s.to ) ], duration: s.length, ease: 'linear' }, s.at );
        } );
    } );
    return tl;
}

const registry = new Map();

export function init( root = document ) {
    if ( window.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches ) return;

    const nodes = Array.from( root.querySelectorAll( '[data-nm-scroll]' ) );
    if ( root !== document && root.matches?.( '[data-nm-scroll]' ) ) nodes.unshift( root );

    eachSafely( nodes, 'scroll effects', ( el ) => {
        if ( registry.has( el ) ) return;

        const cfg = parseModuleAttr( el.getAttribute( 'data-nm-scroll' ) );
        const rows = parseRows( cfg );
        if ( ! rows.length ) return;
        const page = 'page' === cfg.relative;

        const make = () => {
            // Elementor gives containers `transition: transform .4s`; left on, the
            // browser eases every transform the scrub writes, so a page opened
            // inside a range showed opacity at its pose but x/y/rotate/scale
            // gliding in from rest. The scrub does its own smoothing.
            const transition = el.style.transition;
            killTransition( el );
            let size = `${ el.offsetHeight }|${ window.innerHeight }`;
            let tl = build( el, rows, page, el.offsetHeight, window.innerHeight );
            const sc = scene( {
                trigger: el,
                start: page ? 0 : 'top bottom',
                end: page ? () => Math.max( 1, document.documentElement.scrollHeight - window.innerHeight ) : 'bottom top',
                scrub: SCRUB,
                animation: tl,
                // The viewport and the element's height set where each row sits:
                // read again whenever the page is measured again.
                onRefresh: ( s ) => {
                    const now = `${ el.offsetHeight }|${ window.innerHeight }`;
                    if ( now === size ) return;
                    size = now;
                    tl.revert();
                    tl = build( el, rows, page, el.offsetHeight, window.innerHeight );
                    tl.pause();
                    s.o.animation = tl;
                    s.seek( s.smooth.current );
                },
            } );

            return () => {
                sc.kill();
                tl.revert();
                el.style.transition = transition;
            };
        };

        registry.set( el, cfg.media ? whenMedia( String( cfg.media ), make ) : make() );
    } );
}

export function destroy( root = document ) {
    registry.forEach( ( teardown, el ) => {
        if ( root !== document && root !== el && ! root.contains?.( el ) ) return;

        teardown();
        registry.delete( el );
    } );
}
