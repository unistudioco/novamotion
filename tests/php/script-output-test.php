<?php
/**
 * Script output tests (Support\Assets::as_module() and Support\Json): run by
 * tests/php/run.sh inside the dev site's WordPress. Never shipped (/tests is
 * in .distignore).
 *
 *   - WordPress's real script printing: only the `src` tag of NovaMotion's own
 *     handles becomes a module; the `before` and `after` inline scripts stay
 *     classic; other handles are untouched;
 *   - JSON printed in an inline script cannot close it, and a value that
 *     cannot be encoded gives {}.
 *
 * @package NovaMotion
 */

use NovaMotion\Elementor\Module;
use NovaMotion\Support\Assets;
use NovaMotion\Support\Json;

defined( 'ABSPATH' ) || exit;

$GLOBALS['novamotion_failed'] = 0;
$GLOBALS['novamotion_ran']    = 0;

/**
 * Check two values are the same (as JSON).
 *
 * @param mixed  $actual   Got.
 * @param mixed  $expected Wanted.
 * @param string $what     What it is.
 */
function novamotion_so_eq( $actual, $expected, string $what ): void {
	++$GLOBALS['novamotion_ran'];

	$a = wp_json_encode( $actual );
	$e = wp_json_encode( $expected );

	if ( $a !== $e ) {
		++$GLOBALS['novamotion_failed'];
		echo "  FAIL  $what: expected $e, got $a\n";
	}
}

/**
 * The `<script …>` opening tags in some HTML, each with its text up to `</script>`.
 *
 * @param string $html HTML.
 * @return array<int, array{0: string, 1: string}> Opening tag, body.
 */
function novamotion_so_scripts( string $html ): array {
	preg_match_all( '#(<script\b[^>]*>)(.*?)</script>#s', $html, $m, PREG_SET_ORDER );

	return array_map( static fn( array $s ): array => array( $s[1], $s[2] ), $m );
}

// ── The real script_loader_tag output ───────────────────────────────────────

$evil = '</script><script>alert(1)</script>';
add_filter(
	'novamotion_frontend_config',
	static function ( $config ) use ( $evil ) {
		$config['evil'] = $evil;
		$config['url']  = 'https://example.test/a?b=1&c=2';

		return $config;
	}
);

// Registered as WordPress registers it on `wp_enqueue_scripts`, in a clean state.
wp_deregister_script( Assets::FRONTEND );
( new ReflectionProperty( Module::class, 'registered' ) )->setValue( null, false );
Module::register_frontend();
wp_add_inline_script( Assets::FRONTEND, 'window.afterRan=1;', 'after' );
wp_register_script( 'novamotion-test-other', 'https://example.test/other.js', array(), '1', array( 'in_footer' => true ) );
wp_add_inline_script( 'novamotion-test-other', 'window.otherBefore=1;', 'before' );

ob_start();
wp_scripts()->do_items( array( Assets::FRONTEND, 'novamotion-test-other' ) );
$html = (string) ob_get_clean();

$scripts = novamotion_so_scripts( $html );
$by_id   = array();
foreach ( $scripts as $script ) {
	if ( 1 === preg_match( '/\sid=["\']([^"\']+)["\']/', $script[0], $id ) ) {
		$by_id[ $id[1] ] = $script;
	}
}

novamotion_so_eq( isset( $by_id['novamotion-frontend-js'] ), true, 'the frontend script tag is printed' );
novamotion_so_eq( 1 === preg_match( '/^<script type="module"[^>]*\ssrc="[^"]+"/', $by_id['novamotion-frontend-js'][0] ?? '' ), true, 'the src tag is a module' );
novamotion_so_eq( substr_count( $by_id['novamotion-frontend-js'][0] ?? '', 'type=' ), 1, 'with one type attribute' );
novamotion_so_eq( str_contains( $by_id['novamotion-frontend-js-before'][0] ?? 'type="module"', 'type=' ), false, 'the before (config) script is a classic script' );
novamotion_so_eq( str_contains( $by_id['novamotion-frontend-js-before'][1] ?? '', 'window.novaMotion=' ), true, 'and it holds the config' );
novamotion_so_eq( str_contains( $by_id['novamotion-frontend-js-after'][0] ?? 'type="module"', 'type=' ), false, 'the after script is a classic script' );
novamotion_so_eq( str_contains( $by_id['novamotion-test-other-js'][0] ?? 'type="module"', 'type="module"' ), false, "another plugin's script is not touched" );
novamotion_so_eq( str_contains( $by_id['novamotion-test-other-js-before'][0] ?? 'type="module"', 'type="module"' ), false, "and neither is its inline script" );
novamotion_so_eq( substr_count( $html, 'type="module"' ), 1, 'exactly one module in all the output' );

