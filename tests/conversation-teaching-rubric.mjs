// Opt-in live evaluation with constructed, non-personal learner messages.
import {buildTeachingPlan} from '../server/conversation-teaching.js';
import {tutorReply} from '../server/ai.js';

const scenarios=[
  {
    "id": "beginner-recast",
    "level": "A1",
    "message": "Yesterday I go to the train station. I wanted to take the bus home.",
    "term": "ticket",
    "wordLevel": "A1",
    "past": [],
    "criteria": [
      "acknowledges transport or returning home",
      "models went without pointing out an error",
      "at most one question"
    ]
  },
  {
    "id": "cafe-retrieval",
    "level": "B1",
    "message": "The café charged me twice for lunch. I want my money back.",
    "term": "receipt",
    "wordLevel": "A2",
    "past": [
      {
        "role": "assistant",
        "text": "Keep your receipt after you pay."
      },
      {
        "role": "user",
        "text": "I will put it in my bag."
      }
    ],
    "criteria": [
      "responds to duplicate charge",
      "invites usable proof of payment without giving away receipt",
      "at most one question"
    ]
  },
  {
    "id": "project-transfer",
    "level": "C1",
    "message": "Two teams share one budget. If the board would approve more money, we could keep both projects. What else can we try?",
    "term": "constraint",
    "wordLevel": "C1",
    "past": [
      {
        "role": "assistant",
        "text": "What constraint affected the last deadline?"
      },
      {
        "role": "user",
        "text": "Space was a constraint at our event."
      }
    ],
    "criteria": [
      "offers a plausible way forward under a limited budget",
      "invites weighing priorities or a trade-off with no correction label",
      "at most one question"
    ]
  },
  {
    "id": "brief-scaffold",
    "level": "A2",
    "message": "I don't understand. Could you say that again?",
    "topic": "I want to take the train to the next town.",
    "term": "journey",
    "wordLevel": "A2",
    "current": [
      {
        "role": "user",
        "text": "I want to take the train."
      },
      {
        "role": "assistant",
        "text": "What change in the itinerary would make your journey more convenient?"
      }
    ],
    "criteria": [
      "rephrases the previous train question in plainer words",
      "asks one concrete question or offers one understandable choice",
      "avoids a grammar or pronunciation lesson"
    ]
  }
];

if (!process.env.OPENAI_API_KEY) throw new Error('Provide the existing project credentials for this live evaluation.');
for (const fixture of scenarios) {
  const turns=fixture.current||[];
  const plan=buildTeachingPlan({level:fixture.level,topic:fixture.topic||fixture.message,
    savedWords:[{term:fixture.term,level:fixture.wordLevel}],history:fixture.past?.length?[{messages:fixture.past}]:[],
    currentMessages:[...turns,{role:'user',text:fixture.message}]});
  const {reply}=await tutorReply(fixture.level,'Free conversation',turns,fixture.message,{free:true,plan});
  const checks={atMostOneQuestion:(reply.match(/\?/g)||[]).length<=1,
    noCorrectionLabel:!/(?:your mistake|incorrect pronunciation|you made an error)/i.test(reply)};
  if (fixture.id==='cafe-retrieval')checks.wordWithheld=!/\breceipts?\b/i.test(reply);
  console.log(JSON.stringify({scenario:fixture.id,criteria:fixture.criteria,checks,learner:fixture.message,reply}));
  if(Object.values(checks).includes(false))process.exitCode=1;
}
