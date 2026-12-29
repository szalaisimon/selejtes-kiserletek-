import { ShaderMaterial } from 'three';

/** Puha árnyékfolt. */
export function arnyekanyag(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'arnyek', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    vertexShader: 'varying vec2 vU; void main(){ vU = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; void main(){ float r = length(vU); gl_FragColor = vec4(0.02, 0.01, 0.03, 0.62 * smoothstep(1.0, 0.25, r)); }',
  });
}
/** Világító jelölés a bőrön. Az y irányú nyújtás mondja meg a fajtáját: 1 sima gyűrű, 2 forgó célgyűrű, 3 korong a bábu alatt. */
export function gyuruanyag(ido: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    name: 'jelgyuru', transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16, uniforms: { uIdo: ido },
    vertexShader: 'varying vec2 vU; varying vec3 vSzin; varying float vMod; void main(){ vU = position.xz; vSzin = instanceColor; vMod = length(instanceMatrix[1].xyz); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vU; varying vec3 vSzin; varying float vMod; uniform float uIdo;
      void main() {
        float r = length(vU), a = atan(vU.y, vU.x), fel = 0.0, mag = 0.0;
        if (vMod < 1.5) { mag = smoothstep(0.62, 0.66, r) * smoothstep(0.80, 0.76, r); fel = exp(-26.0 * pow(r - 0.71, 2.0) * 6.0) * 0.55; }
        else if (vMod < 2.5) {
          float rr = 0.80 + 0.05 * sin(uIdo * 6.0), szag = smoothstep(-0.15, 0.05, sin(a * 6.0 - uIdo * 3.4));
          mag = smoothstep(rr - 0.085, rr - 0.05, r) * smoothstep(rr + 0.055, rr + 0.02, r) * szag + smoothstep(0.52, 0.55, r) * smoothstep(0.64, 0.61, r);
          fel = exp(-14.0 * pow(r - 0.62, 2.0) * 4.0) * 0.55;
        } else { float h = fract(uIdo * 0.9), rr = 0.62; mag = smoothstep(rr - 0.05, rr - 0.01, r) * smoothstep(rr + 0.09, rr + 0.05, r); fel = smoothstep(0.75, 0.2, r) * 0.45 + smoothstep(0.07, 0.0, abs(r - 0.66 - 0.32 * h)) * (1.0 - h) * 0.8; }
        float k = clamp(mag + fel, 0.0, 1.0) * smoothstep(1.0, 0.94, r);
        gl_FragColor = vec4(mix(vSzin, vec3(1.0), mag * 0.18), k);
        #include <colorspace_fragment>
      }`,
  });
}
