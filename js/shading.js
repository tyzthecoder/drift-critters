import { Vector2 } from 'three';

// Small additions to three.js materials, so the low-poly world looks less like flat plastic.
export const SHADING = {
  patches: 0.11, // big soft light and dark patches on the ground
  grain: 0.09,   // fine speckle close by
  rim: 0.32,     // light catching the edges of karts and drivers
};

// Light rippling over the sea floor, on everything that faces up: x = how strong (0 = none, not under water), y = the time.
// Set by themes/ocean.js, shared by every material below.
export const CAUSTICS = { value: new Vector2(0, 0) };

// ground-like (upward facing) surfaces get patches and grain, fixed to the world
export function groundDetail(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.caustics = CAUSTICS;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 spot = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot;
        #endif
        vSpot = (modelMatrix * spot).xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vSpot;
        uniform vec2 caustics;
        float spotHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float spotNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(spotHash(i), spotHash(i + vec2(1, 0)), f.x), mix(spotHash(i + vec2(0, 1)), spotHash(i + vec2(1, 1)), f.x), f.y);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 facing = cross(dFdx(vSpot), dFdy(vSpot));
          float flatness = smoothstep(0.75, 0.95, abs(facing.y) / max(length(facing), 1e-9));
          vec2 at = vSpot.xz + 700.0;
          float near = 1.0 - smoothstep(0.15, 0.6, length(fwidth(at * 7.0)));
          float light = (spotNoise(at * 0.13) * 0.6 + spotNoise(at * 0.55) * 0.4 - 0.5) * ${SHADING.patches.toFixed(3)} * 2.0
            + (spotNoise(at * 7.0) - 0.5) * ${SHADING.grain.toFixed(3)} * 2.0 * near;
          diffuseColor.rgb *= 1.0 + light * flatness;
          if (caustics.x > 0.0) { // two nets of light sliding over each other, bent by a slow swell
            vec2 q = vSpot.xz * 0.34 + vSpot.y * 0.12, bend = vec2(spotNoise(q * 0.7 + caustics.y * 0.22), spotNoise(q * 0.7 + 31.0 - caustics.y * 0.19));
            float a = 1.0 - abs(spotNoise(q + bend * 1.6 + caustics.y * 0.12) * 2.0 - 1.0), b = 1.0 - abs(spotNoise(q * 1.45 + 17.0 - bend * 1.4 - caustics.y * 0.15) * 2.0 - 1.0);
            float net = pow(a, 7.0) + pow(b, 7.0) * 0.8;
            diffuseColor.rgb *= 1.0 + (net * 1.5 - 0.28) * caustics.x * smoothstep(0.35, 0.8, abs(facing.y) / max(length(facing), 1e-9));
          }
        }`);
  };
  material.customProgramCacheKey = () => 'ground-detail';
  return material;
}

export function rimLight(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.5);
        outgoingLight += diffuseColor.rgb * rim * ${SHADING.rim.toFixed(3)} * (0.35 + 0.65 * max(0.0, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).y * normal.y + 0.4));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'rim-light';
  return material;
}
