<?php
/**
 * NovaMotion's site-wide settings.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion;

defined( 'ABSPATH' ) || exit;

/**
 * All settings live in one option, `novamotion_settings`, an array of named
 * values. Reading goes through get(), which falls back to the default for a
 * value that was never saved, so a new setting needs no migration.
 *
 * The settings screen and its REST route (Q-024) fill this in; for now it
 * holds the one value the uninstaller needs.
 */
final class Settings {

	/**
	 * The option that holds every setting.
	 */
	public const OPTION = 'novamotion_settings';

	/**
	 * Defaults for every setting.
	 *
	 * @return array<string, mixed>
	 */
	public static function defaults(): array {
		return array(
			// Remove NovaMotion's settings when the plugin is deleted. Off by
			// default: deactivating or deleting never loses work unasked.
			'delete_data' => false,
		);
	}

	/**
	 * One setting's value, or its default when it was never saved.
	 *
	 * @param string $key The setting's name.
	 * @return mixed
	 */
	public static function get( string $key ) {
		$saved    = get_option( self::OPTION, array() );
		$defaults = self::defaults();

		if ( is_array( $saved ) && array_key_exists( $key, $saved ) ) {
			return $saved[ $key ];
		}

		return $defaults[ $key ] ?? null;
	}
}
