<?php
/**
 * Motion Spec tests (NovaMotion\Spec): run by tests/php/run.sh inside the dev
 * site's WordPress. Never shipped (/tests is in .distignore).
 *
 *   - every free setting survives settings → Spec → settings unchanged, each
 *     alone and all together, and a Timeline read from page data;
 *   - validate() refuses or cleans what it must (out-of-range numbers,
 *     unknown effects, unsafe selectors, script-ish strings, unclaimed parts,
 *     another version);
 *   - the save guard cleans only what is invalid, keeps unknown plain words.
 *
 * @package NovaMotion
 */



use NovaMotion\Spec;
use NovaMotion\Spec\Fields;
use NovaMotion\Spec\Mapper;

defined( 'ABSPATH' ) || exit;

$GLOBALS['novamotion_failed'] = 0;
$GLOBALS['novamotion_ran']    = 0;

/**
 * Check one thing.
 *
 * @param bool   $ok   Whether it holds.
 * @param string $what What it is.
 */
function novamotion_test_ok( bool $ok, string $what ): void {
	++$GLOBALS['novamotion_ran'];
	if ( ! $ok ) {
		++$GLOBALS['novamotion_failed'];
		echo "  FAIL  $what\n";
	}
}

/**
 * Check two values are the same (as JSON).
 *
 * @param mixed  $actual   Got.
 * @param mixed  $expected Wanted.
 * @param string $what     What it is.
 */
function novamotion_test_eq( $actual, $expected, string $what ): void {
	$a = wp_json_encode( $actual );
	$e = wp_json_encode( $expected );
	novamotion_test_ok( $a === $e, "$what: expected $e, got $a" );
}

/**
 * The codes validate() reported, by path.
 *
 * @param array<string, mixed> $result validate()'s result.
 * @return array<string, string>
 */
function novamotion_test_codes( array $result ): array {
	$out = array();
	foreach ( $result['issues'] as $issue ) {
		$out[ $issue['path'] ] = $issue['code'];
	}
	return $out;
}

/**
 * A valid value for a field that is not its default (as the control stores it).
 *
 * @param array<string, mixed> $field The field.
 * @return array<int, mixed> Values to try.
 */
function novamotion_test_values( array $field ): array {
	$default = $field['default'];
	switch ( $field['base'] ) {
		case 'enum':
			$out = array();
			foreach ( array_keys( (array) ( $field['options'] ?? array() ) ) as $value ) {
				if ( (string) $value !== (string) $default ) {
					$out[] = (string) $value;
				}
			}
			return $out;
		case 'number':
		case 'int':
			$min = isset( $field['min'] ) ? (float) $field['min'] : 0.0;
			$max = isset( $field['max'] ) ? (float) $field['max'] : $min + 10;
			$mid = 'int' === $field['base'] ? (int) floor( ( $min + $max ) / 2 ) : round( ( $min + $max ) / 2, 2 );
			$mid = Spec\Clean::num( (float) $mid );
			$out = array( $mid, Spec\Clean::num( $min ), Spec\Clean::num( $max ) );
			return array_values( array_filter( $out, static fn( $v ): bool => (string) $v !== (string) $default ) );
		case 'slider':
			return array(
				array(
					'unit'  => 'px',
					'size'  => 7,
					'sizes' => array(),
				),
			);
		case 'bool':
			return array( 'yes' === $default ? '' : (string) ( $field['on'] ?? 'yes' ) );
		case 'selector':
			return array( '.card > img', '#hero .title:hover', '[data-x=1] span' );
		case 'color':
			return array( '#ff0000', 'rgba(0, 0, 0, 0.5)', 'var(--e-global-color-accent)' );
		case 'position':
			return array( '1.25', '0', '2', '<', '+=0.2', '1.2345', ' 0.5' );
		case 'markers':
			return array( '[{"t":0.5,"name":"Start"},{"t":1.2,"name":"Click é / \"go\""}]' );
		case 'off':
			return array( 'loop:yes', 'sticky:yes,appear:reveal' );
		default:
			return array();
	}
}

$novamotion_fields = Fields::all();

// ── Round trip, field by field ──────────────────────────────────────────────

$novamotion_defaults = array();
foreach ( $novamotion_fields as $novamotion_field ) {
	$novamotion_defaults[ $novamotion_field['key'] ] = $novamotion_field['default'];
}

