/** UV convention is WebGL bottom-left in each of the offscreen targets. */
export const screenVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

// One jittered colour/depth draw per frame. Reproject in world space to keep
// fine geometry stable as the camera moves. Alpha stores log view distance.
export const temporalResolve = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D currentFrame, depthMap, history;
  uniform mat4 toPrevious;
  uniform vec2 pixel, jitterDelta, clipPlanes;
  uniform float historyWeight, shutter;

  float viewDepth(float raw) {
    return clipPlanes.x * clipPlanes.y / mix(clipPlanes.y,clipPlanes.x,raw);
  }

  void main() {
    vec3 colour = texture2D(currentFrame,vUv).rgb;
    float raw = texture2D(depthMap,vUv).r;
    float z = viewDepth(raw);
    float logZ = log2(z+1.);
    vec4 prior = toPrevious * vec4(vec3(vUv,raw)*2.-1.,1.);
    vec2 lastUv = prior.xy/max(.00001,prior.w)*.5+.5;
    vec2 motion = lastUv-vUv-jitterDelta;
    float speed = length(motion/pixel);
    vec2 edge = min(lastUv,1.-lastUv);
    if(historyWeight<=0. || prior.w<=0. || min(edge.x,edge.y)<=0. || speed>64.) {
      gl_FragColor=vec4(colour,logZ);
      return;
    }

    vec4 old = texture2D(history,lastUv);
    float predicted = log2(1.+z*prior.w);
    float valid = 1.-smoothstep(.012,.06,abs(old.a-predicted));
    vec3 a = texture2D(currentFrame,vUv+vec2(pixel.x,0.)).rgb;
    vec3 b = texture2D(currentFrame,vUv-vec2(pixel.x,0.)).rgb;
    vec3 c = texture2D(currentFrame,vUv+vec2(0.,pixel.y)).rgb;
    vec3 d = texture2D(currentFrame,vUv-vec2(0.,pixel.y)).rgb;
    vec3 low = min(colour,min(min(a,b),min(c,d)));
    vec3 high = max(colour,max(max(a,b),max(c,d)));
    vec3 previous = clamp(old.rgb,low,high);
    // Reject the history of a bright moving ball, pin marker or tracer even
    // if the ground at the same pixel hasn't changed its depth.
    vec3 luma = vec3(.2126,.7152,.0722);
    float change = abs(dot(colour-previous,luma));
    float confidence = valid*(1.-smoothstep(.12,.55,change));
    float blend = historyWeight * confidence * mix(1.,.48,smoothstep(0.,9.,speed));
    // Recover grass and bark detail lost to repeated bilinear sampling.
    // Reuse the local envelope and bound the residual to avoid ringing.
    vec3 detail = colour - (a+b+c+d)*.25;
    vec3 resolved = mix(colour,previous,blend) + clamp(detail,-.065,.065)*.24*confidence;
    // A short exposure derived from camera velocity. Stay on this surface at
    // silhouettes and leave the replay, approach and putting views sharp.
    if(shutter>0. && speed>1.25 && valid>.98) {
      vec2 delta = motion * min(2.5/speed,shutter);
      vec2 front = vUv+delta, back = vUv-delta;
      float df = abs(viewDepth(texture2D(depthMap,front).r)-z);
      float db = abs(viewDepth(texture2D(depthMap,back).r)-z);
      float same = 1.-smoothstep(.025,.08,max(df,db)/z);
      vec3 along = (texture2D(currentFrame,front).rgb+texture2D(currentFrame,back).rgb)*.5;
      resolved=mix(resolved,along,.34*same*smoothstep(1.25,6.,speed));
    }
    gl_FragColor=vec4(resolved,logZ);
  }
`;

// Low-resolution soft knee. The four bilinear samples span a 4x4 footprint.
export const glowExtract = /* glsl */ `
  varying vec2 vUv;
  uniform vec2 pixel;
  uniform sampler2D frame;
  vec3 highlights(vec2 offset) {
    vec3 rgb=min(texture2D(frame,vUv+offset).rgb,vec3(5.));
    float value = dot(rgb,vec3(.2126,.7152,.0722));
    return rgb*smoothstep(.59,1.34,value);
  }
  void main() {
    vec3 glow = highlights(pixel)+highlights(-pixel);
    glow += highlights(vec2(pixel.x,-pixel.y))+highlights(vec2(-pixel.x,pixel.y));
    gl_FragColor=vec4(.25*glow,1.);
  }
`;

// Work in linear light up to the final output. The renderer supplies the
// filmic curve and display transform exactly once, outside the history loop.
export const filmOutput = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D frame, bloom;
  uniform vec2 blur;
  uniform float golden;

  void main() {
    vec3 rgb = texture2D(frame,vUv).rgb;
    vec3 glow = texture2D(bloom,vUv+blur).rgb+texture2D(bloom,vUv-blur).rgb;
    glow += texture2D(bloom,vUv+vec2(-blur.x,blur.y)).rgb;
    glow += texture2D(bloom,vUv+vec2(blur.x,-blur.y)).rgb;
    rgb += glow*.016;
    float brightness = dot(rgb,vec3(.2126,.7152,.0722));
    vec3 shadows = mix(vec3(.98,1.,1.025),vec3(.92,1.,1.105),golden);
    vec3 light = mix(vec3(1.),vec3(1.045,1.012,.97),golden);
    rgb *= mix(shadows,light,smoothstep(.015,.58,brightness));
    rgb = mix(vec3(brightness),rgb,.93);
    vec2 screen = vUv-.5;
    rgb *= 1.-.24*dot(screen,screen);
    gl_FragColor = vec4(rgb,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
