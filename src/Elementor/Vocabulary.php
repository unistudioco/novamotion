<?php
/**
 * NovaMotion's vocabulary: the effect library, the interaction effects, the
 * loops, and how a choice becomes motion values.
 *
 * @package NovaMotion
 */

declare( strict_types = 1 );

namespace NovaMotion\Elementor;

use NovaMotion\Support\Easing;

defined( 'ABSPATH' ) || exit;

/**
 * Every named motion, as values — the one table PHP renders from and the
 * editor reads.
 *
 * An effect is a set of Customize values, not code: Fade Up is "opacity 0,
 * 40px down", and picking it then nudging a Customize field is how a buyer
 * gets an effect of their own. PHP resolves the values into plain motion vars
 * here, so the engine stays a dumb executor; the editor bridge and the panel
 * script get the same table through export() instead of restating it.
 *
 * The named tables (effects, interactions, loops, easings) are read through
 * table(), which passes them through the `novamotion_vocabulary` filter, so an
 * extension adds a pack of its own without touching this file.
 *
 * Field names are the Customize controls' suffixes (`nm_c_{field}`):
 *
 *   opacity            0..1, the starting (Entrance) or ending (Interaction) value
 *   x, y               px
 *   scale              factor
 *   rotate             degrees, in the screen's plane
 *   rotate_x, rotate_y degrees, in 3D (adds perspective)
 *   skew_x, skew_y     degrees
 *   blur               px
 *   clip               top | bottom | left | right | circle | diagonal
 *   origin_x, origin_y left | center | right, top | center | bottom
 */
final class Vocabulary {

	/**
	 * The neutral value of each field — what "not set" means.
	 *
	 * @var array<string, int|float|string>
	 */
	public const NEUTRAL = array(
		'opacity'  => 1,
		'x'        => 0,
		'y'        => 0,
		'scale'    => 1,
		'rotate'   => 0,
		'rotate_x' => 0,
		'rotate_y' => 0,
		'skew_x'   => 0,
		'skew_y'   => 0,
		'blur'     => 0,
		'clip'     => '',
		'origin_x' => '',
		'origin_y' => '',
	);

	/**
	 * The effect library: key => [group, values].
	 *
	 * The keys and their values are stored in pages, so each keeps its key AND
	 * its exact values — Zoom In stays 0.95, Fade Up stays 40px — and a page
	 * looks the same from one version to the next.
	 *
	 * @var array<string, array{0: string, 1: array<string, int|float|string>}>
	 */
	public const PRESETS = array(
		'fade'         => array( 'fade', array( 'opacity' => 0 ) ),
		'fade-up'      => array(
			'fade',
			array(
				'opacity' => 0,
				'y'       => 40,
			),
		),
		'fade-down'    => array(
			'fade',
			array(
				'opacity' => 0,
				'y'       => -40,
			),
		),
		'fade-left'    => array(
			'fade',
			array(
				'opacity' => 0,
				'x'       => 40,
			),
		),
		'fade-right'   => array(
			'fade',
			array(
				'opacity' => 0,
				'x'       => -40,
			),
		),
		'zoom'         => array(
			'zoom',
			array(
				'opacity' => 0,
				'scale'   => 0.95,
			),
		),
		'zoom-out'     => array(
			'zoom',
			array(
				'opacity' => 0,
				'scale'   => 1.1,
			),
		),
		'zoom-up'      => array(
			'zoom',
			array(
				'opacity' => 0,
				'scale'   => 0.9,
				'y'       => 40,
			),
		),
		'pop'          => array(
			'zoom',
			array(
				'opacity' => 0,
				'scale'   => 0.6,
			),
		),
		'blur-in'      => array(
			'blur',
			array(
				'opacity' => 0,
				'blur'    => 12,
			),
		),
		'blur-up'      => array(
			'blur',
			array(
				'opacity' => 0,
				'blur'    => 12,
				'y'       => 30,
			),
		),
		'fade-up-blur' => array(
			'blur',
			array(
				'opacity' => 0,
				'y'       => 40,
				'blur'    => 10,
			),
		),
		'flip-up'      => array(
			'3d',
			array(
				'opacity'  => 0,
				'rotate_x' => -70,
				'origin_y' => 'top',
			),
		),
		'flip-left'    => array(
			'3d',
			array(
				'opacity'  => 0,
				'rotate_y' => 70,
				'origin_x' => 'left',
			),
		),
		'swing'        => array(
			'3d',
			array(
				'opacity'  => 0,
				'rotate'   => -8,
				'origin_x' => 'left',
				'origin_y' => 'top',
			),
		),
		'rotate-in'    => array(
			'rotate',
			array(
				'opacity' => 0,
				'rotate'  => -12,
				'scale'   => 0.95,
			),
		),
		'skew-up'      => array(
			'rotate',
			array(
				'opacity' => 0,
				'y'       => 40,
				'skew_y'  => 6,
			),
		),
		'rise'         => array(
			'rotate',
			array(
				'opacity' => 0,
				'y'       => 60,
				'rotate'  => 4,
				'scale'   => 0.96,
			),
		),
		'clip'         => array( 'clip', array( 'clip' => 'top' ) ),
		'clip-bottom'  => array( 'clip', array( 'clip' => 'bottom' ) ),
		'clip-left'    => array( 'clip', array( 'clip' => 'left' ) ),
		'clip-right'   => array( 'clip', array( 'clip' => 'right' ) ),
		'circle'       => array( 'clip', array( 'clip' => 'circle' ) ),
		'diagonal'     => array( 'clip', array( 'clip' => 'diagonal' ) ),
	);

