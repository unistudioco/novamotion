/**
 * NovaMotion — scroll speed, and Velocity Skew (Scroll tab → Scroll Speed).
 *
 *   data-nm-velocity-skew="max: 8"
 *
 * One reader measures how fast the page is moving (on the motion kit's clock,
 * each frame the page has moved) and publishes it as `speed` — `v` (signed,
 * about -2..2) and `s` (strength, 0..1) — easing back to rest when the scroll
 * stops. Velocity Skew leans each element with it; an extension's own
 * speed-driven effect can listen to the same numbers (onSpeed()). Ported from
 * the Omnivo creative landing's velocity proxy.
 *
 * Frontend and Preview only. Off for visitors who prefer less motion.
 *
 * Loaded only on a page that has `data-nm-velocity-skew` (engine/index.js
 * imports it when the first one turns up), so other pages never download it.
 */
import { follower, onFrame, whenMedia, clamp } from '../kit/index.js';
import { parseModuleAttr } from './dsl.js';
import { eachSafely } from './dom.js';

/** The page's scroll speed, shared by every speed-driven effect. */
export const speed = { v: 0, s: 0 };

const listeners = new Set();
let source = null;

/**
 * Start reading the scroll speed (once), and call `fn` on every change.
 *
 * @param {Function} fn Called with `speed` after each update.
 * @return {Function} Stops calling `fn`.
 */
export function onSpeed( fn ) {
    listeners.add( fn );

    if ( ! source ) {
        let lastY = window.scrollY;
        let lastT = 0;
        // The ease back to rest, worked out here each frame: from the last
        // peak, over BACK seconds on a sine in-out. It used to be a new kit
        // animation on every frame the scroll sped up — many a second — and
        // creating animations at that rate stalled every other animation on
        // the page while it scrolled (found with the marquee, G3c).
        const BACK = 0.8;
        let peak = null; // { v, s, at }

        // Each frame the page has moved: px per second since the last frame.
        source = onFrame( ( now ) => {
            const y = window.scrollY;
            const dt = lastT ? ( now - lastT ) / 1000 : 0;
            const dy = y - lastY;
            lastT = now;
            lastY = y;

            if ( dy && dt > 0 ) {
                const v = clamp( dy / dt, -2000, 2000 ) / 1000;
                const s = Math.min( 1, Math.abs( v ) );
                // Only a faster scroll takes over, so a steady scroll holds
                // steady instead of flickering.
                if ( s > speed.s ) peak = { v, s, at: now };
            }

            if ( ! peak ) return;
            const t = Math.min( 1, ( now - peak.at ) / 1000 / BACK );
            const left = 1 - ( 1 - Math.cos( Math.PI * t ) ) / 2; // sine in-out, 1 → 0
            speed.v = peak.v * left;
            speed.s = peak.s * left;
            if ( t >= 1 ) peak = null;
            listeners.forEach( ( listener ) => listener( speed ) );
        } );
    }

    return () => {
        listeners.delete( fn );

        if ( ! listeners.size && source ) {
            source();
            source = null;
        }
    };
}

const registry = new Map();

export function init( root = document ) {
    if ( window.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches ) return;

    const scope = root === document ? document : root;
    const nodes = Array.from( scope.querySelectorAll( '[data-nm-velocity-skew]' ) );
    if ( root !== document && root.matches?.( '[data-nm-velocity-skew]' ) ) nodes.unshift( root );

    eachSafely( nodes, 'velocity skew', ( el ) => {
        if ( registry.has( el ) ) return;

        const cfg = parseModuleAttr( el.getAttribute( 'data-nm-velocity-skew' ) );
        const max = Number( cfg.max ) || 8;

        const build = () => {
            el.style.transition = 'none';

            const skew = follower( el, [ 'skewY' ], { duration: 0, unit: 'deg' } );
            const stop = onSpeed( ( { v } ) => skew.to( 'skewY', clamp( -v * max, -max, max ) ) );

            return () => {
                stop();
                skew.revert();
                el.style.transition = '';
            };
        };

        registry.set( el, cfg.media ? whenMedia( String( cfg.media ), build ) : build() );
    } );
}

export function destroy( root = document ) {
    registry.forEach( ( teardown, el ) => {
        if ( root !== document && root !== el && ! root.contains?.( el ) ) return;

        teardown();
        registry.delete( el );
    } );
}
