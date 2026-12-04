import {isValidAvatar} from './model.mjs';
const paths={
 up:'m6 15 6-6 6 6',down:'m6 9 6 6 6-6',
 leaf:'M12 21V11m0 5C5 17 2 12 3 7c7-1 10 3 9 9Zm0-3c0-7 4-11 10-11 1 6-3 10-10 11Z',
 flower:'M12 21v-7m0 4c-5 0-7-2-7-5m7 3c5 0 7-2 7-5M12 6C7-1 2 6 8 9c-7 4 0 10 4 4 4 6 11 0 4-4 6-3 1-10-4-3Z',
 spark:'m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8L12 2Z',
 grid:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
 book:'M3 4h7a3 3 0 0 1 3 3v15a4 4 0 0 0-4-3H3Zm20 0h-7a3 3 0 0 0-3 3v15a4 4 0 0 1 4-3h6Z',
 settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9 2h6l1 4 4 1 2 5-3 3v5l-5 2-3-3H6l-4-5 3-3V6Z',
 plus:'M12 5v14M5 12h14',check:'m5 12 4 4L19 6',arrow:'M4 12h15m-5-5 5 5-5 5',
 close:'m6 6 12 12M18 6 6 18',
 sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-6v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2',
 lock:'M6 10V7a6 6 0 0 1 12 0v3M4 10h16v12H4Zm8 5v3',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 upload:'M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5',
 edit:'m14 4 6 6M3 21l2-7L17 2l6 6-12 12Z',
 back:'m14 5-7 7 7 7',
 heart:'M12 21S1 14 1 7c0-6 8-7 11-1 3-6 11-5 11 1 0 7-11 14-11 14Z',
 home:'M3 11.5 12 4l9 7.5M5.5 9.8V20h13V9.8',
 star:'m12 3 2.4 5.6 6 .6-4.5 4 1.3 6L12 16.1 6.8 19.2l1.3-6-4.5-4 6-.6z',
 soundOn:'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6m2.5-8.5a7.5 7.5 0 0 1 0 11',
 soundOff:'M4 9h4l5-4v14l-5-4H4zm13 1 4 4m0-4-4 4'
};
export function icon(name,cls=''){return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.spark}"/></svg>`;}

export function shade(hex,amt){
 const safe=/^#[0-9a-fA-F]{6}$/.test(hex)?hex:'#ffb38a';
 const n=parseInt(safe.slice(1),16);
 const r=n>>16,g=(n>>8)&255,b=n&255;
 const f=v=>Math.max(0,Math.min(255,Math.round(v+(amt/100)*(amt<0?v:255-v))));
 return '#'+[f(r),f(g),f(b)].map(v=>v.toString(16).padStart(2,'0')).join('');
}

export function person(shirt='#a2b79b',pose='normal'){
 const color=/^#[0-9a-fA-F]{6}$/.test(shirt)?shirt:'#a2b79b';
 const id='sgb'+color.slice(1).toLowerCase();
 const happy=pose==='hug'||pose==='dance'||pose==='fireworks';
 return `<svg class="person person-${pose}" viewBox="0 0 120 120" aria-hidden="true">
  <defs>
   <radialGradient id="${id}g" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".92"/><stop offset=".28" stop-color="${color}"/><stop offset="1" stop-color="${shade(color,-28)}"/></radialGradient>
   <radialGradient id="${id}a"><stop offset="0" stop-color="${color}" stop-opacity=".55"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="60" cy="110" rx="28" ry="5" fill="#000" opacity=".2"/>
  <circle cx="60" cy="68" r="54" fill="url(#${id}a)"/>
  <g class="sprout"><path d="M60 40 Q58 26 62 18" stroke="${shade(color,-32)}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
   <path d="M62 14l2.6 5.4 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.3 2.8 1-5.9-4.3-4.1 5.9-.9z" fill="#fff4c2" stroke="#ffd36e" stroke-width="1.1" stroke-linejoin="round"/></g>
  <g class="person-body">
   <path class="arm-left" d="M30 78q-10 4-9 14" stroke="${shade(color,-18)}" stroke-width="8" stroke-linecap="round" fill="none"/>
   <path class="arm-right" d="M90 78q10 4 9 14" stroke="${shade(color,-18)}" stroke-width="8" stroke-linecap="round" fill="none"/>
   <path d="M60 36c22 0 34 18 34 40 0 20-14 30-34 30S26 96 26 76c0-22 12-40 34-40z" fill="url(#${id}g)"/>
   <ellipse cx="49" cy="50" rx="9" ry="5" fill="#fff" opacity=".36" transform="rotate(-25 49 50)"/>
   <g class="buddy-eyes" fill="#2b2233" ${happy?'style="opacity:0"':''}><ellipse cx="49" cy="70" rx="4.2" ry="5.6"/><ellipse cx="71" cy="70" rx="4.2" ry="5.6"/><circle cx="50.4" cy="68" r="1.5" fill="#fff"/><circle cx="72.4" cy="68" r="1.5" fill="#fff"/></g>
   <g class="buddy-happy" stroke="#2b2233" stroke-width="2.8" fill="none" stroke-linecap="round" ${happy?'style="opacity:1"':''}><path d="M44 71q5-6 10 0"/><path d="M66 71q5-6 10 0"/></g>
   <ellipse cx="41" cy="80" rx="6" ry="3.6" fill="#ff7b9a" opacity=".45"/><ellipse cx="79" cy="80" rx="6" ry="3.6" fill="#ff7b9a" opacity=".45"/>
   <path d="M55 81q5 5 10 0" stroke="#2b2233" stroke-width="2.4" fill="none" stroke-linecap="round"/>
  </g></svg>`;
}

