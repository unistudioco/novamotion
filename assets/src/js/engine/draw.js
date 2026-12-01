/**
 * NovaMotion — SVG Draw (Entrance tab → SVG Draw).
 *
 *   data-nm-draw="start: view; dir: in; dur: 1.5; delay: 0; ease: smooth;
 *                 stagger: 0; fill: none; once: 1; target: .logo path;"
 *
 * Each shape inside the element is drawn by its stroke, from nothing to the
 * whole outline (`in`), the whole outline to nothing (`out`), or in and then
 * out (`in-out`). Which shapes: the `target` selector inside the element (a bad
 * selector matches nothing, it never throws), else every path, line, circle,
 * rect, polyline, polygon and ellipse in it. A shape with no stroke has no
 * outline to draw and is skipped; `data-nm-draw-skipped="N"` on the element
 * says how many (the panel's "needs a stroke" note reads it). Unknown keys (a
 * Pro `scrub:`) are ignored here.
 *
 * What it owns: the shapes' `stroke-dasharray`, `stroke-dashoffset` and
 * `pathLength` (through the kit's drawable(), kit/svg.js) and, with
 * `fill: fade`, their inline `fill-opacity`. Never `fill`, never the element's
 * own transform, opacity or filter, so Draw conflicts with no other layer.
 *
 * Timing, one paused kit timeline per element:
 *   delay, then every shape draws for `dur` seconds, each `stagger` seconds
 *   after the one before (0 = together). With `fill: fade` the fill then fades
 *   in over FILL_FADE seconds (after the whole draw, not per shape). `out`
 *   runs the same backwards in order: the fill fades out, then the stroke is
 *   rubbed out from the start of the path ("0 1" -> "1 1", so in-out reads as
 *   one continuous stroke). `in-out` is `in` followed at once by `out`.
 *   The eases are the kit's words, held to 0..1 (an overshoot never leaves a
 *   stray dash).
 *
 * Start: `load` plays at the engine's first pass; `view` when the element
 * enters the viewport (the Entrance's own line, 'top 85%'), and `once: 0`
 * plays it again each time it enters again (a re-entry from below or above
 * both restart it; leaving back below rewinds it). `load` has no re-entry, so
 * it plays once whatever `once` says. A page intro delays `view` like it does
 * an entrance.
 *
 * No flash: Site\SiteMotion pushes the stroke of every shape (and, with
 * `fill: fade`, its fill) away under `.nm-motion-hold` until the first pass,
 * for the directions that start by drawing in. This module is lazy, so the engine
 * waits for it before lifting the hold (registerType( …, { hold: true } ));
 * by then every shape stands in its real start pose, set here before the
 * release. The page's 1.5 s failsafe still lifts the hold if the chunk never
 * arrives, leaving the shapes drawn.
 *
 * Reduced motion: nothing is created and nothing is written, every shape stays
 * fully drawn. `media:` not matching: the same, and it is built when the query
 * starts to match. destroy() puts every attribute and inline style back.
 *
 * Loaded only on a page that has `data-nm-draw` (engine/index.js).
 */
import { timeline, scene, whenMedia, whenIntro, introPending, drawable, drawSegment, hasStroke, clamp } from '../kit/index.js';
import { parseModuleAttr } from './dsl.js';
import { queryScoped } from './dom.js';

/** Seconds the fill takes to fade in (or out), after (before) the stroke. */
export const FILL_FADE = 0.5;
/** Where a `view` draw starts: the Entrance's own line. */
export const VIEW_START = 'top 85%';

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

/** One element's draw. @return {() => void} teardown */
function build( el, cfg ) {
    const all = selectShapes( el, cfg.target );
    const shapes = all.filter( hasStroke );
    if ( all.length > shapes.length ) el.setAttribute( 'data-nm-draw-skipped', String( all.length - shapes.length ) );
    const forget = () => el.removeAttribute( 'data-nm-draw-skipped' );
    if ( ! shapes.length ) return forget;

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
    const tl = timeline( { autoplay: false } );

    let at = cfg.delay;
    const fillFade = ( from, to ) => {
        shapes.forEach( ( s ) => tl.add( s, { fillOpacity: [ from( s ), to( s ) ], duration: FILL_FADE, ease: 'linear' }, at ) );
        at += FILL_FADE;
    };
    const stroke = ( from, to ) => {
        at += drawSegment( tl, handle, { from, to, at, duration: cfg.dur, ease: cfg.ease, stagger: cfg.stagger } );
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
    tl.seek( 0 );

    let dead = false;
    let sc = null;
    if ( 'load' === cfg.start ) {
        tl.play();
    } else {
        const options = {
            trigger: el,
            start: VIEW_START,
            animation: tl,
            // Replaying: restart on every entry, rewind on leaving back below.
            actions: cfg.once ? 'play none none none' : 'restart none restart reset',
        };
        if ( introPending() ) whenIntro().then( () => { if ( ! dead ) sc = scene( options ); } );
        else sc = scene( options );
    }

    return () => {
        dead = true;
        sc?.kill();
        tl.revert();
        handle.restore();
        shapes.forEach( ( s ) => {
            if ( inline.get( s ) ) s.style.setProperty( 'fill-opacity', inline.get( s ) );
            else s.style.removeProperty( 'fill-opacity' );
            if ( ! s.getAttribute( 'style' ) ) s.removeAttribute( 'style' );
        } );
        forget();
    };
}

const registry = new Map();

export function init( root = document ) {
    if ( window.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches ) return;

    queryScoped( root, '[data-nm-draw]' ).forEach( ( el ) => {
        if ( registry.has( el ) ) return;

        const cfg = parseModuleAttr( el.getAttribute( 'data-nm-draw' ) );
        const config = parseDraw( cfg );
        registry.set( el, cfg.media ? whenMedia( String( cfg.media ), () => build( el, config ) ) : build( el, config ) );
    } );
}

export function destroy( root = document ) {
    registry.forEach( ( teardown, el ) => {
        if ( root !== document && root !== el && ! root.contains?.( el ) ) return;

        teardown();
        registry.delete( el );
    } );
}
