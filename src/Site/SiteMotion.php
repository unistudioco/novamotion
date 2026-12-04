<?php
/**
 * The site-wide half of NovaMotion: entrances kept hidden until the engine is
 * ready for them, smooth scrolling and smooth anchor links.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Site;

use NovaMotion\Elementor\Draw;
use NovaMotion\Elementor\Module;
use NovaMotion\Settings;
use NovaMotion\Support\ElementorContext;

defined( 'ABSPATH' ) || exit;

/**
 * Prints the first-paint hold into <head> and hands the smooth-scroll and
 * anchor settings to the frontend (`window.novaMotion.config`).
 *
 * Smooth scrolling and smooth anchor links work on every page, not only on
 * pages with element motion, so while either is on the frontend is loaded on
 * every page. With both off, a page without motion loads nothing but the
 * hold's few rules.
 *
 * None of it runs in the Elementor editor canvas: a smooth scroll or a link
 * that glides away would be in the way of editing, and there the engine runs
 * per element instead of holding the page.
 *
 * Page transitions, the preloader and the site cursor are NovaMotion Pro's.
 */
final class SiteMotion {

	/**
	 * Selectors NovaMotion itself holds hidden until the engine's first pass:
	 * the elements an entrance puts in a start pose (engine/entrances.js,
	 * engine/timelines.js). SVG Draw holds its shapes' strokes instead, with
	 * its own rule (draw_hold_css()), Animated Text hides the parts it animates
	 * (animated_text_hold_css()).
	 */
	private const HOLD_SELECTORS = array( '[data-nm-motion]', '[data-nm-split]' );

	/**
	 * Hook the hold, the config and the site-wide loading.
	 */
	public static function register(): void {
		add_filter( 'novamotion_frontend_config', array( self::class, 'config' ) );
		add_action( 'wp_head', array( self::class, 'print_entrance_hold' ), 1 );
		// After Elementor\Module registers the frontend (priority 10).
		add_action( 'wp_enqueue_scripts', array( self::class, 'enqueue_site_wide' ), 20 );
	}

	/**
	 * Hide entrances from the first paint until the engine has put each one
	 * in its starting pose.
	 *
	 * The frontend is a module script: it runs once the page is parsed, after
	 * the browser has already painted it. So every element with an entrance
	 * showed in its final place for a moment, vanished, and then came in.
	 * `nm-motion-hold` on <html> keeps them hidden — Elementor's own
	 * `elementor-invisible` does the same for its entrance animations — and
	 * the engine removes it the moment its first pass is done
	 * (engine/index.js, initMotionEngine()).
	 *
	 * Should the frontend never run, blocked or broken by another script, the
	 * class goes 1.5 seconds after the page is parsed, so nothing stays
	 * hidden. Visitors without JavaScript never get it. Not in the editor
	 * canvas, where the engine runs per element instead.
	 *
	 * The same <style> carries the rules that hide "Hidden Until Triggered"
	 * elements (critical_css()): frontend.css prints in the footer, too late
	 * for the first paint.
	 */
	public static function print_entrance_hold(): void {
		if ( is_admin() || ElementorContext::is_editor_canvas() ) {
			return;
		}

		// Printed through the styles API, here at the top of <head>: a style
		// handle with no file carries the inline rules.
		wp_register_style( 'novamotion-hold', false, array(), NOVAMOTION_VERSION );
		wp_add_inline_style( 'novamotion-hold', self::hold_css() . self::critical_css() );
		wp_print_styles( 'novamotion-hold' );

		wp_print_inline_script_tag( self::hold_script(), array( 'id' => 'novamotion-hold-js' ) );
	}

