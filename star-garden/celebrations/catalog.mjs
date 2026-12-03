// Only these IDs enter the random pool. IDs are durable in backups.
const definitions=[
 ['dawn-window','推开晨窗','点亮晨窗','新的光，照进来','tap','#6e5d71','#816f7b','#535468','#ffe1ab','#ffe5b5','#ffc67c'],
 ['firefly-lamp','蓄一盏萤灯','按住蓄光','把小小的光，留在这里','hold','#263e58','#36576d','#1b3d44','#b3ffcb','#caf7d4','#b4f3ad','点亮萤灯'],
 ['bridge-stone','铺成一座桥','把桥石拖到缺口','下一步，有处落脚','bridge','#456960','#53776c','#1b534f','#d7ffcb','#d9f9d6','#d5eea4','放入桥石'],
 ['cloud-curtain','拨开云帘','向右拨开云帘','云后，原来是晴天','swipe','#8d645f','#ab7e71','#5e4f67','#ffc5a4','#ffe2d1','#ffbe9b','打开云帘'],
 ['tide-shells','听听潮声','选一枚贝壳','把这阵潮声，送给你','choice','#34476e','#536593','#264a68','#e4c9ff','#e9ddff','#e1caff'],
 ['three-stars','走过三颗星','点亮第一颗星','三颗星，连成你的路','sequence','#262b60','#424374','#30325e','#b9caff','#e3e9ff','#c0d7ff'],
 ['brass-dial','转准一座星盘','拨动铜环，对准缺口','天上的星，对上了这一刻','dial','#473642','#69525f','#3b2d42','#f6cc9c','#ffe3ca','#f8bf88','对准星盘'],
 ['letter-kite','寄出一只信鸢','向下拉，再松手放飞','让今天的好消息飞一会儿','pull','#547a82','#75969d','#4f7472','#ffda9b','#fff0cf','#ffcf91','放飞信鸢'],
 ['far-focus','对焦远山','滑动焦距，找到远山','原来，已经走了这么远','focus','#796583','#a58695','#565472','#ffe1cc','#ffebdf','#ffd1bc','对焦远山'],
 ['aurora-trace','描一片极光','沿着光带描一下','这一笔，是你的星光','trace','#153c49','#275b5d','#173846','#84ffe2','#cef9e7','#a4f7ce','画出极光']
];
export const SCENES=Object.freeze(Object.fromEntries(definitions.map(([id,title,cue,end,mechanic,sky,fog,base,light,ink,accent,alternative],index)=>[id,Object.freeze({id,index,title,cue,end,mechanic,sky,fog,base,light,ink,accent,alternative})])));
export const SCENE_IDS=Object.freeze(Object.keys(SCENES));
export const isNewCelebration=id=>Object.hasOwn(SCENES,id);
