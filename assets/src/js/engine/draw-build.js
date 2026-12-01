/**
 * SVG Draw's tweens on a kit timeline: what engine/draw.js plays on an
 * element's own clock, and what engine/timeline-draw.js lays out on a
 * Timeline's (D-54). One builder, so a Draw plays the same wherever it runs.
 *
 * Part of the main engine bundle (a Timeline is laid out in the engine's
 * first pass, before any lazy chunk could arrive); engine/draw.js, the
 * standalone runtime, stays a chunk of its own and imports this.
 *
 * The rules (`data-nm-draw`, the timing, what is owned, the fill fade) are
 * written up at the top of engine/draw.js.
 */
import { drawable, drawSegment, hasStroke, clamp } from '../kit/index.js';

/** Seconds the fill takes to fade in (or out), after (before) the stroke. */
export const FILL_FADE = 0.5;

export const SHAPES = 'path, line, circle, rect, polyline, polygon, ellipse';
/** Shapes in these are definitions, never artwork. */
const NOT_ARTWORK = 'defs, clipPath, mask, marker, pattern';
const DIRS = [ 'in', 'out', 'in-out' ];

/**
 * Read a parsed `data-nm-draw` attribute: every value inside the range the
 * controls offer (Elementor\Draw), unknown or missing ones at their default.
 *
 * @param {Object} cfg parseModuleAttr() of the attribute.
 * @return {{ start: string, dir: string, dur: number, delay: number, ease: string, stagger: number, fill: string, once: boolean, target: string }}
 */
export function parseDraw( cfg = {} ) {
    const num = ( v, min, max, fallback ) => ( Number.isFinite( v ) ? clamp( v, min, max ) : fallback );
    return {
        start: 'load' === cfg.start ? 'load' : 'view',
        dir: DIRS.includes( cfg.dir ) ? cfg.dir : 'in',
        dur: num( cfg.dur, 0.1, 10, 1.5 ),
        delay: num( cfg.delay, 0, 10, 0 ),
        ease: 'string' === typeof cfg.ease && cfg.ease ? cfg.ease : 'smooth',
        stagger: num( cfg.stagger, 0, 2, 0 ),
        fill: 'fade' === cfg.fill ? 'fade' : 'none',
        // Off only when written off; a missing key keeps the default (once).
        once: ! ( 0 === cfg.once || false === cfg.once ),
        target: undefined === cfg.target ? '' : String( cfg.target ).trim(),
    };
}

/**
 * Whether a node is a shape that can be outlined (an SVGGeometryElement). Not
 * `instanceof`: the Elementor editor builds an element's markup in its own
 * window and moves it into the canvas, so the nodes there belong to another
 * window's classes and `instanceof` is false for every one of them.
 */
const isShape = ( node ) => 1 === node?.nodeType && 'function' === typeof node.getTotalLength && 'function' === typeof node.getPointAtLength;

/**
 * The shapes a draw acts on, in document order.
 *
 * @param {Element} el
 * @param {string}  target A selector inside el, or '' for every shape.
 * @return {SVGGeometryElement[]}
 */
export function selectShapes( el, target ) {
    let found = [];
    try {
        found = Array.from( el.querySelectorAll( target || SHAPES ) );
    } catch ( error ) {
        return []; // a bad selector matches nothing
    }
    // A target may name a group: its shapes are meant.
    const shapes = new Set();
    found.forEach( ( node ) => {
        if ( isShape( node ) ) shapes.add( node );
        else if ( node.querySelectorAll ) node.querySelectorAll( SHAPES ).forEach( ( s ) => shapes.add( s ) );
    } );
    return [ ...shapes ].filter( ( s ) => isShape( s ) && ! s.closest( NOT_ARTWORK ) );
}

/**
 * How long a draw lasts, from its settings and its number of shapes: each
 * pass (in, out) is the Duration plus the stagger across the shapes, and a
 * fill fade adds FILL_FADE per pass. `runs` and `fixed` let the Timeline dock
 * turn a bar's length back into a Duration: length = runs × dur + fixed.
 *
 * @param {Object} cfg    parseDraw()'s result.
 * @param {number} shapes How many shapes are drawn.
 * @return {{ length: number, runs: number, fixed: number }}
 */
