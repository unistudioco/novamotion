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
 * The settings screen and its REST route (Q-024) fill this in. Each default
 * is the one the motion system this was ported from used for the same
 * setting.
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
			'delete_data'           => false,

			// Smooth scrolling (Lenis) on every page. Off by default. Read,
			// like the three below, by Site\SiteMotion.
			'smooth_scroll'         => false,

			// Scroll Smoothness, 1 (glides longest) to 10 (most immediate);
			// 5 is Lenis's long-standing lerp of 0.1.
			'smooth_scroll_speed'   => 5,

			// Links to a section of the same page glide there and stop below
			// the sticky header. Off by default (the source had it on): a
			// site-wide feature loads the frontend on every page and changes
			// how every in-page link behaves, so it is the site owner's choice.
			'smooth_anchors'        => false,

			// Where a smooth anchor link stops, in px below the top (0–400).
			// '' (the default) measures the sticky header at the moment of
			// the click.
			'smooth_anchors_offset' => '',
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
