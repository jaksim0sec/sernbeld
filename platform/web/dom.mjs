// The page around the picture. A phone lays the page out again whenever anything
// in it is written, even with the same text, so write only what has changed.
export const put=(node,key,value)=>{if(node[key]!==value)node[key]=value;};
const kept=new WeakMap();
// For styles and attributes, where reading the old value back is itself slow.
export function dress(node,key,value){
 let k=kept.get(node);if(!k)kept.set(node,k=new Map());if(k.get(key)===value)return;k.set(key,value);
 if(key.startsWith('--'))node.style.setProperty(key,value);else if(key.includes('-'))node.setAttribute(key,value);else node.style[key]=value;
}
// State written out for tests and tools. Every frame on the diagnostic pages;
// a player's page needs it only now and then.
export function createReport(node,always,every=250){
 const shown=new Map();let next=-Infinity,said;
 return {
  due(now,word=''){if(!always&&now<next&&word===said)return false;next=now+every;said=word;return true;},
  write(values){for(const k in values){const v=String(values[k]);if(shown.get(k)!==v||node.dataset[k]!==v){shown.set(k,v);node.dataset[k]=v;}}}
 };
}
// The size of the page, without asking the page for it every frame.
export const screenSize={width:innerWidth,height:innerHeight,read(){this.width=innerWidth;this.height=innerHeight;}};
addEventListener('resize',()=>screenSize.read());addEventListener('orientationchange',()=>setTimeout(()=>screenSize.read(),300));