$novamotion_paths = array();
foreach ( $novamotion_fields as $novamotion_path => $novamotion_field ) {
	$novamotion_paths[] = $novamotion_path;
	$novamotion_values  = novamotion_test_values( $novamotion_field );
	novamotion_test_ok( array() !== $novamotion_values, "$novamotion_path has values to test" );

	foreach ( $novamotion_values as $novamotion_value ) {
		$novamotion_settings                              = $novamotion_defaults;
		$novamotion_settings[ $novamotion_field['key'] ] = $novamotion_value;

		$novamotion_spec = Spec::from_settings( $novamotion_settings );
		novamotion_test_ok( count( $novamotion_spec ) > 1, "$novamotion_path = " . wp_json_encode( $novamotion_value ) . ' shows in the Spec' );

		$novamotion_valid = Spec::validate( $novamotion_spec );
		novamotion_test_eq( $novamotion_valid['issues'], array(), "$novamotion_path = " . wp_json_encode( $novamotion_value ) . ': the Spec read from settings is valid' );

		$novamotion_back = Spec::to_settings( $novamotion_spec );
		unset( $novamotion_back['__globals__'] );
		novamotion_test_eq( $novamotion_back, $novamotion_settings, "$novamotion_path = " . wp_json_encode( $novamotion_value ) . ': settings → Spec → settings' );
	}
}

// Every free setting at once, plus a global colour.
$novamotion_all = $novamotion_defaults;
foreach ( $novamotion_fields as $novamotion_field ) {
	$novamotion_all[ $novamotion_field['key'] ] = novamotion_test_values( $novamotion_field )[0] ?? $novamotion_field['default'];
}
$novamotion_all['nm_loop_shine'] = '';
$novamotion_all['__globals__']   = array( 'nm_loop_shine' => 'globals/colors?id=accent' );
$novamotion_spec                 = Spec::from_settings( $novamotion_all, 'abc123' );
novamotion_test_eq( $novamotion_spec['loop']['shine'] ?? null, array( 'global' => 'globals/colors?id=accent' ), 'a global colour reads as { global }' );
novamotion_test_eq( Spec::validate( $novamotion_spec )['issues'], array(), 'every setting at once: valid' );
novamotion_test_eq( Spec::to_settings( $novamotion_spec ), $novamotion_all, 'every setting at once: settings → Spec → settings, the global colour included' );

// Nothing set: an empty Spec, and back to every default.
novamotion_test_eq( Spec::from_settings( $novamotion_defaults ), array( 'spec' => 1 ), 'defaults read as an empty Spec' );
$novamotion_back = Spec::to_settings( array( 'spec' => 1 ) );
unset( $novamotion_back['__globals__'] );
novamotion_test_eq( $novamotion_back, $novamotion_defaults, 'the empty Spec writes every default' );

// Sequence Position: `at` is what the engine plays; text that is not its plain form rides along.
$novamotion_cases = array(
	'1.25'   => array( 1.25, null ),
	'<'      => array( 0, '<' ),
	'+=0.2'  => array( 0, '+=0.2' ),
	'1.2345' => array( 1.2345, '1.2345' ),
	' 0.5'   => array( 0.5, ' 0.5' ),
	'abc'    => array( 0, 'abc' ),
);
foreach ( $novamotion_cases as $novamotion_text => $novamotion_want ) {
	$novamotion_spec = Spec::from_settings( array( 'nm_position' => (string) $novamotion_text ) );
	novamotion_test_eq( $novamotion_spec['entrance']['at'] ?? 'none', $novamotion_want[0], "position '$novamotion_text': at" );
	novamotion_test_eq( $novamotion_spec['entrance']['position'] ?? null, $novamotion_want[1], "position '$novamotion_text': its text" );
}
novamotion_test_eq( Spec::to_settings( array( 'entrance' => array( 'at' => 1.5 ) ) )['nm_position'], '1.5', 'at 1.5 writes "1.5"' );
novamotion_test_eq( Spec::to_settings( array( 'entrance' => array( 'at' => 0.33333 ) ) )['nm_position'], '0.333', 'at is written to the millisecond' );
novamotion_test_eq(
	Spec::to_settings(
		array(
			'entrance' => array(
				'at'       => 2,
				'position' => '<',
			),
		)
	)['nm_position'],
	'2',
	'a changed at wins over stale text'
);
novamotion_test_eq( Spec::to_settings( array( 'entrance' => array( 'at' => null ) ), array( 'mode' => 'merge' ) ), array( 'nm_position' => '' ), 'at null: not placed (merge writes only that)' );
novamotion_test_eq( Spec::to_settings( array( 'entrance' => array( 'duration' => 2 ) ), array( 'mode' => 'merge' ) ), array( 'nm_duration' => 2 ), 'merge writes only what is named' );
novamotion_test_eq(
	array_keys( Spec::to_settings( array( 'loop' => array( 'on' => true ) ), array( 'scope' => array( 'loop' ) ) ) ),
	array( 'nm_loop_on', 'nm_loop', 'nm_loop_shine', 'nm_loop_duration', 'nm_loop_amount', 'nm_loop_reverse', 'nm_loop_gap', 'nm_loop_count', 'nm_loop_offset', 'nm_loop_random', 'nm_loop_organic', 'nm_loop_origin_x', 'nm_loop_origin_y', 'nm_loop_play', 'nm_loop_wave', 'nm_loop_wave_delay', '__globals__' ),
	'scope: only that part'
);