	/**
	 * The hold rule: every held selector, under `nm-motion-hold`, invisible.
	 *
	 * `visibility` rather than `opacity` or `display`: the element keeps its
	 * place, so nothing below it jumps when it is released, and it never
	 * takes a click or focus while invisible. Not layered, so no theme rule
	 * shows an element before the engine has posed it.
	 *
	 * Two sets, by what the visitor asked for:
	 *
	 * - no preference: every entrance, since each starts in a pose;
	 * - reduced motion: only what still starts hidden there. An entrance
	 *   is finished in the engine's first pass under reduced motion (engine/
	 *   player.js, `settles`), so holding it only blanked it until the engine
	 *   ran (up to the 1.5 s failsafe) for nothing. A
	 *   Timeline set to Fade only or Play as designed (`reduced: 'fade'` /
	 *   `'play'`) is the exception: its children wait in their start pose for
	 *   their turn (engine/timelines.js).
	 */
	public static function hold_css(): string {
		/**
		 * Selectors kept hidden from the first paint until the engine's first
		 * pass — elements a motion puts in a start pose. NovaMotion holds
		 * `[data-nm-motion]` and `[data-nm-split]`; NovaMotion Pro adds the
		 * attributes of its own types that start hidden or moved.
		 *
		 * Each is scoped under `.nm-motion-hold` on <html>, which the engine
		 * removes after its first pass, and a failsafe 1.5 s after the page is
		 * parsed. Something released later than that pass (a host that plays
		 * its first item when its own script is ready) needs its own hold.
		 *
		 * Held only for visitors who have not asked for reduced motion; for
		 * those who have, see `novamotion_hold_selectors_reduced`.
		 *
		 * @param string[] $selectors CSS selectors (no braces or `<`).
		 */
		$scoped = self::scope( apply_filters( 'novamotion_hold_selectors', self::HOLD_SELECTORS ) );

		/**
		 * Selectors kept hidden from the first paint while the visitor has
		 * asked for reduced motion: the elements that still START hidden then.
		 * Under reduced motion an entrance simply shows at its final state, so
		 * it is not held; NovaMotion holds the children of a Timeline set to
		 * Fade only or Play as designed, which wait for their turn.
		 *
		 * NovaMotion Pro adds the selectors of its own types that still start
		 * hidden under reduced motion (the same kind of child inside such a
		 * Timeline). Scoped under `.nm-motion-hold` like
		 * `novamotion_hold_selectors`, and lifted the same way.
		 *
		 * @param string[] $selectors CSS selectors (no braces or `<`).
		 */
		$reduced = self::scope( apply_filters( 'novamotion_hold_selectors_reduced', self::reduced_hold_selectors() ) );

		return ( $scoped ? '@media (prefers-reduced-motion:no-preference){' . implode( ',', $scoped ) . '{visibility:hidden}}' : '' )
			. ( $reduced ? '@media (prefers-reduced-motion:reduce){' . implode( ',', $reduced ) . '{visibility:hidden}}' : '' )
			. self::draw_hold_css()
			. self::animated_text_hold_css();
	}

	/**
	 * What still starts hidden under reduced motion: the children of a
	 * Timeline whose Reduced Motion setting is Fade only or Play as designed.
	 *
	 * The Timeline writes `reduced: 'fade'` or `reduced: 'play'` in its
	 * attribute (Elementor\EntranceTab::timeline_value()). A child of a nested
	 * Timeline may be held a little more than needed; the engine's first pass
	 * frees it either way.
	 *
	 * @return string[]
	 */
	private static function reduced_hold_selectors(): array {
		$selectors = array();

		foreach ( array( 'fade', 'play' ) as $mode ) {
			foreach ( self::HOLD_SELECTORS as $child ) {
				$selectors[] = '[data-nm-timeline*="reduced: \'' . $mode . '\'"] ' . $child;
			}
		}

		return $selectors;
	}

