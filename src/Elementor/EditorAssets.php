<?php
/**
 * NovaMotion in the Elementor editor: the Motion panel.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Elementor;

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
 * on the page.
 *
 * Only in the editor's own window: Elementor fires these hooks on its editor
 * screen, never on the site or in the canvas. The canvas half (the live
 * preview bridge) is separate.
 *
 * The panel's words are translated in JavaScript (wp.i18n, with
 * wp_set_script_translations() and Support\Translations), not printed here.
 *
 * Ported from ns-framework src/Modules/Elementor/Motion/
 * EditorAssets.php (@62ac893), the panel's part. The Timeline dock, the
 * conflicts explainer, Scroll Animation's recipes, clips and keyframes are
 * not in it (the dock and the explainer come with their own tasks; the rest
 * is NovaMotion Pro's).
 */
final class EditorAssets {

	/**
	 * The panel's script and style handle.
	 */
	public const HANDLE = 'novamotion-editor';

	/**
	 * Where NovaMotion Pro is described (D-30). The panel's few Pro teasers
	 * link here (D-42).
	 */
	private const PRO_URL = 'https://novamotion.unistudio.co/pro/';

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
			// NovaMotion Pro, shown sparingly at the end of the Add list
			// (assets/src/js/editor/pro-teasers.js holds their words).
			'pro'     => array(
				'url'     => self::PRO_URL,
				'teasers' => array( 'ai', 'customize', 'keyframes' ),
			),
		);

		/**
		 * Data for the Motion panel: `window.novaMotion.config` in the editor.
		 *
		 * NovaMotion Pro adds what its panel parts need here, and empties
		 * `pro.teasers` (the Add list's "Pro" entries) while it is active.
		 *
		 * @param array<string, mixed> $config The config.
		 */
		return self::array_or( apply_filters( 'novamotion_editor_config', $config ), $config );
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