// A Timeline read from page data: children in page order, a nested Timeline brings its own.
$novamotion_page = array(
	'id'       => 'host1',
	'elType'   => 'container',
	'settings' => array(
		'nm_type'             => 'timeline',
		'nm_timeline_trigger' => 'visible',
	),
	'elements' => array(
		array(
			'id'       => 'c1',
			'settings' => array(
				'nm_type'     => 'reveal',
				'nm_effect'   => 'fade',
				'nm_position' => '0',
			),
			'elements' => array(),
		),
		array(
			'id'       => 'wrap',
			'settings' => array( '_title' => 'no motion' ),
			'elements' => array(
				array(
					'id'       => 'c2',
					'settings' => array(
						'nm_type'     => 'split',
						'nm_position' => '0.4',
					),
					'elements' => array(),
				),
			),
		),
		array(
			'id'       => 'inner',
			'settings' => array( 'nm_type' => 'timeline' ),
			'elements' => array(
				array(
					'id'       => 'c3',
					'settings' => array( 'nm_type' => 'reveal' ),
					'elements' => array(),
				),
			),
		),
	),
);
novamotion_test_eq(
	Spec::from_element( $novamotion_page ),
	array(
		'spec'     => 1,
		'element'  => 'host1',
		'entrance' => array( 'type' => 'timeline' ),
		'timeline' => array( 'trigger' => 'visible' ),
		'children' => array(
			array(
				'element'  => 'c1',
				'entrance' => array(
					'type'   => 'reveal',
					'effect' => 'fade',
					'at'     => 0,
				),
			),
			array(
				'element'  => 'c2',
				'entrance' => array(
					'type' => 'split',
					'at'   => 0.4,
				),
			),
			array(
				'element'  => 'inner',
				'entrance' => array( 'type' => 'timeline' ),
				'children' => array(
					array(
						'element'  => 'c3',
						'entrance' => array( 'type' => 'reveal' ),
					),
				),
			),
		),
	),
	'from_element: a Timeline and its children'
);

// ── Validation ──────────────────────────────────────────────────────────────

$novamotion_result = Spec::validate(
	array(
		'spec'        => 1,
		'element'     => 'abc"><script>',
		'entrance'    => array(
			'type'     => '<img src=x onerror=alert(1)>',
			'effect'   => 'fade-upp',
			'duration' => 99,
			'delay'    => -3,
			'ease'     => 'smooth',
			'selector' => '<script>alert(1)</script>.card "x"; } body { color: red',
			'at'       => 'soon',
			'tracks'   => array( 'x' => array() ),
		),
		'loop'        => array(
			'on'       => 'yes',
			'motion'   => 'spin',
			'shine'    => 'red; background: url(javascript:alert(1))',
			'strength' => 50,
			'count'    => 2.7,
		),
		'interaction' => array(
			'type'     => 'hover',
			'selector' => 'img',
		),
		'timeline'    => array(
			'markers' => array(
				array(
					't'    => 700,
					'name' => '<b>Bold</b> marker that is far longer than forty characters in all',
				),
				array( 'name' => 'no time' ),
			),
		),
		'off'         => array(
			'loop'        => 'yes',
			'Bad Kind!'   => 'yes',
			'sticky'      => '<script>',
		),
		'cursor'      => array( 'text' => 'Pro part nobody claims' ),
		'children'    => array(
			array( 'entrance' => array( 'type' => 'reveal' ) ),
			array(
				'element'  => 'ok1',
				'entrance' => array(
					'type'     => 'reveal',
					'at'       => 1.5,
					'position' => '<',
				),
			),
		),
	)
);
$novamotion_codes  = novamotion_test_codes( $novamotion_result );
novamotion_test_ok( $novamotion_result['ok'], 'a Spec with bad parts is still a Spec' );
novamotion_test_eq(
	$novamotion_codes,
	array(
		'element'                    => 'invalid',
		'entrance.type'              => 'unknown',
		'entrance.effect'            => 'unknown',
		'entrance.duration'          => 'clamped',
		'entrance.delay'             => 'clamped',
		'entrance.selector'          => 'cleaned',
		'entrance.tracks'            => 'unclaimed',
		'loop.on'                    => 'invalid',
		'loop.shine'                 => 'invalid',
		'loop.strength'              => 'clamped',
		'loop.count'                 => 'clamped',
		'timeline.markers'           => 'cleaned',
		'off'                        => 'cleaned',
		'cursor'                     => 'unclaimed',
		'entrance.at'                => 'invalid',
		'children.0'                 => 'invalid',
		'children.1.entrance.position' => 'position',
	),
	'every bad part reported'
);
novamotion_test_eq(
	$novamotion_result['spec'],
	array(
		'spec'        => 1,
		'entrance'    => array(
			'duration' => 5,
			'delay'    => 0,
			'ease'     => 'smooth',
			'selector' => '.card x body color: red',
		),
		'loop'        => array(
			'motion'   => 'spin',
			'strength' => 10,
			'count'    => 2,
		),
		'interaction' => array(
			'type'     => 'hover',
			'selector' => 'img',
		),
		'timeline'    => array(
			'markers' => array(
				array(
					't'    => 600,
					'name' => 'Bold marker that is far longer than fort',
				),
			),
		),
		'off'         => array( 'loop' => 'yes' ),
		'children'    => array(
			array(
				'element'  => 'ok1',
				'entrance' => array(
					'type' => 'reveal',
					'at'   => 1.5,
				),
			),
		),
	),
	'what is kept, cleaned'
);

