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
		case 'effects':
			// Several settings at once: the values are patches (see novamotion_test_set()).
			return array(
				array(
					'nm_scroll_fx'        => 'yes',
					'nm_sfx_y'            => 'yes',
					'nm_sfx_y_dir'        => 'down',
					'nm_sfx_y_speed'      => 6,
					'nm_sfx_y_from'       => 10,
					'nm_sfx_y_to'         => 90,
					'nm_sfx_fade'         => 'yes',
					'nm_sfx_fade_dir'     => 'in-out',
					'nm_sfx_fade_speed'   => 2.5,
					'nm_sfx_scale'        => 'yes',
				),
				array(
					'nm_scroll_fx' => 'yes',
					'nm_sfx_rot'   => 'yes',
				),
			);
		default:
			return array();
	}
}

/**
 * Set a field's test value in some settings: a plain value at the field's key,
 * a patch (several settings: Scroll Effects) merged.
 *
 * @param array<string, mixed> $settings Settings.
 * @param array<string, mixed> $field    The field.
 * @param mixed                $value    A value from novamotion_test_values().
 * @return array<string, mixed>
 */
function novamotion_test_set( array $settings, array $field, $value ): array {
	if ( 'effects' === $field['base'] ) {
		return array_merge( $settings, $value );
	}

	$settings[ $field['key'] ] = $value;

	return $settings;
}

$novamotion_fields = Fields::all();

// ── Round trip, field by field ──────────────────────────────────────────────

$novamotion_defaults = array();
foreach ( $novamotion_fields as $novamotion_field ) {
	if ( 'effects' === $novamotion_field['base'] ) {
		// Scroll Effects are stored in many settings; the table names the first.
		$novamotion_defaults = array_merge( $novamotion_defaults, Mapper::write_effects( array() ) );
		continue;
	}
	$novamotion_defaults[ $novamotion_field['key'] ] = $novamotion_field['default'];
}

