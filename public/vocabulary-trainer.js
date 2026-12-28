import {availablePracticeSentences,addPracticeSentences} from './everyday-sentences.js';
import {LANGUAGE_COURSES} from './language-courses.js';
import {initialVocabulary,personalVocabulary,importConversationVocabulary,addVocabulary,vocabularyLesson,additionalVocabularyLesson,hasMoreVocabulary,rateVocabulary,finishVocabulary,vocabularyProgress,knownWords,vocabularyKnown,vocabularyNeedsRepeat,vocabularyTotalMs,setVocabularySettings,VOCABULARY_SECONDS} from './vocabulary.js';
import {vocabularyIcon} from './card-vocabulary.js';
import {calendarDayKey} from './learning-streak.js';
import {confirmDialog} from './app-dialog.js';
import {setupVocabularyCreator} from './vocabulary-creator.js';
import {addSuggestedVocabulary,conversationWordStatus,finishConversationVocabulary,queueAssessmentSentence,queueConversationVocabulary,requestAnotherSentence,requestAssessmentSentence,requestVocabularySuggestions,restorePendingConversationWords,saveAssessmentSentence,sentenceRetryDelay,withAnotherSentence} from './vocabulary-suggestions.js';
import {removeVocabulary} from './vocabulary.js';
import {vocabularySessionSeconds} from './vocabulary.js';
import {isVocabularyAssessment,personalVocabularyRound,vocabularyCandidates,vocabularyRoundProgress,vocabularyDailyProgress,vocabularyRecallTarget} from './vocabulary.js';
import {reviewIntervalLabel} from '../lib/review-scheduler.js';
import {vocabularyMode,setVocabularyMode,prepareVocabularyQuestion,vocabularyQuestion,isSingleWord,revealSpeech} from './vocabulary-directions.js';
import {dailyAmount} from './quick-learning.js';
import {activateVocabularyCollection,collectionLabel} from './vocabulary-collections.js';
import {setupVocabularyCoursePicker} from './vocabulary-course-picker.js';
import {englishVocabularyForm} from './vocabulary-english-form.js';
import {fixKnownCardTranslations} from './card-translation-fixes.js';

export function newVocabularyLabel(words){
 const count=words.filter(word=>!word.courseId&&!word.conversationExamplePending&&!word.attempts).length;
 if(count===1)return 'Noch 1 neue Vokabel zu entdecken';
 if(count>1)return 'Noch '+count+' neue Vokabeln zu entdecken';
 if(words.some(word=>word.conversationExamplePending))return 'Beispielsatz in Vorbereitung';
 return words.some(word=>!word.courseId)?'Alle deine Vokabeln schon einmal geübt':'';
}

