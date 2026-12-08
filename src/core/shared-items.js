// Shared item runtime: one canonical owner/record/holding/wallet store in Save.
const clone=x=>JSON.parse(JSON.stringify(x));
const safe=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const grades=['low','normal','high','rare','heroic','legendary'];
const validId=x=>typeof x==='string'&&/^[a-z][a-z0-9_]*(?:[.:/-][a-z0-9_]+)*$/.test(x);
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const qty=r=>r.recordType==='lot'?r.quantity:1;
const owns=(h,a)=>h?.ownerId===a&&h.location.holderId===a;
const available=(h,a)=>owns(h,a)&&['inventory','storage'].includes(h.location.kind);
const player='player:local',handSlots=['right','left'],slots=[...handSlots,'hat'],worldOwner='world:loose';
const point=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const near=(a,b,reach)=>point(a)&&point(b)&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<=reach;
const herbs={
 roadside_mugwort:['길뚝쑥','P09','medicinal',2,['material.plant','purpose.medicine','purpose.dye','profession.herbalism'],1,3,'leaf','#769a62'],
 round_clover:['둥근토끼풀','P10','biological',1,['material.plant','purpose.feed','purpose.gardening'],2,4,'leaf','#86b96b'],
 salt_star_herb:['소금별초','P03','medicinal',5,['material.plant','purpose.medicine','property.coastal','profession.herbalism'],1,2,'flower','#eee6ae'],
 seashell:['조개껍데기','O03','biological',2,['material.shell','purpose.craft','purpose.decoration','property.coastal'],1,3,'pebble','#ded0b9'],
 wave_cap_mushroom:['물결갓버섯','P15','food',4,['material.fungus','purpose.cooking'],1,2,'mushroom','#a98e75']
};
// Shared item/skill content palette. IDs and ranks remain storage-compatible.
const gradeColors=['#777780','#D7D4CA','#80B29B','#7BADD5','#B39AD9','#D6A05B'];
export const gradeRegistry=Object.freeze(grades.map((id,rank)=>Object.freeze({id,rank,label:['하급','일반','상급','희귀','영웅','전설'][rank],color:gradeColors[rank]})));
export const getGrade=id=>gradeRegistry.find(g=>g.id===id)??null;
// Legacy catalog rarity is not the individual equipment record's grade.
const legacyGradeIds=Object.freeze({common:'normal',uncommon:'high',rare:'rare',epic:'heroic',legendary:'legendary'});
export const itemDefinitionGrade=rarity=>getGrade(Object.hasOwn(legacyGradeIds,rarity)?legacyGradeIds[rarity]:rarity);
export const tagRegistry=Object.freeze([...new Set(Object.values(herbs).flatMap(h=>h[4]))]);
export const statRegistry=Object.freeze(['dmg','rate','reach']);
export const capabilityRegistry=Object.freeze({ingredient:{implementationState:'planned',effectHandlerId:null},equip:{implementationState:'available',effectHandlerId:'equip'}});
// Has this actor ever completed this recipe? Live receipts plus the folded summary of pruned ones.
export const hasProduced=(economy,actorId,recipeId)=>(economy?.receiptSummary?.produced?.[actorId]?.[recipeId]??0)>0||economy?.transactions?.some(t=>t.request?.kind==='produce'&&t.request.actorId===actorId&&t.request.payload?.recipeId===recipeId&&t.result?.ok)===true;
export function extendItemDefinitions(items){
 for(const [id,definition] of Object.entries({"starter_woven_cloth":{"name":"직조 천","desc":"직조 천 · 공방에서 실제 가공한 재료","kind":"material","rarity":"common","value":3,"category":"household","tags":[],"icon":{"svgPath":"M4 4H20V20H4ZM4 8H20M4 12H20M4 16H20M8 4V20M12 4V20M16 4V20"}},"starter_dried_mugwort":{"name":"말린 길뚝쑥","desc":"말린 길뚝쑥 · 공방에서 실제 가공한 재료","kind":"material","rarity":"common","value":3,"category":"household","tags":[],"icon":{"svgPath":"M5 20L18 4M7 17Q2 7 11 9M10 14Q20 17 19 8M13 10Q7 3 15 3"}},"starter_polishing_stone":{"name":"연마석","desc":"연마석 · 공방에서 실제 가공한 재료","kind":"material","rarity":"common","value":3,"category":"household","tags":[],"icon":{"svgPath":"M3 17L7 6L17 4L22 12L19 19L8 21ZM7 6L12 14L22 12M12 14L8 21"}}}))if(!Object.hasOwn(items,id))items[id]=definition;
 // NPC-004/T4 occupation goods. One definition per shop/workshop/stall product; icons are provisional SVG placeholders.
 for(const [id,[name,maker,value,svgPath]] of Object.entries({
  starter_travel_blanket:['여행용 담요','다린이 양털로 짜 둔',3,'M3 8H18Q21 8 21 12Q21 16 18 16H3ZM18 8Q15 8 15 12Q15 16 18 16M6 8V16'],
  starter_clover_tea:['토끼풀 차','엘마가 토끼풀을 말려 우린',2,'M4 9H17V15Q17 19 11 19Q4 19 4 15ZM17 10H20Q21 10 21 13Q21 15 17 15M8 6Q10 4 8 3M12 6Q14 4 12 3'],
  starter_shell_buttons:['조개 단추','루델이 조개껍데기를 갈아 만든',3,'M8 3L13 8L8 13L3 8ZM6.5 8H9.5M16 12L21 17L16 22L11 17Z'],
  starter_salt_sachet:['소금별초 약주머니','미라가 소금별초를 채워 꿰맨',5,'M7 8H17L19 20H5ZM9 8Q9 4 12 4Q15 4 15 8M9 13H15M12 11V15'],
  starter_wheel_chock:['바퀴 쐐기돌','토린이 조약돌을 깎아 만든',3,'M3 19H21V9ZM3 19L21 9M9 19V15'],
  starter_scent_cushion:['향 방석','벨라가 햇살꽃을 넣어 만든',4,'M4 7Q12 4 20 7Q22 12 20 17Q12 20 4 17Q2 12 4 7ZM12 5V19M4 12H20'],
  starter_inlay_bowl:['자개 그릇','리사가 조개껍데기로 장식한',4,'M3 10H21Q20 19 12 20Q4 19 3 10ZM2 10H22M8 14L10 16L12 14L14 16L16 14'],
  starter_grip_wrap:['쑥 기름 손잡이 감개','마티가 쑥 기름을 먹여 만든',4,'M8 3H16V21H8ZM8 7L16 9M8 11L16 13M8 15L16 17'],
  starter_packing_wool:['포장솜','시아가 양털을 골라 만든',3,'M5 14Q2 14 3 11Q4 8 7 9Q8 5 12 6Q16 4 17 8Q21 8 21 12Q21 16 17 15H6Q5 15 5 14ZM8 18H16'],
  starter_petal_preserve:['꽃잎 절임','니아가 햇살꽃으로 담근',3,'M7 5H17V8Q19 9 19 12V19Q19 21 17 21H7Q5 21 5 19V12Q5 9 7 8ZM7 8H17M9 14Q12 11 15 14Q12 17 9 14'],
  starter_herb_bundle:['약초 다발','펠릭이 들판에서 묶어 온',2,'M12 21V8M12 8Q6 8 6 2Q12 3 12 8M12 12Q18 12 18 6Q12 7 12 12M8 21H16M9 17H15'],
  starter_flower_posy:['꽃다발','모린이 바람꽃으로 엮은',2,'M12 21V12M7 21H17M12 12Q5 12 6 6Q12 5 12 12M12 12Q19 12 18 6Q12 5 12 12M12 10Q9 3 12 3Q15 3 12 10'],
  starter_dried_wave_cap:['말린 물결갓버섯','율렌이 그늘에서 말린',4,'M3 11Q3 4 12 4Q21 4 21 11ZM9 11V20H15V11M3 14H6M18 14H21'],
  starter_fodder_cake:['사료 덩이','레온이 토끼풀로 뭉쳐 만든',2,'M4 8L12 4L20 8V16L12 20L4 16ZM4 8L12 12L20 8M12 12V20'],
  starter_flower_dye:['꽃 염료','아미가 바람꽃에서 우려낸',3,'M9 3H15V7L19 19Q19 21 17 21H7Q5 21 5 19L9 7ZM9 3H15M7 15H17']
}))if(!Object.hasOwn(items,id))items[id]={name,desc:name+' · '+maker+' 물건. 시작 마을 주민이 실제 재료를 소모해 만들며 상점에서 구매할 수 있다.',kind:'material',rarity:'common',value,category:'household',tags:[],icon:{svgPath}};
 if(!Object.hasOwn(items,'starter_mushroom_stew'))items.starter_mushroom_stew={name:'물결갓버섯 스튜',desc:'리엔이 물결갓버섯으로 만든 따뜻한 식사. 현재 구매 가능한 완성품이며 별도 사용 효과는 미등록.',kind:'food',rarity:'common',value:4,category:'food',tags:[],icon:{svgPath:'M3 11H21Q20 19 12 20Q4 19 3 11M2 11H22M7 7Q9 5 7 3M12 7Q14 5 12 3M17 7Q19 5 17 3'}};
 for(const [id,[name,source,category,value,tags,yieldMin,yieldMax,shape,color]] of Object.entries(herbs)){
  if(!Object.hasOwn(items,id))items[id]={name,desc:name,kind:'material',rarity:'common',value,category,tags,sourceRefs:[source],yieldMin,yieldMax,icon:{shape,color}};
 }
 for(const [id,d] of Object.entries(items)){
  const weapon=d.kind==='weapon',hat=d.kind==='clothing'&&d.preferredSlot==='hat',durable=weapon||hat;
  Object.assign(d,{id,description:d.desc??d.name,category:d.category??(durable?'household':'biological'),
   usageType:durable?'long_use':'short_consumable',ownershipMode:durable?'unique':'lot',
   ...(durable?{preferredSlot:d.preferredSlot??(d.model==='bow'?'left':'right')}:{}),
   tags:d.tags??(id==='field_herb'?['material.plant','purpose.medicine']:[]),
   capabilities:[{capabilityId:durable?'equip':'ingredient'}],skillLinks:d.skillLinks??[],
   baseValue:d.value,baseStats:weapon?{dmg:d.dmg,rate:d.rate,reach:d.reach}:{},
   allowedInstanceStats:weapon?[...statRegistry]:[],sourceRefs:d.sourceRefs??[]});
  check(validId(id)&&safe(d.baseValue)&&d.tags.every(t=>tagRegistry.includes(t))&&d.allowedInstanceStats.every(k=>Number.isFinite(d.baseStats[k])&&d.baseStats[k]>=0),'invalid definition '+id);
 }
 return items;
}
export function createItemRuntime(save,getDefinitions,events){
 const defs=()=>getDefinitions(),def=id=>Object.hasOwn(defs(),id)?defs()[id]:null;
 const blank=()=>({version:1,nextSerial:1,owners:[{id:player,kind:'player'}],records:[],holdings:[],wallets:[{ownerId:player,currencyId:'silver',balance:0}],offers:[],transactions:[],quarantine:[]});
 const record=(s,id)=>s.records.find(r=>r.id===id),holding=(s,id)=>s.holdings.find(h=>h.itemRecordId===id),wallet=(s,id)=>s.wallets.find(w=>w.ownerId===id);
 const locks=s=>s.reservations??[];
 const locked=(s,rid,except=null)=>locks(s).reduce((n,l)=>n+(l.id===except?0:l.allocations.filter(a=>a.recordId===rid).reduce((sum,a)=>sum+a.quantity,0)),0);
 const free=(s,r)=>qty(r)-locked(s,r.id);
 const allocate=s=>{let id;do{check(safe(s.nextSerial,1,Number.MAX_SAFE_INTEGER-1),'item serial exhausted');id='item:'+s.nextSerial++;}while(record(s,id));return id};
 const durable=(d,id,quality=50)=>({id,definitionId:d.id,recordType:'unique',usageType:'long_use',quality,level:1,grade:getGrade(d.initialGrade)?.id??'normal',wear:0,stats:clone(d.baseStats),traits:[]});
 const location=actor=>({kind:'inventory',holderId:actor});
 function put(s,actor,r){s.records.push(r);s.holdings.push({itemRecordId:r.id,ownerId:actor,location:location(actor)});return r}
 function erase(s,id){s.records=s.records.filter(r=>r.id!==id);s.holdings=s.holdings.filter(h=>h.itemRecordId!==id);for(const o of s.offers)o.stockRecordIds=o.stockRecordIds.filter(x=>x!==id)}
 function lotState(r){const {id,quantity,...rest}=r;return rest}
 function merge(s,r,actor){
  if(r.recordType!=='lot'||locked(s,r.id)>0)return r;
  const exposure=id=>s.offers.filter(o=>o.stockRecordIds.includes(id)).map(o=>o.merchantId+':'+o.definitionId).sort();
  const h=holding(s,r.id);
  const target=s.records.find(a=>a.id!==r.id&&a.recordType==='lot'&&locked(s,a.id)===0&&available(holding(s,a.id),actor)&&equal(holding(s,a.id).location,h.location)&&equal(lotState(a),lotState(r))&&equal(exposure(a.id),exposure(r.id))&&safe(a.quantity+r.quantity,1));
  if(!target)return r;target.quantity+=r.quantity;erase(s,r.id);return target;
 }
 function addTo(s,actor,id,n,quality=50){
  const d=def(id);check(d&&safe(n,1)&&safe(quality,0,100)&&wallet(s,actor),'invalid item creation');
  if(d.ownershipMode==='unique'){check(n<=10000,'too many unique items');return Array.from({length:n},()=>put(s,actor,durable(d,allocate(s),quality)))}
  return [merge(s,put(s,actor,{id:allocate(s),definitionId:id,recordType:'lot',quantity:n,quality}),actor)];
 }
 const fitsSlot=(d,slot)=>d?.kind==='clothing'?slot===d.preferredSlot:d?.kind==='weapon'&&handSlots.includes(slot);
 function validate(s){
  check(s?.version===1&&safe(s.nextSerial,1),'invalid economy version');
  const unique=(a,key)=>new Set(a.map(key)).size===a.length,ownerIds=new Set(s.owners.map(a=>a.id)),owner=id=>ownerIds.has(id),occupied=new Set();
  check(unique(s.owners,a=>a.id)&&s.owners.every(a=>validId(a.id)),'duplicate owner');
  check(unique(s.records,a=>a.id)&&unique(s.holdings,a=>a.itemRecordId)&&s.records.length===s.holdings.length,'duplicate record or holding');
  const recordsById=new Map(s.records.map(r=>[r.id,r])),holdingsById=new Map(s.holdings.map(h=>[h.itemRecordId,h]));
  for(const r of s.records){
   const d=def(r.definitionId),h=holdingsById.get(r.id);check(validId(r.id)&&d&&h&&owner(h.ownerId)&&h.location.holderId===h.ownerId&&safe(r.quality,0,100),'invalid record reference or quality');
   check(['inventory','storage','equipped','world'].includes(h.location.kind),'invalid holding location');
   if(h.location.kind==='world')check(h.ownerId===worldOwner&&validId(h.location.regionId)&&point(h.location.point),'invalid world holding');
   const keepsake=r.usageType==='permanent'&&r.legacyState!==undefined;
   check(r.recordType===d.ownershipMode||(keepsake&&r.recordType==='unique'),'wrong record type');
   if(r.recordType==='lot')check(safe(r.quantity,1)&&['level','grade','wear','stats'].every(k=>!Object.hasOwn(r,k)),'invalid lot');
   else if(!keepsake)check(r.usageType==='long_use'&&safe(r.level,1)&&grades.includes(r.grade)&&safe(r.wear,0,100)&&r.stats&&Object.entries(r.stats).every(([k,v])=>d.allowedInstanceStats.includes(k)&&Number.isFinite(v)&&v>=0)&&d.allowedInstanceStats.every(k=>Object.hasOwn(r.stats,k)),'invalid durable');
   if(h.location.kind==='equipped'){const key=h.ownerId+':'+h.location.slotId;check(!keepsake&&r.recordType==='unique'&&slots.includes(h.location.slotId)&&fitsSlot(d,h.location.slotId)&&!occupied.has(key),'invalid equipped slot');occupied.add(key)}
  }
  check(unique(s.wallets,w=>w.ownerId)&&s.wallets.length===s.owners.length&&s.wallets.every(w=>owner(w.ownerId)&&w.currencyId==='silver'&&safe(w.balance)),'invalid wallet');
  check(unique(s.offers,o=>o.merchantId+':'+o.definitionId),'duplicate offer');
  const stocked=new Set();
  for(const o of s.offers){check(owner(o.merchantId)&&def(o.definitionId)&&[o.customerBuyPrice,o.customerSellPrice].every(n=>n===null||safe(n))&&safe(o.minimumQuality??0,0,100),'invalid offer');for(const rid of o.stockRecordIds){const r=recordsById.get(rid);check(r&&r.definitionId===o.definitionId&&available(holdingsById.get(rid),o.merchantId)&&!stocked.has(rid),'invalid stock');stocked.add(rid)}}
  check(unique(s.transactions,t=>t.request.requestId),'duplicate transaction');
  check(s.reservations===undefined||Array.isArray(s.reservations),'invalid reservations');
  check(unique(locks(s),l=>l.id),'duplicate reservation');
  for(const l of locks(s)){
   check(validId(l.id)&&owner(l.actorId)&&safe(l.expiresAt)&&Array.isArray(l.allocations)&&l.allocations.length>0&&unique(l.allocations,a=>a.recordId),'invalid reservation');
   for(const a of l.allocations){
    const r=recordsById.get(a.recordId),market=a.source==='market';
    check(['owned','market'].includes(a.source)&&r&&r.usageType!=='permanent'&&available(holdingsById.get(r.id),market?a.merchantId:l.actorId)&&safe(a.quantity,1)&&locked(s,r.id)<=qty(r),'invalid reserved holding');
    if(market)check(validId(l.policyId)&&a.merchantId!==l.actorId&&safe(a.unitPrice)&&s.offers.some(o=>o.merchantId===a.merchantId&&o.stockRecordIds.includes(r.id)),'invalid market reservation');
   }
  }
  return s;
 }
 function migrate(data){
  if(data.itemEconomy){validate(data.itemEconomy);return data.itemEconomy}
  const s=blank();s.wallets[0].balance=safe(data.money)?data.money:0;
  if(data.money!==undefined&&!safe(data.money))s.quarantine.push({kind:'money',original:clone(data.money)});
  for(const [id,n] of Object.entries(data.inv??{})){
   if(def(id)&&safe(n,1)&&!(def(id).ownershipMode==='unique'&&n>10000))addTo(s,player,id,n);
   else s.quarantine.push({kind:'stack',id,original:n});
  }
  for(const old of data.uniqueItems??[]){
   if(!def(old.itemId)||!validId(old.id)||record(s,old.id)){s.quarantine.push({kind:'unique',original:clone(old)});continue}
   const d=def(old.itemId),r=d.ownershipMode==='unique'?durable(d,old.id):{id:old.id,definitionId:d.id,recordType:'unique',usageType:'permanent',quality:50,traits:[]};
   r.legacyState=clone(old.state??{});put(s,player,r);
  }
  if(safe(data.nextItemSerial,1))s.nextSerial=Math.max(s.nextSerial,data.nextItemSerial);
  for(const slot of slots){const id=data.equip?.[slot];if(!id)continue;const r=s.records.find(r=>r.definitionId===id&&r.usageType==='long_use'&&fitsSlot(def(r.definitionId),slot)&&available(holding(s,r.id),player));if(r)holding(s,r.id).location={kind:'equipped',holderId:player,slotId:slot};else s.quarantine.push({kind:'equip',slot,original:id})}
  validate(s);data.itemEconomy=s;delete data.inv;delete data.uniqueItems;delete data.nextItemSerial;delete data.money;delete data.equip;return s;
 }
 const state=()=>save.data.itemEconomy??migrate(save.data);
 const count=(id,actor=player)=>{const s=state();return s.records.filter(r=>r.definitionId===id&&owns(holding(s,r.id),actor)&&r.usageType!=='permanent').reduce((n,r)=>n+qty(r),0)};
 function playerQuantities(s){
  const owners=new Set(s.holdings.filter(h=>owns(h,player)).map(h=>h.itemRecordId)),counts=new Map();
  for(const r of s.records)if(owners.has(r.id)&&r.usageType!=='permanent')counts.set(r.definitionId,(counts.get(r.definitionId)??0)+qty(r));
  return counts;
 }
 function acquiredTimes(root,previous,next){
  const before=playerQuantities(previous),after=playerQuantities(next),gained=[...after].filter(([id,n])=>n>(before.get(id)??0));
  if(!gained.length)return;
  const old=root.itemAcquiredAt??{},last=Object.values(old).reduce((max,v)=>safe(v)?Math.max(max,v):max,0);
  const stamp=Math.max(Date.now(),last+1);
  root.itemAcquiredAt={...old,...Object.fromEntries(gained.map(([id])=>[id,stamp]))};
 }
 let writing=false;
 // Receipt retention. Transactions are idempotency receipts; NPC operation ids are monotonic job ids and player trade ids
 // include a monotonic receipt count, so a pruned receipt can never be legitimately replayed. Without a bound, an
 // economy with producing NPCs grew the save by ~140 KB per game day and slowed every scheduler slice. Before dropping,
 // produce history is folded into `receiptSummary.produced`, which hasProduced() reads together with the live receipts.
 const RECEIPT_LIMIT=200,RECEIPT_KEEP=120;
 function compactReceipts(s){
  if(s.transactions.length<=RECEIPT_LIMIT)return;
  const drop=s.transactions.length-RECEIPT_KEEP,old=s.transactions.splice(0,drop),sum=s.receiptSummary??={produced:{},pruned:0};
  for(const t of old)if(t.request?.kind==='produce'&&t.result?.ok&&typeof t.request.actorId==='string'&&typeof t.request.payload?.recipeId==='string'){
   const by=sum.produced[t.request.actorId]??={};by[t.request.payload.recipeId]=(by[t.request.payload.recipeId]??0)+1;
  }
  sum.pruned+=old.length;
 }
 const receiptTotal=s=>(s.receiptSummary?.pruned??0)+s.transactions.length;
 function change(fn,{persist=false,event=null,updateRoot=null}={}){
  if(writing)return {ok:false,reason:'busy'};
  const previous=state(),s=clone(previous),res=fn(s);if(res===false||res?.ok===false)return res;
  compactReceipts(s);
  validate(s);
  const root=save.data, before=persist?clone(root):null;
  try{
   root.itemEconomy=s;
   acquiredTimes(root,previous,s);
   if(updateRoot)updateRoot(root);
   if(persist){
    writing=true;
    if(typeof save.write!=='function'||save.write()===false)throw Error('save failed');
   }
  }catch(error){
   if(!persist)throw error;
   for(const k of Object.keys(root))delete root[k];
   Object.assign(root,before);save.data=root;
   return {ok:false,reason:'save_failed'};
  }finally{writing=false}
  const oldBalance=wallet(previous,player)?.balance??0,newBalance=wallet(s,player)?.balance??0;
  if(oldBalance!==newBalance){try{events?.emit('wallet.changed',{balance:newBalance,previous:oldBalance,currencyId:'silver'})}catch(error){console.error('[wallet notification]',error)}}
  if(event){try{events?.emit('inventory.changed',event)}catch(error){console.error('[item notification]',error)}}return clone(res);
 }
 const fail=reason=>({ok:false,reason});
 function ensureActor(s,actor,kind='npc',balance=0){
  if(!s.owners.some(a=>a.id===actor)){check(validId(actor)&&safe(balance),'invalid actor');s.owners.push({id:actor,kind});s.wallets.push({ownerId:actor,currencyId:'silver',balance})}
 }
 function seedMerchant(actor,role){
  return change(s=>{
   const existing=s.owners.some(a=>a.id===actor);
   if(!existing)ensureActor(s,actor,'npc',100);
   for(const d of Object.values(defs())){
    if(existing&&(!(role==='smith'&&d.seedOnExistingSmith)||s.offers.some(o=>o.merchantId===actor&&o.definitionId===d.id)))continue;
    if(role==='smith'&&d.kind==='weapon'&&!d.provisional&&!d.lootOnly){const r=addTo(s,actor,d.id,1)[0];s.offers.push({merchantId:actor,definitionId:d.id,customerBuyPrice:d.price,customerSellPrice:null,stockRecordIds:[r.id]})}
    else if(role==='vendor'&&d.kind==='material'&&d.rarity==='common')s.offers.push({merchantId:actor,definitionId:d.id,customerBuyPrice:d.value*2,customerSellPrice:d.value,stockRecordIds:[]});
   }return true;
  });
 }
 // One-time starting capital for a resident who has not started a trade. Tops the wallet up to the merchant's posted
 // price for the trade's input. Seeds only a worker that never produced (history survives receipt pruning), holds
 // neither input nor output, and is below that price, so repeated boots and legacy saves never double-seed.
 function seedWorkingCapital({actorId,merchantId,inputId,outputId,recipeId}){
  return change(s=>{
   const price=s.offers.find(o=>o.merchantId===merchantId&&o.definitionId===inputId)?.customerBuyPrice;
   if(!Number.isSafeInteger(price)||price<1||hasProduced(s,actorId,recipeId))return false;
   const held=new Set(s.holdings.filter(h=>h.ownerId===actorId).map(h=>h.itemRecordId));
   if(s.records.some(r=>held.has(r.id)&&(r.definitionId===inputId||r.definitionId===outputId)))return false;
   ensureActor(s,actorId,'npc',0);
   const w=wallet(s,actorId);if(w.balance>=price)return false;
   w.balance=price;return true;
  });
 }
 // Silver-only movement between two existing wallets under a registered policy (quest credit accept/repay). The
 // policy must itself enforce state, amount and revision against the live save; the receipt only gives idempotency.
 // Receipts can be pruned, so a policy has to be a compare-and-set on its own durable record, never on the receipt.
 function registerSilverPolicy(id,validatePolicy){
  if(!validId(id)||typeof validatePolicy!=='function'||silverPolicies.has(id))return fail('invalid');
  silverPolicies.set(id,validatePolicy);return {ok:true};
 }
 function settleSilver(q){
  if(!q||!validId(q.requestId)||!validId(q.policyId)||!validId(q.fromId)||!validId(q.toId)||q.fromId===q.toId||!safe(q.amount,1))return fail('invalid_request');
  const prior=state().transactions.find(t=>t.request.requestId===q.requestId);if(prior)return equal(prior.request,q)?clone(prior.result):fail('request_id_conflict');
  const policy=silverPolicies.get(q.policyId);if(!policy)return fail('unsupported');
  return change(s=>{
   const from=wallet(s,q.fromId),to=wallet(s,q.toId);
   if(!from||!to)return fail('invalid');
   if(from.balance<q.amount||!safe(to.balance+q.amount))return fail('funds');
   let ok=false;try{ok=policy(clone(q),save.data)===true}catch{ok=false}
   if(!ok)return fail('policy');
   from.balance-=q.amount;to.balance+=q.amount;
   const result={ok:true,requestId:q.requestId,amount:q.amount};
   s.transactions.push({request:clone(q),result:clone(result)});return result;
  });
 }
 function trade(q){
  if(!q||!validId(q.requestId)||q.actorId===q.counterpartyId||!['buy','sell'].includes(q.action)||!safe(q.quantity,1)||!safe(q.expectedUnitPrice))return fail('invalid_request');
  const prior=state().transactions.find(t=>t.request.requestId===q.requestId);if(prior)return equal(prior.request,q)?clone(prior.result):fail('request_id_conflict');
  return change(s=>{
   const r=record(s,q.itemRecordId),h=holding(s,q.itemRecordId);
   const seller=q.action==='buy'?q.counterpartyId:q.actorId,buyer=q.action==='buy'?q.actorId:q.counterpartyId;
   if(!r||!available(h,seller)||q.quantity>qty(r)||r.usageType==='permanent')return fail('unavailable');
   if(q.quantity>free(s,r))return fail('reserved');
   const o=s.offers.find(o=>o.merchantId===q.counterpartyId&&o.definitionId===r.definitionId);
   const price=q.action==='buy'?o?.customerBuyPrice:o?.customerSellPrice;
   if(price==null||price!==q.expectedUnitPrice||r.quality<(o.minimumQuality??0)||(q.action==='buy'&&!o.stockRecordIds.includes(r.id)))return fail('offer_mismatch');
   const w1=wallet(s,seller),w2=wallet(s,buyer),total=price*q.quantity;
   if(!w1||!w2||!safe(total)||w2.balance<total||!safe(w1.balance+total))return fail('funds');
   let moving=r;if(q.quantity<qty(r)){r.quantity-=q.quantity;moving=put(s,buyer,{...clone(r),id:allocate(s),quantity:q.quantity})}
   else{h.ownerId=buyer;h.location=location(buyer);for(const a of s.offers)a.stockRecordIds=a.stockRecordIds.filter(id=>id!==r.id)}
   if(q.action==='sell')o.stockRecordIds.push(moving.id);
   moving=merge(s,moving,buyer);w1.balance+=total;w2.balance-=total;
   const result={ok:true,recordId:moving.id,quantity:q.quantity,total};
   s.transactions.push({request:clone(q),result});return result;
  },{persist:true,event:{action:'trade',quantity:q.quantity}});
 }
 const equipped=(slot,actor=player)=>{const s=state(),h=s.holdings.find(h=>owns(h,actor)&&h.location.kind==='equipped'&&h.location.slotId===slot);return h?clone(record(s,h.itemRecordId)):null};
 function equip(actor,rid,slot){
  return change(s=>{const r=record(s,rid),h=holding(s,rid);if(!r||!owns(h,actor)||locked(s,rid)>0||r.usageType!=='long_use'||r.wear===100||!fitsSlot(def(r.definitionId),slot))return fail('invalid_equipment');for(const a of s.holdings)if(owns(a,actor)&&a.location.kind==='equipped'&&a.location.slotId===slot)a.location=location(actor);h.location={kind:'equipped',holderId:actor,slotId:slot};for(const o of s.offers)o.stockRecordIds=o.stockRecordIds.filter(id=>id!==rid);return {ok:true,recordId:rid}},{persist:true});
 }
 function findDefinitions(q={}){return Object.values(defs()).filter(d=>(q.requiredTags??[]).every(t=>d.tags.includes(t))&&(!q.anyTags?.length||q.anyTags.some(t=>d.tags.includes(t)))&&(q.requiredCapabilities??[]).every(c=>d.capabilities.some(b=>b.capabilityId===c))&&(!q.usageType||d.usageType===q.usageType)&&(!q.category||d.category===q.category)&&(!q.skillId||d.skillLinks.some(l=>l.skillId===q.skillId)))}
 function tradeDefinition(merchant,id,action){
  const s=state(),o=s.offers.find(o=>o.merchantId===merchant&&o.definitionId===id);
  const rid=action==='buy'?o?.stockRecordIds.find(rid=>record(s,rid)&&free(s,record(s,rid))>0):s.records.find(r=>free(s,r)>0&&r.definitionId===id&&r.usageType!=='permanent'&&r.quality>=(o?.minimumQuality??0)&&available(holding(s,r.id),player))?.id;
  const price=action==='buy'?o?.customerBuyPrice:o?.customerSellPrice;
  if(!rid||price==null)return fail('unavailable');
  return trade({requestId:'trade:'+s.nextSerial+':'+receiptTotal(s),actorId:player,counterpartyId:merchant,action,itemRecordId:rid,quantity:1,expectedUnitPrice:price});
 }
 // Read-only allocation plan. Market access is explicitly supplied by the caller.
 function planSupply({actorId,selector={},quantity=selector.quantity??1,sourceKinds=['owned'],constraints={}}={}){
  const s=state(),ids=new Set(findDefinitions(selector).map(d=>d.id));
  if(!wallet(s,actorId)||!safe(quantity,1)||!Array.isArray(sourceKinds)||sourceKinds.some(k=>!['owned','market'].includes(k)))return fail('invalid');
  const min=selector.minQuality??selector.minimumQuality??0,grade=selector.minGrade??selector.minimumGrade,level=selector.minLevel??selector.minimumLevel,wear=selector.maxWear??selector.maximumWear;
  if(!safe(min,0,100)||(grade!==undefined&&!grades.includes(grade))||(level!==undefined&&!safe(level,1))||(wear!==undefined&&!safe(wear,0,100)))return fail('invalid');
  const candidates=[];
  for(const r of s.records){
   if(!ids.has(r.definitionId)||(selector.definitionId&&r.definitionId!==selector.definitionId)||r.usageType==='permanent'||r.quality<min||!free(s,r)||(grade!==undefined&&grades.indexOf(r.grade)<grades.indexOf(grade))||(level!==undefined&&!(r.level>=level))||(wear!==undefined&&!(r.wear<=wear)))continue;
   const h=holding(s,r.id),expected=JSON.stringify(canonical({record:r,holding:h}));
   if(available(h,actorId)&&sourceKinds.includes('owned'))candidates.push({recordId:r.id,source:'owned',unitPrice:0,expected,available:free(s,r)});
   else if(sourceKinds.includes('market')&&Array.isArray(constraints.accessibleMerchantIds)){
    const o=s.offers.find(o=>o.stockRecordIds.includes(r.id)&&constraints.accessibleMerchantIds.includes(o.merchantId)&&o.merchantId!==actorId);
    if(o&&o.customerBuyPrice!==null&&r.quality>=(o.minimumQuality??0)&&o.customerBuyPrice<=(selector.maximumUnitPrice??Infinity))candidates.push({recordId:r.id,source:'market',merchantId:o.merchantId,unitPrice:o.customerBuyPrice,expected,available:free(s,r)});
   }
  }
  candidates.sort((a,b)=>(a.source==='owned'?0:1)-(b.source==='owned'?0:1)||a.unitPrice-b.unitPrice||(a.recordId<b.recordId?-1:a.recordId>b.recordId?1:0));
  const allocations=[];let remaining=quantity,budget=wallet(s,actorId).balance;
  for(const {available,...a} of candidates){const n=Math.min(remaining,available,a.unitPrice?Math.floor(budget/a.unitPrice):remaining);if(!n)continue;allocations.push({...a,quantity:n});remaining-=n;budget-=a.unitPrice*n;if(!remaining)break}
  return remaining?fail('unavailable'):{ok:true,allocations};
 }
 // Reserve stock without transferring ownership; money is checked again at purchase.
 function reserve({operationId,actorId,allocations,expiresAt,policyId,tick}={}){
  if(!validId(operationId)||!safe(expiresAt)||!Array.isArray(allocations)||!allocations.length||new Set(allocations.map(a=>a?.recordId)).size!==allocations.length)return fail('invalid');
  return change(s=>{
   const market=allocations.every(a=>a?.source==='market');
   if(!market&&!allocations.every(a=>a?.source==='owned'))return fail('unsupported');
   const entry={id:operationId,actorId,expiresAt,allocations:clone(allocations),...(market?{policyId}: {})};
   const prior=locks(s).find(l=>l.id===operationId);
   if(prior)return equal(prior,entry)?{ok:true,reservation:prior}:fail('request_id_conflict');
   if(!wallet(s,actorId))return fail('invalid');
   if(market){
    if(!safe(tick)||tick>expiresAt)return fail('invalid');
    const validation=checkPurchase(s,{operationId,kind:'purchase',actorId,payload:{policyId,allocations,tick}},null);
    if(!validation.ok)return validation;
   }
   for(const a of market?[]:allocations){
    if(!a||a.source!=='owned'||!safe(a.quantity,1))return fail('unsupported');
    const r=record(s,a.recordId),h=holding(s,a.recordId);
    if(!r||!available(h,actorId)||r.usageType==='permanent'||a.expected!==JSON.stringify(canonical({record:r,holding:h})))return fail('stale');
    if(a.quantity>free(s,r))return fail('reserved');
   }
   (s.reservations??=[]).push(entry);return {ok:true,reservation:entry};
  },{persist:true});
 }
 function release(reservationId){
  if(!validId(reservationId))return fail('invalid');
  return change(s=>{if(s.reservations)s.reservations=s.reservations.filter(l=>l.id!==reservationId);return {ok:true}},{persist:true});
 }
 // Trusted code registers policy validators; production data cannot execute arbitrary handlers.
 const requestPolicies=new Map(),silverPolicies=new Map(),transferPolicies=new Map(), consumptionPolicies=new Map(), recipes=new Map(),marketPolicies=new Map(),gatherSources=new Map(),offerPolicies=new Map();
 function registerGatherSource(id,resolve){
  if(!validId(id)||typeof resolve!=='function'||gatherSources.has(id))return fail('invalid');
  gatherSources.set(id,resolve);return {ok:true};
 }
 function registerOfferPolicy(id,guard){
  if(!validId(id)||typeof guard!=='function'||offerPolicies.has(id))return fail('invalid');
  offerPolicies.set(id,guard);return {ok:true};
 }
 function prepareGather(s,q){
  const {sourceId,nodeId,now,seed}=q.payload,resolve=gatherSources.get(sourceId);
  if(!resolve)return fail('unsupported');
  if(!wallet(s,q.actorId)||!validId(nodeId)||!safe(now,1)||!safe(seed))return fail('invalid');
  let node;
  try{node=resolve(clone(q),clone(save.data))}catch{return fail('invalid_policy')}
  if(!node)return fail('unreachable');
  const {definitionId,quantity,quality,respawnMs}=node;
  if(!def(definitionId)||!safe(quantity,1)||!safe(quality,0,100)||!safe(respawnMs,1)||(def(definitionId).ownershipMode==='unique'&&quantity>10000))return fail('invalid_policy');
  const picked=save.data.picked??{},last=Object.hasOwn(picked,nodeId)?picked[nodeId]:undefined;
  if(last!==undefined&&(!safe(last,1)||now-last<=respawnMs))return fail('unavailable');
  return {ok:true,definitionId,quantity,quality,now,nodeId};
 }
 function prepareOffer(s,q){
  const {policyId,definitionId,customerBuyPrice,customerSellPrice,minimumQuality=0,stockRecordIds,expected}=q.payload;
  const guard=offerPolicies.get(policyId);
  if(!guard)return fail('unsupported');
  if(!wallet(s,q.actorId)||!def(definitionId)||![customerBuyPrice,customerSellPrice].every(n=>n===null||safe(n))||!safe(minimumQuality,0,100)||!Array.isArray(stockRecordIds)||new Set(stockRecordIds).size!==stockRecordIds.length)return fail('invalid');
  const prior=s.offers.find(o=>o.merchantId===q.actorId&&o.definitionId===definitionId)??null;
  if(!equal(prior,expected))return fail('stale');
  for(const rid of stockRecordIds){
   const r=record(s,rid);
   if(!r||r.definitionId!==definitionId||r.usageType==='permanent'||!available(holding(s,rid),q.actorId))return fail('unavailable');
  }
  for(const rid of prior?.stockRecordIds??[]){
   if(locks(s).some(l=>l.allocations.some(a=>a.source==='market'&&a.recordId===rid))&&(!stockRecordIds.includes(rid)||customerBuyPrice!==prior.customerBuyPrice||minimumQuality!==(prior.minimumQuality??0)))return fail('reserved');
  }
  try{if(guard(clone(q),clone(save.data))!==true)return fail('unavailable')}catch{return fail('invalid_policy')}
  return {ok:true,offer:{merchantId:q.actorId,definitionId,customerBuyPrice,customerSellPrice,minimumQuality,stockRecordIds:clone(stockRecordIds)}};
 }
 function registerMarketPolicy(id,guard){
  if(!validId(id)||typeof guard!=='function'||marketPolicies.has(id))return fail('invalid');
  marketPolicies.set(id,guard);return {ok:true};
 }
 function releaseExpiredReservations(tick,limit=32){
  if(!safe(tick)||!safe(limit,1))return fail('invalid');
  const ids=locks(state()).filter(l=>l.expiresAt<tick).sort((a,b)=>a.expiresAt-b.expiresAt||(a.id<b.id?-1:a.id>b.id?1:0)).slice(0,limit).map(l=>l.id);
  if(!ids.length)return {ok:true,released:[]};
  const selected=new Set(ids);
  return change(s=>{s.reservations=locks(s).filter(l=>!selected.has(l.id));return {ok:true,released:ids}},{persist:true});
 }
 function checkPurchase(s,q,reservation){
  const {allocations,policyId}=q.payload,guard=marketPolicies.get(policyId);
  if(!guard)return fail('unsupported');
  if(reservation&&reservation.policyId!==policyId)return fail('stale');
  if(!wallet(s,q.actorId)||!Array.isArray(allocations)||!allocations.length||new Set(allocations.map(a=>a?.recordId)).size!==allocations.length)return fail('invalid');
  const sellers=new Map();let total=0;
  for(const a of allocations){
   if(!a||a.source!=='market'||!safe(a.quantity,1)||!safe(a.unitPrice)||a.merchantId===q.actorId)return fail('invalid');
   const r=record(s,a.recordId),h=holding(s,a.recordId),w=wallet(s,a.merchantId);
   if(!r||!w||r.usageType==='permanent'||!available(h,a.merchantId)||a.quantity>qty(r))return fail('unavailable');
   if(a.quantity>qty(r)-locked(s,r.id,reservation?.id??null))return fail('reserved');
   if(!reservation&&a.expected!==JSON.stringify(canonical({record:r,holding:h})))return fail('stale');
   const offer=s.offers.find(o=>o.merchantId===a.merchantId&&o.stockRecordIds.includes(r.id));
   if(!offer||offer.customerBuyPrice!==a.unitPrice||r.quality<(offer.minimumQuality??0))return fail('offer_mismatch');
   const cost=a.unitPrice*a.quantity,next=(sellers.get(a.merchantId)??0)+cost;
   if(!safe(cost)||!safe(next)||!safe(total+cost)||!safe(w.balance+next))return fail('funds');
   sellers.set(a.merchantId,next);total+=cost;
  }
  if(wallet(s,q.actorId).balance<total)return fail('funds');
  try{if(guard(clone(q),clone(save.data))!==true)return fail('unreachable')}catch{return fail('invalid_policy')}
  return {ok:true,total,sellers:[...sellers]};
 }
 const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
 const validSelector=s=>plain(s)&&safe(s.quantity,1)&&
  (s.definitionId===undefined||!!def(s.definitionId))&&
  (s.requiredTags===undefined||Array.isArray(s.requiredTags)&&s.requiredTags.every(t=>tagRegistry.includes(t)))&&
  (s.anyTags===undefined||Array.isArray(s.anyTags)&&s.anyTags.every(t=>tagRegistry.includes(t)))&&
  (s.category===undefined||typeof s.category==='string')&&
  (s.minQuality===undefined||safe(s.minQuality,0,100))&&
  (s.definitionId!==undefined||s.requiredTags?.length>0||s.anyTags?.length>0||s.category!==undefined);
 const validEffect=e=>plain(e)&&validId(e.needId)&&Number.isFinite(e.delta)&&e.delta!==0&&Number.isFinite(e.min)&&Number.isFinite(e.max)&&e.min<e.max;
 function registerConsumptionPolicy(id,{input,effect,validate:guard}={}){
  if(!validId(id)||consumptionPolicies.has(id)||!validSelector(input)||!validEffect(effect)||typeof guard!=='function')return fail('invalid');
  consumptionPolicies.set(id,{input:clone(input),effect:clone(effect),guard});return {ok:true};
 }
 function registerRecipe(id,{inputs,outputs,qualityPolicy,validate:guard}={}){
  if(!validId(id)||recipes.has(id)||!Array.isArray(inputs)||!inputs.length||!inputs.every(validSelector)||
    !Array.isArray(outputs)||!outputs.length||!outputs.every(o=>plain(o)&&!!def(o.definitionId)&&safe(o.quantity,1)&&(def(o.definitionId).ownershipMode!=='unique'||o.quantity<=10000))||
    typeof qualityPolicy!=='function'||typeof guard!=='function')return fail('invalid');
  recipes.set(id,{inputs:clone(inputs),outputs:clone(outputs),qualityPolicy,guard});return {ok:true};
 }
 function matchesInput(r,input){
  const d=def(r.definitionId);
  return r.recordType==='lot'&&d?.usageType==='short_consumable'&&(!input.definitionId||input.definitionId===r.definitionId)&&
    (!input.category||d.category===input.category)&&(input.requiredTags??[]).every(t=>d.tags.includes(t))&&
    (!input.anyTags?.length||input.anyTags.some(t=>d.tags.includes(t)))&&r.quality>=(input.minQuality??0);
 }
 // Explicit input bindings allow overlapping ingredient selectors without counting a record twice.
 function verifyInputs(s,allocations,bindings,inputs){
  if(!Array.isArray(bindings)||!bindings.length)return false;
  const used=new Map(),counts=inputs.map(()=>0),byId=new Map(allocations.map(a=>[a.recordId,a.quantity]));
  for(const b of bindings){
   if(!plain(b)||!safe(b.inputIndex,0,inputs.length-1)||!safe(b.quantity,1)||!byId.has(b.recordId))return false;
   const r=record(s,b.recordId);if(!r||!matchesInput(r,inputs[b.inputIndex]))return false;
   const next=(used.get(b.recordId)??0)+b.quantity,count=counts[b.inputIndex]+b.quantity;
   if(!safe(next)||next>byId.get(b.recordId)||!safe(count)||count>inputs[b.inputIndex].quantity)return false;
   used.set(b.recordId,next);counts[b.inputIndex]=count;
  }
  return counts.every((n,i)=>n===inputs[i].quantity)&&allocations.every(a=>used.get(a.recordId)===a.quantity);
 }
 function consumptionEffect(q,p){
  const id=q.actorId.startsWith('npc:')?q.actorId.slice(4):null;
  const npc=id&&Object.hasOwn(save.data.npcStates??{},id)?save.data.npcStates[id]:null;
  const e=p.effect,needs=npc?.needs;
  if(!plain(needs)||!Object.hasOwn(needs,e.needId)||!Number.isFinite(needs[e.needId])||needs[e.needId]<e.min||needs[e.needId]>e.max)return fail('unavailable');
  return {ok:true,npcId:id,needId:e.needId,value:Math.min(e.max,Math.max(e.min,needs[e.needId]+e.delta))};
 }
 function registerTransferPolicy(id,validatePolicy){
  if(!validId(id)||typeof validatePolicy!=='function'||transferPolicies.has(id))return fail('invalid');
  transferPolicies.set(id,validatePolicy);return {ok:true};
 }
 function registerRequestPolicy(id,guard){
  if(!validId(id)||typeof guard!=='function'||requestPolicies.has(id))return fail('invalid');
  requestPolicies.set(id,guard);return {ok:true};
 }
 function operationRequest(command){
  if(!command||!validId(command.operationId)||!validId(command.actorId)||typeof command.kind!=='string'||!command.payload||typeof command.payload!=='object'||Array.isArray(command.payload))return null;
  try{return clone({...command,requestId:command.operationId})}catch{return null}
 }
 function prepareOperation(s,q){
  const prior=s.transactions.find(t=>t.request.requestId===q.requestId);
  if(prior)return equal(prior.request,q)?{ok:true,replay:clone(prior.result)}:fail('request_id_conflict');
  if(q.kind==='gather')return prepareGather(s,q);
  if(q.kind==='offerUpdate')return prepareOffer(s,q);
  if(!['transfer','requestComplete','consume','produce','purchase'].includes(q.kind))return fail('unsupported');
  const {recipientId,allocations,reservationId,policyId,tick,recipeId}=q.payload;
  const transfer=q.kind==='transfer'||q.kind==='requestComplete',consume=q.kind==='consume';
  const purchase=q.kind==='purchase';
  const policy=q.kind==='requestComplete'?requestPolicies.get(policyId):transfer?transferPolicies.get(policyId):consume?consumptionPolicies.get(policyId):purchase?marketPolicies.get(policyId):recipes.get(recipeId);
  if(!policy)return fail('unsupported');
  if(!wallet(s,q.actorId)||(transfer&&(!wallet(s,recipientId)||recipientId===q.actorId))||!Array.isArray(allocations)||!allocations.length||new Set(allocations.map(a=>a?.recordId)).size!==allocations.length)return fail('invalid');
  const reservation=reservationId===undefined?null:locks(s).find(l=>l.id===reservationId);
  if(reservationId!==undefined&&(!reservation||reservation.actorId!==q.actorId||!safe(tick)||tick>reservation.expiresAt||!equal(reservation.allocations,allocations)))return fail('stale');
  if(purchase)return checkPurchase(s,q,reservation);
  for(const a of allocations){
   if(!a||a.source!=='owned'||!safe(a.quantity,1))return fail('invalid');
   const r=record(s,a.recordId),h=holding(s,a.recordId);
   if(!r||!available(h,q.actorId)||r.usageType==='permanent'||a.quantity>qty(r))return fail('unavailable');
   if(!reservation&&a.expected!==JSON.stringify(canonical({record:r,holding:h})))return fail('stale');
   if(a.quantity>qty(r)-locked(s,r.id,reservationId??null))return fail('reserved');
  }
  try{if((transfer?policy:policy.guard)(clone(q),clone(save.data))!==true)return fail('unavailable')}catch{return fail('invalid_policy')}
  if(q.kind==='requestComplete'){
   const reward=q.payload.reward;
   if(!safe(reward)||wallet(s,recipientId).balance<reward||!safe(wallet(s,q.actorId).balance+reward))return fail('insufficient_funds');
   return {ok:true,reward};
  }
  if(transfer)return {ok:true};
  const inputs=consume?[policy.input]:policy.inputs;
  const bindings=consume?allocations.map(a=>({inputIndex:0,recordId:a.recordId,quantity:a.quantity})):q.payload.inputBindings;
  if(!verifyInputs(s,allocations,bindings,inputs))return fail('input_mismatch');
  if(consume)return consumptionEffect(q,policy);
  let quality;
  try{quality=policy.qualityPolicy(allocations.map(a=>({record:clone(record(s,a.recordId)),quantity:a.quantity})),q.payload.seed)}catch{return fail('invalid_policy')}
  if(!safe(quality,0,100))return fail('invalid_policy');
  return {ok:true,outputs:policy.outputs.map(o=>({...o,quality}))};
 }
 function applyOperation(s,q,validation){
  if(!validation.ok||validation.replay)return validation.replay??validation;
  if(q.kind==='gather'||q.kind==='offerUpdate'){
   let result={ok:true,operationId:q.operationId,kind:q.kind};
   if(q.kind==='gather'){
    const {nodeId,definitionId,quantity,quality}=validation;
    const items=addTo(s,q.actorId,definitionId,quantity,quality);
    result={...result,nodeId,definitionId,quantity,quality,recordIds:items.map(r=>r.id)};
   }else{
    const o=validation.offer;
    s.offers=s.offers.filter(a=>a.merchantId!==o.merchantId||a.definitionId!==o.definitionId);
    s.offers.push(clone(o));result.offer=clone(o);
   }
   s.transactions.push({request:clone(q),result:clone(result)});return result;
  }
  const {allocations,reservationId}=q.payload,recipientId=q.kind==='purchase'?q.actorId:q.payload.recipientId;
  if(reservationId!==undefined)s.reservations=s.reservations.filter(l=>l.id!==reservationId);
  const moved=[];
  for(const a of allocations){
   const r=record(s,a.recordId),h=holding(s,r.id);let moving=r;
   if(q.kind!=='transfer'&&q.kind!=='requestComplete'&&q.kind!=='purchase'){
    if(a.quantity===qty(r))erase(s,r.id);else r.quantity-=a.quantity;
    moved.push({recordId:a.recordId,quantity:a.quantity});continue;
   }
   if(a.quantity<qty(r)){r.quantity-=a.quantity;moving=put(s,recipientId,{...clone(r),id:allocate(s),quantity:a.quantity})}
   else{h.ownerId=recipientId;h.location=location(recipientId);for(const o of s.offers)o.stockRecordIds=o.stockRecordIds.filter(id=>id!==r.id)}
   moving=merge(s,moving,recipientId);moved.push({recordId:moving.id,quantity:a.quantity});
  }
  const result={ok:true,operationId:q.operationId,kind:q.kind,allocations:moved};
  if(q.kind==='requestComplete'){
   wallet(s,recipientId).balance-=validation.reward;wallet(s,q.actorId).balance+=validation.reward;result.reward=validation.reward;
  }
  if(q.kind==='purchase'){
   wallet(s,q.actorId).balance-=validation.total;
   for(const [seller,cost] of validation.sellers)wallet(s,seller).balance+=cost;
   result.total=validation.total;
  }
  if(q.kind==='consume')result.need={npcId:validation.npcId,needId:validation.needId,value:validation.value};
  if(q.kind==='produce'){
   result.outputs=[];
   for(const o of validation.outputs){
    const created=addTo(s,q.actorId,o.definitionId,o.quantity,o.quality);
    result.outputs.push({...o,recordIds:created.map(r=>r.id)});
   }
  }
  s.transactions.push({request:clone(q),result:clone(result)});return result;
 }
 function canExecute(command){
  const q=operationRequest(command);if(!q)return fail('invalid');
  const result=prepareOperation(state(),q);return result.replay??result;
 }
 function commitOperation(command){
  if(writing)return fail('busy');
  const q=operationRequest(command);if(!q)return fail('invalid');
  const prior=state().transactions.find(t=>t.request.requestId===q.requestId);
  if(prior)return equal(prior.request,q)?clone(prior.result):fail('request_id_conflict');
  const validation=prepareOperation(state(),q);
  if(!validation.ok||validation.replay)return validation.replay??validation;
  try{
   return change(s=>applyOperation(s,q,validation),{persist:true,event:{action:q.kind,operationId:q.operationId},
    updateRoot:q.kind==='consume'?root=>{root.npcStates[validation.npcId].needs[validation.needId]=validation.value}:q.kind==='gather'?root=>{root.picked={...root.picked,[validation.nodeId]:validation.now}}:null});
  }catch{return fail('invalid_operation')}
 }
 return {
  planSupply,reserve,release,releaseExpiredReservations,registerTransferPolicy,registerRequestPolicy,registerConsumptionPolicy,registerRecipe,registerMarketPolicy,registerGatherSource,registerOfferPolicy,canExecute,commitOperation,
  initialize(){validate(state());for(const k of ['inv','uniqueItems','nextItemSerial','money','equip'])delete save.data[k];return true},snapshot:()=>clone(state()),player,count,entries(){return Object.keys(defs()).map(id=>[id,count(id)]).filter(([,n])=>n>0)},
  add(id,n=1,quality=50){change(s=>{addTo(s,player,id,n,quality);return true},{event:{action:'added',itemId:id,quantity:n}});return count(id)},
  take(id,n){if(!safe(n,1))throw Error('invalid quantity');return change(s=>{const a=s.records.filter(r=>r.definitionId===id&&r.usageType!=='permanent'&&available(holding(s,r.id),player));if(a.reduce((v,r)=>v+free(s,r),0)<n)return false;let left=n;for(const r of a){const k=Math.min(left,free(s,r));if(!k)continue;if(k===qty(r))erase(s,r.id);else r.quantity-=k;left-=k;if(!left)break}return true},{event:{action:'removed',itemId:id,quantity:n}})},
  balance(actor=player){return wallet(state(),actor)?.balance??0},
  credit(n){check(safe(n),'invalid credit');return change(s=>{const w=wallet(s,player);check(safe(w.balance+n),'wallet overflow');return w.balance+=n})},
  spend(n){check(safe(n),'invalid spend');return change(s=>{const w=wallet(s,player);if(w.balance<n)return false;w.balance-=n;return true})},
  seedMerchant,seedWorkingCapital,registerSilverPolicy,settleSilver,trade,equipped,equip,findDefinitions,
  registerActor(actor,kind='npc',balance=0){return change(s=>{ensureActor(s,actor,kind,balance);return true})},
  createFor(actor,id,n=1,quality=50){return change(s=>addTo(s,actor,id,n,quality),{persist:true})},
  merchantOffers(actor){return clone(state().offers.filter(o=>o.merchantId===actor))},
  canSell(merchant,id){const s=state(),o=s.offers.find(o=>o.merchantId===merchant&&o.definitionId===id);return !!(o&&o.customerSellPrice!==null&&wallet(s,merchant).balance>=o.customerSellPrice&&s.records.some(r=>free(s,r)>0&&r.definitionId===id&&r.usageType!=='permanent'&&r.quality>=(o.minimumQuality??0)&&available(holding(s,r.id),player)))},
  gather(nodeId,id,n,quality,now,respawnMs){
   const old=save.data.picked??{},last=Object.hasOwn(old,nodeId)?old[nodeId]:undefined;
   if(!safe(now,1)||!safe(respawnMs,1)||!safe(n,1)||!safe(quality,0,100)||!validId(nodeId)||(last!==undefined&&(!safe(last,1)||now-last<=respawnMs)))return fail('unavailable');
   return change(s=>{addTo(s,player,id,n,quality);return {ok:true,total:s.records.filter(r=>r.definitionId===id&&owns(holding(s,r.id),player)&&r.usageType!=='permanent').reduce((n,r)=>n+qty(r),0)}},{persist:true,updateRoot:root=>{root.picked={...old,[nodeId]:now}},event:{action:'added',itemId:id,quantity:n}});
  },
  // Creation is idempotent by actor. Resurrection and regional resume do not
  // create another record once the initial loadout has entered the economy.
  seedEquipment(actorId,definitionId,slot){
   if(!validId(actorId)||actorId===worldOwner||actorId===player||
      definitionId!==null&&(def(definitionId)?.ownershipMode!=='unique'||!fitsSlot(def(definitionId),slot)))return fail('invalid_equipment');
   if(wallet(state(),actorId))return {ok:true,record:equipped(slot,actorId)};
   return change(s=>{
    ensureActor(s,actorId,'creature');
    if(definitionId===null)return {ok:true,record:null};
    const [r]=addTo(s,actorId,definitionId,1);
    holding(s,r.id).location={kind:'equipped',holderId:actorId,slotId:slot};
    return {ok:true,record:r};
   },{persist:true,event:{action:'equipment-seeded',actorId}});
  },
  dropEquipped({actorId,slot,regionId,point:position}){
   if(!slots.includes(slot)||!validId(regionId)||!point(position))return fail('invalid_drop');
   return change(s=>{
    const h=s.holdings.find(h=>owns(h,actorId)&&h.location.kind==='equipped'&&h.location.slotId===slot);
    if(!h||locked(s,h.itemRecordId)>0)return fail('unavailable');
    ensureActor(s,worldOwner,'world');
    const {x,y,z}=position;
    h.ownerId=worldOwner;h.location={kind:'world',holderId:worldOwner,regionId,point:{x,y,z}};
    return {ok:true,recordId:h.itemRecordId};
   },{persist:true,event:{action:'equipment-dropped',actorId}});
  },
  dropWorldReward({receipt,items,regionId,point:position}){
   if(!validId(receipt)||!validId(regionId)||!point(position)||!Array.isArray(items)||!items.length||
      items.some(entry=>!Array.isArray(entry)||!def(entry[0])||!safe(entry[1],1)))return fail('invalid_reward');
   const claims=save.data.worldItemClaims??{};
   if(Object.hasOwn(claims,receipt))return fail('already_claimed');
   return change(s=>{
    ensureActor(s,worldOwner,'world');
    const {x,y,z}=position,recordIds=[];
    for(const [id,n] of items)for(const r of addTo(s,worldOwner,id,n)){
     holding(s,r.id).location={kind:'world',holderId:worldOwner,regionId,point:{x,y,z}};
     recordIds.push(r.id);
    }
    return {ok:true,recordIds};
   },{persist:true,updateRoot:root=>{root.worldItemClaims={...claims,[receipt]:true};},event:{action:'world-reward-dropped'}});
  },
  nearbyDrops(regionId,position,reach,accept=()=>true){
   if(!point(position)||!Number.isFinite(reach)||reach<0)return [];
   const s=state();
   return s.holdings.flatMap(h=>{
    const l=h.location;
    if(l.kind!=='world'||l.regionId!==regionId||!near(position,l.point,reach))return [];
    const r=record(s,h.itemRecordId);
    return accept(def(r.definitionId),r)?[{recordId:r.id,definitionId:r.definitionId,quantity:qty(r),point:{...l.point}}]:[];
   }).sort((a,b)=>Math.hypot(a.point.x-position.x,a.point.y-position.y,a.point.z-position.z)-
    Math.hypot(b.point.x-position.x,b.point.y-position.y,b.point.z-position.z)||a.recordId.localeCompare(b.recordId));
  },
  collectDrop({actorId=player,recordId,regionId,point:position,reach=1.6,slot,accept=()=>true}){
   if(!point(position)||!Number.isFinite(reach)||reach<0||slot!==undefined&&!slots.includes(slot))return fail('invalid_pickup');
   return change(s=>{
    const h=holding(s,recordId),r=record(s,recordId),l=h?.location;
    if(!r||!wallet(s,actorId)||actorId===worldOwner||l?.kind!=='world'||l.regionId!==regionId||
       !near(position,l.point,reach)||locked(s,recordId)>0||!accept(def(r.definitionId),r))return fail('unavailable');
    if(slot!==undefined&&(r.usageType!=='long_use'||r.wear===100||!fitsSlot(def(r.definitionId),slot)||
       s.holdings.some(h=>owns(h,actorId)&&h.location.kind==='equipped'&&h.location.slotId===slot)))return fail('invalid_equipment');
    h.ownerId=actorId;h.location=slot===undefined?location(actorId):{kind:'equipped',holderId:actorId,slotId:slot};
    return {ok:true,record:merge(s,r,actorId)};
   },{persist:true,event:{action:'world-item-collected',actorId}});
  },
  claimWorldReward(receipt,items){
   if(!validId(receipt)||!Array.isArray(items)||!items.length||items.some(([id,n])=>!def(id)||!safe(n,1)))return fail('invalid_reward');
   const claims=save.data.worldItemClaims??{};
   if(Object.hasOwn(claims,receipt))return fail('already_claimed');
   return change(s=>{
    for(const [id,n] of items)addTo(s,player,id,n);
    return {ok:true};
   },{persist:true,updateRoot:root=>{root.worldItemClaims={...claims,[receipt]:true};},event:{action:'world-reward'}});
  },
  acquiredAt(id){const t=save.data.itemAcquiredAt?.[id];return safe(t)?t:0},
  equipSingleDefinition(id){
   const d=def(id),slot=d?.preferredSlot;
   if(d?.kind!=='weapon'||!handSlots.includes(slot))return fail('invalid_equipment');
   return change(s=>{
    const candidate=r=>r.definitionId===id&&r.usageType==='long_use'&&r.wear!==100&&owns(holding(s,r.id),player)&&locked(s,r.id)===0;
    const r=s.records.find(r=>candidate(r)&&holding(s,r.id).location.kind==='equipped')??s.records.find(r=>candidate(r)&&available(holding(s,r.id),player));
    if(!r)return fail('not_owned');
    for(const h of s.holdings)if(owns(h,player)&&h.location.kind==='equipped'&&handSlots.includes(h.location.slotId)){
     if(locked(s,h.itemRecordId)>0)return fail('unavailable');
     h.location=location(player);
    }
    holding(s,r.id).location={kind:'equipped',holderId:player,slotId:slot};
    for(const o of s.offers)o.stockRecordIds=o.stockRecordIds.filter(x=>x!==r.id);
    return {ok:true,recordId:r.id,slot};
   },{persist:true,event:{action:'equipped',itemId:id,quantity:1}});
  },
  grantStarterItem(id){
   if(!def(id))return fail('invalid_item');
   const grants=save.data.starterItemGrants??{};
   if(Object.hasOwn(grants,id))return {ok:true,alreadyGranted:true};
   return change(s=>{if(!s.records.some(r=>r.definitionId===id&&owns(holding(s,r.id),player)))addTo(s,player,id,1);return {ok:true};},{persist:true,updateRoot:root=>{root.starterItemGrants={...grants,[id]:true};},event:{action:'starter-granted',itemId:id}});
  },
  equipDefinition(id,slot){const s=state(),current=equipped(slot);if(current?.definitionId===id)return {ok:true,recordId:current.id};const r=s.records.find(r=>r.definitionId===id&&r.usageType==='long_use'&&available(holding(s,r.id),player)&&free(s,r)>0&&r.wear!==100)??s.records.find(r=>r.definitionId===id&&r.usageType==='long_use'&&owns(holding(s,r.id),player)&&r.wear!==100);return r?equip(player,r.id,slot):fail('not_owned')},
  unequipDefinition(id){return change(s=>{for(const h of s.holdings)if(owns(h,player)&&h.location.kind==='equipped'&&record(s,h.itemRecordId)?.definitionId===id)h.location=location(player);return {ok:true}},{persist:true})},
  holdingsFor(actor){const s=state();return clone(s.holdings.filter(h=>h.ownerId===actor).map(h=>({holding:h,record:record(s,h.itemRecordId)})))},
  findAvailable(q){const s=state(),ids=new Set(findDefinitions(q).map(d=>d.id));if(!wallet(s,q.actorId))return [];return s.records.flatMap(r=>{if(r.usageType==='permanent'||!ids.has(r.definitionId)||r.quality<(q.minimumQuality??0)||free(s,r)<(q.quantity??1)||(q.minimumLevel!==undefined&&!(r.level>=q.minimumLevel))||(q.maximumWear!==undefined&&!(r.wear<=q.maximumWear))||(q.minimumGrade!==undefined&&(!grades.includes(q.minimumGrade)||grades.indexOf(r.grade)<grades.indexOf(q.minimumGrade))))return [];const h=holding(s,r.id);if(available(h,q.actorId))return [{recordId:r.id,source:'owned',unitPrice:0}];const o=s.offers.find(o=>o.stockRecordIds.includes(r.id));return o&&o.customerBuyPrice!==null&&r.quality>=(o.minimumQuality??0)&&o.customerBuyPrice<=(q.maximumUnitPrice??Infinity)&&wallet(s,q.actorId).balance>=o.customerBuyPrice*(q.quantity??1)?[{recordId:r.id,source:'market',merchantId:o.merchantId,unitPrice:o.customerBuyPrice}]:[]})},
  canUse(actor,rid,cap){const s=state(),r=record(s,rid);if(!r||!owns(holding(s,rid),actor))return fail('not_owned');if(r.wear===100)return fail('worn_out');return cap==='equip'&&r.usageType==='long_use'?{ok:true}:fail('unsupported')},
  buyDefinition:(merchant,id)=>tradeDefinition(merchant,id,'buy'),
  sellDefinition:(merchant,id)=>tradeDefinition(merchant,id,'sell')
 };
}
