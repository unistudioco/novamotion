<?php
/**
 * Scroll Effects tests (ScrollEffects, ScrollTab::apply, Conflicts): run by
 * tests/php/run.sh inside the dev site's WordPress. Never shipped (/tests is
 * in .distignore).
 *
 *   - apply() writes data-nm-scroll in the documented format, in row order;
 *   - numbers are clamped, directions allow-listed, from < to enforced;
 *   - the conflict table: Scroll Effects against Entrance, Hover/Click, Loop,
 *     Velocity Skew, pin and Mouse.
 *
 * @package NovaMotion
 */

use NovaMotion\Elementor\Conflicts;
use NovaMotion\Elementor\ScrollEffects;
use NovaMotion\Elementor\ScrollTab;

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
function novamotion_sfx_eq( $actual, $expected, string $what ): void {
	++$GLOBALS['novamotion_ran'];

	$a = wp_json_encode( $actual );
	$e = wp_json_encode( $expected );

	if ( $a !== $e ) {
		++$GLOBALS['novamotion_failed'];
		echo "  FAIL  $what: expected $e, got $a\n";
	}
}

/**
 * The attributes ScrollTab writes for some settings.
 *
 * @param array<string, mixed> $settings Display settings.
 * @param string               $media    Device gate.
 * @return array<string, string>
 */
function novamotion_sfx_apply( array $settings, string $media = '' ): array {
	$resolved = ( new Conflicts() )->resolve( $settings, false );

	return ( new ScrollTab() )->apply( null, $settings, $resolved, $media, false );
}

$on = array( 'nm_scroll_fx' => 'yes' );

// Format and order.
novamotion_sfx_eq(
	novamotion_sfx_apply(
		$on + array(
			'nm_sfx_fade'       => 'yes',
			'nm_sfx_fade_dir'   => 'in',
			'nm_sfx_fade_from'  => 20,
			'nm_sfx_fade_to'    => 80,
			'nm_sfx_y'          => 'yes',
			'nm_sfx_y_dir'      => 'up',
			'nm_sfx_y_speed'    => 4,
			'nm_sfx_y_from'     => 0,
			'nm_sfx_y_to'       => 100,
			'nm_sfx_relative'   => 'page',
			'nm_sfx_fade_speed' => 4,
		)
	),
	array( 'data-nm-scroll' => 'y: up 4 0 100; fade: in 4 20 80; relative: page;' ),
	'documented example, rows in fixed order, relative page'
);

novamotion_sfx_eq(
	novamotion_sfx_apply( $on + array( 'nm_sfx_scale' => 'yes' ) ),
	array( 'data-nm-scroll' => 'scale: up 4 0 100;' ),
	'a switched-on row with nothing else stored uses its defaults; viewport writes no relative key'
);

novamotion_sfx_eq(
	novamotion_sfx_apply( $on + array( 'nm_sfx_x' => 'yes' ), '(max-width: 767px)' ),
	array( 'data-nm-scroll' => "x: left 4 0 100; media: '(max-width: 767px)';" ),
	'Turn off on mobile appends the media gate'
);

novamotion_sfx_eq( novamotion_sfx_apply( array( 'nm_sfx_y' => 'yes' ) ), array(), 'a row without the master switch writes nothing' );
novamotion_sfx_eq( novamotion_sfx_apply( $on ), array(), 'master on, no row on: nothing' );
novamotion_sfx_eq( novamotion_sfx_apply( $on + array( 'nm_sfx_relative' => 'page' ) ), array(), 'relative alone writes nothing' );

// Every row's own directions and defaults.
$defaults = array(
	'y'     => 'up',
	'x'     => 'left',
	'fade'  => 'in',
	'blur'  => 'in',
	'rot'   => 'cw',
	'scale' => 'up',
);

foreach ( $defaults as $row => $dir ) {
	novamotion_sfx_eq(
		novamotion_sfx_apply( $on + array( 'nm_sfx_' . $row => 'yes' ) ),
		array( 'data-nm-scroll' => "$row: $dir 4 0 100;" ),
		"$row default"
	);

	novamotion_sfx_eq(
		novamotion_sfx_apply(
			$on + array(
				'nm_sfx_' . $row          => 'yes',
				'nm_sfx_' . $row . '_dir' => 'sideways; evil',
			)
		),
		array( 'data-nm-scroll' => "$row: $dir 4 0 100;" ),
		"$row: an unknown direction falls back to the default"
	);
}

