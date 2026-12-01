// Scene art is generated locally. Nothing is fetched; the home view does not load WebGL.
const LIGHTS=[[38,283],[101,257],[173,255],[238,240],[286,210],[306,177],[282,151],[245,138],[222,116],[227,90],[253,70],[286,62]];
const STARS=[[51,53,2],[100,90,1.3],[337,83,1.7],[371,42,1.2],[167,48,1.3],[298,34,1.3],[31,119,1.5],[357,139,2],[133,127,1.2],[195,78,1.3]];
export function pathStage(total){
 const steps=Number.isSafeInteger(total)&&total>0?total:0;
 return {steps,chapter:Math.floor(Math.max(0,steps-1)/LIGHTS.length),lit:steps?(steps-1)%LIGHTS.length+1:0};
}
export function remainingToday(tasks,entries){
 const done=new Set(entries.map(entry=>entry.taskId));
 return tasks.filter(task=>!done.has(task.id));
}
export function pathMarkup(total,{advanced=false}={}){
 const {steps,chapter,lit}=pathStage(total);
 const lights=LIGHTS.map(([x,y],i)=>{
   if(i>=lit)return `<circle cx="${x}" cy="${y}" r="2" fill="#b8d0bd" opacity=".42"/>`;
   const latest=i===lit-1;
   return `<g transform="translate(${x} ${y})"><g class="${latest&&advanced?'star-path-new-light':''}">${latest?'<circle r="11" fill="#ebefa4" opacity=".18"/><circle r="6" fill="#eff4ac" opacity=".38"/>':''}<circle r="${latest?3.8:2.8}" fill="#edf6ae"/></g></g>`;
 }).join('');
 const moon=['#d4e9b2','#f2d391','#abddd5'][chapter%3];
 return `<svg class="star-path-art" viewBox="0 0 394 310" preserveAspectRatio="xMidYMax slice" role="img" aria-label="星径，累计 ${steps} 步，第 ${chapter+1} 段">
 <defs><linearGradient id="star-sky" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#172d34"/><stop offset=".72" stop-color="#2b4a4b"/><stop offset="1" stop-color="#3e5f58"/></linearGradient>
 <radialGradient id="star-moon"><stop stop-color="${moon}" stop-opacity=".38"/><stop offset="1" stop-color="${moon}" stop-opacity="0"/></radialGradient>
 <linearGradient id="star-trail" x1="0" x2="1" y1="1" y2="0"><stop stop-color="#dce8a2"/><stop offset="1" stop-color="#dce8a2" stop-opacity=".28"/></linearGradient></defs>
 <rect width="394" height="310" fill="url(#star-sky)"/>
 <ellipse cx="300" cy="78" rx="100" ry="82" fill="url(#star-moon)"/>
 <circle cx="300" cy="78" r="18" fill="${moon}" opacity=".8"/>
 <g fill="#d3e8c3" opacity=".67">${STARS.map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
 <path d="M0 158 64 104 109 147 156 115 213 156 280 104 323 135 394 98V310H0Z" fill="#335455"/>
 <path d="M0 174 74 150 137 177 210 130 265 146 338 123 394 159V310H0Z" fill="#395e59"/>
 <path d="M0 238 73 209 151 218 207 193 244 161 303 179 394 149V310H0Z" fill="#41665e"/>
 <path d="M0 295 65 257 126 253 185 261 242 236 319 218 394 234V310H0Z" fill="#36564e"/>
 <path d="M0 300 38 283 101 257 173 255 238 240 286 210 306 177 282 151 245 138 222 116 227 90 253 70 286 62" pathLength="100" stroke="#d8e49e" opacity=".20" stroke-width="7" stroke-linejoin="round" fill="none"/>
 <path d="M0 300 38 283 101 257 173 255 238 240 286 210 306 177 282 151 245 138 222 116 227 90 253 70 286 62" stroke="url(#star-trail)" stroke-width="1.65" stroke-linejoin="round" fill="none"/>
 ${lights}</svg>`;
}
