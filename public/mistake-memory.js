// Corrections after a conversation, and the memory of mistakes that come back.
// The server imports the cleaning functions too, so only the render functions may touch the page.
export const MISTAKE_CATEGORIES=Object.freeze({article:'Artikel',tense:'Zeitform',word_order:'Satzbau',preposition:'Präposition',word_choice:'Wortwahl',grammar:'Grammatik'});
export const MISTAKE_STATUS=Object.freeze({often:'Kommt öfter',new:'Neu',mastered:'Sitzt ✓'});
const MASTERED_AFTER=2,MAX_KEPT=30,MAX_KNOWN=12;

const text=(value,max)=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,max):'';
const words=value=>String(value||'').toLowerCase().replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}']+/gu,' ').trim();
// Only accept quotes of at least two words that the learner really said: speech the model made up is dropped.
function saidByLearner(quote,transcript){
 const wanted=words(quote);
 return wanted.includes(' ')&&(Array.isArray(transcript)?transcript:[]).some(turn=>turn?.role==='learner'&&` ${words(turn.text)} `.includes(` ${wanted} `));
}

export function cleanCorrections(raw,transcript){
 const seen=new Set();
 return (Array.isArray(raw)?raw:[]).flatMap(item=>{
  const original=text(item?.original,200),better=text(item?.better,200),why=text(item?.why,200),pattern=text(item?.pattern,60),id=words(pattern);
  // A difference in punctuation or capitals only comes from speech recognition, not from the learner.
  if(!id||!why||!better||words(original)===words(better)||seen.has(id)||!saidByLearner(original,transcript))return [];
  seen.add(id);
  return [{kind:(item.type||item.kind)==='style'?'style':'error',category:Object.hasOwn(MISTAKE_CATEGORIES,item.category)?item.category:'grammar',pattern,original,better,why}];
 }).slice(0,4);
}

export function cleanKnownMistakes(raw){
 return (Array.isArray(raw)?raw:[]).flatMap(item=>{
  const pattern=text(item?.pattern,60),better=text(item?.better,200);
  return words(pattern)?[{pattern,better}]:[];
 }).slice(0,MAX_KNOWN);
}

export function cleanCorrectUses(raw,known,transcript){
 const patterns=new Map(cleanKnownMistakes(known).map(item=>[words(item.pattern),item.pattern])),seen=new Set();
 return (Array.isArray(raw)?raw:[]).flatMap(item=>{
  const id=words(item?.pattern),quote=text(item?.quote,200);
  if(!patterns.has(id)||seen.has(id)||!saidByLearner(quote,transcript))return [];
  seen.add(id);
  return [{pattern:patterns.get(id),quote}];
 });
}

function cleanMemory(memory){
 return (Array.isArray(memory)?memory:[]).filter(item=>item&&words(item.pattern)&&typeof item.better==='string').map(item=>({...item,talks:Math.max(1,Number(item.talks)||1),right:Math.max(0,Number(item.right)||0),seen:Number(item.seen)||0}));
}
export function mistakeStatus(entry){return entry.right>=MASTERED_AFTER?'mastered':entry.talks>=2?'often':'new';}
const rank={often:0,new:1,mastered:2};
export function sortedMistakes(memory){
 return cleanMemory(memory).sort((a,b)=>rank[mistakeStatus(a)]-rank[mistakeStatus(b)]||b.talks-a.talks||b.seen-a.seen);
}
export function openMistakes(memory,limit=3){return sortedMistakes(memory).filter(item=>mistakeStatus(item)!=='mastered').slice(0,limit);}
export function knownMistakes(memory){return openMistakes(memory,MAX_KNOWN).map(({pattern,better})=>({pattern,better}));}
export function removeMistake(memory,pattern){return cleanMemory(memory).filter(item=>words(item.pattern)!==words(pattern));}

// `talk` names one conversation, so evaluating it again after "Weiter sprechen" does not count twice.
export function rememberMistakes(memory,{corrections=[],usedCorrectly=[]}={},{talk,now=Date.now()}={}){
 const entries=new Map(cleanMemory(memory).map(item=>[words(item.pattern),item]));
 for(const correction of Array.isArray(corrections)?corrections:[]){
  const id=words(correction?.pattern);
  if(!id||correction.kind!=='error')continue;
  const before=entries.get(id),{pattern,category,original,better,why}=correction;
  entries.set(id,{pattern:before?.pattern||pattern,category,original,better,why,talks:before?before.talks+(before.talk===talk?0:1):1,talk,right:0,rightTalk:'',seen:now});
 }
 for(const use of Array.isArray(usedCorrectly)?usedCorrectly:[]){
  const entry=entries.get(words(use?.pattern));
  if(!entry||entry.talk===talk||entry.rightTalk===talk)continue;
  entry.right+=1;entry.rightTalk=talk;
 }
 // When the list is full, mastered and long unseen entries go first.
 return [...entries.values()].sort((a,b)=>rank[mistakeStatus(a)]-rank[mistakeStatus(b)]||b.seen-a.seen).slice(0,MAX_KEPT);
}

function node(tag,content,className){
 const element=document.createElement(tag);element.textContent=content;
 if(className)element.className=className;
 return element;
}
function sentences(entry){
 const list=node('div','',entry.kind==='style'?'mistake-sentences mistake-style':'mistake-sentences');
 const before=node('p','','mistake-before'),after=node('p','','mistake-after');
 before.append(node('span','Du'),node('q',entry.original));
 after.append(node('span',entry.kind==='style'?'Natürlicher':'Richtig'),node('q',entry.better));
 list.append(before,after,node('p',entry.why,'mistake-why'));
 return list;
}

export function renderCorrections(host,corrections){
 host.replaceChildren();host.hidden=!corrections?.length;
 if(host.hidden)return;
 host.append(node('h3','Deine Korrekturen'));
 for(const correction of corrections){
  const card=node('article','','mistake-card'),head=node('div','','mistake-head');
  head.append(node('strong',correction.pattern),node('span',correction.kind==='style'?'Stil':MISTAKE_CATEGORIES[correction.category]||'Grammatik','mistake-chip'));
  card.append(head,sentences(correction));host.append(card);
 }
 if(corrections.some(item=>item.kind==='error'))host.append(node('p','Die App merkt sich deine Fehler. Du findest sie unter „Statistik“.','mistake-note'));
}

export function renderMistakeMemory(host,memory,{onRemove=()=>{}}={}){
 const entries=sortedMistakes(memory);
 host.replaceChildren();host.hidden=!entries.length;
 if(host.hidden)return;
 host.append(node('h3','Deine häufigsten Fehler'),node('p','Aus deinen Gesprächen. „Sitzt“ heißt: in zwei späteren Gesprächen richtig benutzt.','mistake-note'));
 const row=entry=>{
  const status=mistakeStatus(entry),card=node('details','',`mistake-card mistake-${status}`),head=node('summary','');
  head.append(node('strong',entry.pattern),node('span',MISTAKE_STATUS[status],'mistake-chip'),node('small',`${MISTAKE_CATEGORIES[entry.category]||'Grammatik'} · in ${entry.talks} ${entry.talks===1?'Gespräch':'Gesprächen'}`));
  const remove=node('button','Aus der Liste entfernen','ghost mistake-remove');remove.type='button';remove.onclick=()=>onRemove(entry.pattern);
  card.append(head,sentences(entry),remove);
  return card;
 };
 for(const entry of entries.slice(0,5))host.append(row(entry));
 if(entries.length>5){
  const more=node('details','','mistake-more');more.append(node('summary',`${entries.length-5} weitere anzeigen`),...entries.slice(5).map(row));host.append(more);
 }
}
