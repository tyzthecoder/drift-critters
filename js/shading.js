// Small additions to three.js materials, so the low-poly world looks less like flat plastic.
export const SHADING = {
  patches: 0.11, // big soft light and dark patches on the ground
  grain: 0.09,   // fine speckle close by
  rim: 0.32,     // light catching the edges of karts and drivers
};

// ground-like (upward facing) surfaces get patches and grain, fixed to the world
export function groundDetail(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 spot = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot;
        #endif
        vSpot = (modelMatrix * spot).xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vSpot;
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
