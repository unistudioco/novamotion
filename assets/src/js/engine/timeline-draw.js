/**
 * SVG Draw inside a Timeline (D-54, D-58): the Draw plays on the Timeline's
 * clock, so the dock can show it as a bar, hold it and scrub it.
 *
 * A free Timeline extension, added through the same extendTimelines() seam
 * NovaMotion Pro uses (engine/timelines.js), never a path of its own:
 *
 *   row()    a child that has an Appear and a Draw: the Draw starts its Draw
 *            Delay (`nm_draw_delay`) after the In bar's start;
 *   child()  a child with only a Draw: it starts its Draw Delay after the
 *            Timeline's start.
 *
 * Either way it lasts its Draw Duration (`nm_draw_duration`, plus the
 * stagger across the shapes and the fill fade, engine/draw-build.js
 * drawLength()) on the Draw Easing (`nm_draw_ease`, NovaMotion's easing words
 * through kit/ease.js). No new stored key: the Draw Delay is the bar's place.
 *
 * Its map row gets
 *   draw      [ start, end ] on the Timeline's clock
 *   drawEase  the easing word
 *   drawTime  { runs, fixed }: the bar's length is runs × Duration + fixed
 * (a Draw-only child's row has `in: null`). The Draw ends the round no
 * earlier than its end, but does not push the next child: a child that
 * follows starts after the In before it, as it would without the Draw (the
 * same as the source's clips).
 *
 * Start (`start: view / load`) and Play Once are the standalone Draw's: in a
 * Timeline the Timeline's trigger decides (in view, on load, or an
 * extension's), and engine/draw.js leaves the element alone.
 *
 * Reduced motion: under the Timeline's "At once" and "Fade only" nothing is
 * laid out — every shape stays fully drawn, as a standalone Draw does under
 * reduced motion; under "Play as designed" it plays. The Draw's own device
 * gate (`media:`, Turn off on mobile) not matching when the Timeline is laid
 * out: the same, fully drawn.
 *
 * No flash: Site\SiteMotion's hold hides the strokes until the first pass;
 * the Timeline is laid out in that pass (order 10) and poses the shapes at
 * their start before the hold is lifted.
 */
import { parseModuleAttr } from './dsl.js';
import { addDraw, parseDraw } from './draw-build.js';

const DRAW = '[data-nm-draw]';
/** What the Timeline lays out itself (engine/timelines.js): an Appear. */
const APPEAR = '[data-nm-motion], [data-nm-split]';

/**
 * Lay one element's Draw out on the Timeline, starting `base` + its Draw
 * Delay, and note it on the element's row.
 *
 * @return {boolean} Whether it was laid out.
 */
function layDraw( ctx, el, row, base ) {
    if ( ctx.o.reduce ) return false;
    const raw = parseModuleAttr( el.getAttribute( 'data-nm-draw' ) );
    if ( raw.media && window.matchMedia && ! window.matchMedia( String( raw.media ) ).matches ) return false;

    const cfg = parseDraw( raw );
    const placed = addDraw( ctx.tl, el, cfg, base + cfg.delay );
    ctx.undo.push( placed.undo );
    row.draw = [ placed.start, placed.end ];
    row.drawEase = cfg.ease;
    row.drawTime = { runs: placed.runs, fixed: placed.fixed };
    ctx.content = Math.max( ctx.content, placed.end );
    return true;
}

export const timelineDraw = {
    // Asked last for a child: one an extension lays out itself (Pro's
    // Keyframes) stays that extension's.
    order: 90,
    selector: DRAW,

    child( ctx, el ) {
        if ( ! el.matches( DRAW ) || el.matches( APPEAR ) ) return false;
        const row = { el, split: false, stagger: false, in: null, out: null, loop: null };
        if ( layDraw( ctx, el, row, 0 ) ) ctx.rows.push( row );
        // Claimed even when not laid out: it belongs to the Timeline, and
        // engine/draw.js never plays it on its own.
        return true;
    },

    row( ctx, el, row ) {
        if ( el.hasAttribute( 'data-nm-draw' ) && row.in ) layDraw( ctx, el, row, row.in[ 0 ] );
    },
};
