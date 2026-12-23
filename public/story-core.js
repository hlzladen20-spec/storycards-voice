// Logic behind "Hören & Nachsprechen", kept free of the page so it can be tested.

const CONTRACTIONS={"i'm":'i am',"you're":'you are',"we're":'we are',"they're":'they are',"it's":'it is',"that's":'that is',"there's":'there is',"don't":'do not',"doesn't":'does not',"didn't":'did not',"can't":'can not',"cannot":'can not',"won't":'will not',"isn't":'is not',"aren't":'are not',"wasn't":'was not',"weren't":'were not',"i'll":'i will',"we'll":'we will',"i've":'i have',"we've":'we have',"let's":'let us'};
const NUMBERS=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];

function tokens(word){
 const plain=String(word).normalize('NFKC').toLocaleLowerCase().replace(/[’‘]/g,"'").replace(/[^\p{L}\p{M}\p{N}']/gu,' ').trim();
 return plain.split(/\s+/).filter(Boolean).flatMap(part=>{
  const clean=part.replace(/^'+|'+$/g,'');
  if(CONTRACTIONS[clean])return CONTRACTIONS[clean].split(' ');
  if(/^\d+$/.test(clean) && NUMBERS[Number(clean)])return [NUMBERS[Number(clean)]];
  return clean?[clean.replace(/'/g,'')]:[];
 });
}

// Marks every word of the sentence that the speech recognition understood (longest common order).
export function compareSpeech(expected,heard){
 const words=String(expected).split(/\s+/).filter(Boolean);
 const wanted=words.flatMap((word,index)=>tokens(word).map(token=>({token,index})));
 const said=tokens(heard);
 const table=Array.from({length:wanted.length+1},()=>new Array(said.length+1).fill(0));
 for(let i=wanted.length-1;i>=0;i--)for(let j=said.length-1;j>=0;j--)table[i][j]=wanted[i].token===said[j]?table[i+1][j+1]+1:Math.max(table[i+1][j],table[i][j+1]);
 const missed=new Set();
 for(let i=0,j=0;i<wanted.length;){
  if(j<said.length && wanted[i].token===said[j]){i++;j++;}
  else if(j<said.length && table[i][j]===table[i][j+1])j++;
  else{missed.add(wanted[i].index);i++;}
 }
 const marked=words.map((text,index)=>({text,heard:!missed.has(index)}));
 const spoken=marked.filter((word,index)=>tokens(words[index]).length);
 return {words:marked,matched:spoken.filter(word=>word.heard).length,total:spoken.length};
}

export function repeatFeedback({matched,total}){
 if(total && matched===total)return 'Alles verstanden. Stark!';
 if(total && matched/total>=0.7)return `${matched} von ${total} Wörtern verstanden. Achte auf die markierten.`;
 return `${matched} von ${total} Wörtern verstanden. Hör noch einmal hin und sprich ganz ruhig.`;
}

export function quizFeedback(right,total){
 const share=total?right/total:0;
 if(share===1)return 'Du hast alles verstanden. Klasse!';
 if(share>=0.5)return 'Gut zugehört. Lies den Text, dann klärt sich der Rest.';
 return 'Das war noch knifflig. Hör sie ruhig noch einmal.';
}

export function storyLevel(level){
 return ['A1','A2','B1','B2'].includes(level)?level:['C1','C2'].includes(level)?'B2':'A2';
}

// A few of the learner's own words for the next story: still shaky and recently added first.
export function pickStoryWords(vocabulary,limit=6){
 const seen=new Set();
 return (Array.isArray(vocabulary?.words)?vocabulary.words:[])
  .map(word=>({word,back:String(word?.back||'').replace(/\([^)]*\)/g,'').replace(/\s+/g,' ').trim()}))
  .filter(({back})=>back && back.length<=40 && back.split(' ').length<=3 && !/[.!?;\/]/.test(back))
  .sort((a,b)=>Number(a.word.lastRating==='yes')-Number(b.word.lastRating==='yes') || (b.word.addedAt||0)-(a.word.addedAt||0))
  .filter(({back})=>{const key=back.toLocaleLowerCase();if(seen.has(key))return false;seen.add(key);return true;})
  .slice(0,limit).map(({back})=>back);
}

// Reads the story sentence by sentence through one audio element and loads ahead.
export function createStoryPlayer({sentences,fetchClip,audio,onChange=()=>{},urls=URL,schedule=setTimeout,cancel=clearTimeout,gap=500}){
 const clips=new Map();
 let index=0,playing=false,finished=false,single=false,token=0,timer=null,dead=false;
 const report=(state,error)=>onChange({state,index,total:sentences.length,error});
 function load(at){
  if(dead || at<0 || at>=sentences.length)return null;
  if(!clips.has(at)){
   const clip=Promise.resolve(fetchClip(sentences[at])).then(blob=>{const url=urls.createObjectURL(blob);if(dead)urls.revokeObjectURL(url);return url;});
   clip.catch(()=>clips.delete(at));
   clips.set(at,clip);
  }
  return clips.get(at);
 }
 function halt(){token++;cancel(timer);timer=null;audio.pause();}
 async function start(at){
  if(dead)return;
  halt();const mine=token;index=at;playing=true;finished=false;report('loading');
  try{
   const url=await load(index);if(mine!==token)return;
   audio.src=url;
   await audio.play();if(mine!==token)return;
   report('playing');
   if(!single){load(index+1)?.catch(()=>{});load(index+2)?.catch(()=>{});}
  }catch(error){if(mine!==token)return;playing=false;report('error',error);}
 }
 audio.onended=()=>{
  if(!playing)return;
  if(single){playing=false;report('paused');return;}
  if(index>=sentences.length-1){playing=false;finished=true;report('ended');return;}
  const mine=token;
  timer=schedule(()=>{if(mine===token)void start(index+1);},gap);
 };
 return {
  get index(){return index;},
  get playing(){return playing;},
  // Loads the first sentences early, so that the first tap can play at once.
  prepare(){const first=load(0);load(1)?.catch(()=>{});return first;},
  play(){single=false;return start(finished?0:index);},
  pause(){if(!playing)return;halt();playing=false;report('paused');},
  repeat(){single=false;return start(index);},
  restart(){single=false;return start(0);},
  skip(){single=false;if(index<sentences.length-1)return start(index+1);halt();playing=false;finished=true;report('ended');},
  playOne(at){single=true;return start(at);},
  stop(){halt();playing=false;},
  dispose(){
   halt();playing=false;dead=true;
   for(const clip of clips.values())clip.then(url=>urls.revokeObjectURL(url),()=>{});
   clips.clear();
  }
 };
}
