import {addVocabulary} from './vocabulary.js';

// Ready-to-use English practice when the learner explicitly extends a short round.
const sentences = `Where is the entrance?|Wo ist der Eingang?
Please keep the receipt.|Bitte behalte den Kassenbon.
The shelf is empty.|Das Regal ist leer.
We missed the bus.|Wir haben den Bus verpasst.
The train is delayed.|Der Zug hat Verspätung.
My suitcase is heavy.|Mein Koffer ist schwer.
The key is missing.|Der Schlüssel fehlt.
Can I borrow your umbrella?|Kann ich deinen Regenschirm ausleihen?
The towels are still wet.|Die Handtücher sind noch nass.
She closed the gate.|Sie hat das Tor geschlossen.
I need a blanket.|Ich brauche eine Decke.
The kettle is boiling.|Das Wasser im Wasserkocher kocht.
Please rinse the glass.|Bitte spül das Glas aus.
This soup tastes sour.|Diese Suppe schmeckt sauer.
The peaches are ripe.|Die Pfirsiche sind reif.
We share the bill.|Wir teilen die Rechnung.
My wallet is upstairs.|Mein Geldbeutel ist oben.
The queue starts here.|Die Warteschlange beginnt hier.
Is this seat taken?|Ist dieser Platz besetzt?
Our flight leaves tomorrow.|Unser Flug geht morgen.
Turn left after the bridge.|Bieg nach der Brücke links ab.
The path is narrow.|Der Weg ist schmal.
The lake is frozen.|Der See ist zugefroren.
The wind feels cold.|Der Wind fühlt sich kalt an.
Bring a spare battery.|Bring eine Ersatzbatterie mit.
The charger is broken.|Das Ladegerät ist kaputt.
I forgot my password.|Ich habe mein Passwort vergessen.
Please lower the volume.|Bitte stell die Lautstärke niedriger.
Our meeting starts soon.|Unser Treffen beginnt bald.
The deadline is Friday.|Die Frist endet am Freitag.
She offered me a lift.|Sie hat mir eine Mitfahrgelegenheit angeboten.
I changed my mind.|Ich habe es mir anders überlegt.
We agreed on a price.|Wir haben einen Preis vereinbart.
What do you suggest?|Was schlägst du vor?
That sounds familiar.|Das kommt mir bekannt vor.
We need more space.|Wir brauchen mehr Platz.
The parcel arrived today.|Das Paket ist heute angekommen.
Please sign here.|Bitte unterschreib hier.
The drawer is stuck.|Die Schublade klemmt.
The bakery is nearby.|Die Bäckerei ist in der Nähe.`.split('\n').map(line=>line.split('|'));

export function availablePracticeSentences(state){
 const used=new Set((state.ignoredPhrases||[]));
 for(const card of state.words)used.add(JSON.stringify([card.front,card.back].map(text=>text.trim().toLowerCase())));
 return sentences.filter(([back,front])=>!used.has(JSON.stringify([front.toLowerCase(),back.toLowerCase()])));
}

export function addPracticeSentences(state,count){
 for(const [back,front] of availablePracticeSentences(state).slice(0,count)){
  state=addVocabulary(state,front,back);
  state.words.at(-1).source='everyday-sentence';
 }
 return state;
}