export function lanternSVG(){
 return `<svg viewBox="0 0 52 96" aria-hidden="true">
  <path d="M26 2v12" stroke="#9a8672" stroke-width="1.5"/>
  <path d="M8 22q18-12 36 0l-2 4H10z" fill="#5b4636"/>
  <path d="M10 26h32q4 22-2 46H12q-6-24-2-46z" fill="#ffe2b0" fill-opacity=".36" stroke="#d8a868" stroke-width="1.4"/>
  <path d="M18 26q-4 22 0 46M34 26q4 22 0 46M26 26v46" stroke="#d8a868" stroke-width="1" opacity=".55" fill="none"/>
  <g class="flame"><ellipse cx="26" cy="54" rx="10" ry="14" fill="#ffcf7a" opacity=".68"/><path d="M26 41q7 10 0 21q-7-10 0-21z" fill="#fff5cc"/></g>
  <path d="M10 72h32l-3 6H13z" fill="#5b4636"/><path d="M26 78v10" stroke="#d8a868" stroke-width="1.5"/><circle cx="26" cy="90" r="2.5" fill="#e05a5a"/>
 </svg>`;
}

export function garden(total=0,flowers=0){
 const plants=Array.from({length:Math.min(10,3+Math.floor(total/2))},(_,i)=>{const x=[107,146,574,610,542,176,75,641,209,506][i],y=[326,344,329,345,354,325,345,322,349,331][i],col=['#d39a85','#e5d089','#e7bfbc','#e6d9ad'][i%4],bloom=total>i;return `<g transform="translate(${x} ${y})"><path d="M0 0q-4-22 0-47M-1-17q-18-1-21-16 18-3 21 16m1-4q18-2 19-18-16 0-19 18" stroke="#788866" stroke-width="3" fill="#99a882" stroke-linecap="round"/>${bloom?`<g transform="translate(0 -49)" fill="${col}"><ellipse ry="13" rx="7" cy="-8"/><ellipse ry="13" rx="7" transform="rotate(72)" cy="-8"/><ellipse ry="13" rx="7" transform="rotate(144)" cy="-8"/><ellipse ry="13" rx="7" transform="rotate(216)" cy="-8"/><ellipse ry="13" rx="7" transform="rotate(288)" cy="-8"/><circle r="5" fill="#a68a4e"/></g>`:`<path d="M0-44q-11-11-3-20 10 4 3 20Z" fill="#9aa77c"/>`}</g>`}).join('');
 return `<svg class="garden-art" viewBox="0 0 720 410" role="img" aria-label="星愿花园"><path fill="#e5e9d9" d="M0 0h720v410H0z"/><circle cx="557" cy="85" r="40" fill="#f7e9b5" opacity=".9"/><path d="M0 233q81-82 189-33 73-82 169-23 79-82 185-16 85-60 177 3v246H0Z" fill="#d2d9bf"/><path d="M0 270q133-62 231-3 126-85 257-26 117-63 232-22v191H0Z" fill="#c9d0b2"/>${plants}${flowers?'<circle cx="380" cy="150" r="8" fill="#d0a26d"/>':''}</svg>`;
}

const escapeAttribute=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function companion(settings={},pose='normal',{medallion=false}={}){
 const avatar=settings.avatar;
 const safePose=['normal','hug','dance','fireworks'].includes(pose)?pose:'normal';
 const shirt=/^#[0-9a-fA-F]{6}$/.test(settings.shirt)?settings.shirt:'#a2b79b';
 if(isValidAvatar(avatar)&&avatar.type==='photo'){
  const img=`<img class="person companion-photo person-${safePose}" src="${escapeAttribute(avatar.dataUrl)}" alt="专属陪伴形象" style="object-fit:cover;aspect-ratio:1;border-radius:50%" decoding="async">`;
  if(!medallion)return img;
  return `<span class="sg-medallion sg-medallion-photo" style="--sg-shirt:${shirt}"><span class="sg-shockwave sg-shockwave-1" aria-hidden="true"></span><span class="sg-shockwave sg-shockwave-2" aria-hidden="true"></span><span class="sg-ring-bezel" aria-hidden="true"><span class="sg-ring-star">✦</span></span><span class="sg-photo-clip">${img}<span class="sg-photo-shimmer" aria-hidden="true"></span><span class="sg-photo-vignette" aria-hidden="true"></span></span></span>`;
 }
 if(!medallion)return person(shirt,safePose);
 return `<span class="sg-medallion sg-medallion-buddy" style="--sg-shirt:${shirt}"><span class="sg-shockwave sg-shockwave-1" aria-hidden="true"></span>${person(shirt,safePose)}</span>`;
}
