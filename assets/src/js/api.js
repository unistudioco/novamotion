/**
 * `window.novaMotion` — NovaMotion's public JavaScript API.
 *
 * What other code (NovaMotion Pro, other plugins, a theme) uses instead of reaching
 * into NovaMotion's modules. It is the contract: names here are kept across
 * versions, and a change is announced in the changelog.
 *
 *   novaMotion.version                 the plugin version
 *   novaMotion.config                  site settings from PHP (novamotion_frontend_config)
 *   novaMotion.kit                     the motion kit (to, set, timeline, stagger,
 *                                      scene, splitText, ease…) — the only door to
 *                                      Anime.js for anything outside NovaMotion
 *   novaMotion.engine.register( name, { init, destroy, order, scoped, copies } )
 *   novaMotion.engine.types()          registered type names, in run order
 *   novaMotion.engine.init()           start every motion on the page
 *   novaMotion.engine.initScoped( el ) / destroyScoped( el )   one subtree; on
 *                                      the page initScoped starts again every type
 *                                      destroyScoped stopped (Sticky too; the
 *                                      editor canvas never runs a pin)
 *   novaMotion.engine.initCopy( copy, original )               a carousel's copy
 *   novaMotion.engine.playerOf( el )   the player of the Timeline el is or sits
 *                                      in: seek( t ), play(), pause(), currentTime,
 *                                      duration, paused; null when none
 *                                      (engine/timelines.js timelinePlayerOf)
 *   novaMotion.engine.helpers          frozen: the engine's own building blocks, so an
 *                                      extension's runtime reuses them instead of
 *                                      copying them (see `helpers` below)
 *   novaMotion.timelines.mapOf( el )   a started Timeline's { duration, rows: [ { el, start, end } ], labels }, or null
 *   novaMotion.timelines.extend( extension )   add to every Timeline
 *                                      (child kinds, row extras, triggers…:
 *                                      engine/timelines.js)
 *   novaMotion.on( event, fn )         'ready' (the first pass is done; it runs
 *                                      on DOMContentLoaded, so every module script
 *                                      that depends on this one has registered),
 *                                      'refresh' (a subtree was re-initialised)
 *   novaMotion.lenis                   the smooth-scroll instance, when on
 *
 * Built-in type orders, for extensions placing their own between them:
 * timelines 10, sticky 20, entrances 40, interactions 50, loops 80, mouse 90,
 * velocity 95. The order the source engine used, which Pro keeps: timelines,
 * scroll scenes (15), sticky, entrances, interactions, scroll keyframes (60),
 * keyframes (70), loops, then the effects loaded on demand (mouse, velocity).
 *
 * Two windows, two objects. This one is the page's (the site, Preview and
 * the editor's canvas). The Elementor editor's own window has its own
 * `window.novaMotion`, from the `novamotion-editor` bundle (editor.js):
 *
 *   novaMotion.config                  the editor config (novamotion_editor_config)
 *   novaMotion.panel                   the Motion panel's extension points —
 *                                      registerEffectKind, addEntry, registerConflict,
 *                                      registerPreset, registerField, registerRoute,
 *                                      registerEase, registerView, registerSection,
 *                                      registerIcon, sharedRows, on, open, close,
 *                                      refresh, ui (editor/registry.js documents each)
 *   novaMotion.editor                  selected, get, write, writeMany, controlsOf,
 *                                      visible, timelineOf, replay
 *   novaMotion.clipboard               has, copy, paste, reset, targets, typeHasMotion
 *   novaMotion.spec                    the Motion Spec: read, write, validate, describe,
 *                                      context, toSettings, fromSettings, register,
 *                                      registerType (spec/README.md)
 *   novaMotion.canvas.preview( id, spec )   play a Spec in the canvas without saving
 *
 * From the editor, the canvas's object is
 * document.getElementById( 'elementor-preview-iframe' ).contentWindow.novaMotion.
 */
