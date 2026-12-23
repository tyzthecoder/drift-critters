import * as THREE from 'three';

// The finishing touches on the picture: smooth edges, a glow round bright things (sparks, flames, lamps, the sun),
// richer colours and slightly darker corners. Heat haze on hot tracks happens here too.
export const POST = {
  samples: 4,       // edge smoothing, not used with the pixel look
  glowFrom: 0.92,   // brightness where the glow starts
  glow: 0.5,
  colour: 1.07,     // 1 = unchanged
  contrast: 1.06,
  corners: 0.2,     // how much darker the corners get
  haze: { strength: 0.0005, waves: 60, speed: 2.4 }, // the heat shimmer on desert tracks: keep it tiny, more than this makes people feel sick,
};

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false });

export class Post {
  constructor() {
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.glowA = new THREE.WebGLRenderTarget(1, 1, half);
    this.glowB = new THREE.WebGLRenderTarget(1, 1, half);
    this.size = new THREE.Vector2();
    this.bright = pass({ picture: { value: null }, from: { value: POST.glowFrom } }, `
      uniform sampler2D picture; uniform float from; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(picture, vUv).rgb;
        if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec3(0.0); // a broken pixel must not spread into a white screen. Before min(): some graphics cards make 4 out of it
        c = min(c, vec3(4.0));
        float most = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * smoothstep(from, from + 0.6, most), 1.0);
      }`);
    this.blur = pass({ picture: { value: null }, step: { value: new THREE.Vector2() } }, `
      uniform sampler2D picture; uniform vec2 step; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(picture, vUv).rgb * 0.227;
        c += (texture2D(picture, vUv + step * 1.385).rgb + texture2D(picture, vUv - step * 1.385).rgb) * 0.316;
        c += (texture2D(picture, vUv + step * 3.231).rgb + texture2D(picture, vUv - step * 3.231).rgb) * 0.0703;
        gl_FragColor = vec4(c, 1.0);
      }`);
    this.finish = pass({ picture: { value: null }, glow: { value: this.glowA.texture }, glowPower: { value: 0 }, colour: { value: 1 }, contrast: { value: 1 },
      corners: { value: 0 }, time: { value: 0 }, haze: { value: 0 }, waves: { value: 0 } }, `
      uniform sampler2D picture, glow; uniform float glowPower, colour, contrast, corners, time, haze, waves; varying vec2 vUv;
      void main() {
        float band = smoothstep(0.35, 0.55, vUv.y) * (1.0 - smoothstep(0.55, 0.75, vUv.y));
        vec2 at = vUv + vec2(sin(vUv.y * waves + time) * haze * band, 0.0);
        vec3 c = texture2D(picture, at).rgb, g = texture2D(glow, at).rgb;
        if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = max(vec3(0.0), vec3(c.r >= 0.0 ? c.r : 0.0, c.g >= 0.0 ? c.g : 0.0, c.b >= 0.0 ? c.b : 0.0));
        if (!(g.r >= 0.0 && g.g >= 0.0 && g.b >= 0.0)) g = vec3(0.0);
        c = min(c, 64.0) + min(g, 8.0) * glowPower;
        c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, colour);
        c = pow(max(c, 0.0) / 0.35, vec3(contrast)) * 0.35;
        // bright parts roll off softly instead of burning out
        c = mix(c, 1.0 - 0.3 * exp(-(c - 0.7) / 0.3), step(0.7, c));
        vec2 off = vUv - 0.5;
        c *= 1.0 - corners * smoothstep(0.25, 0.85, dot(off, off) * 2.0);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`);
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.finish);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  // can this browser draw into the kind of picture the glow needs? Some console browsers can't, and showed a white screen
  works(renderer) {
    if (renderer.soft) return false;
    if (this.able !== undefined) return this.able;
    const gl = renderer.getContext();
    this.able = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    if (this.able) {
      renderer.setRenderTarget(this.glowA);
      this.able = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      renderer.setRenderTarget(null);
    }
    return this.able;
  }

  // gives its graphics memory back when it isn't used
  rest() {
    if (!this.target) return;
    this.target.dispose(); this.glowA.dispose(); this.glowB.dispose();
    this.target = null;
  }

  draw(renderer, material, target) {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }

  // smooth: no pixel look
  render(renderer, scene, camera, { time = 0, haze = 0, smooth = true } = {}) {
    renderer.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size;
    if (!this.target || this.smooth !== smooth || this.target.width !== w || this.target.height !== h) {
      this.target?.dispose();
      const filter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
      this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: smooth ? POST.samples : 0, minFilter: filter, magFilter: filter });
      this.smooth = smooth;
      const small = 240 / Math.max(240, h); // the glow is blurry anyway: a small picture is plenty
      this.glowA.setSize(Math.max(1, Math.round(w * small)), Math.max(1, Math.round(h * small)));
      this.glowB.setSize(this.glowA.width, this.glowA.height);
    }
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    this.bright.uniforms.picture.value = this.target.texture;
    this.draw(renderer, this.bright, this.glowA);
    const { picture, step } = this.blur.uniforms;
    for (const reach of [1, 2.2]) {
      picture.value = this.glowA.texture; step.value.set(reach / this.glowA.width, 0);
      this.draw(renderer, this.blur, this.glowB);
      picture.value = this.glowB.texture; step.value.set(0, reach / this.glowA.height);
      this.draw(renderer, this.blur, this.glowA);
    }
    const u = this.finish.uniforms;
    u.picture.value = this.target.texture;
    u.glow.value = this.glowA.texture;
    u.glowPower.value = POST.glow;
    u.colour.value = POST.colour;
    u.contrast.value = POST.contrast;
    u.corners.value = POST.corners;
    u.time.value = time * POST.haze.speed;
    u.haze.value = POST.haze.strength * haze;
    u.waves.value = POST.haze.waves;
    this.draw(renderer, this.finish, null);
  }
}
