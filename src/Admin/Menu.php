<?php
/**
 * The NovaMotion menu in wp-admin.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * A top-level "NovaMotion" item, below WordPress's own, that opens Settings
 * (the same pattern as NovaWork). The screen itself is SettingsPage; it adds
 * the "Settings" sub-item, so the first entry under NovaMotion is labelled.
 *
 * Only administrators see it: `manage_options`.
 */
final class Menu {

	/**
	 * The capability that sees the menu and changes the settings.
	 */
	public const CAPABILITY = 'manage_options';

	/**
	 * Register hooks.
	 */
	public static function register(): void {
		add_action( 'admin_menu', array( self::class, 'add' ) );
	}

	/**
	 * The top-level item.
	 */
	public static function add(): void {
		if ( ! current_user_can( self::CAPABILITY ) ) {
			return;
		}

		add_menu_page(
			__( 'NovaMotion settings', 'novamotion' ),
			__( 'NovaMotion', 'novamotion' ),
			self::CAPABILITY,
			SettingsPage::SLUG,
			array( SettingsPage::class, 'render' ),
			'dashicons-controls-play'
		);
	}
}
