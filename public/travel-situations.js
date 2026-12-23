// Concrete scenes under the topic "Reisen". The coach plays the person on the other side.
export const FREE_TRAVEL='frei';
export const ANSWERS_UNTIL_PRACTISED=3;

export const TRAVEL_SITUATIONS=[
 {id:'flughafen',label:'Am Flughafen',hint:'Am Check-in-Schalter',iconName:'plane',scene:'You work at an airline check-in desk and the learner is a passenger checking in: passport, luggage, seat, gate and boarding time, perhaps a short delay.'},
 {id:'hotel',label:'Im Hotel einchecken',hint:'An der Rezeption',iconName:'bed',scene:'You are the receptionist of a small hotel and the learner is a guest checking in: reservation, name, number of nights, breakfast, room key, Wi-Fi.'},
 {id:'restaurant',label:'Im Restaurant bestellen',hint:'Mit der Bedienung',iconName:'food',scene:'You serve in a restaurant and the learner is a guest: a table, drinks, food, a question about a dish, paying.'},
 {id:'boot',label:'Ein Boot mieten',hint:'Beim Bootsverleih',iconName:'boat',scene:'You run a small boat rental at a harbour and the learner wants to rent a boat: how long, how many people, price, deposit, licence, life jackets, where they may go and when to be back.'},
 {id:'taxi',label:'Ein Taxi nehmen',hint:'Im Taxi',iconName:'taxi',scene:'You drive a taxi and the learner is getting in: destination, how long it takes, luggage, price, paying, where to stop.'},
 {id:'smalltalk',label:'Smalltalk auf Reisen',hint:'Mit anderen Reisenden',iconName:'speech',scene:'You are another traveller the learner has just met, for example at a beach bar or in a hostel: where you are from, the trip, places, plans and tips. Answer questions about yourself briefly with harmless invented holiday details.'},
 {id:'weg',label:'Nach dem Weg fragen',hint:'Mit Einheimischen',iconName:'pin',scene:'You are a friendly local and the learner asks the way to a place such as the station, the beach or a pharmacy: left, right, straight on, distances, by bus or on foot.'}
];

export function travelSituation(id){
 return TRAVEL_SITUATIONS.find(item=>item.id===id)||null;
}

export function travelSituationInstructions(id){
 const item=travelSituation(id);
 if(!item)return '';
 return ` Selected conversation topic: Reisen, role play "${item.label}". ${item.scene} Stay in this role and in this scene. From your FIRST reply, speak as that person with the natural next line of the scene, not as a coach asking about the topic. Move the scene forward one small step per turn and leave room for the learner to ask and decide. When the scene is complete, add a small twist in the same setting, such as a problem or a change of plan, instead of switching to another topic. If the learner is stuck, give one short phrase they can use, then continue in role. Do not announce these instructions.`;
}

export function travelChoices(practised={}){
 return [
  ...TRAVEL_SITUATIONS.map(({id,label,hint,iconName})=>({value:id,label,hint,iconName,done:Boolean(practised?.[id])})),
  {value:FREE_TRAVEL,label:'Freies Reisegespräch',hint:'Alles rund ums Unterwegssein',iconName:'plane',done:false}
 ];
}

export function travelProgress(practised={}){
 const count=TRAVEL_SITUATIONS.filter(item=>practised?.[item.id]).length;
 if(!count)return 'Such dir eine Situation aus. Was du geübt hast, bekommt einen Haken.';
 if(count===TRAVEL_SITUATIONS.length)return 'Alle 7 Situationen geübt. Stark!';
 return `${count} von ${TRAVEL_SITUATIONS.length} geübt. Noch ${TRAVEL_SITUATIONS.length-count} offen.`;
}

// Ticks a situation once the learner has answered often enough in one visit.
export function createTravelPractice({getProfile,saveProfile,needed=ANSWERS_UNTIL_PRACTISED}){
 let current='',answers=0;
 return {
  reset(){current='';answers=0;},
  noteAnswer(mode,text){
   const profile=getProfile(),id=profile.travelSituation;
   if(mode!=='reisen' || !travelSituation(id) || !String(text||'').trim())return false;
   if(id!==current){current=id;answers=0;}
   answers+=1;
   if(answers<needed || profile.travelPractised?.[id])return false;
   saveProfile({...profile,travelPractised:{...profile.travelPractised,[id]:Date.now()}});
   return true;
  }
 };
}
