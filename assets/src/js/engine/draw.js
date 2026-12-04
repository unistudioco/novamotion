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
 * Inside a Timeline (an element under `data-nm-timeline`) the Draw is not
 * played here: the Timeline lays it out on its own clock, after the element's
 * In or from the Timeline's start (engine/timeline-draw.js, D-54), so it is
 * never played twice. `start` and `once` mean nothing there: the Timeline
 * decides when it plays.
 *
 * The tweens themselves are built by engine/draw-build.js, shared with the
 * Timeline.
 *
 * Loaded only on a page that has `data-nm-draw` (engine/index.js).
 */
import { timeline, scene, whenMedia, whenIntro, introPending } from '../kit/index.js';
import { parseModuleAttr } from './dsl.js';
import { queryScoped, eachSafely } from './dom.js';
import { addDraw, parseDraw } from './draw-build.js';

// The pieces shared with a Timeline's draw (engine/draw-build.js), as before.
export { FILL_FADE, SHAPES, parseDraw, selectShapes } from './draw-build.js';

/** Where a `view` draw starts: the Entrance's own line. */
export const VIEW_START = 'top 85%';

/** A Draw inside a Timeline plays on the Timeline's clock (engine/timeline-draw.js), never here. */
const inTimeline = ( el ) => !! el.parentElement?.closest( '[data-nm-timeline]' );

/** One element's draw. @return {() => void} teardown */
function build( el, cfg ) {
    const tl = timeline( { autoplay: false } );
    const placed = addDraw( tl, el, cfg, cfg.delay );
    if ( ! placed.shapes ) {
        tl.revert();
        return placed.undo;
    }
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
        placed.undo();
    };
}

const registry = new Map();

export function init( root = document ) {
    if ( window.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches ) return;

    eachSafely( queryScoped( root, '[data-nm-draw]' ), 'svg draw', ( el ) => {
        if ( registry.has( el ) || inTimeline( el ) ) return;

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
