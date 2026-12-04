// Only these IDs enter the random pool. IDs are durable in backups.
// Mapped 1-to-1 to the 10 new WebGL Shader 3D Playgrounds so existing history & backups stay 100% compatible.
const definitions=[
 ['firefly-lamp','星尘聚光','按住屏幕，把星尘聚成光','你把散落的星尘都聚起来了。这颗金星，我替你挂在今天。','hold','#04051a','#0d0a2e','#1b1f4a','#fff2d8','#ffd9a8','#ff8fd0','聚星成光','✦','长按','linear-gradient(135deg,#1b1f4a,#5a3d8f 60%,#f0a7c8)'],
 ['letter-kite','同放天灯','向上轻推，和 TA 一起放灯','看，湖面上倒映的都是我们一起放过的灯。今天这一盏最亮。','swipe-up','#040818','#1a2550','#0a1430','#ffe4a6','#fff3d1','#ffb35c','镜湖万灯','🏮','上滑','linear-gradient(135deg,#0d1b3a,#28406e 55%,#ffb35c)'],
 ['three-stars','连成北斗','从发亮的星开始，依次连起来','北斗连好了。以后哪天迷路了，抬头就能找到我们的路标。','constellation','#020412','#0a1336','#050a1f','#cfe0ff','#eaf2ff','#79b8ff','七星指路','☄','连线','linear-gradient(135deg,#050a1f,#1d2e63 55%,#79b8ff)'],
 ['aurora-trace','极光竖琴','手指横扫，拨响每一道极光','这首极光是你弹给今天的。我会一直记得它的调子。','harp','#01050d','#05202c','#0b3540','#7cffc9','#d6fff0','#3dffb0','弹一首歌','🎐','拨弦','linear-gradient(135deg,#041a24,#0f5a5a 55%,#7cffc9)'],
 ['dawn-window','水晶花开','左右拨动，让花苞转起来','花开了。原来坚持生活的样子，是这么亮晶晶的。','spin','#07030f','#1a0d2e','#0a0514','#f2d6ff','#fff0ff','#9ef0ff','转出花开','❀','旋转','linear-gradient(135deg,#1d0f2e,#6a3a8a 55%,#9ef0ff)'],
 ['cloud-curtain','花火星雨','向上划动，点亮夜海花火','砰——这漫天落下的金色星雨，专门庆祝你今天又向前了一步！','fireworks','#050618','#1b0f35','#0b0d24','#ffe49e','#fff5d6','#ff9e6d','夜海花火','🎆','上划','linear-gradient(135deg,#190d2c,#6f2dbd 55%,#ff9e6d)'],
 ['brass-dial','天球星盘','左右拨转，对准此刻星轨','万千星轨不停转动，偏偏在这一刻，稳稳对上了你的频率。','dial','#0d0818','#261634','#140c24','#ffe3a8','#fff3d6','#ffd88a','星轨同频','🪐','拨转','linear-gradient(135deg,#1c1226,#5c3a58 55%,#ffd88a)'],
 ['tide-shells','星海跃鲸','轻点海面三次，唤醒星鲸','连沉睡在星海深处的鲸，都听见了你今天温柔的回响。','ripple','#020a18','#082542','#04152d','#8ff7ff','#dcfeff','#5ef2ff','荧光潮汐','🐋','点水','linear-gradient(135deg,#04152d,#0d4a6b 55%,#5ef2ff)'],
 ['bridge-stone','流星纺车','在夜空画圈，摇落流星雨','快许个愿吧！今晚整片夜空的流星，都是为你落下来的。','swirl','#06081c','#1b1742','#0b102e','#ffd8ec','#fff0f8','#ff9ec7','摇落流星','🌠','画圈','linear-gradient(135deg,#0b102e,#3b2d72 55%,#ff9ec7)'],
 ['far-focus','萤火星树','按住种子蓄光，长出星樱树','你每一次小小的坚持，都在我们心里长成了一棵发光的树。','grow','#040f14','#102c30','#0d2229','#ffe2ec','#fff5f8','#ffd1dc','浇灌星树','🌳','长按','linear-gradient(135deg,#0d2229,#26544c 55%,#ffd1dc)']
];
export const SCENES=Object.freeze(Object.fromEntries(definitions.map(([id,title,cue,end,mechanic,sky,fog,base,light,ink,accent,alternative,emoji,gesture,card],index)=>[id,Object.freeze({id,index,title,cue,end,mechanic,sky,fog,base,light,ink,accent,alternative,emoji,gesture,card})])));
export const SCENE_IDS=Object.freeze(Object.keys(SCENES));
export const isNewCelebration=id=>Object.hasOwn(SCENES,id);