// The config's text stays inside its one script.
$config_body = $by_id['novamotion-frontend-js-before'][1] ?? '';
novamotion_so_eq( str_contains( $config_body, '</script' ) || str_contains( $config_body, '<script' ), false, 'a </script> in the filtered config does not appear in the inline script' );
novamotion_so_eq( str_contains( $html, 'alert(1)</script>' ), false, 'and cannot close it' );
novamotion_so_eq( str_contains( $config_body, '\u003C/script\u003E' ), true, 'it is written as an escape' );
novamotion_so_eq( str_contains( $config_body, 'https://example.test/a?b=1\u0026c=2' ), true, 'slashes are left as they are, & is escaped' );

// as_module() on its own: attribute order, a type WordPress wrote, and non-source scripts.
novamotion_so_eq( Assets::as_module( '<script src="x.js" id="novamotion-frontend-js" defer></script>', Assets::FRONTEND ), '<script type="module" src="x.js" id="novamotion-frontend-js" defer></script>', 'as_module: src first' );
novamotion_so_eq( Assets::as_module( "<script type='text/javascript' src='x.js'></script>", Assets::FRONTEND ), '<script type="module" src=\'x.js\'></script>', 'as_module: a text/javascript type gives way' );
novamotion_so_eq( Assets::as_module( '<script type="module" src="x.js"></script>', Assets::FRONTEND ), '<script type="module" src="x.js"></script>', 'as_module: a module stays one module' );
novamotion_so_eq( Assets::as_module( '<script data-src="y" id="a"></script>', Assets::FRONTEND ), '<script data-src="y" id="a"></script>', 'as_module: data-src is not src' );
novamotion_so_eq( Assets::as_module( '<script src="x.js"></script>', 'jquery' ), '<script src="x.js"></script>', 'as_module: not ours, not touched' );

// ── Json::object_for_script() ───────────────────────────────────────────────

$json = Json::object_for_script( array( 'a' => $evil, 'b' => '<!-- x -->', 'u' => 'a/b' ) );
novamotion_so_eq( str_contains( $json, '<' ) || str_contains( $json, '>' ), false, 'no < or > survives' );
novamotion_so_eq( json_decode( $json, true ), array( 'a' => $evil, 'b' => '<!-- x -->', 'u' => 'a/b' ), 'and the value decodes to the same' );
novamotion_so_eq( str_contains( $json, 'a/b' ), true, 'slashes are not escaped' );
novamotion_so_eq( Json::object_for_script( array() ), '{}', 'an empty array is an object' );
novamotion_so_eq( Json::object_for_script( array( 'a', 'b' ) ), '{"0":"a","1":"b"}', 'a list is an object too' );
novamotion_so_eq( Json::object_for_script( array( 'x' => INF ) ), '{}', 'INF cannot be encoded: {}' );
novamotion_so_eq( Json::object_for_script( array( 'x' => NAN ) ), '{}', 'NAN cannot be encoded: {}' );
novamotion_so_eq( Json::object_for_script( 'not an array' ), '{}', 'not an array: {}' );
novamotion_so_eq( Json::object_for_script( null ), '{}', 'null: {}' );

echo "Script output: {$GLOBALS['novamotion_ran']} checks, {$GLOBALS['novamotion_failed']} failed\n";

if ( $GLOBALS['novamotion_failed'] > 0 ) {
	exit( 1 );
}
