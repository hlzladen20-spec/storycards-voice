import {authenticatedFetch as fetch} from './authenticated-fetch.js';
import {conversationWordKey,conversationContextKey} from './vocabulary-suggestions.js';

function prepare(message) {
  if (message.dataset.wordsReady) return;
  message.dataset.wordsReady = 'true';
  let bubble = message.classList.contains('coach') ? message.querySelector(':scope > span') : message;
  if (!bubble) return;
  if (bubble === message) { bubble = document.createElement('span'); bubble.textContent = message.textContent; message.replaceChildren(bubble); }
  const sentence = bubble.textContent;
  message.dataset.sentence = sentence;
  const fragment = document.createDocumentFragment();
  let offset=0;
  for (const part of sentence.split(/(\p{L}[\p{L}\p{M}]*(?:['’]\p{L}[\p{L}\p{M}]*)*)/u)) {
    if (/^\p{L}/u.test(part)) {
      const word = document.createElement('button'); word.type = 'button'; word.className = 'chat-word'; word.textContent = part;
      word.dataset.offset=String(offset);word.setAttribute('aria-label', `${part} übersetzen`); fragment.append(word);
    }
    else fragment.append(document.createTextNode(part));
    offset+=part.length;
  }
  bubble.replaceChildren(fragment);
}
function contextForWord(sentence,offset,word,meaning){
  const prefix=meaning?meaning.replace(/\s+/g,' ').trim().slice(0,55)+' · ':'';
  const length=160-prefix.length;
  const start=Math.max(0,Math.min(offset-Math.floor((length-word.length)/2),sentence.length-length));
  return prefix+sentence.slice(start,start+length);
}

export function setupWordTranslation({messages,language,wordStatus,queueWord,removeWord,request=fetch}){
  const cache=new Map(),selections=new WeakMap(),updates=new WeakMap();
  // Cards this conversation created (they can be taken back) and words taken back.
  const created=new Map(),dismissed=new Set();
  messages.querySelectorAll('.message').forEach(prepare);
  new MutationObserver(() => messages.querySelectorAll('.message').forEach(prepare)).observe(messages,{childList:true});
  document.addEventListener('storycards-conversation-word-saved',()=>{
    for(const panel of messages.querySelectorAll('.word-translation')){
      updates.get(panel)?.();
    }
  });
  messages.addEventListener('click',async event=>{
    const word=event.target.closest('.chat-word');if(!word)return;
    const message=word.closest('.message'),sentence=message.dataset.sentence,selected=word.textContent,offset=Number(word.dataset.offset);
    const key=JSON.stringify([sentence,selected,offset]);
    let panel=message.querySelector('.word-translation');
    if(!panel){panel=document.createElement('div');panel.className='word-translation';message.append(panel);}
    const status=document.createElement('span');status.setAttribute('role','status');status.textContent=`${selected} → wird übersetzt …`;
    const isCurrent=()=>selections.get(message)===status;
    selections.set(message,status);updates.delete(panel);panel.replaceChildren(status);
    const excerpt=contextForWord(sentence,offset,selected,'');
    const contextKey=conversationContextKey(selected,excerpt);
    async function translate(){
     panel.replaceChildren(status);updates.delete(panel);status.textContent=`${selected} → wird übersetzt …`;
     let failure='';
     let meaning='',example;
     try{
      let lookup=cache.get(key);
      if(!lookup){
        const response=await request('/api/translate-word',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(45000),body:JSON.stringify({language,word:selected,sentence:sentence.length<=2000?sentence:sentence.slice(Math.max(0,offset-800),Math.max(0,offset-800)+2000)})});
        const data=await response.json();
        if(!response.ok||typeof data.translation!=='string'||!data.translation.trim())throw Object.assign(Error(),{status:response.status});
        lookup={meaning:data.translation.trim(),example:data.example};cache.set(key,lookup);
      }
      ({meaning,example}=lookup);
     }catch(error){
      failure=error.status===401?'Bitte melde dich erneut an.':'Übersetzung gerade nicht verfügbar.';
     }
      if(!isCurrent())return;
      const translated=meaning?`${selected} → ${meaning}`:`${selected} · ${failure}`;
      const button=document.createElement('button');button.type='button';button.className='word-translation-save';
      const stored=()=>wordStatus(contextKey)||(meaning&&wordStatus(conversationWordKey(selected,meaning)));
      const takeBack=()=>Boolean(removeWord&&created.has(key)&&stored());
      const refresh=()=>{
        const current=stored();
        status.textContent=translated+(current==='saved'?' · im Vokabeltrainer':current==='pending'?' · gespeichert, Beispielsatz folgt':'');
        button.textContent=takeBack()?'Wieder entfernen':current?'✓ In meinen Vokabeln':'Zu meinen Vokabeln';
        button.disabled=Boolean(current)&&!takeBack();
      };
      const save=()=>{
        try{
          const id=queueWord(selected,meaning,contextForWord(sentence,offset,selected,meaning),example,contextKey);
          if(id)created.set(key,id);
          dismissed.delete(key);
          refresh();
        }catch(error){
          if(!isCurrent())return;
          if(stored()){refresh();return;}
          const reason=error.name==='QuotaExceededError'?'Der Gerätespeicher für StoryCards ist voll. Sichere deinen Lernstand unter „Konto & Sicherung“.':error.name==='SecurityError'?'Dein Browser erlaubt StoryCards gerade keinen Gerätespeicher.':'Das Wort konnte auf diesem Gerät nicht gespeichert werden.';
          status.textContent=translated+' · '+reason;button.textContent='Erneut versuchen';button.disabled=false;
        }
      };
      button.onclick=()=>{
        if(!takeBack()){save();return;}
        try{removeWord(created.get(key));created.delete(key);dismissed.add(key);refresh();}
        catch{status.textContent=translated+' · Entfernen hat gerade nicht geklappt.';}
      };
      updates.set(panel,refresh);
      panel.append(button);
      if(failure){
        const retry=document.createElement('button');retry.type='button';retry.className='word-translation-save';
        retry.textContent='Übersetzung erneut laden';retry.onclick=translate;panel.append(retry);
      }
      refresh();
      if(meaning&&!stored()&&!dismissed.has(key))save();
    }
    await translate();
  });
}