	/**
	 * Easings a preset brings with it when the buyer leaves Easing on Default.
	 * Pop is a spring, not a glide.
	 *
	 * @var array<string, string>
	 */
	public const PRESET_EASE = array(
		'pop' => 'back.out(1.7)',
	);

	/**
	 * Where each animated property comes to rest.
	 *
	 * @var array<string, int|string>
	 */
	public const REST = array(
		'opacity'   => 1,
		'x'         => 0,
		'y'         => 0,
		'scale'     => 1,
		'rotation'  => 0,
		'rotationX' => 0,
		'rotationY' => 0,
		'skewX'     => 0,
		'skewY'     => 0,
		'filter'    => 'blur(0px)',
	);

	/**
	 * Where each Clip From edge starts, and what it opens to.
	 *
	 * Each edge names the side the content grows FROM, so the 100% sits on the
	 * opposite edge: "from top" clips everything below a sliver at the top.
	 *
	 * @var array<string, array{0: string, 1: string}>
	 */
	public const CLIP = array(
		'top'      => array( 'inset(0 0 100% 0)', 'inset(0 0 0% 0)' ),
		'bottom'   => array( 'inset(100% 0 0 0)', 'inset(0% 0 0 0)' ),
		'left'     => array( 'inset(0 100% 0 0)', 'inset(0 0% 0 0)' ),
		'right'    => array( 'inset(0 0 0 100%)', 'inset(0 0 0 0%)' ),
		'circle'   => array( 'circle(0% at 50% 50%)', 'circle(75% at 50% 50%)' ),
		'diagonal' => array( 'polygon(0% 0%, 0% 0%, 0% 0%, 0% 0%)', 'polygon(0% 0%, 200% 0%, 0% 200%, 0% 0%)' ),
	);

	/**
	 * Hover/Click effects: the values the element moves TO.
	 *
	 * @var array<string, array<string, int|float|string>>
	 */
	public const INTERACTIONS = array(
		'grow'   => array( 'scale' => 1.05 ),
		'shrink' => array( 'scale' => 0.95 ),
		'lift'   => array( 'y' => -8 ),
		'sink'   => array( 'y' => 8 ),
		'tilt'   => array( 'rotate' => 3 ),
		'pop'    => array(
			'scale' => 1.05,
			'y'     => -8,
		),
		// Moves nothing: with Hidden Until Triggered, it only fades in.
		'fade'   => array(),
	);

