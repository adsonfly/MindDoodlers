import * as T from "three";
import { canopy, paving, paint } from "./trailArt";

// Mirror the four existing MindDoodlers paintings over the skyline. A sphere
// keeps the nadir covered when the bridge breaks and the camera looks down.
export function trailSky(){
  const atlas=new T.TextureLoader().load("/art/horizons.webp",()=>{uniforms.loaded.value=1;});
  atlas.colorSpace=T.SRGBColorSpace;
  atlas.minFilter=T.LinearFilter;
  atlas.generateMipmaps=false;
  const uniforms={
    horizon:{value:atlas},loaded:{value:0},panel:{value:new T.Vector2()},
    nextPanel:{value:new T.Vector2()},blend:{value:0},
    haze:{value:new T.Color()},elevation:{value:.66}
  };
  const material=new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:true,fog:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D horizon;
      uniform vec2 panel,nextPanel;
      uniform float blend;
      uniform vec3 haze;
      uniform float loaded,elevation;
      void main(){
        vec3 d=normalize(ray);
        float u=1.-abs(fract(.25+atan(d.x,-d.z)*.31831)*2.-1.);
        float v=elevation+asin(clamp(d.y,-1.,1.))*.85;
        vec2 uv=clamp(vec2(u,v),vec2(.005,.009),vec2(.995,.991));
        vec3 art=texture2D(horizon,(panel+uv)*.5).rgb;
        if(blend>0.) {
          vec3 incoming=texture2D(horizon,(nextPanel+uv)*.5).rgb;
          art=mix(art,incoming,blend);
        }
        float visibility=smoothstep(-.16,.14,v)*(1.-smoothstep(.94,1.16,v));
        gl_FragColor=vec4(mix(haze,art,.88*visibility*loaded),1.);
        #include <colorspace_fragment>
      }`
  });
  material.addEventListener("dispose",()=>atlas.dispose());
  const mesh=new T.Mesh(new T.SphereGeometry(132,52,28),material);
  const panels=[0,0,3,2,1].map(id=>new T.Vector2(id%2,id<2?1:0));
  const haze=[0xfff3ce,0xb4e8f7,0xb5c6ff,0xeae5fc,0xffce9c].map(v=>new T.Color(v));
  const altitude=[.63,.62,.59,.68,.61];
  const select=(from:number,next:number,mix:number)=>{
    // Blend two complete panels without sliding through atlas boundaries.
    uniforms.panel.value.copy(panels[mix===1?next:from]);
    uniforms.nextPanel.value.copy(panels[next]);
    uniforms.blend.value=mix===1||from===next?0:mix;
    uniforms.haze.value.copy(haze[from]).lerp(haze[next],mix);
    uniforms.elevation.value=T.MathUtils.lerp(altitude[from],altitude[next],mix);
  };
  return {mesh,select};
}

export function trailStone(clock:{value:number}){
  const pattern=canopy();
  const material=new T.MeshStandardMaterial({map:paving(),vertexColors:true,roughness:.93,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{pattern:{value:pattern},clock});
    shader.vertexShader="varying vec2 stoneUV; varying float canopyWeight;\n"+shader.vertexShader.replace(
      "#include <uv_vertex>", "#include <uv_vertex>\nstoneUV=vec2(uv.x,trailDistance); canopyWeight=shadeAmount;");
    shader.vertexShader="attribute float trailDistance,shadeAmount;\n"+shader.vertexShader;
    shader.fragmentShader="uniform sampler2D pattern; uniform float clock; varying float canopyWeight; varying vec2 stoneUV;\n"+
      shader.fragmentShader.replace("#include <map_fragment>",`
      #include <map_fragment>
      vec2 p=stoneUV*vec2(.64,.055);
      float shade=texture2D(pattern,p+.007*sin(clock*1.8+p.yx*16.)).r;
      float crown=texture2D(pattern,p*.48+vec2(.4,.1)).r;
      float occlusion=clamp(.68*shade+.56*crown,0.,1.)*canopyWeight;
      float edge=smoothstep(.27,.51,abs(stoneUV.x-.5));
      diffuseColor.rgb*=mix(vec3(1.12,1.08,.99),vec3(.27,.41,.48),occlusion);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.43,.69,.41),edge);
      `);
  };
  material.addEventListener("dispose",()=>pattern.dispose());
  return material;
}

export function cascade(clock:{value:number}){
  const foam=paint(128,256,(c,r)=>{
    c.fillStyle="#70cdea";c.fillRect(0,0,128,256);
    for(let j=0;j<165;j++){
      c.fillStyle=j%2?"#d4ffff88":"#ffffff4b";
      const x=r()*128,y=r()*256,h=6+r()*103,w=.5+r()*4;
      c.fillRect(x,y,w,h);c.fillRect(x,y-256,w,h);
    }
  });
  foam.wrapT=T.RepeatWrapping;
  const mat=new T.MeshBasicMaterial({map:foam,side:T.DoubleSide,transparent:true,depthWrite:false});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock;
    shader.fragmentShader="uniform float clock;\n"+shader.fragmentShader.replace("#include <map_fragment>",`
      vec2 flow=vMapUv;
      flow.y+=clock*(.41+.07*sin(9.*flow.x));
      diffuseColor*=texture2D(map,flow);
      diffuseColor.a*=smoothstep(0.,.6,vMapUv.y)*(.62+.34*sin(vMapUv.x*21.));
      `);
  };
  return mat;
}
