<?php
/**
 * NovaMotion in the Elementor editor: the Motion panel, and motion in the
 * canvas.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Elementor;

use NovaMotion\Admin\ProLink;
use NovaMotion\Spec;
use NovaMotion\Support\Assets;
use NovaMotion\Support\Easing;
use NovaMotion\Support\Translations;

defined( 'ABSPATH' ) || exit;

/**
 * Loads the Motion panel (the `editor` build entry, handle
 * `novamotion-editor`) in the Elementor editor's window, and hands it the
 * tables PHP renders from: the effect library (Vocabulary::export()) and the
 * easings (Easing::CURVES). Printing them rather than restating them in
 * JavaScript means a preset can never look one way in the panel and another
 * on the page. The panel's bundle also carries the conflicts explainer
 * (assets/src/js/editor/conflicts.js), which reads the same tables.
 *
 * The canvas half: in Elementor's preview iframe, the frontend and the
 * `canvas` entry (handle `novamotion-canvas`), which writes each element's
 * attributes from its settings and plays them while you edit — Elementor
 * draws the document being edited in JavaScript, so the render hook that
 * writes them on the page (Module::apply_attributes()) never runs there.
 * The canvas gets the same tables (canvas_config()).
 *
 * The panel's words are translated in JavaScript (wp.i18n, with
 * wp_set_script_translations() and Support\Translations), not printed here.
 *
 * Ported from ns-framework src/Modules/Elementor/Motion/
 * EditorAssets.php (@62ac893): the panel's part and print_preview_vocabulary().
 * The Timeline dock (its own task), Scroll Keyframes' recipes, clips,
 * keyframes and the keyframe route are not in it (NovaMotion Pro's). The
 * conflicts explainer's words are translated in JavaScript, not printed.
 */
final class EditorAssets {

	/**
	 * The panel's script and style handle.
	 */
	public const HANDLE = 'novamotion-editor';

	/**
	 * The canvas script's handle.
	 */
	public const CANVAS = 'novamotion-canvas';

	/**
	 * Whether the handle is registered.
	 *
	 * @var bool
	 */
	private static bool $registered = false;

	/**
	 * Hook the editor.
	 *
	 * The style has its own hook: Elementor prints the editor's styles before
	 * `after_enqueue_scripts` fires, so a style enqueued there never reaches
	 * the page.
	 */
	public static function register(): void {
		add_action( 'elementor/editor/after_enqueue_styles', array( self::class, 'enqueue_styles' ) );
		add_action( 'elementor/editor/after_enqueue_scripts', array( self::class, 'enqueue_scripts' ) );
		add_action( 'elementor/preview/enqueue_scripts', array( self::class, 'enqueue_canvas' ) );
		Translations::register();
	}

	/**
	 * Register the `editor` build entry once: after Elementor's editor script,
	 * with WordPress's i18n for its words.
	 */
	private static function register_handle(): void {
		if ( self::$registered ) {
			return;
		}
		self::$registered = true;

		Assets::register( 'editor', array( 'elementor-editor', 'wp-i18n' ) );
	}

	/**
	 * The panel's stylesheet.
	 */
	public static function enqueue_styles(): void {
		self::register_handle();
		wp_enqueue_style( self::HANDLE );
	}

	/**
	 * The panel's script, its config and its translations.
	 */
	public static function enqueue_scripts(): void {
		self::register_handle();

		wp_enqueue_script( self::HANDLE );
		wp_set_script_translations( self::HANDLE, 'novamotion', NOVAMOTION_PATH . 'languages' );
		wp_add_inline_script(
			self::HANDLE,
			'window.novaMotion=Object.assign(window.novaMotion||{},{config:' . self::config_json() . '});',
			'before'
		);
	}

