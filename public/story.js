// "Hören & Nachsprechen": listen to a short story, answer easy questions, repeat sentences aloud.
import {authenticatedFetch} from './authenticated-fetch.js';
import {interfaceIcon} from './interface-icons.js';
import {proficiencyView} from './proficiency.js';
import {setupWordTranslation} from './word-translation.js';
import {compareSpeech,repeatFeedback,quizFeedback,storyLevel,pickStoryWords,createStoryPlayer} from './story-core.js';

const LEVELS=[['A1','Leicht'],['A2','Einfach'],['B1','Mittel'],['B2','Schwerer']];
const ROUNDS=3;

const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
function button(className,label,onClick){const node=el('button',className,label);node.type='button';node.onclick=onClick;return node;}

async function errorText(response,fallback){
 const result=await response.json().catch(()=>({}));
 return result.error||fallback;
}
function toBase64(blob){
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]||'');reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
}

export function setupStory({entry,course,getVoice,getCoachName,getProfile,saveProfile,getVocabulary,onPractice=()=>{},onComplete=()=>{},onRepeat=()=>{},onOpen=()=>{},words,request=authenticatedFetch}){
 const panel=el('section','panel hidden story-screen');panel.id='story';
 const top=el('div','story-topbar');
 const back=button('icon-button','‹',()=>goBack());back.setAttribute('aria-label','Zurück');
 top.append(back,el('h2','','Hören & Nachsprechen'),el('span'));
 const view=el('div','story-view');
 const text=el('div','story-text');
 const nav=el('nav','bottom-nav');nav.setAttribute('aria-label','Hauptmenü');
 for(const [label,icon,target] of [['Home','home','homeNavButton'],['Trainer','cards','cardsNavButton'],['Statistiken','chart','progressNavButton'],['Profil','user','profileNavButton']]){
  const item=button('','',()=>document.getElementById(target).click());
  item.innerHTML=interfaceIcon(icon);item.append(el('small','',label));if(target==='cardsNavButton')item.className='active';nav.append(item);
 }
 panel.append(top,view,nav);
 document.querySelector('main.app').append(panel);
 // Tapping a word in the story text translates it and saves it, just like in a conversation.
 setupWordTranslation({messages:text,...words});

 let story=null,player=null,generation=null,recorder=null,stream=null,recordTimer=null,visit=0;
 const audio=new Audio();
 const open=()=>!panel.classList.contains('hidden');
 const goBack=()=>document.getElementById('cardsNavButton').click();

 function releaseMicrophone(){
  clearTimeout(recordTimer);
  if(recorder){recorder.ondataavailable=recorder.onstop=null;if(recorder.state!=='inactive')recorder.stop();recorder=null;}
  stream?.getTracks().forEach(track=>track.stop());stream=null;
 }
 function quiet(){visit++;releaseMicrophone();player?.stop();}
 function close(){
  if(!open())return;
  panel.classList.add('hidden');quiet();generation?.abort();generation=null;
 }
 // Any other screen that appears takes over, whichever button or gesture opened it.
 const screens=['home','practice','summary','cards','statistics','profile','vocabulary','cardChoice','cardLibrary'];
 const watcher=new MutationObserver(records=>{if(records.some(record=>!record.target.classList.contains('hidden')))close();});
 function watch(){
  for(const id of screens){const node=document.getElementById(id);if(node)watcher.observe(node,{attributes:true,attributeFilter:['class']});}
 }

 function show(...nodes){view.replaceChildren(...nodes);panel.scrollTop=0;window.scrollTo?.(0,0);}
 const eyebrow=label=>el('p','story-eyebrow',label);
 const status=label=>{const node=el('p','story-status',label||'');node.setAttribute('role','status');return node;};

 function settings(){
  const saved=getProfile().storySettings||{};
  return {minutes:saved.minutes===5?5:2,level:saved.level||storyLevel(proficiencyView(getProfile()).level)};
 }
 function choiceRow(label,options,selected,onSelect){
  const group=el('fieldset','story-choice');group.append(el('legend','',label));
  const row=el('div','story-choice-row');
  for(const [value,title,hint] of options){
   const item=button('story-chip','',()=>{for(const other of row.children)other.setAttribute('aria-pressed',String(other===item));onSelect(value);});
   item.append(el('strong','',title),el('small','',hint));item.setAttribute('aria-pressed',String(value===selected));row.append(item);
  }
  group.append(row);return group;
 }

 function setupScreen(message=''){
  quiet();
  const chosen=settings();
  show(
   el('p','story-lead',`${getCoachName()} erzählt dir eine kurze Geschichte, du hörst nur zu. Danach kommen vier leichte Fragen.`),
   choiceRow('Wie lange?',[[2,'2 Minuten','Kurz und gut'],[5,'5 Minuten','Richtig eintauchen']],chosen.minutes,value=>{chosen.minutes=value;}),
   choiceRow('Wie schwer?',LEVELS.map(([value,title])=>[value,title,value]),chosen.level,value=>{chosen.level=value;}),
   button('primary story-main','Geschichte erzählen',()=>generate(chosen)),
   status(message)
  );
 }

 async function generate(chosen){
  quiet();const mine=visit;
  generation?.abort();generation=new AbortController();
  show(el('div','story-orb story-orb-busy'),status(`${getCoachName()} denkt sich eine Geschichte aus …`),button('story-link','Abbrechen',()=>{generation?.abort();setupScreen();}));
  view.querySelector('.story-orb').innerHTML=interfaceIcon('headphones');
  const profile=getProfile();
  saveProfile({...profile,storySettings:{...chosen}});
  try{
   const response=await request('/api/story',{method:'POST',headers:{'Content-Type':'application/json'},signal:generation.signal,
    body:JSON.stringify({language:course.target,level:chosen.level,minutes:chosen.minutes,words:pickStoryWords(getVocabulary()),recent:(profile.storyTitles||[]).slice(-5)})});
   if(!response.ok)throw Error(await errorText(response,'Die Geschichte konnte nicht erstellt werden.'));
   const result=await response.json();
   if(mine!==visit)return;
   story=result;
   saveProfile({...getProfile(),storyTitles:[...(getProfile().storyTitles||[]),story.title].slice(-8)});
   createPlayer();
   // A failing first clip still opens the story; playing it offers a retry and a skip.
   await player.prepare().catch(()=>{});
   if(mine!==visit)return;
   listenScreen();
  }catch(error){
   if(mine!==visit || error.name==='AbortError')return;
   setupScreen(error.message||'Das hat nicht geklappt. Bitte erneut versuchen.');
  }
 }

 function createPlayer(){
  player?.dispose();
  const voice=getVoice();
  player=createStoryPlayer({sentences:story.sentences,audio,onChange:change=>playerChanged?.(change),fetchClip:async sentence=>{
   for(let attempt=0;;attempt++){
    const response=await request('/api/card-speech',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:sentence.text,language:course.target,voice})});
    if(response.ok)return response.blob();
    if(attempt>=1)throw Error(await errorText(response,`${getCoachName()} kann diesen Satz gerade nicht vorlesen.`));
    await new Promise(resolve=>setTimeout(resolve,response.status===429?5000:600));
   }
  }});
 }
 let playerChanged=null;

 function listenScreen(){
  quiet();
  const orb=el('div','story-orb');orb.innerHTML=interfaceIcon('headphones');
  const bar=el('progress','story-progress');bar.max=story.sentences.length;bar.value=0;
  const info=status(`${story.sentences.length} Sätze · Lehn dich zurück und hör zu.`);
  const main=button('primary story-main','▶ Anhören',()=>player.playing?player.pause():player.play());
  const row=el('div','story-row');
  row.append(button('story-secondary','↺ Satz nochmal',()=>player.repeat()),button('story-secondary','Von vorn',()=>player.restart()));
  const skip=button('story-secondary story-skip','Diesen Satz überspringen',()=>player.skip());skip.hidden=true;
  const quiz=button('story-link','Zu den Fragen',()=>quizScreen(0,0));
  playerChanged=({state,index,total,error})=>{
   orb.classList.toggle('story-orb-busy',state==='playing');
   main.textContent=state==='playing'||state==='loading'?'❚❚ Pause':state==='ended'?'↺ Noch einmal hören':'▶ Weiterhören';
   skip.hidden=state!=='error';
   main.className=state==='ended'?'story-secondary':'primary story-main';
   bar.value=state==='ended'?total:index+(state==='playing'?1:0);
   if(state==='ended'){info.textContent='Fertig gehört. Was hast du verstanden?';quiz.className='primary story-main';onPractice();}
   else if(state==='error')info.textContent=error?.name==='NotAllowedError'?'Bitte tippe noch einmal auf Weiterhören.':error?.message||'Der Satz konnte nicht vorgelesen werden.';
   else info.textContent=`Satz ${index+1} von ${total}`;
  };
  show(eyebrow('Nur zuhören'),el('h3','story-title',story.title),orb,bar,info,main,row,skip,quiz);
 }

 function quizScreen(at,right){
  quiet();playerChanged=null;
  if(at>=story.questions.length){resultScreen(right);return;}
  const question=story.questions[at];
  const options=el('div','story-options'),feedback=status('');
  const next=button('primary story-main',at===story.questions.length-1?'Ergebnis ansehen':'Weiter',()=>quizScreen(at+1,score));
  let score=right,answered=false;next.hidden=true;
  question.options.forEach((label,index)=>{
   options.append(button('story-option',label,event=>{
    if(answered)return;answered=true;
    const correct=index===question.correct;if(correct)score++;
    options.children[question.correct].classList.add('right');
    if(!correct)event.currentTarget.classList.add('wrong');
    for(const item of options.children)item.disabled=true;
    feedback.textContent=correct?'Richtig!':'Nicht ganz. Die grüne Antwort stimmt.';
    next.hidden=false;
   }));
  });
  show(eyebrow(`Frage ${at+1} von ${story.questions.length}`),el('h3','story-title',question.question),options,feedback,next);
 }

 function resultScreen(right){
  onPractice();
  onComplete();
  show(
   eyebrow(story.title),
   el('p','story-score',`${right} von ${story.questions.length}`),
   el('p','story-lead',quizFeedback(right,story.questions.length)),
   button('primary story-main','Sätze nachsprechen',()=>shadowScreen(0)),
   button('story-secondary','Geschichte lesen',()=>readScreen()),
   button('story-secondary','Noch einmal hören',()=>{listenScreen();void player.restart();}),
   button('story-link','Neue Geschichte',()=>setupScreen())
  );
 }

 function readScreen(){
  quiet();
  text.replaceChildren(...story.sentences.map((sentence,index)=>{
   const line=el('div','story-line');
   const translation=el('p','story-translation',sentence.translation);translation.hidden=true;
   const tools=el('div','story-line-tools');
   const toggle=button('story-mini','Deutsch',()=>{translation.hidden=!translation.hidden;toggle.setAttribute('aria-pressed',String(!translation.hidden));});
   toggle.setAttribute('aria-pressed','false');
   const hear=button('story-mini','♫ Hören',()=>player.playOne(index));
   tools.append(hear,toggle);
   line.append(el('p','message',sentence.text),translation,tools);
   return line;
  }));
  const info=status('');
  playerChanged=({state,error})=>{info.textContent=state==='error'?error?.message||'Der Satz konnte nicht vorgelesen werden.':'';};
  show(eyebrow('Tippe auf ein Wort, das du nicht kennst'),el('h3','story-title',story.title),text,info,
   button('primary story-main','Sätze nachsprechen',()=>shadowScreen(0)),button('story-link','Neue Geschichte',()=>setupScreen()));
 }

 let repeated=0;
 function shadowScreen(at){
  quiet();const mine=visit;
  if(at===0)repeated=0;
  if(at>=story.practice.length){
   playerChanged=null;
   show(el('p','story-score','Geschafft!'),el('p','story-lead',`${repeated} von ${story.practice.length} Sätzen laut nachgesprochen.`),
    button('primary story-main','Neue Geschichte',()=>setupScreen()),button('story-secondary','Geschichte lesen',()=>readScreen()),button('story-link','Zum Trainer',goBack));
   return;
  }
  const index=story.practice[at],sentence=story.sentences[index];
  let round=1,busy=false,counted=false;
  const counter=eyebrow('');
  const count=()=>{counter.textContent=`Satz ${at+1} von ${story.practice.length} · Durchgang ${Math.min(round,ROUNDS)} von ${ROUNDS}`;};
  const line=el('p','story-sentence',sentence.text);
  const info=status('Erst hören, dann laut nachsprechen.');
  const hear=button('story-secondary','♫ Anhören',()=>player.playOne(index));
  const record=button('primary story-main story-record','🎙 Nachsprechen',()=>recorder?stopRecording():startRecording());
  const next=button('story-link','Überspringen',()=>shadowScreen(at+1));
  playerChanged=({state,error})=>{if(state==='error')info.textContent=error?.message||'Der Satz konnte nicht vorgelesen werden.';};

  async function startRecording(){
   if(busy)return;busy=true;player.stop();
   try{
    if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)throw Error('Die Mikrofonaufnahme wird auf diesem Gerät nicht unterstützt.');
    const granted=await navigator.mediaDevices.getUserMedia({audio:true});
    if(mine!==visit){granted.getTracks().forEach(track=>track.stop());return;}
    stream=granted;const chunks=[];
    recorder=new MediaRecorder(stream);
    recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
    recorder.onstop=()=>{const mime=recorder?.mimeType||'audio/webm';releaseMicrophone();void check(new Blob(chunks,{type:mime}),mime);};
    recorder.start();
    record.textContent='■ Fertig';record.classList.add('recording');info.textContent='Ich höre zu – sprich den Satz.';
    recordTimer=setTimeout(stopRecording,20000);
   }catch(error){
    releaseMicrophone();
    info.textContent=error.name==='NotAllowedError'?'Bitte erlaube StoryCards das Mikrofon.':error.message;
   }finally{busy=false;}
  }
  function stopRecording(){clearTimeout(recordTimer);if(recorder&&recorder.state!=='inactive')recorder.stop();}

  async function check(blob,mime){
   busy=true;record.disabled=true;record.classList.remove('recording');record.textContent='Wird geprüft …';
   try{
    const response=await request('/api/shadow-answer',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(40000),body:JSON.stringify({language:course.target,audio:await toBase64(blob),mime})});
    if(!response.ok)throw Error(await errorText(response,'Die Aufnahme konnte nicht geprüft werden.'));
    const {heard}=await response.json();
    if(mine!==visit)return;
    const result=compareSpeech(sentence.text,heard);
    line.replaceChildren(...result.words.flatMap((word,position)=>[...(position?[' ']:[]),el('span',word.heard?'story-heard':'story-missed',word.text)]));
    info.textContent=repeatFeedback(result);
    round++;count();onPractice();
    // Each sentence counts once for the daily goal, as soon as something of it was understood.
    if(!counted&&result.words.some(word=>word.heard)){counted=true;repeated++;onRepeat();}
    next.textContent=at===story.practice.length-1?'Abschließen':'Nächster Satz';
    if(round>ROUNDS){next.className='primary story-main';record.className='story-secondary story-record';}
   }catch(error){if(mine===visit)info.textContent=error.message||'Die Aufnahme konnte nicht geprüft werden.';}
   finally{if(mine===visit){busy=false;record.disabled=false;record.textContent=round>1?'🎙 Noch einmal':'🎙 Nachsprechen';}}
  }

  count();
  show(counter,line,el('p','story-translation',sentence.translation),hear,record,info,next);
 }

 entry.onclick=()=>{
  onOpen();
  for(const id of screens)document.getElementById(id)?.classList.add('hidden');
  document.body.classList.remove('in-conversation');
  // Records from hiding the screens above must not close the panel we are opening.
  watcher.takeRecords();watch();
  panel.classList.remove('hidden');
  if(story)resumeScreen();else setupScreen();
 };
 function resumeScreen(){
  quiet();playerChanged=null;
  show(el('p','story-lead',`Deine letzte Geschichte „${story.title}“ ist noch da.`),
   button('primary story-main','Neue Geschichte',()=>setupScreen()),
   button('story-secondary','Noch einmal hören',()=>{listenScreen();void player.restart();}),
   button('story-secondary','Sätze nachsprechen',()=>shadowScreen(0)),
   button('story-secondary','Geschichte lesen',()=>readScreen()));
 }
 return {close,isOpen:open,dispose(){quiet();watcher.disconnect();player?.dispose();panel.remove();}};
}