foreach ( ScrollEffects::ROWS as $row => $directions ) {
	foreach ( $directions as $direction ) {
		novamotion_sfx_eq(
			novamotion_sfx_apply(
				$on + array(
					'nm_sfx_' . $row          => 'yes',
					'nm_sfx_' . $row . '_dir' => $direction,
				)
			),
			array( 'data-nm-scroll' => "$row: $direction 4 0 100;" ),
			"$row accepts $direction"
		);
	}
}

// A direction from another row is not allowed.
novamotion_sfx_eq(
	novamotion_sfx_apply(
		$on + array(
			'nm_sfx_y'     => 'yes',
			'nm_sfx_y_dir' => 'cw',
		)
	),
	array( 'data-nm-scroll' => 'y: up 4 0 100;' ),
	"another row's direction is refused"
);

// Clamping.
$clamp = static function ( array $row ): string {
	$attrs = novamotion_sfx_apply( array( 'nm_scroll_fx' => 'yes' ) + array( 'nm_sfx_y' => 'yes' ) + $row );

	return $attrs['data-nm-scroll'] ?? '';
};

novamotion_sfx_eq( $clamp( array( 'nm_sfx_y_speed' => 99 ) ), 'y: up 10 0 100;', 'speed above 10 is 10' );
novamotion_sfx_eq( $clamp( array( 'nm_sfx_y_speed' => -3 ) ), 'y: up 0 0 100;', 'speed below 0 is 0' );
novamotion_sfx_eq( $clamp( array( 'nm_sfx_y_speed' => '0' ) ), 'y: up 0 0 100;', 'speed 0 is kept, not defaulted' );
novamotion_sfx_eq( $clamp( array( 'nm_sfx_y_speed' => 'fast' ) ), 'y: up 4 0 100;', 'a non-number speed is the default' );
novamotion_sfx_eq( $clamp( array( 'nm_sfx_y_speed' => '2.5' ) ), 'y: up 2.5 0 100;', 'a decimal speed is kept' );
novamotion_sfx_eq( $clamp( array( 'nm_sfx_y_from' => -20 ) ), 'y: up 4 0 100;', 'range start below 0 is 0' );
novamotion_sfx_eq( $clamp( array( 'nm_sfx_y_to' => 250 ) ), 'y: up 4 0 100;', 'range end above 100 is 100' );
novamotion_sfx_eq( $clamp( array( 'nm_sfx_y_from' => '' ) ), 'y: up 4 0 100;', 'an empty range start is 0' );
novamotion_sfx_eq(
	$clamp(
		array(
			'nm_sfx_y_from' => 60,
			'nm_sfx_y_to'   => 30,
		)
	),
	'y: up 4 60 61;',
	'from >= to: the end moves just past the start'
);
novamotion_sfx_eq(
	$clamp(
		array(
			'nm_sfx_y_from' => 50,
			'nm_sfx_y_to'   => 50,
		)
	),
	'y: up 4 50 51;',
	'from == to is refused'
);
novamotion_sfx_eq(
	$clamp(
		array(
			'nm_sfx_y_from' => 100,
			'nm_sfx_y_to'   => 100,
		)
	),
	'y: up 4 99 100;',
	'a start at 100 leaves one point of range'
);
novamotion_sfx_eq( novamotion_sfx_apply( $on + array( 'nm_sfx_y' => 'yes', 'nm_sfx_relative' => 'moon' ) ), array( 'data-nm-scroll' => 'y: up 4 0 100;' ), 'unknown relative is viewport' );

// The conflict table: who holds which property.
$props = static function ( array $settings ): array {
	return ScrollEffects::props( $settings );
};

novamotion_sfx_eq(
	$props(
		$on + array(
			'nm_sfx_y'     => 'yes',
			'nm_sfx_x'     => 'yes',
			'nm_sfx_fade'  => 'yes',
			'nm_sfx_blur'  => 'yes',
			'nm_sfx_rot'   => 'yes',
			'nm_sfx_scale' => 'yes',
		)
	),
	array( 'y', 'x', 'opacity', 'filter', 'rotation', 'scale' ),
	'rows drive y/x/rotation/scale (transform), opacity and filter'
);