	/**
	 * SVG Draw's hold: until the engine's first pass has set the shapes' real
	 * start state (engine/draw.js), nothing of a finished drawing may show.
	 *
	 * Two rules, both only for elements that START by drawing in (`dir: in` or
	 * `dir: in-out`; `dir: out` starts fully drawn, so holding its stroke would
	 * blink it away and back):
	 *
	 * - the stroke of every shape is pushed off its path, by a dash and an
	 *   offset far longer than any path; the engine's inline values take over
	 *   when it releases the hold;
	 * - with `fill: fade`, the fill is made transparent too, because the engine
	 *   fades it in after the stroke and writes its `fill-opacity: 0` only on
	 *   that first pass. Without `fade` a fill is never held.
	 *
	 * The selectors match the canonical `key: value;` text Draw writes
	 * (`; dir: in`, `; fill: fade`, always after `start:`), so the key must
	 * start a pair: a Target Selector cannot fake it, its text carries no `;`.
	 * Not under reduced motion — there the shapes are drawn from the first
	 * paint and nothing animates. Like every hold it sits under
	 * `.nm-motion-hold`, so with the hold script not running (no JavaScript, or
	 * the 1.5 s failsafe) a shape is fully drawn and filled.
	 */
	public static function draw_hold_css(): string {
		$in     = '.nm-motion-hold [data-nm-draw*="; dir: in"]';
		$stroke = array();
		$fill   = array();

		foreach ( Draw::SHAPES as $shape ) {
			$stroke[] = $in . ' ' . $shape;
			$fill[]   = $in . '[data-nm-draw*="; fill: fade"] ' . $shape;
		}

		return '@media (prefers-reduced-motion:no-preference){'
			. implode( ',', $stroke )
			. '{stroke-dasharray:100000;stroke-dashoffset:100000}'
			. implode( ',', $fill )
			. '{fill-opacity:0}}';
	}

	/**
	 * Animated Text's hold: until the engine's first pass has put the effect in
	 * its start pose (engine/animated-text.js), the finished text must not show
	 * and then vanish.
	 *
	 * The widget prints the finished text, so without this a visible widget
	 * showed it for a few hundred milliseconds after the first paint: the
	 * Typewriter's line was retyped, the Split snapped to its start pose, the
	 * Highlight's shape disappeared and was drawn again. Only the animated part
	 * is hidden, never the widget, so the layout does not move:
	 *
	 * - Typewriter: the typed line (`__typed`; the cursor stays);
	 * - Split Reveal: the split text (`__split`);
	 * - Highlight Shape: the underline or shape (`__shape`) and the marker
	 *   (`__marker`), never the words under it.
	 *
	 * Rotating Words and Gradient Sweep print their own start state, so they
	 * are not held. Only for the triggers that play by themselves, Page Load and
	 * In View: on Hover the finished text is what rests on the page. The
	 * selectors match the canonical start of the attribute AnimatedText writes
	 * (`effect: x; trigger: y;`, always first), so a Target Selector or a
	 * headline cannot fake it. Not under reduced motion — there nothing runs
	 * and the finished text is the page. Like every hold it sits under
	 * `.nm-motion-hold`, so with the hold script not running (no JavaScript, or
	 * the 1.5 s failsafe) the finished text shows.
	 */
	public static function animated_text_hold_css(): string {
		$parts = array(
			'typewriter' => array( '.nm-animated-text__typed' ),
			'split'      => array( '.nm-animated-text__split' ),
			'highlight'  => array( '.nm-animated-text__shape', '.nm-animated-text__marker' ),
		);
		$held  = array();

		foreach ( $parts as $effect => $selectors ) {
			foreach ( array( 'load', 'viewport' ) as $trigger ) {
				foreach ( $selectors as $selector ) {
					$held[] = '.nm-motion-hold [data-nm-animated-text^="effect: ' . $effect . '; trigger: ' . $trigger . ';"] ' . $selector;
				}
			}
		}

		return '@media (prefers-reduced-motion:no-preference){' . implode( ',', $held ) . '{visibility:hidden}}';
	}

	/**
	 * The filtered selectors that can be printed, each under `.nm-motion-hold`.
	 * Anything else an extension returned is left out.
	 *
	 * Each is wrapped in `:is()`. A comma list ("a, b") then stays scoped as a
	 * whole: printed bare, its "b" would sit outside the scope and stay hidden
	 * for good once the hold is lifted. And `:is()` forgives a selector the
	 * browser cannot read, which then matches nothing instead of dropping the
	 * whole rule (and every other held selector with it). Only unbalanced
	 * brackets or quotes could still break out of it, so those are left out.
	 *
	 * @param mixed $selectors What the filter returned.
	 * @return string[]
	 */
	private static function scope( mixed $selectors ): array {
		$scoped = array();

		foreach ( is_array( $selectors ) ? $selectors : array() as $selector ) {
			// A selector is printed inside <style>: one that could close a
			// rule, start another or close the tag is left out.
			if ( ! is_string( $selector ) || '' === trim( $selector ) || preg_match( '/[{}<;\\\\@]/', $selector ) || ! self::balanced( $selector ) ) {
				continue;
			}
			$scoped[] = '.nm-motion-hold :is(' . trim( $selector ) . ')';
		}

		return array_values( array_unique( $scoped ) );
	}

