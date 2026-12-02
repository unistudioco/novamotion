<?php
/**
 * The links to NovaMotion Pro: NovaMotion's row in Plugins and its settings screen.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * Outside the editor panel, the only places NovaMotion mentions Pro are its own
 * settings screen and its own row in Plugins (WordPress.org guideline 11:
 * an upgrade prompt where it belongs, used sparingly). No notices, no popups,
 * nothing sent anywhere: the link is a plain address that opens in a new tab.
 *
 * The same Pro address serves those two places and the Pro links in the
 * editor panel (EditorAssets). NovaMotion Pro, or anyone else, changes it, or
 * removes the links by returning an empty string, through the
 * `novamotion_pro_url` filter.
 *
 * The row also gets a "Settings" link, first, as plugins conventionally do.
 */
final class ProLink {

	/**
	 * The Pro page on NovaMotion's website.
	 */
	public const DEFAULT_URL = 'https://novamotion.unistudio.co/pro/';

	/**
	 * Register hooks.
	 */
	public static function register(): void {
		add_filter( 'plugin_action_links_' . plugin_basename( NOVAMOTION_FILE ), array( self::class, 'action_links' ) );
	}

	/**
	 * The Pro address, or an empty string when the link is hidden.
	 */
	public static function url(): string {
		/**
		 * Filters the address of NovaMotion's Pro links (Plugins row, settings
		 * screen and editor panel). Return an empty string to remove them, for
		 * example once NovaMotion Pro is active.
		 *
		 * @since 1.0.0
		 *
		 * @param string $url The Pro page's address.
		 */
		$url = apply_filters( 'novamotion_pro_url', self::DEFAULT_URL );

		return esc_url_raw( (string) $url ); // Anything a filter returns, as text; esc_url_raw() drops unsafe schemes.
	}

	/**
	 * The links on NovaMotion's row in Plugins: "Settings" first, WordPress's own
	 * (Deactivate) after it, then the Pro link. Only for those who can change the
	 * settings.
	 *
	 * @param array<int|string, string> $links The row's links.
	 * @return array<int|string, string>
	 */
	public static function action_links( array $links ): array {
		if ( ! current_user_can( Menu::CAPABILITY ) ) {
			return $links;
		}

		$settings = array(
			'novamotion_settings' => sprintf(
				'<a href="%1$s">%2$s</a>',
				esc_url( admin_url( 'admin.php?page=' . SettingsPage::SLUG ) ),
				esc_html__( 'Settings', 'novamotion' )
			),
		);

		$url = self::url();
		if ( '' !== $url ) {
			$links['novamotion_pro'] = sprintf(
				'<a href="%1$s" target="_blank" rel="noopener noreferrer">%2$s<span class="screen-reader-text"> %3$s</span></a>',
				esc_url( $url ),
				esc_html__( 'Get Pro', 'novamotion' ),
				/* translators: Accessibility text after a link that opens in a new browser tab. */
				esc_html__( '(opens in a new tab)', 'novamotion' )
			);
		}

		return $settings + $links;
	}
}