export function setupVocabularyTrainer({storage,onOpen,onPractice=()=>{},onChange=()=>{},onDelete=()=>{},getCards=()=>[],getQuickMode=()=>false,exactTarget=false,speech,course=LANGUAGE_COURSES.en}) {
 const coach=()=>speech?.name?.()||'Emma';
 const trainerState=value=>{
  const saved=restorePendingConversationWords(personalVocabulary(value||initialVocabulary()));
  return {...saved,words:fixKnownCardTranslations(saved.words,course.target),...(exactTarget?{fillDailyLimit:true}:{})};
 };
 let state=trainerState(storage.load('vocabulary',null)),answerCard=null,lastTick=Date.now(),deleting=false,spokenId=null,coursePicker=null,managementLimit=100;
 let sentenceController=null,sentenceTimer=null,pageSuspended=false,sentenceStorageFailed=false;
 let sampleController=null,sampleFailures=0;const sampleSkipped=new Set();
 let anotherController=null,anotherId=null;
 state={...state,totalActiveMs:vocabularyTotalMs(state)};
 const panel=document.createElement('section');panel.id='vocabulary';panel.className='panel hidden vocabulary-trainer';
 panel.setAttribute('aria-label','Vokabeltrainer');
 panel.innerHTML=`<div class="vocab-toolbar"><button class="ghost vocab-back" type="button">← Trainer</button><details class="vocab-menu"><summary aria-label="Weitere Aktionen">⋮</summary><button class="ghost vocab-delete" type="button" aria-label="Aktuelle Vokabel löschen">🗑 Löschen</button><button class="ghost vocab-manage-open" type="button">Verwalten</button><p class="vocab-time"></p></details></div>
 <p class="vocab-collection" hidden></p><div class="vocab-mode-wrap"><button type="button" class="ghost vocab-mode" aria-label="Übungsrichtung wählen" aria-expanded="false" aria-controls="vocabPracticeOptions">Gemischt ▾</button><div id="vocabPracticeOptions" class="vocab-mode-options" role="group" aria-label="Übungsrichtung" hidden><button type="button" data-vocab-mode="mixed">Gemischt<small>Beide Richtungen im Wechsel</small></button><button type="button" data-vocab-mode="de-target">Deutsch → ${course.name}</button><button type="button" data-vocab-mode="target-de">${course.name} → Deutsch</button><button type="button" data-vocab-mode="listening">Hören → Deutsch</button></div></div><p class="vocab-progress" role="status"></p><progress class="vocab-bar" aria-label="Erledigte Vokabeln dieser Lernrunde" max="15" value="0"></progress>
 <div class="vocab-word" tabindex="0" aria-label="Vokabel oder kurzer Satz zur Selbstkontrolle"></div>
 <p class="vocab-audio-status emma-speech-status" role="status"></p><div class="vocab-controls">
 <p class="vocab-status" role="status" aria-live="polite"></p>
 <button class="primary vocab-reveal" type="button">Antwort aufdecken</button>
 <div class="vocab-ratings" role="group" aria-label="Wie sicher war deine Antwort?" hidden><button type="button" data-grade="no" class="secondary">Zum Vokabeltrainer</button><button type="button" data-grade="hard" class="secondary">Mit Mühe</button><button type="button" data-grade="yes" class="secondary">Gewusst</button></div>
 <button class="secondary vocab-finish" type="button" hidden>Beenden</button>
 <button class="secondary vocab-open-personal" type="button" hidden>Zum Vokabeltrainer →</button>
 <button class="primary vocab-fill" type="button" hidden></button>
 <button class="secondary vocab-discover" type="button" hidden>Neue Wörter im Grundwortschatz entdecken</button>
 <button class="primary vocab-continue" type="button" hidden>Weiterlernen →</button>
 </div>
 <nav class="bottom-nav" aria-label="Hauptmenü"><button type="button" data-target="choiceHomeButton">⌂<small>Home</small></button><button type="button" data-target="choiceCardsButton" class="active">▣<small>Trainer</small></button><button type="button" data-target="choiceProgressButton">▥<small>Statistiken</small></button><button type="button" data-target="choiceProfileButton">♙<small>Profil</small></button></nav>`;
 document.querySelector('main.app').append(panel);
 const $=selector=>panel.querySelector(selector),save=()=>{storage.save('vocabulary',state);onChange();};
 const management=document.createElement('section');management.className='profile-card vocab-management';
 management.innerHTML=`<h3>Deine Vokabeln</h3><details class="vocab-learned"><summary>Gekonnte Vokabeln <span class="vocab-learned-count"></span></summary><div class="vocab-learned-list"></div></details>
 <details class="vocab-manager"><summary>Vokabeln verwalten</summary><form class="vocab-add"><label>Deutsch (2–6 Wörter)<input name="front" required maxlength="70"></label><label>${course.name} (2–6 Wörter)<input name="back" required maxlength="70"></label><button class="primary" type="submit">＋ Satz speichern</button></form><p class="vocab-archive"></p><div class="vocab-list"></div><p class="vocab-management-status" role="status"></p></details>`;
 document.getElementById('profile').insertBefore(management,document.getElementById('profile').querySelector('nav'));
 const manage=selector=>management.querySelector(selector);
 const settings=document.createElement('section');settings.className='profile-card vocab-settings';
 settings.innerHTML=`<h3>Dein Vokabelziel</h3><form><label for="vocabDailyLimit">Vokabeln pro Tag (inklusive Wiederholungen)<input id="vocabDailyLimit" type="number" min="1" max="50" step="1" required></label><label for="vocabNewLimit">Davon höchstens neue Vokabeln (0 = nur Wiederholungen)<input id="vocabNewLimit" type="number" min="0" max="15" step="1" required></label><label class="vocab-auto-label"><input id="vocabAutoIncrease" type="checkbox">Neue Vokabeln bei guten Lernergebnissen langsam steigern</label><p>Fällige Wiederholungen zuerst. Maximal 15 Minuten. Eine angefangene Tagesrunde bleibt unverändert; Änderungen gelten für die nächste Runde.</p><button class="primary" type="submit">Vokabelziel speichern</button></form><p class="vocab-setting-status" role="status"></p>`;
 document.getElementById('profile').insertBefore(settings,document.getElementById('profile').querySelector('nav'));
 function refreshSettings(){settings.querySelector('#vocabDailyLimit').value=state.dailyLimit||15;settings.querySelector('#vocabNewLimit').value=state.newLimit??3;settings.querySelector('#vocabAutoIncrease').checked=state.autoIncrease!==false;}
 function saveSettings(){
  if(!settings.querySelector('form').reportValidity())return;
  try{state=setVocabularySettings(state,{dailyLimit:Number(settings.querySelector('#vocabDailyLimit').value),newLimit:Number(settings.querySelector('#vocabNewLimit').value),autoIncrease:settings.querySelector('#vocabAutoIncrease').checked});save();refreshSettings();settings.querySelector('.vocab-setting-status').textContent=`Gespeichert: bis zu ${state.dailyLimit} Vokabeln pro Tag, davon bis zu ${state.newLimit} neue. Angefangene Runden bleiben unverändert.`;}
  catch(error){settings.querySelector('.vocab-setting-status').textContent=error.message;}
 }
 settings.querySelector('form').onsubmit=e=>{e.preventDefault();saveSettings();};
 settings.querySelectorAll('input').forEach(input=>input.addEventListener('change',saveSettings));
 document.getElementById('saveProfileButton')?.addEventListener('click',saveSettings);
 refreshSettings();
 const button=document.createElement('button');button.type='button';button.className='card-choice-option';button.id='vocabularyChoiceButton';
 button.innerHTML=vocabularyIcon+'<span><strong>Vokabeltrainer</strong><small>Aufdecken, vergleichen und üben</small></span><b aria-hidden="true">›</b>';
 document.getElementById('cardChoice').insertBefore(button,document.getElementById('freePracticeButton'));
 function refreshChoice(){
  const personal=personalVocabularyRound(state);
  const planned=personal.fillDailyLimit?vocabularyLesson(personal):personal,lesson=planned.lesson,done=vocabularyDailyProgress(planned).done;
  button.classList[done?'add':'remove']('is-complete');
  button.querySelector('strong').textContent=done?'Vokabeltrainer ✓':'Vokabeltrainer';
  button.querySelector('small').textContent=newVocabularyLabel(personal.words)||(done?(lesson.closed?(hasMoreVocabulary(planned)?'Tagesrunde geschafft! Freiwillig weiterlernen.':'Tagesrunde geschafft!'):'Tagesziel geschafft · Zusatzrunde fortsetzen.'):'Aufdecken, vergleichen und üben');
  coursePicker?.refresh();
 }
 function line(text,tag='p'){const node=document.createElement(tag);node.textContent=text;return node;}
 // Every clip stays on the phone, so a card that comes round again is not paid for again.
 function speechOptions(){return {language:course.target,cacheOnDevice:true};}
 function say(text,word){
  void speech?.speak(text,{...speechOptions(),onStatus:value=>{$('.vocab-audio-status').textContent=value;}});
  if(word&&word.id===state.lesson?.queue[0]?.id)prepareSpeech();
 }
 // A single word whose sentence is still being written is prepared once that sentence is there, not twice.
 function awaitsSample(word){return !word.sample&&isSingleWord(word)&&!sampleSkipped.has(word.id)&&sampleFailures<2&&!word.conversationExamplePending&&!word.conversationSentenceMissing&&!word.assessmentSentencePending&&!word.assessmentSentenceId;}
 // Load Emma's next clips ahead, so that revealing an answer plays without waiting.
 function prepareSpeech(){
  if(panel.classList.contains('hidden')||document.hidden||!state.lesson||state.lesson.closed)return;
  const clips=[];let probe=state;
  for(let position=0;position<3&&probe.lesson.queue.length;position++){
   probe=prepareVocabularyQuestion(probe);
   const word=probe.words.find(item=>item.id===probe.lesson.queue[0].id);
   if(word){
    const view=vocabularyQuestion(probe,word,true,course),current=position===0;
    if(!current&&view.listening)clips.push({text:view.spokenText,...speechOptions()});
    if(!(current&&answerCard)&&(current||!awaitsSample(word)))clips.push({text:revealSpeech(view,word),...speechOptions()});
   }
   probe={...probe,lesson:{...probe.lesson,queue:probe.lesson.queue.slice(1)}};
  }
  speech?.prepare(clips);
 }
 const cancelPreparedSpeech=()=>speech?.cancelPreparation();
 function wordView(word,answer=false){
  const box=$('.vocab-word');box.replaceChildren();
  const view=vocabularyQuestion(state,word,answer,course),label=line(view.label,'small');label.className='vocab-direction';
  const question=line(view.question,'h3');question.lang=view.questionLanguage;box.append(label,question);
  if(view.answer){const solution=line(view.answer);solution.className='vocab-solution';solution.lang=view.answerLanguage;box.append(solution);}
  if(view.canListen){const audio=line('Mit '+coach()+' anhören','button');audio.type='button';audio.className='ghost vocab-listen';audio.setAttribute('aria-label',course.name+(word.courseId?'es Wort':'en Satz')+' mit '+coach()+' anhören');audio.onclick=()=>say(view.answer?revealSpeech(view,word):view.spokenText,word);box.append(audio);}
  if(view.answer){sentenceNotes(box,word,view);if(canChangeSentence(word))anotherSentenceButton(box,word);}
  if(view.listening&&!answer&&spokenId!==word.id){spokenId=word.id;say(view.spokenText,word);}
 }
 function sentenceNotes(box,word,view){
  const note=(text,className,language,tag='small')=>{const element=line(text,tag);element.className=className;element.lang=language;box.append(element);};
  if(view.sentence){note(displayAnswer(word)+' = '+word.front,'vocab-note','de');return;}
  if(!view.single){if(word.sourceWord&&word.example)note('„'+word.sourceWord+'“ = '+word.example,'vocab-note','de');return;}
  if(!word.sample)return;
  const sentence=line(word.sample.back,'button');sentence.type='button';sentence.className='ghost vocab-sample';sentence.lang=course.target;
  sentence.setAttribute('aria-label',word.sample.back+' – Satz anhören');sentence.onclick=()=>say(word.sample.back,word);box.append(sentence);
  note(word.sample.front,'vocab-note','de');
 }
 // Only cards built around one word can get another sentence; a plain sentence card is the content itself.
 function canChangeSentence(word){
  if(word.conversationExamplePending||word.conversationSentenceMissing||word.assessmentSentencePending||word.assessmentSentenceId)return false;
  return isSingleWord(word)?Boolean(word.sample)||sampleSkipped.has(word.id):Boolean(word.sourceWord);
 }
 function anotherSentenceButton(box,word){
  const missing=isSingleWord(word)&&!word.sample;
  const another=line(anotherId===word.id?'Satz wird gebildet …':missing?'↻ Satz bilden':'↻ Anderer Satz','button');
  another.type='button';another.className='ghost vocab-another';another.disabled=Boolean(anotherController);
  another.onclick=()=>void anotherSentence(word.id);
  box.append(another);
 }
 async function anotherSentence(id){
  if(anotherController)return;
  const word=state.words.find(item=>item.id===id);if(!word||!canChangeSentence(word))return;
  const single=isSingleWord(word),controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),40000);
  const refresh=()=>{if(answerCard?.id===id){answerCard=state.words.find(item=>item.id===id)||answerCard;wordView(answerCard,true);}};
  anotherController=controller;anotherId=id;$('.vocab-audio-status').textContent='';refresh();
  try{
   const sentence=await requestAnotherSentence(word,single,course.target,{signal:controller.signal});
   const current=trainerState(storage.load('vocabulary',null));
   state={...current,words:current.words.map(item=>item.id===id?withAnotherSentence(item,sentence,single):item)};
   storage.save('vocabulary',state);renderLists();onChange();
  }catch(error){
   if(!pageSuspended)$('.vocab-audio-status').textContent=error.name==='AbortError'||error instanceof TypeError?'Der Satz konnte gerade nicht gebildet werden. Bitte versuche es noch einmal.':error.message;
  }finally{clearTimeout(timeout);anotherController=null;anotherId=null;refresh();}
 }
 // One sentence at a time and no retry loop, because each costs an AI request: the next
 // few cards in the trainer, only the revealed word while skimming a course.
 async function prepareSamples(){
  if(sampleController||pageSuspended||sampleFailures>=2||document.hidden||panel.classList.contains('hidden')||!state.lesson||state.lesson.closed||globalThis.navigator?.onLine===false)return;
  const upcoming=isVocabularyAssessment(state)?[answerCard?.id]:state.lesson.queue.slice(0,3).map(item=>item.id);
  const next=upcoming.map(id=>state.words.find(word=>word.id===id)).find(word=>word&&!word.sample&&!sampleSkipped.has(word.id)&&isSingleWord(word)&&!word.conversationExamplePending&&!word.conversationSentenceMissing&&!word.assessmentSentencePending&&!word.assessmentSentenceId);
  if(!next)return;
  const controller=new AbortController();sampleController=controller;
  try{
   const {front,back,meaning}=await requestAssessmentSentence(next,course.target,controller.signal);
   const current=trainerState(storage.load('vocabulary',null));
   state={...current,words:current.words.map(word=>word.id===next.id?{...word,sample:{front,back,meaning}}:word)};
   storage.save('vocabulary',state);sampleFailures=0;
   if(answerCard?.id===next.id){answerCard=state.words.find(word=>word.id===next.id);if(answerCard)wordView(answerCard,true);}
   prepareSpeech();
  }catch(error){if(error.name!=='AbortError'){sampleSkipped.add(next.id);sampleFailures++;}}
  finally{sampleController=null;}
  void prepareSamples();
 }
 async function deleteWord(id){
  if(deleting)return;const word=state.words.find(item=>item.id===id);if(!word)return;
  deleting=true;speech?.stop();
  try{
   if(!await confirmDialog({title:'Vokabel löschen?',message:word.front,note:'Dieser Satz wird aus deinem Vokabeltrainer und den Wiederholungen entfernt. Er wird nicht automatisch erneut aus deinen Gesprächswörtern übernommen. Andere Vokabeln und deine bisherige Lernzeit bleiben erhalten.',confirmText:'Vokabel löschen',danger:true}))return;
   const next=removeVocabulary(state,id);onDelete(word);storage.save('vocabulary',next);state=next;answerCard=null;lastTick=Date.now();render();
   $('.vocab-status').textContent=manage('.vocab-management-status').textContent='Vokabel gelöscht. Sie kommt nicht mehr in die Wiederholung.';
  }catch{$('.vocab-status').textContent=manage('.vocab-management-status').textContent='Löschen konnte nicht gespeichert werden. Bitte versuche es erneut.';}
  finally{lastTick=Date.now();deleting=false;}
 }
 function progress(){
  const p=vocabularyRoundProgress(state),minutes=Math.floor(vocabularyTotalMs(state)/60000);
  $('.vocab-time').textContent='Insgesamt '+minutes+' Minuten gelernt';
  const pending=new Set((state.lesson?.queue||[]).filter(item=>item.retry).map(item=>item.id)).size;
  const openIds=new Set((state.lesson?.queue||[]).map(item=>item.id));
  const fresh=state.words.filter(word=>!word.attempts&&openIds.has(word.id)).length;
  $('.vocab-progress').textContent=p.total?(state.lesson.extraRound?'Zusatzrunde · ':'Heute · ')+p.completed+' von '+p.total+' Vokabeln erledigt'+(pending?' · '+pending+(pending===1?' Wiederholung offen':' Wiederholungen offen'):''):'Keine Vokabeln fällig';
  if(fresh&&!state.activeCollection)$('.vocab-progress').textContent+=' · '+fresh+' neu';
  if(targetShortfall())$('.vocab-progress').textContent+=' · Ziel '+dailyAmount(state.dailyLimit||15,getQuickMode());
  $('.vocab-bar').max=p.total||1;$('.vocab-bar').value=p.completed;$('.vocab-bar').hidden=!p.total;
 }
 function targetShortfall(){
  if(!state.fillDailyLimit||state.lesson?.extraRound)return '';
  const target=dailyAmount(state.dailyLimit||15,getQuickMode()),available=vocabularyRoundProgress(state).total;
  return available<target?`Aktuell sind ${available} passende Vokabeln verfügbar. Für dein Ziel von ${target} fehlen noch ${target-available}.`:'';
 }
 function renderLists(){
  const list=manage('.vocab-list'),learned=manage('.vocab-learned-list');list.replaceChildren();learned.replaceChildren();
  const known=knownWords(state).sort((a,b)=>a.nextReviewAt-b.nextReviewAt);
  manage('.vocab-learned-count').textContent=`(${known.length})`;
  for(const w of known.slice(0,managementLimit)){const answer=displayAnswer(w),due=w.nextReviewAt<=Date.now()?'Wiederholung fällig':`nächste Wiederholung am ${new Date(w.nextReviewAt).toLocaleDateString('de-DE')}`,row=line(`${w.front} – ${answer} · ${due}`);const audio=line('🔊 Anhören','button');audio.type='button';audio.className='ghost';audio.onclick=()=>say(answer);row.append(audio);learned.append(row);}
  if(!known.length)learned.append(line('Noch keine Vokabel gekonnt. Gekonnt ist sie, wenn du sie an zwei verschiedenen Tagen gewusst hast.'));
  const manageable=state.words.filter(word=>!word.courseId||word.lastRating)
   .sort((a,b)=>Number(Boolean(b.conversationWordKeys?.length))-Number(Boolean(a.conversationWordKeys?.length))||Number(!b.attempts)-Number(!a.attempts)||(b.addedAt||0)-(a.addedAt||0));
  for(const word of manageable.slice(0,managementLimit)){
   const known=vocabularyKnown(word),row=document.createElement('div');row.className='vocab-management-row'+(known?' is-known':'');
   const fromChat=word.conversationWordKeys?.length||word.source==='conversation-difficulty';
   const text=line(word.front?`${word.front} – ${displayAnswer(word)}`:displayAnswer(word),'span');text.className='vocab-managed-copy';
   const almost=!known&&word.lastRating==='yes';
   if(known||almost||word.courseId||fromChat){const badge=line(known?'✓ Gekonnt':almost?'Fast gekonnt · noch einmal an einem anderen Tag':word.conversationExamplePending||word.conversationSentenceMissing?'Aus dem Gespräch · Beispielsatz folgt':fromChat?'Aus dem Gespräch':'Zum Üben','small');badge.className='vocab-known-badge';text.append(badge);}
   row.append(text);
   const job=word.conversationExamplePending||word.conversationSentenceMissing?'chat:'+word.conversationWordKeys[0]:word.assessmentSentencePending?word.id:null;
   if(job&&state.sentenceRetries?.[job]){const retry=line('Satz erneut vorbereiten','button');retry.type='button';retry.className='ghost';retry.onclick=()=>{if(sentenceController)return;retry.disabled=true;void processPendingSentences({retryId:job});};row.append(retry);}
   const remove=line('Entfernen','button');remove.type='button';remove.className='ghost';
   remove.onclick=()=>deleteWord(word.id);
   row.append(remove);list.append(row);
  }
  for(const [host,count]of [[list,manageable.length],[learned,known.length]])if(count>managementLimit){const more=line(`Weitere anzeigen (${count-managementLimit})`,'button');more.type='button';more.className='secondary';more.onclick=()=>{managementLimit+=100;renderLists();};host.append(more);}
  manage('.vocab-archive').textContent=state.archivedWords?.length?`${state.archivedWords.length} frühere Einzelwörter bleiben als Archiv gespeichert und erscheinen nicht mehr in der Runde.`:'';
 }
 function displayAnswer(word){return word.courseId&&course.target==='en'?englishVocabularyForm(word):word.back;}
 function render(){
  speech?.stop();
  state={...state,quickModeDay:getQuickMode()?calendarDayKey(new Date()):null};
  state=vocabularyLesson(state);
  state=prepareVocabularyQuestion(state);
  if(!state.lesson.queue.length && !state.lesson.closed && !answerCard)state=finishVocabulary(state);
  save();progress();renderLists();refreshSettings();refreshChoice();
  $('.vocab-collection').textContent=collectionLabel(state.activeCollection);$('.vocab-collection').hidden=!state.activeCollection;
  const word=answerCard||state.words.find(w=>w.id===state.lesson.queue[0]?.id),ended=state.lesson.closed||!word;
  const assessment=isVocabularyAssessment(state);
  const noOpenAssessmentWords=assessment&&ended&&!vocabularyCandidates(state).length;
  $('.vocab-delete').hidden=ended;
  $('.vocab-menu').open=false;
  const mode=vocabularyMode(state);$('.vocab-mode').textContent=({mixed:'Gemischt', 'de-target':'Deutsch → '+course.name,'target-de':course.name+' → Deutsch',listening:'Hören → Deutsch'}[mode])+' ▾';
  $('.vocab-mode-options').hidden=true;$('.vocab-mode').setAttribute('aria-expanded','false');
  for(const button of panel.querySelectorAll('[data-vocab-mode]'))button.setAttribute('aria-pressed',String(button.dataset.vocabMode===mode));
  $('.vocab-reveal').hidden=ended||Boolean(answerCard);
  $('.vocab-ratings').hidden=ended||!answerCard;
  $('.vocab-ratings').setAttribute('aria-label',assessment?'Vokabel bewerten':'Wie sicher war deine Antwort?');
  const canContinue=ended&&hasMoreVocabulary(state);
  $('.vocab-continue').hidden=!canContinue;
  $('.vocab-continue').textContent=assessment?'Weitere Wörter abfragen →':'Weiterlernen →';
  $('.vocab-open-personal').hidden=!assessment || !ended;
  const discover=ended&&!assessment&&!canContinue&&course.target==='en';
  const missing=Math.max(0,dailyAmount(state.dailyLimit||15,getQuickMode())-vocabularyRoundProgress(state).total);
  const fillCount=discover&&state.fillDailyLimit&&state.newLimit!==0&&!state.lesson.extraRound?Math.min(missing,availablePracticeSentences(state).length):0;
  $('.vocab-discover').hidden=!discover;
  const fill=$('.vocab-fill');
  fill.hidden=!fillCount;
  if(fillCount){
   fill.textContent=fillCount===1?'1 neuen Übungssatz üben':fillCount+' neue Übungssätze üben';
   fill.onclick=()=>{state=addPracticeSentences(state,fillCount);answerCard=null;lastTick=Date.now();render();};
  }else fill.onclick=null;
  $('.vocab-finish').hidden=!ended;
  if(ended){
   cancelPreparedSpeech();
   if(assessment){
    $('.vocab-word').replaceChildren(line(noOpenAssessmentWords?'Alle Wörter abgefragt':'Abfrage geschafft!','h3'));
    $('.vocab-status').textContent='';
    return;
   }
   $('.vocab-word').replaceChildren(line(!state.words.length?'Noch keine eigenen Vokabeln':state.lesson.activeMs>=vocabularySessionSeconds(state)*1000?'Deine Lernzeit ist geschafft!':'Runde geschafft!','h3'));
   $('.vocab-status').textContent=(!state.words.length?'Führe ein Gespräch. Erkannte Schwierigkeiten werden danach automatisch als kurze Sätze übernommen.':canContinue?(newVocabularyLabel(state.words)||'Weitere Vokabeln stehen für dich bereit.'):state.pendingConversationWords?.length?'Deine Gesprächswörter sind gespeichert. Ihre geprüften Beispielsätze stehen noch aus.':fillCount?'Alles Fällige ist geschafft. Wenn du magst, übe noch neue Sätze dazu.':'Für jetzt bist du fertig. Deine nächsten Wiederholungen erscheinen, sobald sie fällig sind.');return;
  }
  wordView(word,Boolean(answerCard));
  for(const button of panel.querySelectorAll('[data-grade]')){
   const rating=button.dataset.grade;
   // „Nochmal“ is gone. The course quiz still uses that button to move a word into the trainer.
   button.hidden=rating===(assessment?'hard':'no');
   if(!answerCard||button.hidden)continue;
   const hint=document.createElement('small');
   if(assessment){
    hint.textContent=rating==='yes'?'Abschließen':'Mit Beispielsatz üben';
   }else if(word.courseId){
    hint.textContent=button.dataset.grade==='yes'?reviewIntervalLabel(word,'yes'):'erneut in dieser Runde';
   }else{
    hint.textContent=rating==='hard'?'2× fehlerfrei':vocabularyNeedsRepeat(word)?'Wiederholung bewerten':reviewIntervalLabel(word,rating);
   }
   const label={no:'Zum Vokabeltrainer',hard:'Mit Mühe',yes:'Gewusst'}[rating];
   button.replaceChildren(line(label,'span'),hint);
  }
  const retryHint=word.courseId?'Wiederholung · einmal richtig reicht':`Wiederholung · ${word.cleanStreak||0} von ${vocabularyRecallTarget(word)} fehlerfrei`;
  $('.vocab-status').textContent=[vocabularyNeedsRepeat(word)?retryHint:'',targetShortfall()].filter(Boolean).join(' · ');
  prepareSpeech();
  void prepareSamples();
 }
 function tick(){
  const now=Date.now(),delta=now-lastTick;lastTick=now;
  if(deleting||panel.classList.contains('hidden')||document.visibilityState!=='visible'||!state.lesson||state.lesson.closed)return;
  const elapsed=Math.min(Math.max(0,delta),Math.max(0,vocabularySessionSeconds(state)*1000-state.lesson.activeMs));
  state.totalActiveMs=vocabularyTotalMs(state)+elapsed;
  state.lesson.activeMs+=elapsed;
  if(state.lesson.activeMs>=vocabularySessionSeconds(state)*1000){answerCard=null;state=finishVocabulary(state);render();}
  else{save();progress();}
 }
 function revealCurrent(){
  tick();if(state.lesson?.closed || answerCard)return;
  const word=state.words.find(w=>w.id===state.lesson.queue[0]?.id);if(!word)return;
  answerCard=word;render();
  // Emma reads the solution right away. This runs inside the tap, so phones allow the sound.
  say(revealSpeech(vocabularyQuestion(state,word,true,course),word),word);
 }
 async function processPendingSentences({retryId,reconnected=false}={}){
  clearTimeout(sentenceTimer);
  if(sentenceController||pageSuspended||document.hidden||globalThis.navigator?.onLine===false||sentenceStorageFailed&&!retryId)return;
  const pending=[
   ...(state.pendingConversationWords||[]).map(entry=>({id:'chat:'+entry.key,entry})),
   ...state.words.filter(word=>word.assessmentSentencePending)
  ];
  const now=Date.now(),retries=state.sentenceRetries||{},service=state.sentenceServiceRetry;
  const nextTry=id=>{
   if(id===retryId)return 0;
   const retry=retries[id];
   if(retry&&retry.nextAt===null)return Infinity;
   if(reconnected&&service?.failures===1&&retry?.attempts===1)return 0;
   return Math.max(service?.nextAt||0,retry?.nextAt||0);
  };
  const word=pending.find(job=>job.id===retryId)||pending.find(job=>nextTry(job.id)<=now);
  if(!word){
   const next=Math.min(...pending.map(job=>nextTry(job.id)));
   if(Number.isFinite(next))sentenceTimer=setTimeout(()=>void processPendingSentences(),Math.max(1,next-now));
   return;
  }
  const controller=new AbortController();sentenceController=controller;
  const timeout=setTimeout(()=>controller.abort(),65000);
  try{
   const entry=word.entry;
   const sentence=entry
    ?(await requestVocabularySuggestions({word:entry.word,context:entry.context,...(entry.example?{example:entry.example}:{})},course.target,{signal:controller.signal}))[0]
    :await requestAssessmentSentence(word,course.target,controller.signal);
   controller.signal.throwIfAborted();
   const current=trainerState(storage.load('vocabulary',null));
   const next=entry?finishConversationVocabulary(current,entry.key,sentence):saveAssessmentSentence(current,word.id,sentence);
   if(next!==current){
    const emptyPersonalRound=!isVocabularyAssessment(next)&&!next.lesson?.ids?.length;
    if(emptyPersonalRound)next.lesson=null;
    if(next.sentenceRetries){next.sentenceRetries={...next.sentenceRetries};delete next.sentenceRetries[word.id];}
    delete next.sentenceServiceRetry;
    storage.save('vocabulary',next);state=next;sentenceStorageFailed=false;
    if(!panel.classList.contains('hidden')&&(emptyPersonalRound||!isVocabularyAssessment(next)&&next.lesson?.closed))render();
    else{renderLists();refreshChoice();onChange();}
    if(entry)document.dispatchEvent?.(new CustomEvent('storycards-conversation-word-saved',{detail:entry.key}));
   }else state=current;
  }catch(error){
   if(!pageSuspended){
    let current=trainerState(storage.load('vocabulary',null));
    const waiting=word.entry?current.pendingConversationWords?.some(entry=>entry.key===word.entry.key):current.words.some(card=>card.id===word.id&&card.assessmentSentencePending);
    if(waiting){
     const attempts=(retryId===word.id?0:current.sentenceRetries?.[word.id]?.attempts||0)+1;
     const permanent=[400,413,422].includes(error.status);
     const nextAt=permanent?null:Date.now()+(attempts===1?60000:attempts===2?300000:21600000);
     current.sentenceRetries={...current.sentenceRetries,[word.id]:{attempts,nextAt}};
     if(!permanent){
      const failures=(current.sentenceServiceRetry?.failures||0)+1;
      current.sentenceServiceRetry={failures,nextAt:Date.now()+sentenceRetryDelay(failures)};
     }
     current=trainerState(current);
     // Today's round may still be empty: let the released word in.
     if(!isVocabularyAssessment(current)&&!current.lesson?.ids?.length)current.lesson=null;
     try{storage.save('vocabulary',current);sentenceStorageFailed=false;}catch{sentenceStorageFailed=true;}
    }
    state=current;
    if(!panel.classList.contains('hidden')&&!isVocabularyAssessment(state)&&(!state.lesson?.ids?.length||state.lesson.closed))render();
    else{renderLists();refreshChoice();onChange();}
   }
  }finally{
   clearTimeout(timeout);
   sentenceController=null;void processPendingSentences();
  }
 }
 function rate(rating){
  tick();if(state.lesson?.closed)return;
  if(!answerCard){$('.vocab-status').textContent='Bitte zuerst die Antwort aufdecken und mit deiner eigenen Antwort vergleichen.';return;}
  const word=state.words.find(w=>w.id===state.lesson.queue[0]?.id);if(!word || word.id!==answerCard.id)return;
  const assessment=isVocabularyAssessment(state);
  if(assessment&&rating==='hard')return;
  const transfer=assessment&&rating==='no';
  state=transfer?queueAssessmentSentence(state,word):rateVocabulary(state,rating);
  answerCard=null;spokenId=null;if(!assessment)onPractice();render();
  if(transfer)void processPendingSentences();
 }
 function syncCards(){state=importConversationVocabulary(state,getCards());save();renderLists();refreshChoice();}
 function importReviewedCards(cards){
  const current=trainerState(storage.load('vocabulary',null));
  const next=importConversationVocabulary(current,cards);
  if(next!==current)storage.save('vocabulary',next);
  state=next;
  return next.words.length-current.words.length;
 }
 function openCollection(collection=null){tick();state=trainerState(storage.load('vocabulary',null));state=activateVocabularyCollection(state,collection);syncCards();onOpen();panel.classList.remove('hidden');sampleFailures=0;lastTick=Date.now();answerCard=null;spokenId=null;render();}
 button.onclick=()=>openCollection();
 $('.vocab-open-personal').onclick=()=>openCollection();
 $('.vocab-discover').onclick=()=>{document.getElementById('choiceCardsButton').click();coursePicker?.open('basic');};
 $('.vocab-back').onclick=()=>{speech?.stop();const collection=state.activeCollection;document.getElementById('choiceCardsButton').click();if(collection)coursePicker?.open(collection.courseId);};
 $('.vocab-delete').onclick=()=>{const id=answerCard?.id||state.lesson?.queue[0]?.id;if(id)void deleteWord(id);};
 $('.vocab-manage-open').onclick=()=>{speech?.stop();document.dispatchEvent(new CustomEvent('storycards-open-library',{detail:'vocabulary'}));};
 $('.vocab-mode').onclick=()=>{const options=$('.vocab-mode-options');options.hidden=!options.hidden;$('.vocab-mode').setAttribute('aria-expanded',String(!options.hidden));};
 for(const button of panel.querySelectorAll('[data-vocab-mode]'))button.onclick=()=>{state=setVocabularyMode(state,button.dataset.vocabMode);spokenId=null;answerCard=null;render();};
 $('.vocab-mode-options').addEventListener('keydown',event=>{if(event.key==='Escape'){$('.vocab-mode-options').hidden=true;$('.vocab-mode').setAttribute('aria-expanded','false');$('.vocab-mode').focus();}});
 $('.vocab-finish').onclick=()=>{speech?.stop();tick();save();window.speechSynthesis?.cancel();document.getElementById('choiceCardsButton').click();};
 panel.querySelectorAll('[data-target]').forEach(n=>n.onclick=()=>document.getElementById(n.dataset.target).click());
 panel.querySelectorAll('[data-grade]').forEach(n=>n.onclick=()=>rate(n.dataset.grade));
 $('.vocab-reveal').onclick=revealCurrent;
 $('.vocab-continue').onclick=()=>{syncCards();state=additionalVocabularyLesson(state);answerCard=null;lastTick=Date.now();render();if(!isVocabularyAssessment(state)&&state.lesson.closed&&state.words.length)$('.vocab-status').textContent='Es sind gerade keine weiteren Vokabeln verfügbar.';};
 const box=$('.vocab-word');
 box.addEventListener('click',e=>{if(!e.target.closest('button'))revealCurrent();});
 box.addEventListener('keydown',e=>{if(e.target===box && (e.key===' '||e.key==='Enter')){e.preventDefault();revealCurrent();}});
 manage('.vocab-add').onsubmit=e=>{e.preventDefault();try{const data=new FormData(e.target);state=addVocabulary(state,data.get('front'),data.get('back'));save();e.target.reset();renderLists();addStatus.textContent=manage('.vocab-management-status').textContent='Gespeichert. Die Vokabel kommt in eine kommende Runde.';}catch(error){addStatus.textContent=manage('.vocab-management-status').textContent=error.message;}};
 document.addEventListener('storycards-cards-updated',()=>{state=trainerState(storage.load('vocabulary',null));syncCards();});
 document.addEventListener('storycards-quick-mode-changed',()=>{state={...state,quickModeDay:getQuickMode()?calendarDayKey(new Date()):null};state=vocabularyLesson(state);answerCard=null;if(!state.lesson.queue.length&&!state.lesson.closed)state=finishVocabulary(state);save();progress();refreshChoice();});
 document.addEventListener('storycards-card-choice-opened',refreshChoice);
 document.addEventListener('storycards-vocabulary-changed',()=>{state=trainerState(storage.load('vocabulary',null));answerCard=null;if(!panel.classList.contains('hidden'))render();else renderLists();void processPendingSentences();});
 new MutationObserver(()=>{if(panel.classList.contains('hidden'))cancelPreparedSpeech();}).observe(panel,{attributeFilter:['class']});
 document.addEventListener('visibilitychange',()=>{lastTick=Date.now();if(document.hidden)cancelPreparedSpeech();else void processPendingSentences();});
 window.addEventListener('pagehide',()=>{pageSuspended=true;sentenceController?.abort();sampleController?.abort();anotherController?.abort();clearTimeout(sentenceTimer);tick();});
 window.addEventListener('pageshow',()=>{pageSuspended=false;void processPendingSentences();});
 window.addEventListener('online',()=>{void processPendingSentences({reconnected:true});});
 setInterval(tick,1000);syncCards();renderLists();
 const creator=setupVocabularyCreator({anchor:button,course,onListen:say,onLearn:()=>button.onclick(),onSave:(word,draft)=>{
  const next=addSuggestedVocabulary(state,word,draft);storage.save('vocabulary',next);state=next;renderLists();refreshChoice();
 }});
 const addStatus=line('');addStatus.setAttribute('role','status');creator.manualSlot.append(manage('.vocab-add'),addStatus);
 document.addEventListener('storycards-vocabulary-changed',creator.reset);
 coursePicker=setupVocabularyCoursePicker({anchor:creator.area,course,getState:()=>state,onStart:openCollection});
 // „Hören & Nachsprechen“ belongs to the trainer and sits right below the vocabulary trainer.
 const story=document.getElementById('storyEntryButton');if(story)button.after?.(story);
 void processPendingSentences();
 document.dispatchEvent?.(new Event('storycards-navigation-updated'));
 return {panel,importReviewedCards,
  conversationWordStatus:key=>conversationWordStatus(state,key),
  queueConversationWord(word,meaning,context,example,contextKey){
   const current=trainerState(storage.load('vocabulary',null));
   const next=queueConversationVocabulary(current,word,meaning,context,course.target,example,contextKey);
   if(next===current){state=current;return null;}
   const known=new Set(current.words.map(card=>card.id));
   // The learner just asked for this word: try its sentence now, not after an old pause.
   delete next.sentenceServiceRetry;
   storage.save('vocabulary',next);state=next;
   void processPendingSentences();
   // The word is durable at this point. A rendering error cannot undo it.
   queueMicrotask(()=>{renderLists();refreshChoice();onChange();});
   return next.words.find(card=>!known.has(card.id))?.id||null;
  },
  removeConversationWord(id){
   const current=trainerState(storage.load('vocabulary',null)),card=current.words.find(item=>item.id===id);
   if(!card){state=current;return false;}
   const next=removeVocabulary(current,id);
   storage.save('vocabulary',next);state=next;onDelete(card);
   queueMicrotask(()=>{renderLists();refreshChoice();onChange();});
   return true;
  }
 };
}
