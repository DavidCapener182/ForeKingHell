import type { WebGLProgramParametersWithUniforms } from "three";
import type { CourseTwinPoint } from "@/lib/course-twin-contract";
import { courseGrassLighting } from "./course-twin-atmosphere";

/** Round the facets of sparse outline data for the render mesh only.
 * Keep within a step of the source ring, including concave bunkers. */
export function roundedCut(ring: CourseTwinPoint[]) {
  if (ring.length < 5 || ring.length > 140) return ring;
  const a = ring[0],
    b = ring[ring.length - 1];
  const points = a[0] === b[0] && a[2] === b[2] ? ring.slice(0, -1) : ring;
  const result: CourseTwinPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      q = points[(i + 1) % points.length];
    const dx = q[0] - p[0],
      dz = q[2] - p[2];
    const amount = Math.min(0.25, 1.15 / (Math.hypot(dx, dz) || 1));
    result.push(
      [p[0] + amount * dx, p[1], p[2] + amount * dz],
      [q[0] - amount * dx, q[1], q[2] - amount * dz],
    );
  }
  return result;
}

// Spatial frequencies are in local metres. The close layer falls away
// before it can alias against the small pixels of the broadcast camera.
export const greenCut = `
  float greenStripe = dot(cutCoord, vec2(1.01,0.65));
  float crossStripe = dot(cutCoord, vec2(-0.65,1.01));
  float ripple = 0.026*sin(crossStripe*0.63) + 0.014*sin(greenStripe*1.7);
  float pattern = smoothstep(-0.17,0.17,sin(greenStripe+ripple)) - 0.5;
  pattern += (smoothstep(-0.19,0.19,sin(crossStripe-ripple))-0.5)*0.75;
  float grainLight = pattern * (1.0-smoothstep(0.32,1.65,fwidth(greenStripe))) * 0.106;
`;

export function courseTwinCutMaterial(shader: WebGLProgramParametersWithUniforms, type: string) {
  courseGrassLighting(shader);
  shader.vertexShader =
    "attribute vec2 cutEdge;\nvarying vec4 vCut;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvCut=vec4(position.xz,cutEdge);",
    );
  const sand = type === "bunker";
  shader.fragmentShader =
    "varying vec4 vCut;\n" +
    shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
    vec2 cutCoord = vCut.xy;
    float edge = max(0.,vCut.z);
    float toLight = vCut.w;
    vec3 texelLuma=vec3(0.2126,0.7152,0.0722);
    float fine=0., broad=0., fleck=0.;
    float nearness=1.-smoothstep(10.,58.,length(vViewPosition));
    #ifdef USE_MAP
      float fineTex=dot(texture2D(map,vMapUv).rgb,texelLuma);
      vec2 offsetUv=mat2(0.816,0.578,-0.578,0.816)*vMapUv;
      float bigTex=dot(texture2D(map,offsetUv*0.144).rgb,texelLuma);
      float tinyTex=dot(texture2D(map,offsetUv*2.75).rgb,texelLuma);
      float mean=${sand ? "0.405" : type === "green" ? "0.254" : "0.195"};
      fine=clamp((fineTex-mean)*2.8,-0.32,0.34);
      broad=clamp((bigTex-mean)*1.7,-0.18,0.17);
      fleck=clamp((tinyTex-mean)*3.75,-0.32,0.42);
    #endif
    float detail = 1.+fine*0.52+broad*0.49+fleck*nearness*0.48;
    ${
      sand
        ? `
    // The grass lip occludes much more of the sun on the near bank.
    float rim = 1.-smoothstep(0.,0.48,edge);
    float bank = (1.-smoothstep(0.08,1.4,edge))*smoothstep(-.5,.98,toLight);
    float rake = (cutCoord.x*0.83-cutCoord.y*0.56+sin(cutCoord.y*0.72)*0.19)*69.;
    float rakeFade=(1.-smoothstep(0.35,2.,fwidth(rake)))*smoothstep(0.2,1.25,edge);
    float ridges = sin(rake)*0.038*rakeFade;
    diffuseColor.rgb *= (detail+ridges) * mix(vec3(1.),vec3(0.32,0.37,0.48),bank);
    diffuseColor.rgb *= 1.-0.42*rim;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.066,0.108,0.034)*detail,1.-smoothstep(0.015,0.145,edge));
    `
        : `
    ${greenCut}
    float fringe = 1.0-smoothstep(0.61,0.77,edge + fine*0.085);
    float border = 1.0-smoothstep(0.045,0.098,abs(edge-0.82));
    vec3 healthy=mix(vec3(1.),vec3(0.5,0.7,0.45),fringe);
    diffuseColor.rgb *= healthy*(detail+grainLight+border*0.04);
    diffuseColor.rgb *= mix(vec3(0.86,0.96,0.98),vec3(1.07,1.03,0.91),smoothstep(-.12,.14,broad));
    `
    }
    `,
    );
}
