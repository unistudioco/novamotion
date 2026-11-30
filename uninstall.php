<?php
/**
 * Runs when NovaMotion is deleted from wp-admin → Plugins.
 *
 * Settings are removed only if "Delete NovaMotion's data when the plugin is
 * deleted" is on (NovaMotion → Settings). Motion saved in Elementor pages is
 * never touched.
 *
 * @package NovaMotion
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

if ( ! is_readable( __DIR__ . '/vendor/autoload.php' ) ) {
	return;
}
require_once __DIR__ . '/vendor/autoload.php';

NovaMotion\Install\Uninstaller::run();
