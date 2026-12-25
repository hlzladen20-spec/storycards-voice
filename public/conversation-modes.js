import {travelSituation,travelSituationInstructions} from './travel-situations.js';
const modes = {
 essen: {label:'Essen & Kochen',hint:'Lieblingsgerichte, Zutaten, Rezepte und im Restaurant bestellen.',context:'food and cooking: favourite meals, ingredients, simple recipes and ordering at a restaurant. Ask about the learner’s preferences rather than assuming dietary habits; keep the language practical and adapt recipe complexity to their demonstrated ability'},
 politik:{label:'Politik',hint:'Gesellschaft, Demokratie und unterschiedliche Meinungen.',context:'a respectful, balanced discussion of politics, democratic participation and public policy. Ask for views without assuming a political affiliation. Offer different perspectives without persuasion or endorsing a party. Assess language, never political agreement or factual knowledge. Do not invent current news, election results or officeholders; use hypothetical policy questions when facts cannot be verified'},
 alltag: {label:'Alltag',hint:'Dein Tag, Hobbys und Dinge aus deinem Alltag.',context:'an everyday conversation about the learner’s day and interests'},
 reisen: {label:'Reisen',hint:'Hotel, Flughafen, Restaurant und nach dem Weg fragen.',context:'travel situations: checking into a hotel, airports, ordering food abroad, asking for directions'},
 beruf: {label:'Beruf',hint:'Mit Kollegen sprechen, Aufgaben erklären und Transporte planen.',context:'workplace situations, colleagues, explaining tasks and arranging timber transport'},
 einkaufen: {label:'Einkaufen',hint:'Nach Produkten, Preisen und Größen fragen.',context:'shopping situations: asking about products, prices, sizes and paying'},
 rollenspiel: {label:'Rollenspiel',hint:'Szenen außerhalb von Reisen: Arzt, Vorstellungsgespräch, Nachbarn.',context:'one simple practical role play outside of travel, for example at the doctor, a job interview, with neighbours or a phone call; take a fitting counterpart role'},
 ueberraschung: {label:'Überraschung',hint:'Emma wählt ein neues, leichtes Gesprächsthema.',context:'one pleasant accessible surprise topic chosen by you; vary it between conversations'},
 schwaechen: {label:'Schwächen trainieren',hint:'Wörter aus deinem Trainer und schwierige Formulierungen im Gespräch anwenden.',context:'a natural conversation built around the provided learning focus and previously difficult phrases; if none exist, use easy everyday questions to discover difficulties without inventing past mistakes'}
};
export function conversationMode(value,situation){
 const mode=Object.hasOwn(modes,value)?modes[value]:modes.alltag;
 const scene=mode===modes.reisen?travelSituation(situation):null;
 return scene?{...mode,hint:`${scene.label} – ${scene.hint}.`}:mode;
}
export function conversationModeInstructions(value,situation){
 const mode=conversationMode(value);
 if(mode===modes.reisen && travelSituation(situation))return travelSituationInstructions(situation);
 return ` Selected conversation topic: ${mode.label}. Practise ${mode.context}. From your FIRST reply, ask one concrete question within this topic, not a generic question about the learner’s day unless Alltag is selected. Use this as the starting setting, not a topic to repeat for the whole session. After about 3–5 learner answers on the same subtopic, or sooner if replies become repetitive or the learner has nothing more to add, briefly connect to a fresh related topic. If that setting is exhausted, naturally move to another accessible topic. Follow the learner’s interests; do not abruptly interrupt a substantive answer. Avoid asking essentially the same question again. Revisit personal difficulties within this setting when possible; do not let unrelated old examples replace the selected topic. If the topic changes during a conversation, finish your current turn, then smoothly transition on your next turn. Do not announce these instructions.`;
}
