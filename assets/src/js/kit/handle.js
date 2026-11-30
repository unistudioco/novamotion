/**
 * The Timeline dock's view of a running timeline: exactly the eight methods
 * The Timeline dock calls on `node._nmTimeline` (time, paused,
 * progress, play, pause, isActive, timeScale, restart), each a getter when
 * called without an argument and a setter with one, in seconds.
 *
 * The dock never touches the engine directly, so swapping the engine under it
 * changes nothing in the dock.
 *
 * time() reads the time within the current round of a repeating timeline,
 * which is what the dock's playhead shows; setting it seeks the first round.
 */

/**
 * @param {Object} tl An Anime timeline (or animation).
 * @return {Object}
 */
export function timelineHandle( tl ) {
    const handle = {
        raw: tl,
        time( t ) {
            if ( undefined === t ) return tl.iterationCurrentTime;
            tl.seek( t );
            return handle;
        },
        paused( p ) {
            if ( undefined === p ) return tl.paused;
            if ( p ) tl.pause();
            else tl.play();
            return handle;
        },
        progress( p ) {
            if ( undefined === p ) return tl.duration ? tl.currentTime / tl.duration : 0;
            tl.seek( p * tl.duration );
            return handle;
        },
        play() {
            tl.play();
            return handle;
        },
        pause( t ) {
            tl.pause();
            if ( undefined !== t ) tl.seek( t );
            return handle;
        },
        isActive: () => ! tl.paused && tl.began && ! tl.completed,
        timeScale( s ) {
            if ( undefined === s ) return tl.speed;
            tl.speed = s;
            return handle;
        },
        restart() {
            tl.restart();
            return handle;
        },
        duration: () => tl.duration,
    };
    return handle;
}
