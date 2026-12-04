// Compact code-generated 2D editions for reduced-motion and non-WebGL fallback.
const circle=(x,y,r,style='')=>`<circle cx="${x}" cy="${y}" r="${r}" ${style}/>`;
const line=(d,style='')=>`<path d="${d}" fill="none" ${style}/>`;
const star=(x,y,r)=>`<path d="M${x} ${y-r}l${r*.32} ${r*.68} ${r*.68} ${r*.32} -${r*.68} ${r*.32} -${r*.32} ${r*.68} -${r*.32} -${r*.68} -${r*.68} -${r*.32} ${r*.68} -${r*.32}z"/>`;

export const FLAT_ANCHORS=[
 [[50,50]],[[50,62]],[[28,55],[50,45],[72,38]],[[50,50]],[[50,55]],
 [[50,64]],[[50,50]],[[35,62],[50,56],[66,60]],[[50,48]],[[50,64]]
];

export function fallbackArt(d,{p=0,step=0,done=false}={}){
 const prog=done?1:Math.max(0,Math.min(1,p||step/3));
 const sky=d.sky,accent=d.accent,fog=d.fog,lit=d.ink;
 const stroke=`stroke="${accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`;
 let art='';
 switch(d.mechanic){
  case 'hold':{
   const r=12+prog*42;
   art=circle(180,180,r,`fill="${accent}" opacity="${(.25+prog*.55).toFixed(2)}"`)+`<g fill="${lit}">${star(180,180,18+prog*36)}</g>`;
   break;
  }
  case 'swipe-up':{
   const y=230-prog*105;
   art=`<rect x="156" y="${y}" width="48" height="62" rx="14" fill="${accent}" opacity=".9"/>`+circle(180,y+34,12,`fill="${lit}"`);
   if(done)for(let i=0;i<7;i++)art+=circle(50+i*44,90+(i%3)*26,5,`fill="${accent}" opacity=".75"`);
   break;
  }
  case 'constellation':{
   const pts=[[76,225],[118,195],[162,188],[204,196],[268,162],[264,228],[208,224]];
   const n=done?pts.length:Math.max(1,Math.min(pts.length,Math.round(prog*pts.length)));
   if(n>1)art+=line(pts.slice(0,n).map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' '),stroke);
   pts.forEach(([x,y],i)=>{art+=circle(x,y,i<n?6:3.5,`fill="${i<n?lit:accent}" opacity="${i<n?1:.45}"`);});
   break;
  }
  case 'harp':{
   for(let i=0;i<7;i++){
    const x=72+i*36,litLine=(i+1)/7<=prog+.05;
    art+=line(`M${x} 76 Q${x+(litLine?10:0)} 180 ${x} 285`,`stroke="${litLine?lit:accent}" stroke-width="${litLine?5:2}" opacity="${litLine?.9:.35}"`);
   }
   break;
  }
  case 'spin':{
   for(let i=0;i<8;i++){
    const a=(i/8)*Math.PI*2+prog*2.2,r=18+prog*42;
    art+=`<ellipse cx="${(180+Math.cos(a)*r).toFixed(1)}" cy="${(185+Math.sin(a)*r).toFixed(1)}" rx="10" ry="${(16+prog*14).toFixed(1)}" fill="${accent}" opacity="${(.4+prog*.45).toFixed(2)}"/>`;
   }
   art+=circle(180,185,12,`fill="${lit}"`);
   break;
  }
  case 'fireworks':{
   const r=18+prog*72;
   for(let i=0;i<14;i++){const a=(i/14)*Math.PI*2;art+=line(`M180 150 L${(180+Math.cos(a)*r).toFixed(1)} ${(150+Math.sin(a)*r).toFixed(1)}`,stroke);}
   art+=circle(180,150,8+prog*8,`fill="${lit}"`);
   break;
  }
  case 'dial':{
   art=circle(180,184,74,`fill="none" ${stroke}`)+circle(180,184,52,`fill="none" stroke="${lit}" stroke-width="2" opacity=".75"`)+circle(180,184,30,`fill="none" ${stroke}`);
   if(done)art+=line('M180 42 V325',`stroke="${lit}" stroke-width="6" opacity=".8"`);
   break;
  }
  case 'ripple':{
   for(let i=1;i<=3;i++)art+=`<ellipse cx="180" cy="245" rx="${(24+i*34*Math.max(.2,prog)).toFixed(1)}" ry="${(8+i*11*Math.max(.2,prog)).toFixed(1)}" fill="none" ${stroke} opacity="${(.9-i*.2).toFixed(2)}"/>`;
   if(done)art+=`<path d="M96 175 Q175 110 258 170 Q200 182 142 182 Z" fill="${lit}" opacity=".85"/>`;
   break;
  }
  case 'swirl':{
   for(let i=0;i<6;i++){const x=70+i*44,y=90+(i%3)*45;art+=line(`M${x} ${y} L${x+38*Math.max(.25,prog)} ${y+28*Math.max(.25,prog)}`,stroke);}
   art+=circle(180,184,12+prog*28,`fill="${accent}" opacity=".45"`);
   break;
  }
  case 'grow':{
   const h=30+prog*130;
   art=line(`M180 280 V${(280-h).toFixed(1)}`,stroke)+circle(180,280-h,14+prog*46,`fill="${accent}" opacity="${(.3+prog*.55).toFixed(2)}"`)+circle(180,280-h,8+prog*18,`fill="${lit}" opacity=".8"`);
   break;
  }
 }
 const dots=Array.from({length:18},(_,i)=>circle(16+(i*37)%330,28+(i*29)%165,i%4===0?1.8:1,`fill="${lit}" opacity=".52"`)).join('');
 return `<svg viewBox="0 0 360 375" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="fb-${d.id}" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset=".6" stop-color="${fog}"/><stop offset="1" stop-color="${d.base}"/></linearGradient></defs><path fill="url(#fb-${d.id})" d="M0 0h360v375H0z"/>${dots}${art}</svg>`;
}