export function drawLength( cfg, shapes ) {
    const runs = ( 'out' !== cfg.dir ? 1 : 0 ) + ( 'in' !== cfg.dir ? 1 : 0 );
    const spread = shapes > 1 && cfg.stagger > 0 ? ( shapes - 1 ) * cfg.stagger : 0;
    const fixed = runs * spread + ( 'fade' === cfg.fill ? runs * FILL_FADE : 0 );
    return { length: runs * cfg.dur + fixed, runs, fixed };
}

/**
 * Add one element's draw to a kit timeline, starting at `at` seconds (the
 * caller has added any delay), and pose its shapes where the draw starts.
 *
 * @param {Object}  tl  A kit timeline.
 * @param {Element} el  The element carrying `data-nm-draw`.
 * @param {Object}  cfg parseDraw()'s result.
 * @param {number}  at  Where the draw starts on `tl`, seconds.
 * @return {{ start: number, end: number, runs: number, fixed: number, shapes: number, undo: () => void }}
 *         Its span on `tl`, its timing (drawLength()) and how to put every
 *         shape back as it was (call after tl.revert()).
 */
export function addDraw( tl, el, cfg, at ) {
    const all = selectShapes( el, cfg.target );
    const shapes = all.filter( hasStroke );
    if ( all.length > shapes.length ) el.setAttribute( 'data-nm-draw-skipped', String( all.length - shapes.length ) );
    const forget = () => el.removeAttribute( 'data-nm-draw-skipped' );
    // No shape to draw still has its timing: the Timeline dock shows the bar,
    // and the panel's note says why nothing is drawn.
    const timing = drawLength( cfg, Math.max( 1, shapes.length ) );
    const span = { start: at, end: at + timing.length, runs: timing.runs, fixed: timing.fixed, shapes: shapes.length };
    if ( ! shapes.length ) return { ...span, undo: forget };

    const fade = 'fade' === cfg.fill;
    const drawIn = 'out' !== cfg.dir;
    const drawOut = 'in' !== cfg.dir;
    // The fill each shape rests at, and what its inline style held, before anything is written.
    // The hold makes a fade fill transparent (Site\SiteMotion), so it is read with the hold off:
    // synchronously, with no paint in between, the shapes never show.
    const root = document.documentElement;
    const held = root.classList.contains( 'nm-motion-hold' );
    if ( held ) root.classList.remove( 'nm-motion-hold' );
    const rest = new Map( shapes.map( ( s ) => [ s, parseFloat( window.getComputedStyle( s ).fillOpacity ) ] ) );
    if ( held ) root.classList.add( 'nm-motion-hold' );
    const inline = new Map( shapes.map( ( s ) => [ s, s.style.getPropertyValue( 'fill-opacity' ) ] ) );
    const level = ( s ) => ( Number.isFinite( rest.get( s ) ) ? rest.get( s ) : 1 );

    const handle = drawable( shapes, drawIn ? [ 0, 0 ] : [ 0, 1 ] );

    let t = at;
    const fillFade = ( from, to ) => {
        shapes.forEach( ( s ) => tl.add( s, { fillOpacity: [ from( s ), to( s ) ], duration: FILL_FADE, ease: 'linear' }, t ) );
        t += FILL_FADE;
    };
    const stroke = ( from, to ) => {
        t += drawSegment( tl, handle, { from, to, at: t, duration: cfg.dur, ease: cfg.ease, stagger: cfg.stagger } );
    };
    if ( drawIn ) {
        stroke( [ 0, 0 ], [ 0, 1 ] );
        if ( fade ) fillFade( () => 0, level );
    }
    if ( drawOut ) {
        if ( fade ) fillFade( level, () => 0 );
        stroke( [ 0, 1 ], [ 1, 1 ] );
    }

    // The real start pose, written now: the hold lets go right after this.
    if ( fade && drawIn ) shapes.forEach( ( s ) => s.style.setProperty( 'fill-opacity', '0' ) );

    return {
        ...span,
        end: t,
        undo() {
            handle.restore();
            shapes.forEach( ( s ) => {
                if ( inline.get( s ) ) s.style.setProperty( 'fill-opacity', inline.get( s ) );
                else s.style.removeProperty( 'fill-opacity' );
                if ( ! s.getAttribute( 'style' ) ) s.removeAttribute( 'style' );
            } );
            forget();
        },
    };
}