	/**
	 * In the editor canvas (Elementor's preview, `wp_enqueue_scripts`): the
	 * frontend — the kit, the engine, and NovaMotion Pro's runtime with it
	 * (`novamotion_enqueue_frontend`) — and the canvas script after it.
	 *
	 * The frontend is otherwise enqueued only when PHP renders an element
	 * with motion, which never happens for the document being edited.
	 */
	public static function enqueue_canvas(): void {
		Module::enqueue_frontend();

		Assets::register( 'canvas', array( Assets::FRONTEND ) );
		wp_enqueue_script( self::CANVAS );

		$json = wp_json_encode( (object) self::canvas_config(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES );

		wp_add_inline_script(
			self::CANVAS,
			'window.novaMotion=window.novaMotion||{};window.novaMotion.config=Object.assign(window.novaMotion.config||{},{canvas:' . ( is_string( $json ) ? $json : '{}' ) . '});',
			'before'
		);
	}

	/**
	 * What the canvas writes attributes from: `novaMotion.config.canvas`.
	 *
	 * @return array<string, mixed>
	 */
	public static function canvas_config(): array {
		return array(
			// The effect library, interactions, loops and easings PHP renders from.
			'vocab'       => Vocabulary::export(),
			// The gate "Turn off on mobile" writes (Module::media_query()).
			'mobileQuery' => Module::mobile_query(),
		);
	}

	/**
	 * The editor config: `window.novaMotion.config` in the editor's window.
	 *
	 * @return array<string, mixed>
	 */
	public static function config(): array {
		$config = array(
			'version' => NOVAMOTION_VERSION,
			// The effect library, for the Preset list's tiles.
			'vocab'   => Vocabulary::export(),
			// The easings as CSS, for the easing view's picture: the table the frontend plays.
			'easings' => Easing::CURVES,
			// The Motion Spec's table and vocabulary: novaMotion.spec (assets/src/js/spec/).
			'spec'    => Spec::describe(),
			// NovaMotion Pro, shown sparingly inside the panel (D-42, D-52): the
			// address is the one the settings screen uses (ProLink::url(), empty
			// when it is hidden), the teasers are listed below.
			'pro'     => array(
				'url'     => ProLink::url(),
				'teasers' => self::pro_teasers(),
			),
		);

		/**
		 * Data for the Motion panel: `window.novaMotion.config` in the editor.
		 *
		 * NovaMotion Pro adds what its panel parts need here, and empties
		 * `pro.teasers` (the dimmed "Pro" entries of the Add list) while it is
		 * active.
		 *
		 * @param array<string, mixed> $config The config.
		 */
		return self::array_or( apply_filters( 'novamotion_editor_config', $config ), $config );
	}

	/**
	 * The Pro features the panel shows, dimmed with a "Pro" badge (D-42, D-52),
	 * and the single place that lists them.
	 *
	 * Each is { id, label, icon, group, summary }: `group` is the Add list
	 * category it sits in (`appear`, `sequence`, `interaction`, `scroll`, or ''
	 * for the top of the list); `icon` names one of the panel's own icons;
	 * `summary` is the one line shown when the entry is pressed. An entry with a
	 * `where` (`scrollfx`, `draw`) is shown at the end of that view instead of in
	 * the Add list. Nothing here is a control: pressed, an entry shows its line
	 * and a link, never a popup, never on its own.
	 *
	 * When NovaMotion Pro registers an effect kind with the same id as an entry
	 * (`novaMotion.panel.registerEffectKind`), the real one replaces the entry;
	 * with Pro active the whole list is empty (`novamotion_editor_config`).
	 *
	 * @return array<int, array<string, string>>
	 */
	private static function pro_teasers(): array {
		return array(
			array(
				'id'      => 'ai',
				'label'   => __( 'Create with AI', 'novamotion' ),
				'icon'    => 'sparkle',
				'group'   => '',
				'summary' => __( 'Describe the motion you want; the assistant builds it on the page, ready to adjust.', 'novamotion' ),
			),
			array(
				'id'      => 'custom',
				'label'   => __( 'Custom', 'novamotion' ),
				'icon'    => 'faders-horizontal',
				'group'   => 'appear',
				'summary' => __( 'Customize an effect: tune where it comes from — distance, scale, rotation, blur and clip — beyond the presets.', 'novamotion' ),
			),
			array(
				'id'      => 'leave',
				'label'   => __( 'Leave', 'novamotion' ),
				'icon'    => 'arrow-fat-lines-down',
				'group'   => 'appear',
				'summary' => __( 'Animation Out: play an effect as the element leaves, with its own duration, delay and easing.', 'novamotion' ),
			),
			array(
				'id'      => 'motionpath',
				'label'   => __( 'Motion Path', 'novamotion' ),
				'icon'    => 'motion-path',
				'group'   => 'appear',
				'summary' => __( 'Send an element along a path, in step with the timeline or the scroll.', 'novamotion' ),
			),
			array(
				'id'      => 'morph',
				'label'   => __( 'Morph', 'novamotion' ),
				'icon'    => 'cube-transparent',
				'group'   => 'appear',
				'summary' => __( 'Morph one shape into another, point by point.', 'novamotion' ),
			),
			array(
				'id'      => 'keyframes',
				'label'   => __( 'Keyframes', 'novamotion' ),
				'icon'    => 'diamond',
				'group'   => 'sequence',
				'summary' => __( 'Move an element through keyframes on the Timeline, with a track per property and curves you draw.', 'novamotion' ),
			),
			array(
				'id'      => 'cursor',
				'label'   => __( 'Cursor Effects', 'novamotion' ),
				'icon'    => 'cursor-click',
				'group'   => 'interaction',
				'summary' => __( 'Change the cursor over this element, or show a label or media preview that follows it.', 'novamotion' ),
			),
			array(
				'id'      => 'scrollkeys',
				'label'   => __( 'Scroll Keyframes', 'novamotion' ),
				'icon'    => 'arrows-out-line-vertical',
				'group'   => 'scroll',
				'summary' => __( 'Animate any property across the scroll with keyframes and curves, scrubbed by the scrollbar.', 'novamotion' ),
			),
			array(
				'id'      => 'scrolldraw',
				'label'   => __( 'Scroll Draw', 'novamotion' ),
				'icon'    => 'escalator-down',
				'group'   => 'scroll',
				'summary' => __( 'Draw an SVG outline as the page scrolls, stroke by stroke.', 'novamotion' ),
			),
			array(
				'id'      => 'scrollpin',
				'label'   => __( 'Scroll Pin', 'novamotion' ),
				'icon'    => 'map-pin-simple-line',
				'group'   => 'scroll',
				'summary' => __( 'Pin an element while the page scrolls and play scenes over the pinned stretch.', 'novamotion' ),
			),
			array(
				'id'      => 'hscroll',
				'label'   => __( 'Horizontal Track', 'novamotion' ),
				'icon'    => 'horizontal-track',
				'group'   => 'scroll',
				'summary' => __( 'Pin a container and slide its row sideways while the page scrolls down.', 'novamotion' ),
			),
			array(
				'id'      => 'textscroll',
				'label'   => __( 'Text on Scroll', 'novamotion' ),
				'icon'    => 'scroll-text',
				'group'   => 'scroll',
				'summary' => __( 'Each word of a heading or paragraph reaches its colour as you scroll past it.', 'novamotion' ),
			),
			array(
				'id'      => 'distort',
				'label'   => __( 'Image Distortion', 'novamotion' ),
				'icon'    => 'panorama',
				'group'   => 'scroll',
				'summary' => __( 'Distort an image with the speed of the scroll, and let it settle when the page stops.', 'novamotion' ),
			),
			array(
				'id'      => 'pagebg',
				'label'   => __( 'Page Background', 'novamotion' ),
				'icon'    => 'paint-bucket',
				'group'   => 'scroll',
				'summary' => __( 'Fade the page background to a colour while this container fills the screen, and back as it leaves.', 'novamotion' ),
			),
			// Shown inside the Scroll Effects view.
			array(
				'id'      => 'scrollkeyframes',
				'where'   => 'scrollfx',
				'label'   => __( 'Scroll Keyframes', 'novamotion' ),
				'icon'    => 'arrows-out-line-vertical',
				'group'   => 'scroll',
				'summary' => __( 'Animate any property across the scroll with keyframes, curves and scenes that pin the element.', 'novamotion' ),
			),
			// Shown inside the SVG Draw view.
			array(
				'id'      => 'drawscrub',
				'where'   => 'draw',
				'label'   => __( 'Scroll-scrubbed draw / Motion Path / Morph', 'novamotion' ),
				'icon'    => 'morph',
				'group'   => 'appear',
				'summary' => __( 'Draw an outline as the page scrolls, send an element along a path, or morph one shape into another.', 'novamotion' ),
			),
		);
	}

	/**
	 * What a filter returned, when it is an array; else the value before it.
	 *
	 * @param mixed                $filtered What the filter returned.
	 * @param array<string, mixed> $fallback The value before the filter.
	 * @return array<string, mixed>
	 */
	private static function array_or( mixed $filtered, array $fallback ): array {
		return is_array( $filtered ) ? $filtered : $fallback;
	}

	/**
	 * The config as a JSON object.
	 */
	private static function config_json(): string {
		$json = wp_json_encode( (object) self::config(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES );

		return is_string( $json ) ? $json : '{}';
	}
}
