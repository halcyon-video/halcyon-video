import { ShaderChunk } from 'three';

// Sunlight for a store that reads no shadow map (shadow-reading.ts, and software
// rendering). Without one the sun shines through the roof onto every shelf.
//
// Indoors the map decides little: the building blocks the sun everywhere except
// for the patch each side window lays on the carpet. That patch is a few
// rectangles, so it is worked out per fragment instead: follow the ray towards
// the sun to the side wall and see whether it leaves through glass, a window bar
// or a poster. Outdoors everything is sunlit, as facing the sun already decides.

export interface SunlitRoom {
  left: number; right: number; back: number; front: number; roof: number;
  /** The side windows, alike in both walls: from/to along z, sill/head in height. */
  windows: { from: number; to: number; sill: number; head: number; pane: number } | null;
  /** Posters hanging in them. */
  posters: { wall: 'left' | 'right'; z: number; y: number; width: number; height: number }[];
}

/** Shelves and people stop a low sun long before the far wall. */
const REACH_FT = 16;
/** Half the blur of the map this stands in for, in feet at the glass. */
const SOFT_FT = 0.36;

const chunks = ShaderChunk as Record<string, string>;
const n = (value: number) => value.toFixed(3);

/** Everything outdoors until a room is described. */
const OPEN_AIR = 'float indoorSun( const in vec3 viewPosition, const in vec3 viewSun ) { return 1.0; }';

export function indoorSunShader(room: SunlitRoom): string {
  const box = 'vec2 inPane( const in vec2 at, const in vec4 edges ) { return smoothstep( edges.xy - SUN_SOFT, edges.xy + SUN_SOFT, at ) * ( 1.0 - smoothstep( edges.zw - SUN_SOFT, edges.zw + SUN_SOFT, at ) ); }';
  const w = room.windows;
  const posters = (wall: 'left' | 'right') => room.posters.filter(p => p.wall === wall).map(p =>
    `\n\t\t\tposter = inPane( glass, vec4( ${n(p.z - p.width / 2)}, ${n(p.y - p.height / 2)}, ${n(p.z + p.width / 2)}, ${n(p.y + p.height / 2)} ) ); lit *= 1.0 - poster.x * poster.y;`).join('');
  return `
	#define SUN_SOFT ${n(SOFT_FT)}
	${box}
	float indoorSun( const in vec3 viewPosition, const in vec3 viewSun ) {
		// Both arrive in view space; as row vectors they turn back into the room's feet.
		vec3 at = cameraPosition + ( vec4( viewPosition, 0.0 ) * viewMatrix ).xyz;
		if ( any( lessThan( at, vec3( ${n(room.left - .1)}, -10000.0, ${n(room.back - .1)} ) ) )
			|| any( greaterThan( at, vec3( ${n(room.right + .1)}, ${n(room.roof)}, ${n(room.front + .05)} ) ) ) ) return 1.0;${w ? `
		vec3 sun = ( vec4( viewSun, 0.0 ) * viewMatrix ).xyz;
		bool leftWall = sun.x < 0.0;
		float across = leftWall ? at.x - ${n(room.left)} : ${n(room.right)} - at.x;
		if ( across > ${n(REACH_FT)} ) return 0.0;
		vec2 glass = at.zy + sun.zy * across / max( abs( sun.x ), 0.001 );
		vec2 open = inPane( glass, vec4( ${n(w.from)}, ${n(w.sill)}, ${n(w.to)}, ${n(w.head)} ) );
		float lit = open.x * open.y;
		if ( lit > 0.0 ) {
			// The bar between two panes, thinner than the sun's soft edge.
			lit *= mix( 0.3, 1.0, smoothstep( 0.05, 0.5, abs( fract( ( glass.x - ${n(w.from)} ) / ${n(w.pane)} + 0.5 ) - 0.5 ) * ${n(w.pane)} ) );
			vec2 poster;
			if ( leftWall ) {${posters('left')}
			} else {${posters('right')}
			}
			lit *= 1.0 - smoothstep( ${n(REACH_FT * .6)}, ${n(REACH_FT)}, across );
		}
		return lit;` : `
		return 0.0;`}
	}`;
}

let installed = false;
/** Once, before any material is built. */
export function installIndoorSun(): void {
  if (installed) return;
  const info = 'getDirectionalLightInfo( directionalLight, directLight );';
  if (!ShaderChunk.lights_fragment_begin.includes(info)) throw new Error('Unsupported Three sunlight shader');
  chunks.indoor_sun = OPEN_AIR;
  ShaderChunk.lights_pars_begin += `
#if NUM_DIR_LIGHTS > 0 && ! defined( USE_SHADOWMAP )
	#include <indoor_sun>
#endif
`;
  // Only the light that would have had a map: three counts those first.
  ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace(info, `${info}
		#if ! defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		{
			float sunlight = receiveShadow ? indoorSun( geometryPosition, directLight.direction ) : 1.0;
			directLight.color *= sunlight;
			directLight.visible = sunlight > 0.0;
		}
		#endif`);
  installed = true;
}

/** Per store, before its shaders are built. */
export function describeSunlitRoom(room: SunlitRoom): void { chunks.indoor_sun = indoorSunShader(room); }