$resolve = static function ( array $settings ): array {
	return ( new Conflicts() )->resolve( $settings, false );
};

$entrance = array(
	'nm_type'   => 'reveal',
	'nm_effect' => 'fade-up',
	'nm_starts' => 'view',
);

// Scroll Effects against an Entrance (D-44): only the shared property is skipped.
$r = $resolve( $on + $entrance + array( 'nm_sfx_fade' => 'yes' ) );
novamotion_sfx_eq( $r['skip']['entrance'] ?? null, array( 'opacity' ), 'Transparency: the entrance skips its fade only, the rise plays' );
novamotion_sfx_eq( $r['blocked']['opacity'] ?? null, 'scroll_fx', 'Transparency holds opacity' );

$r = $resolve( $on + $entrance + array( 'nm_sfx_y' => 'yes' ) );
novamotion_sfx_eq( $r['skip']['entrance'] ?? null, array( 'y' ), 'Vertical: the entrance skips its rise only, the fade plays' );

$r = $resolve( $on + $entrance + array( 'nm_sfx_x' => 'yes' ) );
novamotion_sfx_eq( isset( $r['skip']['entrance'] ), false, 'Horizontal: no shared property with Fade Up, nothing skipped' );

$r = $resolve( $on + $entrance + array( 'nm_sfx_blur' => 'yes' ) );
novamotion_sfx_eq( isset( $r['skip']['entrance'] ), false, 'Blur against Fade Up: nothing shared' );

$r = $resolve(
	$on + array(
		'nm_type'   => 'reveal',
		'nm_effect' => 'blur-up',
		'nm_sfx_blur' => 'yes',
	)
);
novamotion_sfx_eq( $r['skip']['entrance'] ?? null, array( 'filter' ), 'Blur: the entrance skips its blur only' );

$r = $resolve( array( 'nm_sfx_fade' => 'yes' ) + $entrance );
novamotion_sfx_eq( isset( $r['skip']['entrance'] ), false, 'rows with the master switch off own nothing' );

$r = $resolve(
	$on + $entrance + array(
		'nm_sfx_fade'  => 'yes',
		'nm_sfx_y'     => 'yes',
		'nm_sfx_scale' => 'yes',
	)
);
novamotion_sfx_eq( $r['skip']['entrance'] ?? null, array( 'opacity', 'y' ), 'rows combine: every shared property is skipped' );

// Hover / Click outranks Scroll Effects.
$hover = array(
	'nm_interaction'        => 'hover',
	'nm_interaction_effect' => 'lift',
);

$r = $resolve( $on + $hover + array( 'nm_sfx_y' => 'yes', 'nm_sfx_fade' => 'yes' ) );
novamotion_sfx_eq( $r['skip']['scroll_fx'] ?? null, array( 'y' ), 'Hover lift keeps y; Vertical yields' );
novamotion_sfx_eq(
	novamotion_sfx_apply( $on + $hover + array( 'nm_sfx_y' => 'yes', 'nm_sfx_fade' => 'yes' ) ),
	array( 'data-nm-scroll' => 'fade: in 4 0 100;' ),
	'the yielding row is not written, the others play'
);
novamotion_sfx_eq(
	novamotion_sfx_apply( $on + $hover + array( 'nm_sfx_y' => 'yes' ) ),
	array(),
	'no row left, no attribute'
);

$r = $resolve( $on + $hover + array( 'nm_sfx_x' => 'yes' ) );
novamotion_sfx_eq( isset( $r['skip']['scroll_fx'] ), false, 'Hover lift (y) and Horizontal do not clash' );

// A Hover on a child selector does not touch the element: no clash.
$r = $resolve( $on + $hover + array( 'nm_interaction_selector' => '.child', 'nm_sfx_y' => 'yes' ) );
novamotion_sfx_eq( isset( $r['skip']['scroll_fx'] ), false, 'Hover aimed at children does not clash' );

// Scroll Effects outrank Loop.
$loop = array(
	'nm_loop_on' => 'yes',
	'nm_loop'    => 'float',
);

