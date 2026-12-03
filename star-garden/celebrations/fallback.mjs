// Compact code-generated 2D editions, available before the 3D engine loads.
const line=(d,style='')=>`<path d="${d}" fill="none" ${style}/>`;
const circle=(x,y,r,style='')=>`<circle cx="${x}" cy="${y}" r="${r}" ${style}/>`;
const rect=(x,y,w,h,r,style='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${style}/>`;
const star=(x,y,r)=>`<path d="M${x} ${y-r}l${r*.62} ${r} -${r*.62} ${r} -${r*.62} -${r}z"/>`;
export const FLAT_ANCHORS=[
 [[50,53]],[[50,57]],[[34,64],[50,52]],[[47,45]],[[35,54],[65,54]],[[27,61],[50,48],[74,36]],[[67,41],[50,51]],[[46,53]],[],[[26,53]]
];
export function fallbackArt(d,{p,step,choice,done,point,releasing}){
 const sky=d.sky,accent=d.accent,fog=d.fog,lit=d.ink;
 const warm=`stroke="${accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`;
 let art='';
 switch(d.mechanic){
  case 'tap':{
   const wing=71*(1-p*.76);
   art=rect(106,100,148,155,3,`fill="#7f6b80" ${warm}`)+rect(111,106,wing,143,2,'fill="#494b6b"')+rect(249-wing,106,wing,143,2,'fill="#494b6b"')+`<path opacity="${p.toFixed(2)}" d="M154 244h52l57 74H83Z" fill="${accent}"/>`;break;
  }
  case 'hold':{
   art=rect(138,210,84,22,9,`fill="${fog}" ${warm}`)+circle(180,163,46,`fill="${sky}" ${warm}`);
   for(let i=0;i<4+Math.floor(p*23);i++){const a=i*2.4,r=6+((i*13)%32);art+=circle(180+Math.cos(a)*r,163+Math.sin(a)*r,1.7+(i%2),`fill="${lit}"`);}
   break;
  }
  case 'bridge':{
   art=`<path d="M0 159 360 220v84L0 239Z" fill="#226b73"/>`;
   for(let i=0;i<7;i++)if(i!==3)art+=rect(25+45*i,184+3*i,40,18,4,'fill="#90a88d"');
   art+=rect(160,193,40,18,4,`fill="none" ${warm} stroke-dasharray="4 6"`);
   art+=rect(point&&!done?point[0]*360-20:102+p*58,point&&!done?point[1]*375-9:237-p*44,40,18,4,`fill="${accent}"`);break;
  }
  case 'swipe':{
   art=circle(186,133,44,`fill="${lit}"`)+`<path d="M38 246 118 149 158 210 206 157 323 246Z" fill="#60546d"/><g transform="translate(${p*246} 0)">`;
   for(let i=0;i<8;i++)art+=`<ellipse cx="${i*44+4}" cy="${160+i%3*20}" rx="46" ry="26" fill="${i%2?'#b78f92':'#a082a0'}"/>`;
   art+='</g>';break;
  }
  case 'choice':{
   art=line('M125 204c-29 12-37-30-10-42 29-14 56 27 22 43-15 8-36-8-25-24 12-13 29 3 14 11',warm)+line('M235 204 208 162Q235 129 262 161ZM235 204 221 154M235 204v-53m0 53 14-50',warm);
   if(choice==='fan')for(let i=1;i<=Math.ceil(p*4);i++)art+=line(`M${235-i*19} 235q${i*19} -15 ${i*38} 0`,warm);
   else if(choice)for(let i=1;i<=Math.ceil(p*4);i++)art+=`<ellipse cx="125" cy="229" rx="${i*17}" ry="${i*4}" fill="none" ${warm}/>`;
   break;
  }
  case 'sequence':{
   const positions=[[96,220],[180,177],[264,135]];
   if(step>1)art+=line(positions.slice(0,step).map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' '),warm);
   positions.forEach(([x,y],i)=>art+=`<g fill="${i<step?lit:'#7584ba'}">${star(x,y,20)}</g>`);
   break;
  }
  case 'dial':{
   art=circle(180,184,72,`fill="#5b3d50" ${warm}`)+circle(180,184,57,`fill="none" ${warm}`)+line('M180 99v15',warm);
   art+=`<g transform="rotate(${55*(1-p)} 180 184)" fill="${lit}">${star(180,131,8)}${star(153,180,5)}${star(182,161,5)}${star(213,194,5)}${star(176,212,5)}${done?line('M153 180l29-19 31 33 -37 18z',warm):''}</g>`;break;
  }
  case 'pull':{
   const flying=done||releasing,x=164+(flying?94:17)*p,y=155+(flying?-48:38)*p;
   art=line(`M80 250q42-59 ${x-80} ${y-231}`,warm)+`<path d="M${x} ${y-46}l39 40-39 39-39-39z" fill="${accent}"/><path d="M${x} ${y-46}v79l39-39z" fill="#b5787b"/>`;break;
  }
  case 'focus':{
   art=circle(180,177,75,`fill="#6f617f" ${warm}`);
   ['#e3a4c3','#bbc2f0',lit].forEach((c,i)=>art+=`<g transform="translate(${(i-1)*24*(1-p)} ${(i-1)*9*(1-p)})">${line('M127 201l52-61 54 59','stroke="'+c+'" stroke-width="4" stroke-linejoin="round"')}</g>`);break;
  }
  case 'trace':{
   art=line('M75 200q42-67 103-29t118-49',`${warm} stroke-dasharray="3 8" opacity=".65"`);
   for(let j=0;j<Math.ceil(p*6);j++)art+=line(`M75 ${200-j*8}q42-67 103-29t118-49`,`${warm} pathLength="1" stroke-dasharray="${Math.min(1,p+.12)} 1" opacity="${.94-j*.095}"`);
   break;
  }
 }
 const dots=Array.from({length:17},(_,i)=>circle(13+(i*37)%337,35+(i*29)%177,i%5===0?1.8:.9,`fill="${lit}" opacity=".48"`)).join('');
 return `<svg viewBox="0 0 360 375" preserveAspectRatio="none" aria-hidden="true"><path fill="${sky}" d="M0 0h360v375H0z"/>${dots}<path fill="${fog}" d="M0 251 49 215l34 11 46-27 37 11 48-35 75 54 71-39v185H0Z"/><path fill="${d.base}" d="M0 274q72-40 155-14t205-5v120H0Z"/>${art}</svg>`;
}
