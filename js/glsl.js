/* 공용 셰이더 조각: 하늘, 대기 원근, 그림자, 조명 */
export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2DShadow;
uniform vec3 uSunDir,uSunCol,uZen,uHor,uGlow,uAmbU,uAmbD,uCam;
uniform float uFogD,uFogK,uNight,uTime,uCloud,uWet,uSnow,uBolt;
#define PI 3.14159265
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
// 네 귀퉁이의 h21을 한 번에: 값은 같고 번역할 코드가 짧다
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 X=fract((i.xxxx+vec4(0,1,0,1))*.1031),Y=fract((i.yyyy+vec4(0,0,1,1))*.1031),d=X*(Y+33.33)+Y*(X+33.33)+X*(X+33.33),h=fract(((X+d)+(Y+d))*(X+d));h.xy=mix(h.xy,h.zw,f.y);return mix(h.x,h.y,f.x);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
// 날씨가 겉면에 남기는 것: 젖으면 어둡고 반들거리며 웅덩이가 고이고, 위를 보는 면에는 눈이 쌓인다
void weather(inout vec3 a,inout float ro,float up,vec3 p,float snowK){
  if(uWet>.01){float k=uWet*smoothstep(.25,.95,up),pd=smoothstep(.54,.70,vn(p.xz*.17)*.7+vn(p.xz*.9)*.3);a*=1.-uWet*.16-k*.34;ro=mix(ro,mix(.34,.09,pd),k);}
  if(uSnow>.01){float k=uSnow*snowK*smoothstep(.42,.78,up+(vn(p.xz*.6)-.5)*.34)*(.86+.14*vn(p.xz*2.3));a=mix(a,vec3(.74,.78,.85),k);ro=mix(ro,.93,k);}
}
vec3 sky(vec3 d){
  float h=max(d.y,0.),mu=max(dot(d,uSunDir),0.);
  vec3 c=mix(uHor,uZen,1.-exp(-h*3.6));
  float low=exp(-h*5.);
  c+=uGlow*(pow(mu,4.)*.34*low+pow(mu,28.)*.55*(.35+.65*low)+pow(mu,260.)*1.2);
  return c;
}
float fogOD(vec3 a,vec3 b){float t=distance(a,b),dy=(b.y-a.y)*uFogK,f=abs(dy)<1e-3?1.:(1.-exp(-dy))/dy;return uFogD*exp(-max(a.y,0.)*uFogK)*f*t;}
vec3 aerial(vec3 col,vec3 p){
  vec3 v=normalize(p-uCam);float od=fogOD(uCam,p);if(uFogK>.008){vec2 w=p.xz*.0011+vec2(uTime*.006,uTime*.002);od*=.45+1.1*vn(w)*vn(w*2.7+9.)*2.;} // 낮게 깔린 안개는 뭉게뭉게 두께가 다르다
  float f=1.-exp(-od);
  vec3 fc=sky(normalize(vec3(v.x,abs(v.y)*.25+.015,v.z)));
  return mix(col,fc,clamp(f,0.,1.));
}`;
export const SHADOW = /* glsl */`
#ifdef SHADOWS
uniform sampler2DShadow uSh0,uSh1;uniform mat4 uShM0,uShM1;
float shadow0(vec3 p,vec3 n){
  vec3 q=(uShM0*vec4(p+n*.45,1.)).xyz;vec2 e=abs(q.xy-.5);
  const float s=1./2048.;
  if(max(e.x,e.y)<.485&&q.z<1.){q.z-=.0006;
    return .25*(texture(uSh0,q+vec3(-.7*s,-.3*s,0))+texture(uSh0,q+vec3(.3*s,-.7*s,0))+texture(uSh0,q+vec3(.7*s,.3*s,0))+texture(uSh0,q+vec3(-.3*s,.7*s,0)));}
  q=(uShM1*vec4(p+n*3.2,1.)).xyz;e=abs(q.xy-.5);
  if(max(e.x,e.y)<.49&&q.z<1.){q.z-=.0009;return .5*(texture(uSh1,q+vec3(-.6*s,.4*s,0))+texture(uSh1,q+vec3(.6*s,-.4*s,0)));}
  return 1.;
}
#else
float shadow0(vec3 p,vec3 n){return 1.;}
#endif
// 구름 그림자: 구름층(1.6 km)에서 해 방향으로 내려 비춘다. 해가 높은 낮에만
float shadow(vec3 p,vec3 n){float s=shadow0(p,n),k=smoothstep(.30,.55,uSunDir.y)*(1.-uNight);if(k>.01&&s>.01){vec2 c=(p.xz+uSunDir.xz/uSunDir.y*(1600.-p.y))*.00105+vec2(uTime*.0046,uTime*.0019);float d=vn(c)*.62+vn(c*2.7+5.)*.28+vn(c*6.1)*.10;s*=1.-.56*k*smoothstep(.53,.69,d);}return s;}`;
export const LIGHT = /* glsl */`
uniform vec4 uPL[4];uniform vec3 uPC[4];
uniform sampler2D uGl; // 밤거리 불빛 지도: r 골목 등, g 큰길 등
vec3 cityL(vec3 p){vec2 u=(p.xz+vec2(11500.,7500.))/vec2(25000.,15000.);vec3 g=textureLod(uGl,u,.8).rgb*.75+textureLod(uGl,u,3.).rgb*.45;return vec3(1.,.60,.30)*g.r+vec3(1.,.86,.66)*g.g;}
vec3 plights(vec3 p,vec3 n){vec3 s=vec3(0);for(int i=0;i<4;i++){vec3 d=uPL[i].xyz-p;float l2=dot(d,d),r=uPL[i].w;if(l2<r*r){float l=sqrt(l2);float a=1.-l/r;s+=uPC[i]*a*a*(.35+.65*max(dot(n,d/l),0.));}}return s;}
float ggx(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
// 도시가 비친 듯한 환경 반사: 지평선 아래와 스카이라인을 어둡게
vec3 envCity(vec3 r,vec3 p){
  vec3 s=sky(vec3(r.x,abs(r.y),r.z));
  float az=atan(r.z,r.x)*9.,sk=.10+.16*h11(floor(az*2.7))+.05*h11(floor(az*7.));
  float k=smoothstep(sk+.02,sk-.02,r.y);
  vec3 cty=mix(uHor*.42+uAmbU*.16,vec3(.075,.066,.060),uNight);
  if(uNight>.01){vec2 c=vec2(az*14.,r.y*70.);cty+=uNight*vec3(1.,.72,.42)*.10*vn(c);}
  return mix(s,cty,k*.85);
}
// 유리: 하늘 지도 속 진짜 구름까지 비친다
vec3 envGlass(vec3 r,vec3 p){
  vec3 q=vec3(r.x,abs(r.y),r.z),s=sky(q);vec4 k=cloudR(q);s=s*k.a+k.rgb;
  float az=atan(r.z,r.x)*9.,sk=.05+.13*h11(floor(az*2.7+p.x*.004))+.05*h11(floor(az*7.+p.z*.006));
  float m=smoothstep(sk+.015,sk-.015,r.y);vec3 cty=mix(uSunCol*.036+uAmbU*.10+uHor*.05,vec3(.075,.066,.060),uNight);cty*=.45+.9*vn(vec2(az*14.,r.y*26.));
  if(uNight>.01){vec2 c=vec2(az*14.,r.y*70.);cty+=uNight*vec3(1.,.72,.42)*.12*vn(c);}
  return mix(s,cty,m*.9);
}
vec3 pbr(vec3 alb,float rough,float metal,vec3 n,vec3 v,vec3 p,float sh,float ao){
  float nl=max(dot(n,uSunDir),0.),nv=max(dot(n,v),.02);vec3 h=normalize(uSunDir+v+n*1e-3);
  vec3 f0=mix(vec3(.04),alb,metal);float fr=pow(clamp(1.-dot(h,v),0.,1.),5.);vec3 F=f0+(1.-f0)*fr;
  float a=max(rough*rough,.02);float k=(a+1.)*.125+.05;float vis=1./(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k));
  vec3 d=alb*(1.-metal);
  vec3 amb=mix(uAmbD,uAmbU,n.y*.5+.5)*ao;
  vec3 c=d*(amb+uSunCol*nl*sh/PI*2.2)+uSunCol*nl*sh*F*min(ggx(max(dot(n,h),0.),a)*vis,24.);
  c+=d*plights(p,n);
  vec3 r=reflect(-v,n);vec3 Fe=f0+(max(vec3(1.-rough),f0)-f0)*pow(clamp(1.-nv,0.,1.),5.);
  c+=mix(envCity(r,p),amb,rough*rough)*Fe*ao*(1.-rough*.55);
  return c;
}`;