$r = $resolve( $on + $loop + array( 'nm_sfx_y' => 'yes' ) );
novamotion_sfx_eq( $r['skip']['loop'] ?? null, array( 'y' ), 'Loop float loses y to Vertical' );
novamotion_sfx_eq( isset( $r['skip']['scroll_fx'] ), false, 'Vertical keeps y against a loop' );

$r = $resolve( $on + array( 'nm_loop_on' => 'yes', 'nm_loop' => 'bob', 'nm_sfx_rot' => 'yes' ) );
novamotion_sfx_eq( $r['skip']['loop'] ?? null, array( 'rotation' ), 'Loop bob loses rotation to Rotate, keeps y' );

$r = $resolve( $on + array( 'nm_loop_on' => 'yes', 'nm_loop' => 'blink', 'nm_sfx_fade' => 'yes' ) );
novamotion_sfx_eq( $r['skip']['loop'] ?? null, array( 'opacity' ), 'Loop blink loses opacity to Transparency' );

// Velocity Skew is below Scroll Effects but shares no property: both run.
$r = $resolve( $on + array( 'nm_velocity_skew' => 'yes', 'nm_sfx_y' => 'yes', 'nm_sfx_rot' => 'yes' ) );
novamotion_sfx_eq( isset( $r['off']['velocity_skew'] ), false, 'Velocity Skew still runs beside Scroll Effects' );
novamotion_sfx_eq( isset( $r['skip']['scroll_fx'] ), false, 'Scroll Effects lose nothing to Velocity Skew' );
novamotion_sfx_eq(
	array_keys( novamotion_sfx_apply( $on + array( 'nm_velocity_skew' => 'yes', 'nm_sfx_y' => 'yes' ) ) ),
	array( 'data-nm-scroll', 'data-nm-velocity-skew' ),
	'both attributes are written'
);

// A pin outranks Scroll Effects on the transform; opacity and filter stay.
$pin = array( 'nm_sticky' => 'yes' );

$r = $resolve( $on + $pin + array( 'nm_sfx_y' => 'yes', 'nm_sfx_x' => 'yes', 'nm_sfx_rot' => 'yes', 'nm_sfx_scale' => 'yes', 'nm_sfx_fade' => 'yes', 'nm_sfx_blur' => 'yes' ) );
novamotion_sfx_eq( $r['skip']['scroll_fx'] ?? null, array( 'y', 'x', 'rotation', 'scale' ), 'a pin takes the whole transform from Scroll Effects' );
novamotion_sfx_eq(
	novamotion_sfx_apply( $on + $pin + array( 'nm_sfx_y' => 'yes', 'nm_sfx_x' => 'yes', 'nm_sfx_rot' => 'yes', 'nm_sfx_scale' => 'yes', 'nm_sfx_fade' => 'yes', 'nm_sfx_blur' => 'yes' ) )['data-nm-scroll'] ?? '',
	'fade: in 4 0 100; blur: in 4 0 100;',
	'under a pin only Transparency and Blur are written'
);

// A pin plus an Entrance: the Entrance loses the transform to the pin, and
// opacity to Transparency, so nothing it drives is left but what both leave.
$r = $resolve( $on + $pin + $entrance + array( 'nm_sfx_fade' => 'yes' ) );
novamotion_sfx_eq( $r['skip']['entrance'] ?? null, array( 'y', 'opacity' ), 'pin and Transparency each take their property from the entrance' );

// A property Scroll Effects lost to a higher layer is not theirs: the Entrance keeps it.
$r = $resolve( $on + $hover + $entrance + array( 'nm_sfx_y' => 'yes' ) );
novamotion_sfx_eq( isset( $r['skip']['entrance'] ), false, 'y lost to Hover lift is not held by Scroll Effects, so the entrance plays it' );

// Mouse outranks Scroll Effects.
$r = $resolve( $on + array( 'nm_mouse_magnet' => 'yes', 'nm_sfx_y' => 'yes', 'nm_sfx_x' => 'yes', 'nm_sfx_fade' => 'yes' ) );
novamotion_sfx_eq( $r['skip']['scroll_fx'] ?? null, array( 'y', 'x' ), 'Magnetic keeps x/y; Vertical and Horizontal yield' );
novamotion_sfx_eq(
	novamotion_sfx_apply( $on + array( 'nm_mouse_magnet' => 'yes', 'nm_sfx_y' => 'yes', 'nm_sfx_fade' => 'yes' ) ),
	array( 'data-nm-scroll' => 'fade: in 4 0 100;' ),
	'Transparency still plays under Magnetic'
);

