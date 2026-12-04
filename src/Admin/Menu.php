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
	 * The menu icon: assets/images/novamotion-menu.svg, one colour, as a base64
	 * data URI (no remote file). The `fill` is set on the SVG, which is what
	 * lets WordPress recolour it for the admin colour scheme, hover and the
	 * current item. Keep it in step with that file.
	 */
	public const ICON = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzMiIgaGVpZ2h0PSIzMiIgZmlsbD0iIzAwMDAwMCIgdmlld0JveD0iMCAwIDI1NiAyNTYiPjxwYXRoIGQ9Ik0yNTIuOSwxNTJjLTEuMzMtMS40Ny0yMy43NS0yNS44NS02MC4yMS00MC42OS0yLjE1LTE4LjI4LTkuMS0zNC45LTIwLjEtNDcuNzFDMTU3LjEyLDQ1LjUyLDEzNC43OSwzNiwxMDgsMzYsNTQuNDQsMzYsMTkuNjksODMuNzksMTguMjQsODUuODJhMTIsMTIsMCwwLDAsMTkuNTMsMTRDMzguMDUsOTkuMzgsNjYuNjUsNjAsMTA4LDYwYzE5Ljg1LDAsMzUuNDUsNi40NSw0Ni4zOCwxOS4xOGE2MS4zNSw2MS4zNSwwLDAsMSwxMi40LDI0QTE0My42LDE0My42LDAsMCwwLDEzNi42MSwxMDBjLTI3LDAtNDkuNzksNy4xMy02NS44NSwyMC42M0M1Ni4zLDEzMi43OSw0OCwxNDkuNzgsNDgsMTY3LjI1LDQ4LDE5My40Niw2Ny40NCwyMjAsMTA0LjYxLDIyMGM1MS45MywwLDgyLjM0LTQwLjI4LDg3Ljg3LTgyLjQzYTE1Ni40NiwxNTYuNDYsMCwwLDEsNDIuNjIsMzAuNDhBMTIsMTIsMCwxLDAsMjUyLjksMTUyWk0xNTIuMzcsMTczLjc0QzE0NC4wOSwxODMuOSwxMjkuMDksMTk2LDEwNC42MSwxOTYsODIuMDgsMTk2LDcyLDE4MS41Niw3MiwxNjcuMjUsNzIsMTQ2LjQyLDkyLjIyLDEyNCwxMzYuNjEsMTI0YTExOS44NSwxMTkuODUsMCwwLDEsMzIuNjQsNC42MkMxNjguMjQsMTQ1LjQ0LDE2Mi4yMSwxNjEuNjYsMTUyLjM3LDE3My43NFoiPjwvcGF0aD48L3N2Zz4=';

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
			self::ICON
		);
	}
}