	/**
	 * Loops, and the motion properties each one keeps moving. The motion itself
	 * is drawn in assets/src/js/engine/loop-presets.js — keep the two in step.
	 * Shimmer moves a band drawn over the element, never the element.
	 *
	 * @var array<string, array<int, string>>
	 */
	public const LOOPS = array(
		'float'     => array( 'y' ),
		'drift'     => array( 'x' ),
		'orbit'     => array( 'x', 'y' ),
		'figure8'   => array( 'x', 'y' ),
		'bob'       => array( 'y', 'rotation' ),
		'pulse'     => array( 'scale' ),
		'breathe'   => array( 'scale', 'opacity' ),
		'heartbeat' => array( 'scale' ),
		'jelly'     => array( 'scale' ),
		'spin'      => array( 'rotation' ),
		'wiggle'    => array( 'rotation' ),
		'swing'     => array( 'rotation' ),
		'rock'      => array( 'rotation' ),
		'tilt'      => array( 'rotationX', 'rotationY' ),
		'shake'     => array( 'x' ),
		'bounce'    => array( 'y', 'scale' ),
		'tada'      => array( 'scale', 'rotation' ),
		'blink'     => array( 'opacity' ),
		'shimmer'   => array( 'shimmer' ),
	);

	/**
	 * Loops whose motion has no direction to reverse — they grow and shrink
	 * in place, or fade.
	 *
	 * @var array<int, string>
	 */
	public const LOOPS_UNDIRECTED = array( 'pulse', 'breathe', 'heartbeat', 'jelly', 'blink' );

	/**
	 * Mouse effects, and the motion properties each one drives.
	 *
	 * @var array<string, array<int, string>>
	 */
	public const MOUSE = array(
		'magnet' => array( 'x', 'y' ),
		'track'  => array( 'x', 'y' ),
		'tilt'   => array( 'rotationX', 'rotationY', 'scale' ),
	);

	/**
	 * Every property that moves the element rather than restyling it — what a
	 * pin takes over.
	 *
	 * @var array<int, string>
	 */
	public const TRANSFORM = array( 'x', 'y', 'scale', 'rotation', 'rotationX', 'rotationY', 'skew' );

	/**
	 * The filtered table, built once per request.
	 *
	 * @var array<string, array<mixed>>|null
	 */
	private static ?array $table = null;

	/**
	 * The named motions every lookup reads: the tables above, after
	 * extensions have had their say.
	 *
	 * Built on first use — during control registration or the first render —
	 * so an extension adds its filter on `novamotion_loaded` or earlier.
	 *
	 * @return array<string, array<mixed>>
	 */
	public static function table(): array {
		if ( null !== self::$table ) {
			return self::$table;
		}

		$defaults = array(
			'presets'      => self::PRESETS,
			'labels'       => array(),
			'groups'       => array(),
			'presetEase'   => self::PRESET_EASE,
			'interactions' => self::INTERACTIONS,
			'loops'        => self::LOOPS,
			'loopsFixed'   => self::LOOPS_UNDIRECTED,
			'ease'         => Easing::MOTION,
		);

		/**
		 * The named motions NovaMotion knows — effects, interactions, loops and
		 * easings. An extension adds a pack of its own here; the engine needs a
		 * runtime for any new loop or easing it names (window.novaMotion).
		 *
		 * Stored control values are the keys, so never remove or rename one a
		 * page may hold.
		 *
		 * @param array<string, array<mixed>> $table {
		 *     @type array $presets      Effect key => array( group, field values ) (see PRESETS).
		 *     @type array $labels       Effect key => label, for effects an extension adds.
		 *     @type array $groups       Group key => label, for groups an extension adds.
		 *     @type array $presetEase   Effect key => the ease it brings with it.
		 *     @type array $interactions Hover/Click effect key => the field values it moves to.
		 *     @type array $loops        Loop key => the motion properties it moves.
		 *     @type array $loopsFixed   Loop keys with no direction to reverse.
		 *     @type array $ease         Easing control value => engine ease name.
		 * }
		 */
		self::$table = self::checked( apply_filters( 'novamotion_vocabulary', $defaults ), $defaults );

		return self::$table;
	}

	/**
	 * The filtered table, each part kept only when it is an array — an
	 * extension's mistake falls back to NovaMotion's own part.
	 *
	 * @param mixed                       $filtered What the filter returned.
	 * @param array<string, array<mixed>> $defaults The table before the filter.
	 * @return array<string, array<mixed>>
	 */
	private static function checked( mixed $filtered, array $defaults ): array {
		$filtered = is_array( $filtered ) ? $filtered : array();
		$table    = array();

		foreach ( $defaults as $key => $value ) {
			$table[ $key ] = isset( $filtered[ $key ] ) && is_array( $filtered[ $key ] ) ? $filtered[ $key ] : $value;
		}

		return $table;
	}