	/**
	 * Whether a selector's brackets and quotes are balanced, so it cannot close
	 * the `:is()` it is wrapped in. Strict on purpose: a selector refused here is
	 * only not held (it shows before the engine poses it), never hidden.
	 *
	 * @param string $selector A selector.
	 */
	private static function balanced( string $selector ): bool {
		return substr_count( $selector, '(' ) === substr_count( $selector, ')' )
			&& substr_count( $selector, '[' ) === substr_count( $selector, ']' )
			&& 0 === substr_count( $selector, '"' ) % 2
			&& 0 === substr_count( $selector, "'" ) % 2;
	}

	/**
	 * Interaction › Hidden Until Triggered: what keeps it invisible from the
	 * first paint (Elementor\InteractionTab writes the classes on the
	 * wrapper).
	 *
	 * It rests invisible and the hover or click fades it in. Only on a device
	 * that can hover unless "Hidden on Touch Screens" is on — a phone would
	 * never show it. Keyboard focus inside it always shows it, over the
	 * engine's inline opacity, so a link is never focused while invisible.
	 *
	 * It is hidden only while `nm-motion-hold` is on <html> (from the first
	 * paint, so there is no flash before the engine runs) and once the engine
	 * has started (`data-nm-started` on <html>, which the engine sets in the
	 * same step that takes the hold off, so no frame shows the element in
	 * between). If the engine never runs, the 1.5 s failsafe takes the hold off
	 * and the element shows: nothing would ever reveal it. Without JavaScript
	 * the hold is never added and the element is never hidden.
	 *
	 * With "Turn off on mobile" the element also carries `nm-reveal-gated`: the
	 * interaction exists only where its media query matches, and on a narrow
	 * window or a zoomed page nothing would ever show the element. So it is
	 * hidden only while the hold is on and while the interaction is live
	 * (engine/interactions.js adds `nm-reveal-live` and takes it off again when
	 * the query stops matching).
	 *
	 * In the same `novamotion` layer as frontend.css, so a theme's own rules
	 * win over it just the same.
	 */
	public static function critical_css(): string {
		// Held, or the engine has started: see above.
		$armed = ':is(.nm-motion-hold,[data-nm-started])';

		return '@layer novamotion{'
			. '@media (hover:hover){'
			. $armed . ' .nm-reveal-hidden:not(.nm-reveal-gated){opacity:0}'
			. '.nm-motion-hold .nm-reveal-gated,.nm-reveal-gated.nm-reveal-live{opacity:0}'
			. '}'
			. $armed . ' .nm-reveal-hidden.nm-reveal-touch:not(.nm-reveal-gated){opacity:0}'
			. '.nm-motion-hold .nm-reveal-gated.nm-reveal-touch,.nm-reveal-gated.nm-reveal-touch.nm-reveal-live{opacity:0}'
			. '.nm-reveal-hidden:focus-within{opacity:1!important}'
			. '}';
	}

	/**
	 * Puts `nm-motion-hold` on <html> before the first paint, and takes it off
	 * 1.5 s after the page is parsed should the engine never run.
	 *
	 * An optimisation plugin can delay or defer inline scripts, so this one may
	 * run late. After the engine has started (it marks <html> with
	 * `data-nm-started`), or once the page has fully loaded, a hold would only
	 * blank a page that is already showing: it is not added. Run after the page
	 * was parsed, DOMContentLoaded has passed, so the failsafe starts at once.
	 */
	public static function hold_script(): string {
		return '(function(d){var h=d.documentElement;'
			. "if(h.hasAttribute('data-nm-started')||'complete'===d.readyState)return;"
			. "h.classList.add('nm-motion-hold');"
			. "var f=function(){setTimeout(function(){h.classList.remove('nm-motion-hold');},1500);};"
			. "'loading'===d.readyState?d.addEventListener('DOMContentLoaded',f):f();})(document);";
	}

