/**
 * Exposes the motion kit to the test runner (tests/kit/run.mjs).
 *
 * Ported from the ns-framework repository (the motion kit test harness,
 * @62ac893); the engine's runtimes join here as they are ported.
 */
import * as kit from '../../assets/src/js/kit/index.js';
import * as timelines from '../../assets/src/js/engine/timelines.js';
import '../../assets/src/js/api.js';

window.kit = kit;
window.motionTimelines = timelines;
window.kitReady = true;
