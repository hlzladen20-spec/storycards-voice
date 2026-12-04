import {authenticatedFetch as fetch} from './authenticated-fetch.js';
import {conversationWordKey,requestVocabularySuggestions,vocabularyRequest} from './vocabulary-suggestions.js';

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

export function setupWordTranslation({messages,language,hasSaved,saveWord,request=fetch}){
  const cache=new Map(),pendingSaves=new Map(),selections=new WeakMap();
  messages.querySelectorAll('.message').forEach(prepare);
  new MutationObserver(() => messages.querySelectorAll('.message').forEach(prepare)).observe(messages,{childList:true});
  messages.addEventListener('click',async event=>{
    const word=event.target.closest('.chat-word');if(!word)return;
    const message=word.closest('.message'),sentence=message.dataset.sentence,selected=word.textContent,offset=Number(word.dataset.offset);
    const key=JSON.stringify([sentence,selected,offset]);
    let panel=message.querySelector('.word-translation');
    if(!panel){panel=document.createElement('div');panel.className='word-translation';message.append(panel);}
    const status=document.createElement('span');status.setAttribute('role','status');status.textContent=`${selected} → wird übersetzt …`;
    const button=document.createElement('button');button.type='button';button.className='word-translation-save';button.textContent='Zu meinen Vokabeln';
    const isCurrent=()=>selections.get(message)===status;
    selections.set(message,status);panel.replaceChildren(status);
    try{
      let meaning=cache.get(key);
      if(!meaning){
        const response=await request('/api/translate-word',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(20000),body:JSON.stringify({language,word:selected,sentence:sentence.length<=2000?sentence:sentence.slice(Math.max(0,offset-800),Math.max(0,offset-800)+2000)})});
        const data=await response.json();
        if(!response.ok||typeof data.translation!=='string'||!data.translation.trim())throw Error();
        meaning=data.translation.trim();cache.set(key,meaning);
      }
      if(!isCurrent())return;
      const translated=`${selected} → ${meaning}`;
      status.textContent=translated;
      const saved=()=>{status.textContent=translated+' · gespeichert';button.textContent='✓ In meinen Vokabeln';button.disabled=true;};
      const add=async()=>{
        button.disabled=true;button.textContent='Wird hinzugefügt …';
        const saveKey=conversationWordKey(selected,meaning);
        try{
          if(!hasSaved(selected,meaning)){
            let task=pendingSaves.get(saveKey);
            if(!task){
              const input=vocabularyRequest({word:selected,context:contextForWord(sentence,offset,selected,meaning)});
              task=requestVocabularySuggestions(input,language,{request,signal:AbortSignal.timeout(30000)})
                .then(([draft])=>saveWord(selected,meaning,draft)).finally(()=>pendingSaves.delete(saveKey));
              pendingSaves.set(saveKey,task);
            }
            await task;
          }
          if(isCurrent())saved();
        }catch{
          if(isCurrent()){status.textContent=translated+' · Speichern gerade nicht möglich.';button.textContent='Erneut versuchen';button.disabled=false;}
        }
      };
      button.onclick=add;
      panel.append(button);
      if(hasSaved(selected,meaning))saved();
      else if(pendingSaves.has(conversationWordKey(selected,meaning)))void add();
    }catch{
      if(isCurrent())status.textContent='Übersetzung gerade nicht verfügbar. Tippe das Wort erneut an.';
    }
  });
}
