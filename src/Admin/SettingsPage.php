<?php
/**
 * NovaMotion → Settings in wp-admin.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Admin;

use NovaMotion\Support\Assets;
use NovaMotion\Support\Json;
use NovaMotion\Support\Translations;

defined( 'ABSPATH' ) || exit;

/**
 * The screen sits inside the normal wp-admin shell (menu and admin bar stay);
 * its content has its own UI, scoped under `.nm-admin`, and is saved through
 * the REST API (POST novamotion/v1/settings, Rest\SettingsController).
 *
 * This class owns the shell: the menu entry, the container, the body class
 * and the boot data. The interface itself (script and styles) is registered
 * in register_script() (the `admin` build entry).
 */
final class SettingsPage {

	/**
	 * The screen's menu slug (`admin.php?page=novamotion`).
	 */
	public const SLUG = 'novamotion';

	/**
	 * The id of the element the screen's script mounts on.
	 */
	public const ROOT_ID = 'nm-settings-root';

	/**
	 * The screen's hook suffix, once the menu exists.
	 *
	 * @var string
	 */
	private static string $hook = '';

	/**
	 * Register hooks.
	 */
	public static function register(): void {
		add_action( 'admin_menu', array( self::class, 'add' ), 20 );
		add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue' ) );
		add_filter( 'admin_body_class', array( self::class, 'body_class' ) );
	}

	/**
	 * The "Settings" item, first under the top-level NovaMotion item (which
	 * opens this screen too; see Menu).
	 */
	public static function add(): void {
		if ( ! current_user_can( Menu::CAPABILITY ) ) {
			return;
		}

		$hook = add_submenu_page(
			self::SLUG,
			__( 'NovaMotion settings', 'novamotion' ),
			__( 'Settings', 'novamotion' ),
			Menu::CAPABILITY,
			self::SLUG,
			array( self::class, 'render' )
		);

		if ( is_string( $hook ) ) {
			self::$hook = $hook;
		}
	}

	/**
	 * Whether this hook suffix is the screen.
	 *
	 * @param string $hook_suffix A hook suffix.
	 */
	private static function is_screen( string $hook_suffix ): bool {
		return '' !== self::$hook && self::$hook === $hook_suffix;
	}

	/**
	 * Stable body classes to scope the screen's styles: `nm-admin` on every
	 * NovaMotion screen and `nm-screen-settings` for this one. Never the class
	 * WordPress derives from the menu title, which changes with branding.
	 *
	 * @param string $classes Body classes.
	 */
	public static function body_class( string $classes ): string {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;

		if ( $screen && '' !== self::$hook && self::$hook === $screen->id ) {
			$classes .= ' nm-admin nm-screen-settings';
		}

		return $classes;
	}

	/**
	 * Scripts and styles for this screen only. The boot data goes ahead of the
	 * script as `window.novaMotionSettings`.
	 *
	 * @param string $hook_suffix Hook suffix.
	 */
	public static function enqueue( string $hook_suffix ): void {
		if ( ! self::is_screen( $hook_suffix ) ) {
			return;
		}

		$handle = self::register_script();

		wp_add_inline_script(
			$handle,
			'window.novaMotionSettings = ' . Json::object_for_script( self::boot_data() ) . ';',
			'before'
		);
		wp_enqueue_script( $handle );
	}

	/**
	 * Register the screen's script and stylesheet (the `admin` build entry,
	 * Support\Assets) and return the script's handle.
	 *
	 * The script needs WordPress's i18n for its words; its translations are
	 * found by Support\Translations, as for the editor's.
	 *
	 * @return string The script handle.
	 */
	private static function register_script(): string {
		Translations::register();

		$handle = Assets::register( 'admin', array( 'wp-i18n' ) );

		wp_set_script_translations( $handle, 'novamotion', NOVAMOTION_PATH . 'languages' );
		wp_enqueue_style( $handle );

		return $handle;
	}

	/**
	 * What the screen's script needs to start: the route, the REST nonce and the
	 * current settings with their defaults.
	 *
	 * @return array<string, mixed>
	 */
	public static function boot_data(): array {
		return array(
			'restUrl'  => esc_url_raw( rest_url( 'novamotion/v1/' ) ),
			'nonce'    => wp_create_nonce( 'wp_rest' ),
			'proUrl'   => ProLink::url(),
			'locale'   => str_replace( '_', '-', determine_locale() ),
			'settings' => \NovaMotion\Settings::all(),
			'defaults' => \NovaMotion\Settings::defaults(),
			'schema'   => \NovaMotion\Settings::schema(),
		);
	}

	/**
	 * Print the screen: the container the interface mounts on.
	 */
	public static function render(): void {
		if ( ! current_user_can( Menu::CAPABILITY ) ) {
			wp_die( esc_html__( 'Only an administrator can change NovaMotion’s settings.', 'novamotion' ), 403 );
		}
		?>
		<div class="wrap nm-admin-wrap">
			<h1 class="screen-reader-text"><?php echo esc_html__( 'NovaMotion settings', 'novamotion' ); ?></h1>
			<div id="<?php echo esc_attr( self::ROOT_ID ); ?>"></div>
			<noscript>
				<p><?php echo esc_html__( 'NovaMotion’s settings need JavaScript.', 'novamotion' ); ?></p>
			</noscript>
		</div>
		<?php
	}
}
