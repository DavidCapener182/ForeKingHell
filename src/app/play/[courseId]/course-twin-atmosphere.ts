import type { WebGLProgramParametersWithUniforms } from "three";
import { COURSE_SUN_DIRECTION } from "@/lib/course-twin-shadow-fit";

/** Shared by the skydome and the lake reflections. A signed heading keeps
 * the disc on the light's azimuth and avoids a mirrored second sun. */
export const courseSkySample = `
  uniform vec3 courseSun;
  uniform sampler2D evening;
  uniform bool eveningReady;
  vec3 sunset(vec3 ray, vec3 backSky) {
    float altitude = asin(clamp(ray.y,-1.0,1.0));
    float heading = atan(courseSun.x * ray.z - courseSun.z * ray.x, dot(courseSun.xz,ray.xz));
    float u = 0.183 + heading * 0.362;
    float v = 0.052 + altitude * 0.83;
    float frame = smoothstep(0.0,0.103,u) * (1.0 - smoothstep(0.865,1.0,u)) * (1.0 - smoothstep(0.76,1.0,v));
    vec3 horizon = mix(vec3(0.69,0.70,0.72),vec3(1.,0.72,0.48),pow(max(0.0,cos(heading)),4.0));
    if (courseSun.y > .5) {
      float direct = max(dot(ray,courseSun),0.);
      vec3 day = backSky + vec3(1.,.96,.86) * (.24*pow(direct,15.)+.67*pow(direct,540.)+smoothstep(.99979,.99996,direct));
      return mix(vec3(.51,.68,.73),day,smoothstep(-.05,.16,altitude));
    }
    vec3 sky = mix(horizon, backSky*vec3(1.07,0.94,0.9),smoothstep(-0.07,0.25,altitude));
    if(eveningReady){
      // The source has a thin strip of land. Keep it below the sampled
      // region so the distant tree line remains at the correct depth.
      vec3 cloud = texture2D(evening,vec2(u,clamp(v,0.074,1.0))).rgb;
      sky = mix(sky, cloud,frame*smoothstep(-0.025,0.056,altitude));
    }
    float sun = max(dot(ray,courseSun),0.0);
    sky += vec3(1.0,0.73,0.34) * (0.12*pow(sun,19.) + 0.55*pow(sun,500.) + 1.6*pow(sun,4500.));
    return mix(horizon*0.63,sky,smoothstep(-0.072,0.03,altitude));
  }
`;

/** Mix air and reflected light in linear space. The lake camera, HDR buffer
 * and direct-to-screen fallback then see the same atmospheric depth. */
export function coursePerspective(shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.courseSun = { value: COURSE_SUN_DIRECTION };
  shader.vertexShader =
    "varying vec3 vCourseLook;\n" +
    shader.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
     vCourseLook = (vec4(mvPosition.xyz,0.0) * viewMatrix).xyz;`,
    );
  shader.fragmentShader =
    "uniform vec3 courseSun;\nvarying vec3 vCourseLook;\n" +
    shader.fragmentShader.replace("#include <fog_fragment>", "").replace(
      "#include <tonemapping_fragment>",
      `
    #if defined(USE_FOG) && !defined(FOG_EXP2)
      vec3 look = normalize(vCourseLook);
      float distanceToEye = length(vCourseLook);
      float pathLength = max(0.0, distanceToEye - fogNear) / (fogFar - fogNear);
      vec3 lightDir = courseSun;
      #if NUM_DIR_LIGHTS > 0 && defined(STANDARD)
        lightDir = (vec4(directionalLights[0].direction,0.0)*viewMatrix).xyz;
      #endif
      float facingSun = max(dot(look,lightDir),0.);
      float scattering = pow(facingSun, 5.);
      float horizon = 1.0 - smoothstep(0.02,0.39,abs(look.y));
      vec3 hazeColour = mix(vec3(0.42,0.58,0.72), vec3(1.0,0.67,0.39), scattering);
      float haze = 1.0 - exp(-pathLength*(0.37 + 1.04*pathLength + 0.29*horizon + 0.53*scattering));
      float glare = pow(facingSun, 36.)*0.088 + pow(facingSun,240.)*0.22;
      gl_FragColor.rgb = mix(gl_FragColor.rgb,hazeColour,clamp(haze,0.,1.));
      gl_FragColor.rgb += glare * vec3(1.0,0.72,0.34) * smoothstep(3.,90.,distanceToEye);
    #endif
    #include <tonemapping_fragment>
    `,
    );
}

// A sward is a canopy of fibres. Suppress the broad grazing reflection a
// smooth dielectric would get, keeping a narrow glint along the mown tips.
export function courseGrassLighting(shader: WebGLProgramParametersWithUniforms) {
  coursePerspective(shader);
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `vec3 grassGlint = min(totalSpecular,vec3(0.16))*vec3(.28,.32,.24);
    outgoingLight = totalDiffuse * vec3(0.86,0.97,0.90) + grassGlint + totalEmissiveRadiance;
    #include <opaque_fragment>`,
  );
}
