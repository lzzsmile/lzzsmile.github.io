export const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(v,max));
export function focusValue(raw){return clamp(raw/72);}
export const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const TAU=Math.PI*2;
export function angularDelta(previous,current){const d=current-previous;return d>Math.PI?d-TAU:d<-Math.PI?d+TAU:d;}
export const angle=(x,y,cx,cy)=>Math.atan2(y-cy,x-cx);
export const BRIDGE_RADIUS=52;
export const HOLD_MS=700;