	/**
	 * Load the frontend on every page while a site-wide feature needs it.
	 *
	 * At `wp_enqueue_scripts`, before anything renders: smooth scrolling and
	 * smooth anchor links act on the whole page, whether or not an element
	 * on it has motion.
	 */
	public static function enqueue_site_wide(): void {
		if ( is_admin() || ElementorContext::is_editor_canvas() ) {
			return;
		}

		$needed = self::smooth_scroll() || self::smooth_anchors();

		/**
		 * Whether NovaMotion's frontend loads on every page, not only on pages
		 * with element motion.
		 *
		 * True while smooth scrolling or smooth anchor links are on.
		 * NovaMotion Pro returns true for its own site-wide features (page
		 * transitions, the preloader, the site cursor); its runtime then
		 * follows on `novamotion_enqueue_frontend`.
		 *
		 * @param bool $needed Whether a NovaMotion site-wide feature is on.
		 */
		if ( apply_filters( 'novamotion_site_wide', $needed ) ) {
			Module::enqueue_frontend();
		}
	}

	/**
	 * Add the smooth-scroll and anchor settings to `window.novaMotion.config`.
	 *
	 * Keys: `smoothScroll` (bool: site/smooth-scroll.js starts Lenis),
	 * `smoothScrollLerp` (Lenis's lerp, as a string: smooth_scroll_lerp()),
	 * and, while smooth anchor links are on, `anchors` — `{ enabled: true,
	 * offset: px or null }`, where null measures the header at each click.
	 *
	 * @param mixed $config Frontend config (an array, unless another filter broke it).
	 * @return mixed
	 */
	public static function config( mixed $config ): mixed {
		if ( ! is_array( $config ) ) {
			return $config;
		}

		$config['smoothScroll']     = self::smooth_scroll();
		$config['smoothScrollLerp'] = self::smooth_scroll_lerp();

		if ( self::smooth_anchors() ) {
			$offset = Settings::get( 'smooth_anchors_offset' );

			$config['anchors'] = array(
				'enabled' => true,
				'offset'  => is_numeric( $offset ) ? max( 0, min( 400, (int) $offset ) ) : null,
			);
		}

		return $config;
	}

	/**
	 * Whether smooth scrolling is on.
	 */
	private static function smooth_scroll(): bool {
		return self::on( Settings::get( 'smooth_scroll' ) );
	}

	/**
	 * Whether smooth anchor links are on.
	 */
	private static function smooth_anchors(): bool {
		return self::on( Settings::get( 'smooth_anchors' ) );
	}

	/**
	 * A stored switch as a boolean: true, 1, '1', 'true', 'on' or 'yes' are
	 * on; anything else (false, '', 'false', a missing value) is off.
	 *
	 * @param mixed $value The stored value.
	 */
	private static function on( mixed $value ): bool {
		return (bool) filter_var( $value, FILTER_VALIDATE_BOOLEAN );
	}

	/**
	 * Translate the buyer-facing Scroll Smoothness setting into Lenis's `lerp`.
	 *
	 * Lenis takes a 0–1 interpolation factor where *lower* means smoother and
	 * *higher* means snappier — an inverted, unbounded-looking number that
	 * reads as a mistake in a settings field. The setting is therefore a plain
	 * 1–10 scale, mapped here at value/50 so the default 5 lands on 0.1,
	 * Lenis's long-standing value.
	 *
	 * Returned as a string, not a float: json_encode() renders 5/50 as
	 * 0.10000000000000001 under PHP's default serialize_precision, which is
	 * both noise in the page source and alarming to anyone reading it. The JS
	 * side casts with Number() anyway.
	 *
	 * @return string Lenis lerp, "0.02" (glides longest) to "0.2" (most immediate).
	 */
	private static function smooth_scroll_lerp(): string {
		$speed = Settings::get( 'smooth_scroll_speed' );
		$speed = is_numeric( $speed ) ? (int) $speed : 0;

		if ( $speed < 1 || $speed > 10 ) {
			$speed = 5;
		}

		// Trim to the shortest exact form: "0.100" -> "0.1", "0.020" -> "0.02".
		return rtrim( rtrim( number_format( $speed / 50, 3, '.', '' ), '0' ), '.' );
	}
}
