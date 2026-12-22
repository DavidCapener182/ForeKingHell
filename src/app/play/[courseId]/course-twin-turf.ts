import { greenCut } from "./course-twin-cut-detail";

// Positions are in metres, with the UV's vertical axis pointing towards -Z.
// Anti-alias the cut at oblique angles instead of baking stripes into imagery.
export const courseTurfCut = `
  vec2 lawnPosition = vMapUv * courseTerrainSize;
  vec3 mowingData=texture2D(courseMowingDirections, vMapUv).rgb;
  vec2 across = mowingData.rg * 2.0 - 1.0;
  across = length(across) > 0.1 ? normalize(across) : vec2(1.0, 0.0);
  vec2 cutDirection = mat2(0.82, 0.572, -0.572, 0.82) * across;
  vec2 cutCoord=lawnPosition;
  ${greenCut}
  courseColour *= 1.+grainLight*smoothstep(.02,.3,surfaceWeights.g);
  float mowingPhase = dot(lawnPosition, cutDirection) * 0.49;
  float stripeVisibility = 1.0 - smoothstep(0.5, 2.2, fwidth(mowingPhase));
  float stripe = smoothstep(-0.23, 0.23, sin(mowingPhase)) * 2.0 - 1.0;
  float stripeWeight = smoothstep(0.06, 0.48, surfaceWeights.r);
  float blade = sin(dot(lawnPosition, vec2(0.105, 0.043))) * cos(dot(lawnPosition, vec2(0.055,-0.14)));
  float sunny = smoothstep(-0.54, 0.72, sin(dot(lawnPosition, vec2(0.027,0.017))) + 0.52 * cos(lawnPosition.x*0.047-lawnPosition.y*0.011));
  vec3 daylight = mix(vec3(0.78,0.87,0.94),vec3(1.12,1.065,0.98),sunny);
  courseColour *= mix(daylight,vec3(1.0),surfaceWeights.b);
  float sunFleck = 0.5 + 0.5*sin(lawnPosition.x*0.61+blade)*cos(lawnPosition.y*0.48);
  float shade = mowingData.b * (0.46+0.09*sunFleck);
  courseColour *= mix(vec3(1.),vec3(0.03,0.145,0.32),shade);
  courseColour *= 1.0 + stripe * stripeVisibility * stripeWeight * 0.098 + blade * 0.054;
`;

// Add local contrast in photo space, with a smooth fade at coarse mip levels.
export const aerialDetailShader = `
vec3 aerialDetail(vec3 base, vec2 coord){
  vec2 footprint=fwidth(coord)*vec2(textureSize(map,0));
  float lod=log2(max(1.,min(footprint.x,footprint.y)));
  vec3 localMean=textureLod(map,coord,lod+1.65).rgb;
  vec3 limit=.32*base+.008;
  float strength = 1. - smoothstep(2.,12.,max(footprint.x,footprint.y));
  vec3 sharp=clamp(base+clamp((base-localMean)*.72,-limit,limit)*strength,0.,1.);
  // Lift baked-in near-black shadows towards sky light, especially at grazing angles.
  float shade=1.-smoothstep(.01,.13,dot(sharp,vec3(.21,.72,.07)));
  return sharp+vec3(.018,.043,.048)*shade;

}
`;

// Never smear the last aerial pixels across a hole outside the original tile.
export const courseAerial = `
  vec2 photoUv = vMapUv * coursePhotoTransform.xy + coursePhotoTransform.zw;
  vec2 inset = min(photoUv, 1.0 - photoUv);
  float coverage = smoothstep(0.0, 0.009, min(inset.x, inset.y));
  vec4 aerialColour = mix(vec4(0.092, 0.178, 0.051, 1.0), texture2D(map, photoUv), coverage);
  aerialColour.rgb = mix(aerialColour.rgb, aerialDetail(aerialColour.rgb, photoUv), coverage);
`;

// One mipmapped grass sample supplies both the close grain and broad wave
// of colour across the rough. No extra surface meshes or high-detail atlas.
export const balancedCourseColour = `
  ${courseAerial}
  diffuseColor *= aerialColour;
  vec3 surfaceWeights = texture2D(courseSurfaceMask, vMapUv).rgb;
  vec3 contextWeights = texture2D(courseWaterMask, vMapUv).rgb;
  // Elevation tiles often interpolate across water. Cut away the hidden
  // bed at the source mask resolution, leaving the islands and banks.
  if (textureLod(courseWaterMask,vMapUv,0.).r>0.55) discard;
  vec2 ground = vMapUv * courseTerrainSize;
  vec3 luminance = vec3(0.2126,0.7152,0.0722);
  float aerialLight = dot(diffuseColor.rgb, luminance);
  float closeGrass = dot(texture2D(courseGrass, ground / 2.25).rgb, luminance);
  float broadGrass = dot(texture2D(courseGrass, ground / 78.0).rgb, luminance);
  // At close range the reference photo is coarser than the terrain.
  // Blend its grassy pixels with local texture while preserving paved areas.
  float grassColour = smoothstep(-0.003, 0.024, diffuseColor.g - diffuseColor.b);
  float nearby = 1.0 - smoothstep(90.0, 430.0, length(vViewPosition));
  float lawn = max(1.0 - coverage, max(contextWeights.b, grassColour*nearby));
  // Preserve the natural variation between fairway, first cut and the wild margins.
  float field = dot(texture2D(courseGrass, ground/20.0).rgb,luminance);
  float cover = max(lawn, max(contextWeights.g, max(surfaceWeights.g, surfaceWeights.r)));
  float textureVariation = clamp(0.86 + aerialLight * 1.3, 0.71, 1.29);
  float grain = clamp((closeGrass - 0.195) * 2.6, -0.34, 0.42);
  float variation = clamp((broadGrass - 0.195) * 1.15, -0.115, 0.115);
  vec3 rough = mix(vec3(0.073,0.161,0.042),vec3(0.127,0.221,0.06),smoothstep(0.08,0.35,broadGrass));
  vec3 fairway = vec3(0.161, 0.367, 0.091);
  vec3 courseColour = mix(diffuseColor.rgb, rough * textureVariation, lawn * 0.87);
  // Retain underlying geography through low-confidence (32%) surface masks.
  courseColour = mix(courseColour, fairway * textureVariation, sqrt(surfaceWeights.r) * 0.97);
  courseColour = mix(courseColour, vec3(0.255, 0.443, 0.133), surfaceWeights.g);
  courseColour = mix(courseColour, vec3(0.18, 0.358, 0.093), contextWeights.g);
  float bladeDetail = clamp((field-0.195)*1.25,-0.18,0.18);
  courseColour *= 1.0 + (grain + variation*0.75 + bladeDetail*.77) * cover * grassStrength;
  ${courseTurfCut}
  float edge = surfaceWeights.b * (1.0 - smoothstep(0.4, 0.99, surfaceWeights.b));
  courseColour = mix(courseColour, vec3(0.81,0.68,0.448) * (1.0 - 0.54*edge), surfaceWeights.b);
  courseColour = mix(courseColour, vec3(0.018,0.11,0.106), contextWeights.r);
  diffuseColor.rgb = courseColour;
`;