	/**
	 * The effect library as a SELECT control's options, grouped.
	 *
	 * @return array<string, array{label: string, options: array<string, string>}>
	 */
	public static function grouped_options(): array {
		$groups = array();

		foreach ( self::table()['presets'] as $key => $preset ) {
			$group = is_array( $preset ) ? (string) ( $preset[0] ?? '' ) : '';

			$groups[ $group ]['label']                    = self::group_label( $group );
			$groups[ $group ]['options'][ (string) $key ] = self::preset_label( (string) $key );
		}

		return $groups;
	}

	/**
	 * The library flattened, plus Custom — for validation and the editor.
	 *
	 * Custom starts from neutral and takes everything from the Customize
	 * fields.
	 *
	 * @return array<string, string>
	 */
	public static function options(): array {
		$options = array();

		foreach ( array_keys( self::table()['presets'] ) as $key ) {
			$options[ (string) $key ] = self::preset_label( (string) $key );
		}

		$options['custom'] = esc_html__( 'Custom', 'novamotion' );

		return $options;
	}

	/**
	 * A preset's label. Literals, so the strings stay translatable; an effect
	 * an extension added brings its own label in the table.
	 *
	 * @param string $key Preset key.
	 */
	public static function preset_label( string $key ): string {
		return match ( $key ) {
			'fade'         => esc_html__( 'Fade', 'novamotion' ),
			'fade-up'      => esc_html__( 'Fade Up', 'novamotion' ),
			'fade-down'    => esc_html__( 'Fade Down', 'novamotion' ),
			'fade-left'    => esc_html__( 'Fade Left', 'novamotion' ),
			'fade-right'   => esc_html__( 'Fade Right', 'novamotion' ),
			'zoom'         => esc_html__( 'Zoom In', 'novamotion' ),
			'zoom-out'     => esc_html__( 'Zoom Out', 'novamotion' ),
			'zoom-up'      => esc_html__( 'Zoom In Up', 'novamotion' ),
			'pop'          => esc_html__( 'Pop', 'novamotion' ),
			'blur-in'      => esc_html__( 'Blur In', 'novamotion' ),
			'blur-up'      => esc_html__( 'Blur Up', 'novamotion' ),
			'fade-up-blur' => esc_html__( 'Fade Up + Blur', 'novamotion' ),
			'flip-up'      => esc_html__( 'Flip Up', 'novamotion' ),
			'flip-left'    => esc_html__( 'Flip Left', 'novamotion' ),
			'swing'        => esc_html__( 'Swing In', 'novamotion' ),
			'rotate-in'    => esc_html__( 'Rotate In', 'novamotion' ),
			'skew-up'      => esc_html__( 'Skew Up', 'novamotion' ),
			'rise'         => esc_html__( 'Rise', 'novamotion' ),
			'clip'         => esc_html__( 'Clip from Top', 'novamotion' ),
			'clip-bottom'  => esc_html__( 'Clip from Bottom', 'novamotion' ),
			'clip-left'    => esc_html__( 'Clip from Left', 'novamotion' ),
			'clip-right'   => esc_html__( 'Clip from Right', 'novamotion' ),
			'circle'       => esc_html__( 'Circle Reveal', 'novamotion' ),
			'diagonal'     => esc_html__( 'Diagonal Wipe', 'novamotion' ),
			default        => esc_html( (string) ( self::table()['labels'][ $key ] ?? $key ) ),
		};
	}

	/**
	 * A library group's label.
	 *
	 * @param string $group Group key.
	 */
	public static function group_label( string $group ): string {
		return match ( $group ) {
			'fade'   => esc_html__( 'Fade', 'novamotion' ),
			'zoom'   => esc_html__( 'Zoom', 'novamotion' ),
			'blur'   => esc_html__( 'Blur', 'novamotion' ),
			'3d'     => esc_html__( '3D', 'novamotion' ),
			'rotate' => esc_html__( 'Rotate & Skew', 'novamotion' ),
			'clip'   => esc_html__( 'Clip & Mask', 'novamotion' ),
			default  => esc_html( (string) ( self::table()['groups'][ $group ] ?? $group ) ),
		};
	}