import * as kit from './kit/index.js';
import { registerType, typeNames, initMotionEngine, initMotionEngineScoped, destroyMotionEngineScoped, initMotionEngineCopy } from './engine/index.js';
import { extendTimelines, timelineMapOf, timelinePlayerOf } from './engine/timelines.js';
import { queryScoped, queryAll, queryOne, closestOne, eachSafely, resolveTarget, splitTarget, outsideCopies, killTransition } from './engine/dom.js';
import { entranceParams, clearPose, handBackNone, splitVars, RENAME } from './engine/props.js';
import { parseMotionAttr, parseModuleAttr } from './engine/dsl.js';
import { createPlayer } from './engine/player.js';
import { ENTRANCE_SELECTOR } from './engine/entrances.js';
import { parseDraw, selectShapes, FILL_FADE } from './engine/draw-build.js';

/**
 * The engine's building blocks, for an extension's own runtimes (NovaMotion
 * Pro's scroll scenes, clips, Animation Out…). A separate bundle cannot import
 * NovaMotion's modules, and copying them would let the two drift, so these are
 * part of the contract: kept across versions, a change announced in the
 * changelog. Frozen, so no extension can swap one out under another.
 *
 *   dom        queryScoped( root, sel ), queryAll / queryOne / closestOne (a bad
 *              selector matches nothing and warns once), eachSafely( nodes,
 *              label, start, rescue ), resolveTarget( el, config, isSplit ),
 *              splitTarget( el ), outsideCopies( root ), killTransition( el )
 *   props      entranceParams( config, el ), clearPose( targets ),
 *              handBackNone( params, targets ), splitVars( vars ), RENAME
 *   dsl        parseMotionAttr( str ), parseModuleAttr( str )
 *   player     createPlayer( { settles } )
 *   entrances  ENTRANCE_SELECTOR
 *   draw       parseDraw( cfg ) (an SVG Draw value, with its defaults and
 *              ranges), selectShapes( el, target ) (the shapes it draws; a bad
 *              target selects none), FILL_FADE (where in the draw a fading
 *              fill starts)
 *   velocity() resolves to { speed, onSpeed }: the page's scroll speed. A
 *              loader, not the module, because Velocity Skew's code is fetched
 *              only on pages that use it; this is the same module, so an
 *              extension and Velocity Skew share one speed reader.
 */
const helpers = Object.freeze( {
	dom: Object.freeze( { queryScoped, queryAll, queryOne, closestOne, eachSafely, resolveTarget, splitTarget, outsideCopies, killTransition } ),
	props: Object.freeze( { entranceParams, clearPose, handBackNone, splitVars, RENAME } ),
	dsl: Object.freeze( { parseMotionAttr, parseModuleAttr } ),
	player: Object.freeze( { createPlayer } ),
	entrances: Object.freeze( { ENTRANCE_SELECTOR } ),
	draw: Object.freeze( { parseDraw, selectShapes, FILL_FADE } ),
	velocity: () => import( './engine/velocity.js' ).then( ( { speed, onSpeed } ) => ( { speed, onSpeed } ) ),
} );

const listeners = new Map();

/**
 * Listen for a NovaMotion event.
 *
 * @param {string}   event 'ready' | 'refresh'
 * @param {Function} fn
 * @return {() => void} Stop listening.
 */
function on( event, fn ) {
	if ( ! listeners.has( event ) ) listeners.set( event, new Set() );
	listeners.get( event ).add( fn );
	return () => listeners.get( event )?.delete( fn );
}

/**
 * Tell the listeners of `event`.
 *
 * @param {string} event
 * @param {*}      detail
 */
export function emit( event, detail ) {
	listeners.get( event )?.forEach( ( fn ) => {
		try {
			fn( detail );
		} catch ( error ) {
			// eslint-disable-next-line no-console
			console.error( `NovaMotion: a "${ event }" listener failed`, error );
		}
	} );
}

const existing = window.novaMotion || {};

/**
 * The API object. Keeps anything set before this script ran (the inline
 * config PHP prints, or an extension that loaded first).
 */
export const novaMotion = Object.assign( existing, {
	version: existing.config?.version || '',
	config: existing.config || {},
	kit,
	engine: {
		register: registerType,
		types: typeNames,
		init: initMotionEngine,
		initScoped: ( root ) => {
			initMotionEngineScoped( root );
			emit( 'refresh', root );
		},
		destroyScoped: destroyMotionEngineScoped,
		initCopy: initMotionEngineCopy,
		playerOf: timelinePlayerOf,
		helpers,
	},
	timelines: {
		extend: extendTimelines,
		mapOf: timelineMapOf,
	},
	on,
} );

window.novaMotion = novaMotion;
