import {authenticatedFetch as fetch} from './authenticated-fetch.js';
import {conversationWordKey} from './vocabulary-suggestions.js';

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
  const prefix=meaning.replace(/\s+/g,' ').trim().slice(0,55)+' · ';
  const length=160-prefix.length;
  const start=Math.max(0,Math.min(offset-Math.floor((length-word.length)/2),sentence.length-length));
  return prefix+sentence.slice(start,start+length);
}

export function setupWordTranslation({messages,language,wordStatus,queueWord,request=fetch}){
  const cache=new Map(),selections=new WeakMap(),updates=new WeakMap();
  messages.querySelectorAll('.message').forEach(prepare);
  new MutationObserver(() => messages.querySelectorAll('.message').forEach(prepare)).observe(messages,{childList:true});
  document.addEventListener('storycards-conversation-word-saved',event=>{
    for(const panel of messages.querySelectorAll('.word-translation')){
      const current=updates.get(panel);if(current?.key===event.detail)current.refresh();
    }
  });
  messages.addEventListener('click',async event=>{
    const word=event.target.closest('.chat-word');if(!word)return;
    const message=word.closest('.message'),sentence=message.dataset.sentence,selected=word.textContent,offset=Number(word.dataset.offset);
    const key=JSON.stringify([sentence,selected,offset]);
    let panel=message.querySelector('.word-translation');
    if(!panel){panel=document.createElement('div');panel.className='word-translation';message.append(panel);}
    const status=document.createElement('span');status.setAttribute('role','status');status.textContent=`${selected} → wird übersetzt …`;
    const button=document.createElement('button');button.type='button';button.className='word-translation-save';button.textContent='Zu meinen Vokabeln';
    const isCurrent=()=>selections.get(message)===status;
    selections.set(message,status);updates.delete(panel);panel.replaceChildren(status);
    try{
      let lookup=cache.get(key);
      if(!lookup){
        const response=await request('/api/translate-word',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(20000),body:JSON.stringify({language,word:selected,sentence:sentence.length<=2000?sentence:sentence.slice(Math.max(0,offset-800),Math.max(0,offset-800)+2000)})});
        const data=await response.json();
        if(!response.ok||typeof data.translation!=='string'||!data.translation.trim())throw Error();
        lookup={meaning:data.translation.trim(),example:data.example};cache.set(key,lookup);
      }
      const {meaning,example}=lookup;
      if(!isCurrent())return;
      const translated=`${selected} → ${meaning}`;
      const saveKey=conversationWordKey(selected,meaning);
      const refresh=()=>{
        const current=wordStatus(saveKey);
        status.textContent=translated+(current==='saved'?' · gespeichert':current==='pending'?' · gespeichert, Beispielsatz folgt':'');
        button.textContent=current==='pending'?'Wort gemerkt · Satz in Vorbereitung':current?'✓ In meinen Vokabeln':'Zu meinen Vokabeln';
        button.disabled=Boolean(current);
      };
      button.onclick=()=>{
        try{
          queueWord(selected,meaning,contextForWord(sentence,offset,selected,meaning),example);
          refresh();
        }catch{
          if(isCurrent()){status.textContent=translated+' · Speichern gerade nicht möglich.';button.textContent='Erneut versuchen';button.disabled=false;}
        }
      };
      updates.set(panel,{key:saveKey,refresh});
      panel.append(button);
      refresh();
    }catch{
      if(isCurrent())status.textContent='Übersetzung gerade nicht verfügbar. Tippe das Wort erneut an.';
    }
  });
}