	/**
	 * The field values an effect starts from — a preset's, or neutral for
	 * Custom and anything unknown.
	 *
	 * @param string $effect Preset key or 'custom'.
	 * @return array<string, int|float|string>
	 */
	public static function base( string $effect ): array {
		$preset = self::table()['presets'][ $effect ] ?? null;
		$values = is_array( $preset ) && isset( $preset[1] ) && is_array( $preset[1] ) ? $preset[1] : array();

		return array_merge( self::NEUTRAL, array_intersect_key( $values, self::NEUTRAL ) );
	}

	/**
	 * The ease a preset brings with it, or ''.
	 *
	 * @param string $effect Preset key.
	 */
	public static function preset_ease( string $effect ): string {
		$ease = self::table()['presetEase'][ $effect ] ?? '';

		return is_string( $ease ) ? $ease : '';
	}

	/**
	 * A Hover/Click effect's end values, or none for an unknown effect.
	 *
	 * @param string $effect Interaction effect key.
	 * @return array<string, int|float|string>
	 */
	public static function interaction( string $effect ): array {
		$values = self::table()['interactions'][ $effect ] ?? array();

		return is_array( $values ) ? array_intersect_key( $values, self::NEUTRAL ) : array();
	}

	/**
	 * The properties a loop moves, or null for a loop nobody knows.
	 *
	 * @param string $loop Loop key.
	 * @return array<int, string>|null
	 */
	public static function loop( string $loop ): ?array {
		$props = self::table()['loops'][ $loop ] ?? null;

		return is_array( $props ) ? array_values( array_map( 'strval', $props ) ) : null;
	}

	/**
	 * Whether a loop has no direction to reverse.
	 *
	 * @param string $loop Loop key.
	 */
	public static function loop_undirected( string $loop ): bool {
		return in_array( $loop, self::table()['loopsFixed'], true );
	}

	/**
	 * A preset's values with the buyer's Customize fields laid over them.
	 *
	 * An empty Customize field means "keep the preset's", so a buyer who only
	 * changes Offset Y keeps everything else Rise does. Values are validated
	 * here, once, so nothing malformed reaches the attribute.
	 *
	 * @param array<string, int|float|string> $base     Starting values (base()).
	 * @param array<string, mixed>            $settings Element display settings.
	 * @param string                          $prefix   Customize control prefix, e.g. 'nm_c_'.
	 * @return array<string, int|float|string>
	 */
	public static function overlay( array $base, array $settings, string $prefix ): array {
		foreach ( self::NEUTRAL as $field => $neutral ) {
			$raw = $settings[ $prefix . $field ] ?? '';

			if ( is_array( $raw ) ) {
				$raw = $raw['size'] ?? '';
			}

			if ( '' === $raw ) {
				continue;
			}

			if ( is_string( $neutral ) ) {
				$value = (string) $raw;

				if ( self::valid_choice( $field, $value ) ) {
					$base[ $field ] = $value;
				}

				continue;
			}

			if ( is_numeric( $raw ) ) {
				$base[ $field ] = self::clamp( $field, (float) $raw );
			}
		}

		return $base;
	}

	/**
	 * Whether a text field's value is one it accepts. 'none' clears a preset's
	 * clip, so Customize can turn Clip from Top into a plain fade.
	 *
	 * @param string $field Field name.
	 * @param string $value Candidate value.
	 */
	private static function valid_choice( string $field, string $value ): bool {
		return match ( $field ) {
			'clip'     => 'none' === $value || isset( self::CLIP[ $value ] ),
			'origin_x' => in_array( $value, array( 'left', 'center', 'right' ), true ),
			'origin_y' => in_array( $value, array( 'top', 'center', 'bottom' ), true ),
			default    => false,
		};
	}

	/**
	 * Keep a number inside the range its field can sensibly hold.
	 *
	 * @param string $field Field name.
	 * @param float  $value Raw number.
	 */
	private static function clamp( string $field, float $value ): float {
		[ $min, $max ] = match ( $field ) {
			'opacity'                        => array( 0.0, 1.0 ),
			'scale'                          => array( 0.0, 5.0 ),
			'blur'                           => array( 0.0, 100.0 ),
			'rotate', 'rotate_x', 'rotate_y' => array( -720.0, 720.0 ),
			'skew_x', 'skew_y'               => array( -80.0, 80.0 ),
			default                          => array( -5000.0, 5000.0 ),
		};

		return round( max( $min, min( $max, $value ) ), 4 );
	}