$r = $resolve( $on + array( 'nm_mouse_tilt' => 'yes', 'nm_sfx_scale' => 'yes', 'nm_sfx_rot' => 'yes' ) );
novamotion_sfx_eq( $r['skip']['scroll_fx'] ?? null, array( 'scale' ), '3D Tilt keeps scale; Rotate (in-plane) is free' );

// The editor's table carries the row -> property map.
novamotion_sfx_eq(
	\NovaMotion\Elementor\Vocabulary::export()['scrollFx'] ?? null,
	array(
		'y'     => 'y',
		'x'     => 'x',
		'fade'  => 'opacity',
		'blur'  => 'filter',
		'rot'   => 'rotation',
		'scale' => 'scale',
	),
	'Vocabulary::export() carries scrollFx'
);

// Canvas gate (D-45): in the editor canvas the Scroll Effects attribute follows the
// element's Live Preview switch; Sticky and Velocity Skew do not; the frontend is unchanged.
/**
 * The attributes Module writes on a stand-in element.
 *
 * @param array<string, mixed> $settings Display settings.
 * @return array<string, string>
 */
function novamotion_sfx_render( array $settings ): array {
	$element = new class( $settings ) {
		/** @var array<string, string> */
		public array $written = array();

		/**
		 * @param array<string, mixed> $settings Display settings.
		 */
		public function __construct( private array $settings ) {}

		/** Settings. */
		public function get_settings_for_display(): array {
			return $this->settings;
		}

		/** Name. */
		public function get_name(): string {
			return 'heading';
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

	\NovaMotion\Elementor\Module::apply_attributes( $element );

	return $element->written;
}

// Transparency and Velocity Skew share no property, so both are written.
$page = $on + array(
	'nm_sfx_fade'      => 'yes',
	'nm_velocity_skew' => 'yes',
);

$had_preview = array_key_exists( 'elementor-preview', $_GET );

unset( $_GET['elementor-preview'] );
novamotion_sfx_eq( array_keys( novamotion_sfx_render( $page + array( 'nm_editor_preview' => '' ) ) ), array( 'data-nm-scroll', 'data-nm-velocity-skew' ), 'frontend: Live Preview off changes nothing' );

$_GET['elementor-preview'] = '1';
novamotion_sfx_eq( array_keys( novamotion_sfx_render( $page + array( 'nm_editor_preview' => 'yes' ) ) ), array( 'data-nm-scroll', 'data-nm-velocity-skew' ), 'canvas, Live Preview on: Scroll Effects written' );
novamotion_sfx_eq( array_keys( novamotion_sfx_render( $page + array( 'nm_editor_preview' => '' ) ) ), array( 'data-nm-velocity-skew' ), 'canvas, Live Preview off: no Scroll Effects, Velocity Skew stays' );
novamotion_sfx_eq( array_keys( novamotion_sfx_render( $page ) ), array( 'data-nm-scroll', 'data-nm-velocity-skew' ), 'canvas, Live Preview unset: on by default' );

novamotion_sfx_eq( array_keys( novamotion_sfx_render( array( 'nm_sticky' => 'yes', 'nm_editor_preview' => '' ) ) ), array( 'data-nm-sticky' ), 'canvas, Live Preview off: Sticky stays' );

if ( ! $had_preview ) {
	unset( $_GET['elementor-preview'] );
}

// The JavaScript twin reads the allow-list of rows and directions from PHP.
novamotion_sfx_eq( \NovaMotion\Elementor\Vocabulary::export()['scrollFxRows'] ?? null, ScrollEffects::ROWS, 'Vocabulary::export() carries scrollFxRows' );

echo "Scroll Effects: {$GLOBALS['novamotion_ran']} checks, {$GLOBALS['novamotion_failed']} failed\n";

if ( $GLOBALS['novamotion_failed'] > 0 ) {
	exit( 1 );
}
