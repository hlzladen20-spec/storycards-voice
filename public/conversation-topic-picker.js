import {conversationMode} from './conversation-modes.js';
import {chooseDialog,noticeDialog} from './app-dialog.js';
import {topicIconNames} from './interface-icons.js';

const hints={essen:'Gerichte, Rezepte & Restaurant',politik:'Gesellschaft & Meinungen',alltag:'Dein Tag & Hobbys',reisen:'Unterwegs & im Urlaub',beruf:'Kollegen & Aufgaben',einkaufen:'Produkte & Preise',rollenspiel:'Arzt, Job, Nachbarn',ueberraschung:'Emma sucht ein Thema aus',schwaechen:'Deine schwierigen Wörter und Sätze üben'};

const topicChoices=(select,coach)=>Array.from(select.options).map(option=>({value:option.value,label:conversationMode(option.value).label,iconName:topicIconNames[option.value],hint:option.value==='ueberraschung'?coach+' sucht ein Thema aus':hints[option.value]}));

// Before a new conversation: ask what it should be about. False means the learner went back.
export async function askTopic({select,onSelect,choose=chooseDialog,getCoachName=()=> 'Emma',pickSituation}){
 const choices=topicChoices(select,getCoachName());
 const choice=await choose({title:'Worüber möchtest du sprechen?',message:'Tippe auf ein Thema, dann geht es los.',choices,selected:select.value,cancelText:'Zurück'});
 if(!choice || !choices.some(item=>item.value===choice))return false;
 if(choice==='reisen' && pickSituation)return Boolean(await pickSituation());
 onSelect(choice);return true;
}

export function setupConversationTopicPicker({button,select,onSelect,isLocked=()=>false,choose=chooseDialog,notice=noticeDialog,course={name:'Englisch'},getCoachName=()=> 'Emma',pickSituation}){
 let opened=false;
 button.classList.add('topic-picker-trigger');button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');button.setAttribute('aria-label','Gesprächsthema wählen');
 button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg><span>Thema</span>';
 button.onclick=async()=>{
  if(opened)return;
  if(isLocked()){await notice({title:`Du bist im ${course.name}-Check`,message:getCoachName()+' führt dich durch die Aufgaben des Checks. Danach kannst du wieder ein eigenes Gesprächsthema auswählen.'});return;}
  opened=true;button.setAttribute('aria-expanded','true');
  try{
   const choices=topicChoices(select,getCoachName());
   const choice=await choose({title:'Worüber sprechen wir?',message:'Tippe auf ein Thema. '+getCoachName()+' greift es bei der nächsten Antwort auf.',choices,selected:select.value});
   if(!choice || !choices.some(item=>item.value===choice) || isLocked())return;
   // Reisen opens its scenes, also when it is already the current topic.
   if(choice==='reisen' && pickSituation)await pickSituation();
   else if(choice!==select.value)onSelect(choice);
  }finally{opened=false;button.setAttribute('aria-expanded','false');}
 };
}
