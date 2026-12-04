<?php
/**
 * Plugin Name:       NovaMotion – Timeline Animations & Scroll Effects for Elementor
 * Plugin URI:        https://novamotion.unistudio.co/
 * Description:       Timeline, entrance, hover and scroll animation for Elementor, in a visual motion panel.
 * Version:           1.0.0
 * Requires at least: 6.5
 * Requires PHP:      8.1
 * Requires Plugins:  elementor
 * Author:            UniStudio
 * Author URI:        https://unistudio.co
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       novamotion
 * Domain Path:       /languages
 *
 * @package NovaMotion
 */

defined( 'ABSPATH' ) || exit;

// Keep this file parseable on any PHP: WordPress refuses activation below
// "Requires PHP", but a site that already runs NovaMotion can still be moved
// to an older PHP. Typed code starts in src/.
if ( version_compare( PHP_VERSION, '8.1', '<' ) ) {
	return;
}

define( 'NOVAMOTION_VERSION', '1.0.0' );
define( 'NOVAMOTION_FILE', __FILE__ );
define( 'NOVAMOTION_PATH', plugin_dir_path( __FILE__ ) );
define( 'NOVAMOTION_URL', plugin_dir_url( __FILE__ ) );

if ( ! is_readable( NOVAMOTION_PATH . 'vendor/autoload.php' ) ) {
	return;
}

require_once NOVAMOTION_PATH . 'vendor/autoload.php';

NovaMotion\Plugin::boot();