novamotion_test_ok( ! Spec::validate( array( 'spec' => 2 ) )['ok'], 'another version is refused' );
novamotion_test_ok( ! Spec::validate( array( 'entrance' => array() ) )['ok'], 'no version is refused' );
novamotion_test_ok( ! Spec::validate( 'a string' )['ok'], 'not an object is refused' );
novamotion_test_ok( ! Spec::validate( array( 1, 2 ) )['ok'], 'a list is refused' );
novamotion_test_eq( Spec::validate( array( 'spec' => 1, 'loop' => array( 'shine' => array( 'global' => 'globals/colors?id=x"y' ) ) ) )['spec'], array( 'spec' => 1 ), 'a bad global colour is refused' );
novamotion_test_eq( Spec::validate( array( 'spec' => 1, 'entrance' => array( 'duration' => '0.5' ) ) )['spec']['entrance']['duration'], 0.5, 'numeric text reads as its number' );
novamotion_test_eq( Spec::validate( array( 'spec' => 1, 'entrance' => array( 'duration' => 'NaN' ) ) )['issues'][0]['code'] ?? '', 'invalid', 'NaN is not a number' );
novamotion_test_eq( Spec::validate( array( 'spec' => 1, 'entrance' => array( 'duration' => null ) ) )['spec'], array( 'spec' => 1, 'entrance' => array( 'duration' => null ) ), 'null is kept: back to the default' );

// Depth and count limits.
$novamotion_deep = array( 'element' => 'd4' );
foreach ( array( 'd3', 'd2', 'd1' ) as $novamotion_id ) {
	$novamotion_deep = array(
		'element'  => $novamotion_id,
		'children' => array( $novamotion_deep ),
	);
}
$novamotion_codes = novamotion_test_codes( Spec::validate( array( 'spec' => 1, 'children' => array( $novamotion_deep ) ) ) );
novamotion_test_eq( $novamotion_codes, array( 'children.0.children.0.children.0.children' => 'depth' ), 'nested too deeply' );
$novamotion_many = array();
for ( $novamotion_i = 0; $novamotion_i < 205; $novamotion_i++ ) {
	$novamotion_many[] = array( 'element' => 'e' . $novamotion_i );
}
$novamotion_result = Spec::validate( array( 'spec' => 1, 'children' => $novamotion_many ) );
novamotion_test_eq( count( $novamotion_result['spec']['children'] ), 200, 'at most 200 children' );

// ── Save guard ──────────────────────────────────────────────────────────────

