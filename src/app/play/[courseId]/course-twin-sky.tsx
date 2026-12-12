"use client";
import { useMemo } from "react";
import { BackSide } from "three";
import { COURSE_SUN_DIRECTION, LATE_SUN_DIRECTION } from "@/lib/course-twin-shadow-fit";

// Render the sky at infinity so the horizon is level at every end of the course.
// Directional light and sky use the same sun, including during camera orbits.
const vertexShader = `
varying vec3 ray;
void main(){
 ray=position;
 vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
 gl_Position=clip.xyww;
}`;
const fragmentShader = `
uniform vec3 sun;
uniform float late;
varying vec3 ray;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise2(vec2 p){
 vec2 b=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(b),hash(b+vec2(1,0)),f.x),mix(hash(b+vec2(0,1)),hash(b+1.),f.x),f.y);
}
float vapour(vec2 p){
 float value=0., weight=.54;
 for(int i=0;i<5;i++){
 value+=noise2(p)*weight;
 p=mat2(1.65,1.23,-1.23,1.65)*p+17.2;
 weight*=.5;
 }
 return value;
}
void main(){
 vec3 d=normalize(ray);
 float h=max(0.,d.y);
 float mu=max(0.,dot(d,sun));
 vec3 horizon=mix(vec3(.67,.805,.86),vec3(1.,.692,.395),late);
 vec3 zenith=mix(vec3(.045,.243,.525),vec3(.12,.225,.39),late);
 vec3 sky=mix(horizon,zenith,1.-exp(-h*3.9));
 float fade=smoothstep(.008,.13,h);
 if(h>.008){
 vec2 p=d.xz/(h+.075)*vec2(1.25,1.9);
 float v=vapour(p+vec2(2.1,4.6));
 float cloud=smoothstep(.47,.76,v)*fade;
 vec3 shade=mix(vec3(.54,.65,.76),vec3(.41,.31,.35),late);
 vec3 light=mix(vec3(1.,.985,.94),vec3(1.,.72,.45),late);
 vec3 cloudCol=mix(light,shade,smoothstep(.55,.93,v)*.86);
 sky=mix(sky,cloudCol,cloud*.93);
 sky+=light*(pow(mu,12.)*.13+pow(mu,128.)*.4+smoothstep(.99985,.99996,mu));
 }
 sky=mix(sky,vec3(.19,.295,.22),smoothstep(.01,.18,-d.y));
 gl_FragColor=vec4(sky,1.);
 #include <colorspace_fragment>
}`;

export function CourseSky({ golden }: { golden: boolean }) {
  const uniforms = useMemo(
    () => ({
      sun: { value: golden ? LATE_SUN_DIRECTION : COURSE_SUN_DIRECTION },
      late: { value: golden ? 1 : 0 },
    }),
    [golden],
  );
  return (
    <mesh frustumCulled={false} renderOrder={99} raycast={() => null}>
      <sphereGeometry args={[1, 32, 16]} />
      <shaderMaterial
        uniforms={uniforms}
        side={BackSide}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