	/**
	 * Field values as motion vars — only what differs from neutral.
	 *
	 * Returns two sets: `vars` (the state itself) and `to` (the end a clip
	 * opens to — a clip-path cannot tween to the browser's `none`, so its end
	 * has to be spelled out).
	 *
	 * @param array<string, int|float|string> $values Field values.
	 * @return array{vars: array<string, int|float|string>, to: array<string, int|float|string>}
	 */
	public static function motion_vars( array $values ): array {
		return self::engine_state( $values );
	}

	/**
	 * The Customize fields a buyer filled in, as motion vars — whatever their
	 * value.
	 *
	 * The motion_vars() call leaves out a value equal to the neutral one, right for a
	 * preset but wrong for an end state the buyer typed: an element resting at
	 * opacity 0 or scaled down (Elementor's Transform) that should go TO
	 * opacity 1 or scale 1 on hover. Dropped, the hover did nothing and the
	 * element stayed hidden.
	 *
	 * @param array<string, mixed> $settings Element settings.
	 * @param string               $prefix   Customize field prefix, e.g. 'nm_ic_'.
	 * @return array<string, float|string>
	 */
	public static function explicit( array $settings, string $prefix ): array {
		$map  = array(
			'opacity'  => 'opacity',
			'x'        => 'x',
			'y'        => 'y',
			'scale'    => 'scale',
			'rotate'   => 'rotation',
			'rotate_x' => 'rotationX',
			'rotate_y' => 'rotationY',
			'skew_x'   => 'skewX',
			'skew_y'   => 'skewY',
		);
		$vars = array();

		foreach ( $map as $field => $prop ) {
			$raw = $settings[ $prefix . $field ] ?? '';
			$raw = is_array( $raw ) ? ( $raw['size'] ?? '' ) : $raw;

			if ( '' !== $raw && is_numeric( $raw ) ) {
				$vars[ $prop ] = self::clamp( $field, (float) $raw );
			}
		}

		$blur = $settings[ $prefix . 'blur' ] ?? '';
		$blur = is_array( $blur ) ? ( $blur['size'] ?? '' ) : $blur;

		if ( '' !== $blur && is_numeric( $blur ) ) {
			$vars['filter'] = 'blur(' . max( 0.0, (float) $blur ) . 'px)';
		}

		return $vars;
	}

	/**
	 * Values → motion vars; the body of motion_vars().
	 *
	 * @param array<string, int|float|string> $values Motion values.
	 * @return array{vars: array<string, int|float|string>, to: array<string, int|float|string>}
	 */
	private static function engine_state( array $values ): array {
		$vars = array();
		$to   = array();

		$map = array(
			'x'        => 'x',
			'y'        => 'y',
			'scale'    => 'scale',
			'rotate'   => 'rotation',
			'rotate_x' => 'rotationX',
			'rotate_y' => 'rotationY',
			'skew_x'   => 'skewX',
			'skew_y'   => 'skewY',
		);

		if ( 1.0 !== (float) $values['opacity'] ) {
			$vars['opacity'] = (float) $values['opacity'];
		}

		foreach ( $map as $field => $prop ) {
			if ( (float) self::NEUTRAL[ $field ] !== (float) $values[ $field ] ) {
				$vars[ $prop ] = (float) $values[ $field ];
			}
		}

		if ( (float) $values['blur'] > 0 ) {
			$vars['filter'] = 'blur(' . (float) $values['blur'] . 'px)';
		}

		$clip = (string) $values['clip'];

		if ( isset( self::CLIP[ $clip ] ) ) {
			$vars['clipPath'] = self::CLIP[ $clip ][0];
			$to['clipPath']   = self::CLIP[ $clip ][1];

			// A clip makes the entrance a fromTo, and a fromTo only ends what
			// its `to` names: everything else it starts from has to be named
			// too, or it stays there — a clip with an offset never came up,
			// a clip with a fade never appeared.
			foreach ( self::REST as $prop => $rest ) {
				if ( isset( $vars[ $prop ] ) ) {
					$to[ $prop ] = $rest;
				}
			}
		}

		$origin = self::origin( (string) $values['origin_x'], (string) $values['origin_y'] );

		if ( '' !== $origin ) {
			$vars['transformOrigin'] = $origin;
		}

		if ( isset( $vars['rotationX'] ) || isset( $vars['rotationY'] ) ) {
			$vars['transformPerspective'] = 1000;
		}

		return array(
			'vars' => $vars,
			'to'   => $to,
		);
	}

