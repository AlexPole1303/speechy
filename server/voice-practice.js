import {createHash,randomUUID} from 'node:crypto';
import {transaction,consumeLimit,fail} from './db.js';
import {readUpload} from './media.js';
import {monoPcm16k} from './pcm.js';
import {transcribe} from './ai.js';
import {assessPronunciation} from './pronunciation-model.js';
import {pronunciationCoach} from './pronunciation-coach.js';
import {hearRecording} from './voice-listener.js';

const inFlight = new Map();
const failures = {
  low_signal:'Запись слишком тихая. Поднесите микрофон ближе и повторите.',
  no_speech:'В записи не слышно речи. Повторите фразу.',
  too_short:'Запись короткая. Нажмите на микрофон и произнесите всю фразу.',
  clipped:'Звук перегружен. Отодвиньте микрофон и попробуйте ещё раз.',
  too_long:'Запишите только одну фразу за раз.',
};

function result(check) {
  return {checkId:check.id,transcript:check.transcript,assessment:check.assessment};
}

async function inspect({user,row,index,audio}, upload, digest) {
  const item=row.items[index],reference=item.audioText||item.answer, token=randomUUID();
  const reserved=await transaction(async sql=>{
    const pending={pending:true,token,releaseAt:Date.now()+120000};
    const [claimed]=await sql`insert into pronunciation_checks(attempt_id,item_index,audio_digest,transcript,assessment)
      values(${row.id},${index},${digest},'',${sql.json(pending)})
      on conflict(attempt_id,item_index,audio_digest) do update set assessment=excluded.assessment
      where pronunciation_checks.assessment->>'pending'='true' and (pronunciation_checks.assessment->>'releaseAt')::bigint < ${Date.now()}::bigint
      returning id`;
    if (claimed) return {id:claimed.id};
    const [stored]=await sql`select id,transcript,assessment from pronunciation_checks where attempt_id=${row.id} and item_index=${index} and audio_digest=${digest}`;
    if (!stored || stored.assessment?.pending) fail(409,'Запись уже обрабатывается. Повторите запрос чуть позже.');
    return {prior:result(stored)};
  });
  if (reserved.prior) return reserved.prior;
  try {
    await consumeLimit(`pronunciation:${user.id}`,55,86400);
    const samples=monoPcm16k(upload.body);
    const acoustic=samples?assessPronunciation(samples,{sampleRate:16000,reference}):{available:false,reason:'unsupported_audio'};
    if(!acoustic.available && failures[acoustic.reason]) fail(422,failures[acoustic.reason]);
    const {transcript,audioInsight}=await hearRecording(audio,{upload,samples,level:row.level,accent:row.voiceAccent,recognize:transcribe,maxCharacters:1600});
    const coaching=pronunciationCoach({reference,transcript,level:row.level,focusWord:item.focusWord});
    const available=acoustic.available&&coaching.referenceMatched;
    const assessment={available,scores:available?acoustic.scores:undefined,observations:available?acoustic.observations:undefined,
      reason:coaching.referenceMatched?acoustic.reason:'different_words',modelVersion:acoustic.modelVersion,tip:coaching.tip,glossary:coaching.glossary,audioInsight};
    const [saved]=await transaction(sql=>sql`update pronunciation_checks set transcript=${transcript},assessment=${sql.json(assessment)}
      where id=${reserved.id} and assessment->>'token'=${token} returning id,transcript,assessment`);
    if(!saved)fail(409,'Запись уже обрабатывается. Повторите запрос чуть позже.');
    return result(saved);
  } catch(error) {
    await transaction(sql=>sql`delete from pronunciation_checks where id=${reserved.id} and assessment->>'token'=${token}`);
    throw error;
  }
}

export function inspectSpokenAnswer(request) {
  const upload=readUpload(request.audio,'audio');
  const digest=createHash('sha256').update(upload.body).digest('hex');
  const key=request.row.id+':'+request.index+':'+digest;
  if(inFlight.has(key)) return inFlight.get(key);
  const processing=inspect(request,upload,digest).finally(()=>inFlight.delete(key));
  inFlight.set(key,processing);
  return processing;
}
