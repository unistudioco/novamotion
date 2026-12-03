<?php
/**
 * `novamotion_resolve`'s fourth argument (N-10a): run by tests/php/run.sh
 * inside the dev site's WordPress. Never shipped (/tests is in .distignore).
 *
 *   - a callback registered for four arguments gets { resolved, media,
 *     container }: the same conflict rule Conflicts::resolve() gives, the
 *     media query the element's own attributes carry (after
 *     `novamotion_media_query`), and whether it is a Container;
 *   - a callback registered for three arguments still runs as before.
 *
 * @package NovaMotion
 */

use NovaMotion\Elementor\Conflicts;
use NovaMotion\Elementor\Module;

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
function novamotion_ctx_eq( $actual, $expected, string $what ): void {
	++$GLOBALS['novamotion_ran'];

	$a = wp_json_encode( $actual );
	$e = wp_json_encode( $expected );

	if ( $a !== $e ) {
		++$GLOBALS['novamotion_failed'];
		echo "  FAIL  $what: expected $e, got $a\n";
	}
}

/**
 * Render one element's attributes, as Elementor would before it prints it.
 *
 * @param array<string, mixed> $settings Display settings.
 * @param string               $name     The element's name.
 * @return array<string, string> What it wrote on its wrapper.
 */
function novamotion_ctx_render( array $settings, string $name = 'heading' ): array {
	$element = new class( $settings, $name ) {
		/** @var array<string, string> */
		public array $written = array();

		/**
		 * @param array<string, mixed> $settings Display settings.
		 * @param string               $name     Name.
		 */
		public function __construct( private array $settings, private string $name ) {}

		/** Settings. */
		public function get_settings_for_display(): array {
			return $this->settings;
		}

		/** Name. */
		public function get_name(): string {
			return $this->name;
		}

		/**
		 * Record a render attribute.
		 *
		 * @param string $key   Element key.
		 * @param string $name  Attribute.
		 * @param string $value Value.
		 */
		public function add_render_attribute( $key, $name, $value ): void {
			$this->written[ $name ] = $value;
		}
	};

	Module::apply_attributes( $element );

	return $element->written;
}

$novamotion_seen = array();
$novamotion_four = static function ( array $attrs, array $settings, $element, array $context ) use ( &$novamotion_seen ): array {
	$novamotion_seen[] = $context;
	return $attrs;
};
$novamotion_three = static function ( array $attrs, array $settings, $element ): array {
	$attrs['data-nm-probe-three'] = 'yes';
	return $attrs;
};

add_filter( 'novamotion_resolve', $novamotion_four, 10, 4 );
add_filter( 'novamotion_resolve', $novamotion_three, 10, 3 );

// An Entrance that a pin partly holds, off on mobile.
$novamotion_settings = array(
	'nm_type'       => 'reveal',
	'nm_effect'     => 'fade-up',
	'nm_sticky'     => 'yes',
	'nm_mobile_off' => 'yes',
);

$novamotion_written = novamotion_ctx_render( $novamotion_settings );
$novamotion_context = $novamotion_seen[0] ?? array();

novamotion_ctx_eq( array_keys( $novamotion_context ), array( 'resolved', 'media', 'container' ), 'the fourth argument has resolved, media and container' );
novamotion_ctx_eq( $novamotion_context['resolved'] ?? null, ( new Conflicts() )->resolve( $novamotion_settings, false ), 'resolved is the conflict rule' );
novamotion_ctx_eq( $novamotion_context['resolved']['skip']['entrance'] ?? null, array( 'y' ), 'the pin takes the entrance’s rise (y), which the extension can see' );
novamotion_ctx_eq( '' !== ( $novamotion_context['media'] ?? '' ) && str_contains( $novamotion_written['data-nm-motion'] ?? '', "media: '" . $novamotion_context['media'] . "'" ), true, 'media is the query the element’s own attribute carries' );
novamotion_ctx_eq( $novamotion_context['container'] ?? null, false, 'a widget is not a Container' );
novamotion_ctx_eq( $novamotion_written['data-nm-probe-three'] ?? null, 'yes', 'a three-argument callback still runs' );

// The media query after `novamotion_media_query`, and a Container.
$novamotion_query = static fn(): string => '(min-width: 1200px)';
add_filter( 'novamotion_media_query', $novamotion_query );
$novamotion_seen = array();
novamotion_ctx_render( array( 'nm_type' => 'reveal' ), 'container' );
remove_filter( 'novamotion_media_query', $novamotion_query );

novamotion_ctx_eq( $novamotion_seen[0]['media'] ?? null, '(min-width: 1200px)', 'media follows novamotion_media_query' );
novamotion_ctx_eq( $novamotion_seen[0]['container'] ?? null, true, 'a Container says so' );

// No motion at all: still called, with an empty query.
$novamotion_seen = array();
novamotion_ctx_render( array() );
novamotion_ctx_eq( array( $novamotion_seen[0]['media'] ?? null, $novamotion_seen[0]['resolved']['pin'] ?? null ), array( '', '' ), 'an element without motion: no query, no pin' );

remove_filter( 'novamotion_resolve', $novamotion_four, 10 );
remove_filter( 'novamotion_resolve', $novamotion_three, 10 );

printf( "Resolve context: %d checks, %d failed\n", (int) $GLOBALS['novamotion_ran'], (int) $GLOBALS['novamotion_failed'] );

if ( $GLOBALS['novamotion_failed'] > 0 ) {
	exit( 1 );
}