	/**
	 * The CSS transform-origin for an anchor pair, or '' for the default centre.
	 *
	 * @param string $x left | center | right | ''.
	 * @param string $y top | center | bottom | ''.
	 */
	public static function origin( string $x, string $y ): string {
		if ( ( '' === $x || 'center' === $x ) && ( '' === $y || 'center' === $y ) ) {
			return '';
		}

		$h = array(
			'left'   => '0%',
			'center' => '50%',
			'right'  => '100%',
		);
		$v = array(
			'top'    => '0%',
			'center' => '50%',
			'bottom' => '100%',
		);

		return ( $h[ $x ] ?? '50%' ) . ' ' . ( $v[ $y ] ?? '50%' );
	}

	/**
	 * Which properties a set of field values drives, in the conflict rule's
	 * terms (rotationX/Y apart from rotation, both skews as one `skew`).
	 *
	 * @param array<string, int|float|string> $values Field values.
	 * @return array<int, string>
	 */
	public static function props( array $values ): array {
		$props = array();

		foreach ( array_keys( self::motion_vars( $values )['vars'] ) as $prop ) {
			$props[] = match ( $prop ) {
				'skewX', 'skewY' => 'skew',
				default          => (string) $prop,
			};
		}

		return array_values( array_diff( array_unique( $props ), array( 'transformOrigin', 'transformPerspective' ) ) );
	}

	/**
	 * A motion vars array as the engine's DSL object literal.
	 *
	 * @param array<string, int|float|string> $vars motion vars.
	 */
	public static function literal( array $vars ): string {
		$pairs = array();

		foreach ( $vars as $key => $value ) {
			$pairs[] = $key . ': ' . ( is_string( $value ) ? "'" . str_replace( array( "'", '"', ';' ), '', $value ) . "'" : self::number( (float) $value ) );
		}

		return '{' . implode( ', ', $pairs ) . '}';
	}

	/**
	 * A motion vars array as a JSON object, numbers written through number().
	 *
	 * The server's serialize_precision decides how wp_json_encode() writes a
	 * float, and at 17 a 0.85 scale reaches the page as 0.84999999999999998.
	 *
	 * @param array<string, int|float|string> $vars motion vars.
	 */
	public static function json( array $vars ): string {
		$pairs = array();

		foreach ( $vars as $key => $value ) {
			$pairs[] = wp_json_encode( (string) $key ) . ':' . ( is_string( $value ) ? wp_json_encode( $value ) : self::number( (float) $value ) );
		}

		return '{' . implode( ',', $pairs ) . '}';
	}

	/**
	 * A number without float noise or a trailing ".0".
	 *
	 * @param float $value Number.
	 */
	public static function number( float $value ): string {
		$text = rtrim( rtrim( number_format( round( $value, 4 ), 4, '.', '' ), '0' ), '.' );

		return '-0' === $text ? '0' : $text;
	}

	/**
	 * The engine's ease name for an Easing control value, or '' for the
	 * engine's default. A value nobody knows (an easing from an extension
	 * that is switched off) falls back to the default rather than breaking
	 * the animation.
	 *
	 * @param string $key Easing control value.
	 */
	public static function ease( string $key ): string {
		$ease = self::table()['ease'][ $key ] ?? '';

		return is_string( $ease ) ? $ease : '';
	}

	/**
	 * The vocabulary for the editor — the bridge that rebuilds attributes in
	 * the canvas, and the panel script that explains conflicts.
	 *
	 * @return array<string, mixed>
	 */
	public static function export(): array {
		$table   = self::table();
		$presets = array();

		foreach ( array_keys( $table['presets'] ) as $key ) {
			$presets[ (string) $key ] = self::base( (string) $key );
		}

		return array(
			'neutral'      => self::NEUTRAL,
			'presets'      => $presets,
			'presetEase'   => $table['presetEase'],
			'labels'       => self::options(),
			'clip'         => self::CLIP,
			'rest'         => self::REST,
			'interactions' => $table['interactions'],
			'loops'        => $table['loops'],
			'loopsFixed'   => $table['loopsFixed'],
			'mouse'        => self::MOUSE,
			'transform'    => self::TRANSFORM,
			'ease'         => $table['ease'],
		);
	}
}