$novamotion_stored = array(
	'title'                  => 'Not ours <b>kept</b>',
	'nm_type'                => 'reveal',
	'nm_effect'              => 'pro-only-effect',
	'nm_ease'                => '<img src=x onerror=alert(1)>',
	'nm_duration'            => 99,
	'nm_delay'               => '0.5',
	'nm_selector'            => '<script>alert(1)</script>.a',
	'nm_position'            => '<',
	'nm_loop_amount'         => array(
		'unit'  => 'px',
		'size'  => 50,
		'sizes' => array(),
	),
	'nm_loop_shine'          => 'url(javascript:alert(1))',
	'nm_timeline_markers'    => 'not json',
	'nm_mouse_tilt_glare'    => '',
	'nm_unknown_pro_setting' => '<anything>',
	'__globals__'            => array(
		'nm_loop_shine' => 'javascript:alert(1)',
		'typography'    => 'globals/typography?id=x',
	),
);
$novamotion_saved  = Spec::clean_settings( $novamotion_stored );
novamotion_test_eq(
	$novamotion_saved,
	array(
		'title'                  => 'Not ours <b>kept</b>',
		'nm_type'                => 'reveal',
		'nm_effect'              => 'pro-only-effect',
		'nm_duration'            => 5,
		'nm_delay'               => '0.5',
		'nm_selector'            => '.a',
		'nm_position'            => '<',
		'nm_loop_amount'         => array(
			'unit'  => 'px',
			'size'  => 10,
			'sizes' => array(),
		),
		'nm_mouse_tilt_glare'    => '',
		'nm_unknown_pro_setting' => '<anything>',
		'__globals__'            => array(
			'nm_loop_shine' => '',
			'typography'    => 'globals/typography?id=x',
		),
	),
	'save: invalid values cleaned or removed, valid ones and others\' kept as they were'
);

$novamotion_valid_settings = $novamotion_all;
novamotion_test_eq( Spec::clean_settings( $novamotion_valid_settings ), $novamotion_valid_settings, 'save: valid settings untouched' );

// ── describe() ──────────────────────────────────────────────────────────────

$novamotion_described = Spec::describe();
novamotion_test_eq( array_column( $novamotion_described['fields'], 'path' ), $novamotion_paths, 'describe() lists every field' );
novamotion_test_eq( array_keys( $novamotion_described['effects'] ), array_keys( NovaMotion\Elementor\Vocabulary::PRESETS ), 'describe() lists every free effect' );
novamotion_test_eq( array_keys( $novamotion_described['easings'] ), array_keys( NovaMotion\Support\Easing::MOTION ), 'describe() lists every easing' );
novamotion_test_eq( $novamotion_described['pro'], array(), 'with no extension, nothing needs Pro' );

// An extension's part, through the filter.
add_filter(
	'novamotion_spec_schema',
	static function ( array $fields ): array {
		$fields['entrance.keys'] = array(
			'key'   => 'nm_test_keys',
			'type'  => 'test-keys',
			'base'  => 'json',
			'pro'   => true,
			'clean' => static fn( $v ) => is_array( $v ) ? array_slice( $v, 0, 2 ) : null,
		);
		$fields['entrance.type'] = array(
			'key'  => 'nm_hijack',
			'type' => 'text',
		);
		$fields['children.x']    = array(
			'key'  => 'nm_bad',
			'type' => 'text',
		);
		return $fields;
	}
);
Fields::flush();
$novamotion_result = Spec::validate( array( 'spec' => 1, 'entrance' => array( 'keys' => array( 1, 2, 3 ) ) ) );
novamotion_test_eq( $novamotion_result['spec']['entrance']['keys'] ?? null, array( 1, 2 ), "an extension's part is claimed and cleaned by its own cleaner" );
novamotion_test_eq( Fields::all()['entrance.type']['key'], 'nm_type', "an extension cannot change NovaMotion's fields" );
novamotion_test_ok( ! isset( Fields::all()['children.x'] ), 'reserved paths are refused' );
novamotion_test_eq( Spec::from_settings( array( 'nm_test_keys' => '[1,2]' ) )['entrance']['keys'] ?? null, array( 1, 2 ), "an extension's part reads from its setting" );
novamotion_test_eq( Spec::to_settings( array( 'entrance' => array( 'keys' => array( 3 ) ) ), array( 'mode' => 'merge' ) ), array( 'nm_test_keys' => '[3]' ), "and writes to it" );
novamotion_test_ok( in_array( 'entrance.keys', Spec::describe()['pro'], true ), 'describe() marks it as Pro' );

$novamotion_failed = $GLOBALS['novamotion_failed'];
$novamotion_ran    = $GLOBALS['novamotion_ran'];
echo $novamotion_failed ? "\n$novamotion_failed of $novamotion_ran failed\n" : "\nall $novamotion_ran passed\n";
if ( $novamotion_failed ) {
	exit( 1 );
}