$novamotion_paths = array();
foreach ( $novamotion_fields as $novamotion_path => $novamotion_field ) {
	$novamotion_paths[] = $novamotion_path;
	$novamotion_values  = novamotion_test_values( $novamotion_field );
	novamotion_test_ok( array() !== $novamotion_values, "$novamotion_path has values to test" );

	foreach ( $novamotion_values as $novamotion_value ) {
		$novamotion_settings = novamotion_test_set( $novamotion_defaults, $novamotion_field, $novamotion_value );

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
	$novamotion_all = novamotion_test_set( $novamotion_all, $novamotion_field, novamotion_test_values( $novamotion_field )[0] ?? $novamotion_field['default'] );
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

// A json part kept as an array in its setting (`store => 'array'`, N-08 widened).
add_filter(
	'novamotion_spec_schema',
	static function ( array $fields ): array {
		$fields['probe.clips']     = array(
			'key'   => 'nm_test_clips',
			'type'  => 'test-clips',
			'base'  => 'json',
			'store' => 'array',
		);
		$fields['probe.clip_text'] = array(
			'key'   => 'nm_test_clip_text',
			'type'  => 'json',
			'store' => 'yes',
		);
		$fields['probe.not_json']  = array(
			'key'   => 'nm_test_not_json',
			'type'  => 'text',
			'store' => 'array',
		);
		return $fields;
	}
);
Fields::flush();
$novamotion_clips = array( array( 'at' => 0.5, 'to' => 'x' ), array( 'at' => 1 ) );
novamotion_test_eq( Spec::to_settings( array( 'probe' => array( 'clips' => $novamotion_clips ) ), array( 'mode' => 'merge' ) ), array( 'nm_test_clips' => $novamotion_clips ), "store 'array': the setting is the array itself" );
novamotion_test_eq( Spec::from_settings( array( 'nm_test_clips' => $novamotion_clips ) )['probe']['clips'] ?? null, $novamotion_clips, 'and reads back from the array' );
novamotion_test_eq( Spec::from_settings( array( 'nm_test_clips' => '[{"at":1}]' ) )['probe']['clips'] ?? null, array( array( 'at' => 1 ) ), 'and from JSON text an older version stored' );
novamotion_test_eq( Mapper::to_setting( Fields::all()['probe.clips'], null ), array(), 'no value is an empty array' );
novamotion_test_eq( Spec::to_settings( array( 'probe' => array( 'clip_text' => array( 1 ) ) ), array( 'mode' => 'merge' ) ), array( 'nm_test_clip_text' => '[1]' ), 'another store value keeps JSON text' );
novamotion_test_ok( ! isset( Fields::all()['probe.clip_text']['store'] ) && ! isset( Fields::all()['probe.not_json']['store'] ), "store is kept only as 'array', on a json field" );
$novamotion_described_clips = array_column( Spec::describe()['fields'], null, 'path' );
novamotion_test_eq( $novamotion_described_clips['probe.clips']['store'] ?? null, 'array', 'describe() prints it, for the editor' );

// ── Scroll Effects (Q-023c) ─────────────────────────────────────────────────

$novamotion_fx_stored = array(
	'nm_scroll_fx'    => 'yes',
	'nm_sfx_y'        => 'yes',
	'nm_sfx_y_dir'    => 'up',
	'nm_sfx_y_speed'  => '4',
	'nm_sfx_y_from'   => '0',
	'nm_sfx_y_to'     => '100',
	'nm_sfx_fade'     => 'yes',
	'nm_sfx_fade_dir' => 'in-out',
	'nm_sfx_fade_speed' => '2.5',
	'nm_sfx_fade_from'  => '20',
	'nm_sfx_fade_to'    => '80',
	'nm_sfx_blur'     => '',
	'nm_sfx_relative' => 'page',
);
$novamotion_fx_spec   = array(
	'type'  => 'y',
	'dir'   => 'up',
	'speed' => 4,
	'range' => array( 0, 100 ),
);

novamotion_test_eq(
	Spec::from_settings( $novamotion_fx_stored )['scroll'] ?? null,
	array(
		'effects'  => array(
			$novamotion_fx_spec,
			array(
				'type'  => 'fade',
				'dir'   => 'in-out',
				'speed' => 2.5,
				'range' => array( 20, 80 ),
			),
		),
		'relative' => 'page',
	),
	'Scroll Effects read as a list of { type, dir, speed, range } plus relative'
);

$novamotion_back = Spec::to_settings( Spec::from_settings( $novamotion_fx_stored ) );
novamotion_test_eq( $novamotion_back['nm_scroll_fx'], 'yes', 'the master switch is written on' );
novamotion_test_eq( array( $novamotion_back['nm_sfx_y'], $novamotion_back['nm_sfx_x'], $novamotion_back['nm_sfx_fade'], $novamotion_back['nm_sfx_fade_speed'], $novamotion_back['nm_sfx_fade_from'], $novamotion_back['nm_sfx_relative'] ), array( 'yes', '', 'yes', 2.5, 20, 'page' ), 'rows in the list are on, the others off' );
novamotion_test_eq( Spec::from_settings( $novamotion_back ), Spec::from_settings( $novamotion_fx_stored ), 'settings → Spec → settings → Spec: the same Spec' );

// Master off: nothing plays, so nothing is in the Spec.
novamotion_test_eq( Spec::from_settings( array( 'nm_sfx_y' => 'yes' ) ), array( 'spec' => 1 ), 'a row on under a master that is off is not in the Spec' );

// Validation: allow-lists, clamps, duplicates, defaults.
$novamotion_result = Spec::validate(
	array(
		'spec'   => 1,
		'scroll' => array(
			'effects'  => array(
				array(
					'type'  => 'scale',
					'dir'   => 'sideways',
					'speed' => 99,
					'range' => array( 80, 20 ),
				),
				array( 'type' => 'y' ),
				array( 'type' => 'y', 'dir' => 'down' ),
				array( 'type' => 'spin' ),
				'not an item',
			),
			'relative' => 'moon',
		),
	)
);
novamotion_test_eq(
	$novamotion_result['spec']['scroll']['effects'] ?? null,
	array(
		array(
			'type'  => 'y',
			'dir'   => 'up',
			'speed' => 4,
			'range' => array( 0, 100 ),
		),
		array(
			'type'  => 'scale',
			'dir'   => 'up',
			'speed' => 10,
			'range' => array( 80, 81 ),
		),
	),
	'effects: rows in their own order, duplicates and unknown types dropped, directions allow-listed, speed clamped, range from below to'
);
novamotion_test_eq( novamotion_test_codes( $novamotion_result ), array( 'scroll.effects' => 'cleaned', 'scroll.relative' => 'unknown' ), 'effects: reported as cleaned; an unknown Relative to is refused' );

$novamotion_result = Spec::validate( array( 'spec' => 1, 'scroll' => array( 'effects' => array( array( 'type' => 'x', 'speed' => 12, 'range' => array( -5, 140 ) ) ) ) ) );
novamotion_test_eq( $novamotion_result['spec']['scroll']['effects'] ?? null, array( array( 'type' => 'x', 'dir' => 'left', 'speed' => 10, 'range' => array( 0, 100 ) ) ), 'speed and range are clamped' );
novamotion_test_eq( novamotion_test_codes( $novamotion_result ), array( 'scroll.effects' => 'clamped' ), 'clamped is reported as clamped' );
novamotion_test_eq( novamotion_test_codes( Spec::validate( array( 'spec' => 1, 'scroll' => array( 'effects' => 'y' ) ) ) ), array( 'scroll.effects' => 'invalid' ), 'effects that is not a list is refused' );
novamotion_test_eq( novamotion_test_codes( Spec::validate( array( 'spec' => 1, 'scroll' => array( 'effects' => array( $novamotion_fx_spec ), 'relative' => 'viewport' ) ) ) ), array(), 'a clean list is valid as it is' );

// Write: replace, merge, scope, null.
$novamotion_two = array( 'scroll' => array( 'effects' => array( array( 'type' => 'rot', 'dir' => 'ccw', 'speed' => 7, 'range' => array( 10, 60 ) ) ) ) );
$novamotion_out = Spec::to_settings( $novamotion_two, array( 'mode' => 'merge' ) );
novamotion_test_eq( array_keys( $novamotion_out ), array_keys( Mapper::write_effects( array() ) ), 'merge with scroll.effects writes the effects settings only' );
novamotion_test_eq( array( $novamotion_out['nm_scroll_fx'], $novamotion_out['nm_sfx_rot'], $novamotion_out['nm_sfx_rot_dir'], $novamotion_out['nm_sfx_rot_speed'], $novamotion_out['nm_sfx_rot_from'], $novamotion_out['nm_sfx_rot_to'] ), array( 'yes', 'yes', 'ccw', 7, 10, 60 ), 'a row is written on with its values' );
novamotion_test_eq( Spec::to_settings( array( 'scroll' => array( 'effects' => null ) ), array( 'mode' => 'merge' ) )['nm_scroll_fx'] ?? null, '', 'null switches them all off' );
novamotion_test_eq( Spec::to_settings( array( 'entrance' => array( 'duration' => 2 ) ), array( 'mode' => 'merge' ) ), array( 'nm_duration' => 2 ), 'merge without scroll.effects leaves them alone' );
novamotion_test_ok( array_key_exists( 'nm_sfx_y', Spec::to_settings( array( 'spec' => 1 ), array( 'scope' => array( 'scroll' ) ) ) ), 'scope scroll replaces the effects' );
novamotion_test_ok( ! array_key_exists( 'nm_sfx_y', Spec::to_settings( array( 'spec' => 1 ), array( 'scope' => array( 'entrance' ) ) ) ), 'scope entrance leaves them alone' );

// describe(): the rows, their directions and every stored setting.
$novamotion_row = array_values( array_filter( Spec::describe()['fields'], static fn( array $f ): bool => 'scroll.effects' === $f['path'] ) )[0] ?? array();
novamotion_test_eq( $novamotion_row['rows'] ?? null, \NovaMotion\Elementor\ScrollEffects::ROWS, 'describe() lists the rows and their directions' );
novamotion_test_eq( array_slice( $novamotion_row['keys'] ?? array(), 0, 6 ), array( 'nm_scroll_fx', 'nm_sfx_y', 'nm_sfx_y_dir', 'nm_sfx_y_speed', 'nm_sfx_y_from', 'nm_sfx_y_to' ), 'and the settings they are stored in' );
novamotion_test_ok( ! isset( $novamotion_row['when'] ), 'effects has no when' );
novamotion_test_ok( ! isset( Fields::all()['scroll.relative']['when'] ), 'Relative to has no condition a Spec path could say' );

// The save guard repairs only what is invalid.
$novamotion_guard = Spec::clean_settings(
	array(
		'nm_scroll_fx'       => 'yes',
		'nm_sfx_y'           => 'yes',
		'nm_sfx_y_dir'       => '<b>',
		'nm_sfx_y_speed'     => '4',
		'nm_sfx_y_from'      => '70',
		'nm_sfx_y_to'        => '30',
		'nm_sfx_x_speed'     => '99',
		'nm_sfx_fade_speed'  => 'fast',
		'nm_sfx_fade_dir'    => 'out',
	)
);
novamotion_test_eq(
	array( $novamotion_guard['nm_sfx_y_dir'], $novamotion_guard['nm_sfx_y_speed'], $novamotion_guard['nm_sfx_y_from'], $novamotion_guard['nm_sfx_y_to'], $novamotion_guard['nm_sfx_x_speed'], isset( $novamotion_guard['nm_sfx_fade_speed'] ), $novamotion_guard['nm_sfx_fade_dir'] ),
	array( 'up', '4', '70', 71, 10, false, 'out' ),
	'the save guard fixes a direction, a range and a speed that are invalid, and leaves a valid value as stored'
);

// ── SVG Draw (Q-071a) ───────────────────────────────────────────────────────

$novamotion_draw_stored = array(
	'nm_draw'          => 'yes',
	'nm_draw_start'    => 'load',
	'nm_draw_dir'      => 'in-out',
	'nm_draw_duration' => '2.5',
	'nm_draw_stagger'  => '0.1',
	'nm_draw_fill'     => 'fade',
	'nm_draw_once'     => '',
	'nm_draw_target'   => '.logo path',
);
novamotion_test_eq(
	Spec::from_settings( $novamotion_draw_stored )['draw'] ?? null,
	array(
		'on'       => true,
		'start'    => 'load',
		'dir'      => 'in-out',
		'duration' => 2.5,
		'stagger'  => 0.1,
		'fill'     => 'fade',
		'once'     => false,
		'target'   => '.logo path',
	),
	'SVG Draw reads as a draw object (keys at their default are left out)'
);
$novamotion_back = Spec::to_settings( Spec::from_settings( $novamotion_draw_stored ) );
novamotion_test_eq( Spec::from_settings( $novamotion_back ), Spec::from_settings( $novamotion_draw_stored ), 'draw: settings → Spec → settings → Spec: the same Spec' );

$novamotion_result = Spec::validate( array( 'spec' => 1, 'draw' => array( 'on' => true, 'duration' => 50, 'delay' => 99, 'stagger' => -1, 'target' => 'a;b' ) ) );
novamotion_test_eq( $novamotion_result['spec']['draw'] ?? null, array( 'on' => true, 'duration' => 10, 'delay' => 10, 'stagger' => 0, 'target' => 'ab' ), 'draw: numbers clamped, selector cleaned' );
novamotion_test_eq( novamotion_test_codes( $novamotion_result ), array( 'draw.duration' => 'clamped', 'draw.delay' => 'clamped', 'draw.stagger' => 'clamped', 'draw.target' => 'cleaned' ), 'draw: clamped and cleaned are reported' );
novamotion_test_eq( novamotion_test_codes( Spec::validate( array( 'spec' => 1, 'draw' => array( 'dir' => 'sideways', 'start' => 'scrub', 'on' => 'yes' ) ) ) ), array( 'draw.dir' => 'unknown', 'draw.start' => 'unknown', 'draw.on' => 'invalid' ), 'draw: unknown choices and a non-boolean switch are refused' );
novamotion_test_eq( novamotion_test_codes( Spec::validate( array( 'spec' => 1, 'draw' => 'on' ) ) ), array( 'draw' => 'unclaimed' ), 'draw that is not an object is refused' );
novamotion_test_eq( Spec::to_settings( array( 'draw' => array( 'dir' => 'out' ) ), array( 'mode' => 'merge' ) ), array( 'nm_draw_dir' => 'out' ), 'draw: merge writes only the keys given' );

$novamotion_guard = Spec::clean_settings( array( 'nm_draw' => 'yes', 'nm_draw_duration' => '40', 'nm_draw_dir' => 'in', 'nm_draw_target' => str_repeat( 'a', 300 ), 'nm_draw_scrub' => '1' ) );
novamotion_test_eq( array( $novamotion_guard['nm_draw_duration'], $novamotion_guard['nm_draw_dir'], strlen( $novamotion_guard['nm_draw_target'] ), $novamotion_guard['nm_draw_scrub'] ), array( 10, 'in', 120, '1' ), 'draw: the save guard clamps and caps, keeps a valid value and an unknown key as stored' );

// SVG Draw inside a Timeline (Q-077, D-54): a child with an Appear and a Draw,
// and one with only a Draw, are both the Timeline's children; the Draw keeps
// its own Delay (counted from the In's start, or the Timeline's, by the engine).
$novamotion_draw_page = array(
	'id'       => 'dt',
	'settings' => array( 'nm_type' => 'timeline' ),
	'elements' => array(
		array(
			'id'       => 'dt2',
			'settings' => array(
				'nm_type'          => 'reveal',
				'nm_effect'        => 'fade',
				'nm_position'      => '0.5',
				'nm_draw'          => 'yes',
				'nm_draw_duration' => 1.5,
				'nm_draw_delay'    => 0.25,
			),
			'elements' => array(),
		),
		array(
			'id'       => 'dt3',
			'settings' => array(
				'nm_draw'       => 'yes',
				'nm_draw_delay' => 1,
				'nm_draw_ease'  => 'linear',
			),
			'elements' => array(),
		),
	),
);
novamotion_test_eq(
	Spec::from_element( $novamotion_draw_page )['children'] ?? null,
	array(
		array(
			'element'  => 'dt2',
			'entrance' => array(
				'type'   => 'reveal',
				'effect' => 'fade',
				'at'     => 0.5,
			),
			'draw'     => array(
				'on'    => true,
				'delay' => 0.25,
			),
		),
		array(
			'element' => 'dt3',
			'draw'    => array(
				'on'    => true,
				'delay' => 1,
				'ease'  => 'linear',
			),
		),
	),
	'from_element: a Timeline lists its Draw children, a Draw-only child included, each with its Draw Delay'
);
$novamotion_back = Spec::to_settings( Spec::from_element( $novamotion_draw_page )['children'][1] );
novamotion_test_eq( array( $novamotion_back['nm_draw'] ?? null, $novamotion_back['nm_draw_delay'] ?? null, $novamotion_back['nm_draw_ease'] ?? null ), array( 'yes', 1, 'linear' ), 'a Draw-only child writes back its Draw and its Delay' );

// ── list: a multiple SELECT's array of strings (N-08) ──────────────────────

// Registration: a list names its allowed strings, or it is not registered.
$novamotion_list_bad = array(
	'no options'      => array(),
	'empty options'   => array( 'options' => array() ),
	'text options'    => array( 'options' => 'desktop' ),
	'a number inside' => array( 'options' => array( 'desktop', 7 ) ),
	'an empty string' => array( 'options' => array( 'desktop', '' ) ),
);

add_filter(
	'novamotion_spec_schema',
	static function ( array $fields ) use ( $novamotion_list_bad ): array {
		foreach ( $novamotion_list_bad as $name => $own ) {
			$fields[ 'bad.' . str_replace( ' ', '_', $name ) ] = array(
				'key'  => 'nm_bad_' . str_replace( ' ', '_', $name ),
				'type' => 'list',
			) + $own;
		}
		$fields['bad.own_type'] = array(
			'key'  => 'nm_bad_own_type',
			'type' => 'devices-type',
			'base' => 'list',
		);
		$fields['devices']      = array(
			'key'     => 'nm_devices',
			'type'    => 'list',
			'options' => array( 'desktop', 'tablet', 'mobile', 'tablet' ),
			'pro'     => true,
		);
		return $fields;
	}
);
Fields::flush();

$novamotion_fields = Fields::all();
novamotion_test_eq( array_values( array_filter( array_keys( $novamotion_fields ), static fn( string $path ): bool => str_starts_with( $path, 'bad.' ) ) ), array(), 'a list without a non-empty list of strings as options is not registered (also as a type of its own)' );
novamotion_test_eq( $novamotion_fields['devices']['options'] ?? null, array( 'desktop', 'tablet', 'mobile' ), 'a list keeps its options, each once' );
novamotion_test_eq( $novamotion_fields['devices']['default'] ?? null, array(), "a list with no control defaults to the empty list" );

$novamotion_devices = static fn( $value ): array => Spec::validate( array( 'spec' => 1, 'devices' => $value ) );

$novamotion_result = $novamotion_devices( array( 'mobile', 'nope', 'desktop', 'mobile', 7, array( 'x' ) ) );
novamotion_test_eq( $novamotion_result['spec']['devices'] ?? null, array( 'desktop', 'mobile' ), 'clean: only the allowed strings, each once, in the options order' );
novamotion_test_eq( novamotion_test_codes( $novamotion_result ), array( 'devices' => 'cleaned' ), 'clean: reported as cleaned' );
novamotion_test_eq( $novamotion_devices( array( 'tablet', 'desktop' ) )['spec']['devices'] ?? null, array( 'desktop', 'tablet' ), 'clean: the same picks in another order are put in the options order' );

$novamotion_result = $novamotion_devices( array( 'desktop', 'tablet', 'mobile' ) );
novamotion_test_eq( array( $novamotion_result['spec']['devices'] ?? null, $novamotion_result['issues'] ), array( array( 'desktop', 'tablet', 'mobile' ), array() ), 'clean: a clean list is untouched' );

$novamotion_result = $novamotion_devices( array() );
novamotion_test_eq( array( $novamotion_result['spec']['devices'] ?? 'missing', $novamotion_result['issues'] ), array( array(), array() ), 'clean: an empty list is a value' );

foreach ( array( 'a string' => 'desktop', 'a number' => 3, 'an object' => array( 'a' => 'desktop' ), 'true' => true ) as $novamotion_what => $novamotion_garbage ) {
	$novamotion_result = $novamotion_devices( $novamotion_garbage );
	novamotion_test_eq( array( isset( $novamotion_result['spec']['devices'] ), novamotion_test_codes( $novamotion_result ) ), array( false, array( 'devices' => 'invalid' ) ), "clean: $novamotion_what is refused" );
}

novamotion_test_ok( array_key_exists( 'devices', Spec::validate( array( 'spec' => 1, 'devices' => null ) )['spec'] ) && null === Spec::validate( array( 'spec' => 1, 'devices' => null ) )['spec']['devices'], 'null is kept as null (back to the default), as for every field' );

// Settings ⇄ Spec: the setting is the array, and so is the Spec value.
novamotion_test_eq( Spec::from_settings( array( 'nm_devices' => array( 'mobile', 'desktop' ) ) )['devices'] ?? null, array( 'desktop', 'mobile' ), 'from_settings: the stored array, cleaned into the options order' );
novamotion_test_ok( ! isset( Spec::from_settings( array( 'nm_devices' => array() ) )['devices'] ), 'from_settings: none picked is the default, so not in the Spec' );
novamotion_test_ok( ! isset( Spec::from_settings( array( 'nm_devices' => '' ) )['devices'] ), 'from_settings: an empty text (a control never set) is the default too' );
novamotion_test_ok( ! isset( Spec::from_settings( array( 'nm_devices' => 'desktop' ) )['devices'] ), 'from_settings: text that is not an array cannot be read, so nothing is invented' );
novamotion_test_eq( Spec::to_settings( array( 'devices' => array( 'tablet' ) ) )['nm_devices'] ?? null, array( 'tablet' ), 'to_settings: the setting is the array' );
novamotion_test_eq( Spec::to_settings( array() )['nm_devices'] ?? null, array(), 'to_settings: a Spec that leaves it out resets it to the empty list' );
novamotion_test_eq( Spec::to_settings( array( 'devices' => null ), array( 'mode' => 'merge' ) )['nm_devices'] ?? 'missing', array(), 'to_settings: null in merge mode is back to the default' );
novamotion_test_ok( ! array_key_exists( 'nm_devices', Spec::to_settings( array( 'entrance' => array( 'type' => 'reveal' ) ), array( 'mode' => 'merge' ) ) ), 'to_settings: merge leaves it alone when the Spec does not name it' );
novamotion_test_eq( Spec::to_settings( array( 'devices' => array() ), array( 'mode' => 'merge' ) )['nm_devices'] ?? 'missing', array(), 'to_settings: an empty list is written as the empty list' );

$novamotion_stored = array( 'nm_devices' => array( 'tablet', 'mobile' ) );
novamotion_test_eq( Spec::to_settings( Spec::from_settings( $novamotion_stored ) )['nm_devices'] ?? null, array( 'tablet', 'mobile' ), 'round trip: settings → Spec → settings keeps the array' );

// The save guard: what is invalid goes, a valid value stays as it was.
novamotion_test_eq( Spec::clean_settings( array( 'nm_devices' => array( 'mobile', 'x', 'desktop' ) ) ), array( 'nm_devices' => array( 'desktop', 'mobile' ) ), 'save: a list is cleaned to the allowed strings in order' );
novamotion_test_eq( Spec::clean_settings( array( 'nm_devices' => array( 'desktop', 'mobile' ) ) ), array( 'nm_devices' => array( 'desktop', 'mobile' ) ), 'save: a valid list is untouched' );
novamotion_test_eq( Spec::clean_settings( array( 'nm_devices' => array() ) ), array( 'nm_devices' => array() ), 'save: an empty list is untouched' );
novamotion_test_eq( Spec::clean_settings( array( 'nm_devices' => '' ) ), array( 'nm_devices' => '' ), 'save: an empty text is untouched' );
novamotion_test_eq( Spec::clean_settings( array( 'nm_devices' => 'desktop' ) ), array(), 'save: text that is not a list is removed (the default applies)' );

// describe() presents the options as it does an enum's.
$novamotion_row = null;
foreach ( Spec::describe()['fields'] as $novamotion_candidate ) {
	if ( 'devices' === $novamotion_candidate['path'] ) {
		$novamotion_row = $novamotion_candidate;
	}
}
novamotion_test_eq(
	$novamotion_row['options'] ?? null,
	array(
		array(
			'value' => 'desktop',
			'label' => 'desktop',
		),
		array(
			'value' => 'tablet',
			'label' => 'tablet',
		),
		array(
			'value' => 'mobile',
			'label' => 'mobile',
		),
	),
	'describe(): a list prints its options as { value, label }, like an enum'
);
novamotion_test_eq( array( $novamotion_row['base'] ?? null, $novamotion_row['default'] ?? 'missing', $novamotion_row['pro'] ?? null ), array( 'list', array(), true ), 'describe(): base list, empty default, Pro' );
novamotion_test_ok( in_array( 'devices', Spec::describe()['pro'], true ), 'describe(): the Pro list names it' );

$novamotion_failed = $GLOBALS['novamotion_failed'];
$novamotion_ran    = $GLOBALS['novamotion_ran'];
echo $novamotion_failed ? "\n$novamotion_failed of $novamotion_ran failed\n" : "\nall $novamotion_ran passed\n";
if ( $novamotion_failed ) {
	exit( 1 );
}
