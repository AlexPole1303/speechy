import { randomInt, randomUUID } from 'node:crypto';
import { textAdjustedDifficulty } from './model-readability.js';
import { assignmentOrder,feedbackMode,feedbackModes } from './assignment-settings.js';

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const TYPES = new Set(['choice', 'multi', 'gap', 'bank', 'order', 'match', 'listening', 'pronunciation', 'conversation']);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DRAFT_FIELDS = 'id, title, topic, generation_settings AS "generationSettings", level, skill, items, variants, blocks, source, version, archived_at AS "archivedAt"';
const SKILLS = new Set(['reading','writing','listening','conversation','grammar','puzzle','vocab']);
const BASE_RATING = {A1:200,A2:400,B1:600,B2:800,C1:1000,C2:1200};
const VARIANT_NAMES = {support:'Вариант с поддержкой',challenge:'Усложнённый вариант'};

function abort(status, message) {
  throw Object.assign(new Error(message), { status, statusCode: status });
}
function id(value, label = 'идентификатор') {
  if (typeof value !== 'string' || !UUID.test(value)) abort(400, `Проверьте ${label}.`);
  return value;
}
function str(value, limit = 4000) {
  return typeof value === 'string' ? value.replace(/\u0000/g, '').trim().slice(0, limit) : '';
}
export function isEnglishSample(value) {
  return typeof value === 'string' && value.length <= 1400 && /\p{Script=Latin}/u.test(value) &&
    !/\p{L}/u.test(value.replace(/\p{Script_Extensions=Latin}/gu, ''));
}
function list(value, limit, field) {
  if (!Array.isArray(value) || value.length > limit) abort(400, `Проверьте поле «${field}». Допустимо до ${limit} элементов.`);
  return value;
}
function strings(value, limit = 40) {
  return list(value || [], limit, 'Варианты').map(x => str(x, 1200)).filter(Boolean);
}
function level(value) {
  if (!LEVELS.has(value)) abort(400, 'Выберите уровень от A1 до C2.');
  return value;
}
function teacher(user) {
  if (user.role !== 'teacher') abort(403, 'Этот раздел доступен преподавателю.');
}
function validBlockBox(box){if(!box || !['x','y','w','h'].every(k=>Number.isFinite(box[k])&&box[k]>=0&&box[k]<=1))return undefined;return {x:box.x,y:box.y,w:Math.min(1-box.x,box.w),h:Math.min(1-box.y,box.h)};}
function cleanBlocks(raw = []) {
  return list(raw, 80, 'Распознанные блоки').map((block, index) => ({
    id: str(block?.id, 100) || randomUUID(),
    title: str(block?.title, 140) || `Блок ${index + 1}`,
    ...(typeof block?.sourceId==='string' && UUID.test(block.sourceId)?{sourceId:block.sourceId,sourceName:str(block.sourceName,150),page:Math.max(1,Math.min(999,Number(block.page)||1)),box:validBlockBox(block.box),confidence:Number.isFinite(block.confidence)?Math.max(0,Math.min(1,block.confidence)):undefined}:{}),
    text: str(block?.text, 18000), uncertain: block?.uncertain === true, selected: block?.selected !== false
  }));
}
function cleanItems(raw = []) {
  const ids = new Set();
  return list(raw, 100, 'Упражнения').map((item, index) => {
    if (!item || !TYPES.has(item.type)) abort(400, `Выберите тип упражнения №${index + 1}.`);
    const suppliedId = str(item.id, 100);
    const itemId = suppliedId && !ids.has(suppliedId) ? suppliedId : randomUUID();
    ids.add(itemId);
    const result = {
      id: itemId, type: item.type, prompt: str(item.prompt), answer: str(item.answer, 4000),
      explanation: str(item.explanation), alternatives: strings(item.alternatives),
      hint: str(item.hint, 1800)
    };
    if(item.weight!=null){const weight=Number(item.weight);if(!Number.isInteger(weight)||weight<1||weight>10)abort(400,'Вес ответа должен быть от 1 до 10 баллов.');if(weight!==1)result.weight=weight;}
    if(item.required===false)result.required=false;
    if(item.spellingVariants===true)result.spellingVariants=true;
    if(item.expandContractions===false)result.expandContractions=false;
    if (['gap','listening','bank','order'].includes(item.type)) {
      result.caseSensitive = item.caseSensitive === true;
      result.ignorePunctuation = item.ignorePunctuation !== false;
      result.allowTypos = item.allowTypos === true;
    }
    for (const key of ['context', 'audioText', 'topic']) {
      const value = str(item[key], 4000);
      if (value) result[key] = value;
    }
    if (item.type === 'choice' && item.presentation === 'translation') result.presentation = 'translation';
    const quote=str(item.sourceQuote,320);
    if(quote) result.sourceQuote=quote;
    if (item.type === 'pronunciation') {
      result.audioText = str(item.audioText ?? item.answer);
      result.answer = result.audioText;
      result.alternatives = [];
    }
    if (item.options) result.options = strings(item.options);
    if (item.pairs) {
      result.pairs = list(item.pairs, 40, 'Пары').map(pair =>
        Array.isArray(pair) ? [str(pair[0], 500), str(pair[1], 500)] : ['', '']);
      if (item.type === 'match') result.answer = JSON.stringify(result.pairs.map(pair => pair[1]));
    }
    if (item.audioUrl) {
      const audioUrl = str(item.audioUrl, 120);
      if (!/^\/api\/media\?id=[\da-f-]{36}$/i.test(audioUrl) || !UUID.test(audioUrl.slice(14))) {
        abort(400, 'Загрузите аудиофайл в редактор.');
      }
      result.audioUrl = audioUrl;
    }
    if(item.type==='listening'&&item.listening!=null){
      const source=item.listening;
      if(typeof source!=='object'||Array.isArray(source))abort(400,'Проверьте настройки аудирования.');
      const limit=source.limit==null?null:Number(source.limit);
      if(limit!==null&&(!Number.isSafeInteger(limit)||limit<1||limit>99))abort(400,'Выберите от 1 до 99 прослушиваний или снимите ограничение.');
      const start=source.start==null||source.start===''?0:Number(source.start),end=source.end==null||source.end===''?null:Number(source.end);
      if(!Number.isFinite(start)||start<0||start>86400||end!==null&&(!Number.isFinite(end)||end<=start||end>86400))
        abort(400,'Конец фрагмента должен быть позже начала. Укажите время в секундах.');
      const clipUrl=str(source.clipUrl,120);
      if(clipUrl&&(!/^\/api\/media\?id=[\da-f-]{36}$/i.test(clipUrl)||!UUID.test(clipUrl.slice(14))))abort(400,'Загрузите аудиофайл в редактор.');
      if(!result.audioUrl&&(start||end!==null||clipUrl))abort(400,'Выбрать фрагмент можно для загруженной записи.');
      result.listening={limit,start,end,transcript:str(source.transcript,4000),...(clipUrl?{clipUrl}:{})};
    }
    return result;
  });
}
function cleanVariants(value, baseLevel) {
  if (value==null) return {};
  if (typeof value!=='object' || Array.isArray(value)) abort(400,'Проверьте варианты урока.');
  const result={};
  for (const key of Object.keys(VARIANT_NAMES)) {
    if (value[key]==null) continue;
    const variant=value[key];
    if (typeof variant!=='object' || Array.isArray(variant)) abort(400,'Проверьте содержание варианта.');
    result[key]={title:str(variant.title,150),level:level(variant.level || baseLevel),items:cleanItems(variant.items)};
  }
  return result;
}
function inferSkill(item) {
  if (item?.type==='choice' && item.presentation==='translation') return 'vocab';
  const skills={conversation:'conversation',pronunciation:'conversation',listening:'listening',gap:'grammar',order:'puzzle',bank:'grammar',match:'vocab'};
  return skills[item?.type] || 'reading';
}
export function validForPublishing(lesson) {
  if (!lesson.title.trim()) abort(400, 'Укажите название работы перед назначением.');
  if (!lesson.items.length) abort(400, 'Добавьте хотя бы одно упражнение.');
  for (const [index, item] of lesson.items.entries()) {
    const invalid = message => abort(400, `Упражнение ${index + 1}. ${message}`);
    if (!item.prompt && !(item.type === 'conversation' && item.topic)) invalid('Добавьте инструкцию.');
    if (item.type === 'conversation') continue;
    if ((item.type === 'pronunciation' || item.presentation === 'translation') && !isEnglishSample(item.audioText)) {
      invalid('Укажите английское слово или фразу для озвучивания длиной до 1400 знаков.');
    }
    if (item.type === 'match') {
      if ((item.pairs || []).length < 2 || item.pairs.some(pair => !pair[0] || !pair[1])) invalid('Составьте хотя бы две полные пары.');
      continue;
    }
    if (!item.answer.trim()) invalid('Укажите правильный ответ.');
    if (['choice', 'multi'].includes(item.type)) {
      if (new Set(item.options || []).size < 2) invalid('Добавьте хотя бы два разных варианта.');
      if (item.presentation === 'translation' && new Set(item.options.map(option=>option.toLowerCase())).size !== item.options.length) {
        invalid('Уберите повторяющиеся варианты перевода.');
      }
      if (item.type === 'choice' && !item.options.includes(item.answer)) invalid('Правильный ответ должен быть среди вариантов.');
      if (item.type === 'multi') {
        let selected;
        try { selected = JSON.parse(item.answer); } catch { /* An incomplete draft can contain plain text. */ }
        if (!Array.isArray(selected) || !selected.length || selected.some(value => !item.options.includes(value))) {
          invalid('Отметьте верные варианты в списке.');
        }
      }
    }
    if (['bank','order'].includes(item.type) && !item.options?.length) invalid('Добавьте слова для сборки ответа.');
    if (item.type === 'listening' && !item.audioText && !item.audioUrl) invalid('Введите текст для озвучивания или загрузите аудио.');
    if (item.type === 'listening' && (item.listening?.start>0||item.listening?.end!=null) && !item.listening.clipUrl) invalid('Сохраните выбранный аудиофрагмент в редакторе.');
  }
}
async function classAccess(sql, user, classId, ownerOnly = false) {
  const [row] = await sql`SELECT c.id, c.name, c.code, c.owner_id AS "ownerId",
    (SELECT count(*)::int FROM class_members m WHERE m.class_id = c.id) AS count
    FROM learning_classes c WHERE c.id = ${id(classId, 'группу')} AND (
      c.owner_id = ${user.id} OR (${!ownerOnly} AND EXISTS (
        SELECT 1 FROM class_members m WHERE m.class_id = c.id AND m.user_id = ${user.id}
      )))`;
  if (!row) abort(404, 'Группа не найдена.');
  return row;
}
async function roster(sql, classId) {
  return await sql`SELECT u.id, u.username, u.name, u.level
    FROM class_members m JOIN accounts u ON u.id = m.user_id
    WHERE m.class_id = ${classId} ORDER BY lower(COALESCE(nullif(u.name,''),u.username)), u.id`;
}
async function ownedLesson(sql, user, lessonId, lockForPublishing=false) {
  teacher(user);
  const [row] = await sql`SELECT ${sql.unsafe(DRAFT_FIELDS)} FROM lesson_drafts
    WHERE id = ${id(lessonId, 'работу')} AND owner_id = ${user.id} ${lockForPublishing?sql`FOR SHARE`:sql``}`;
  if (!row) abort(404, 'Работа не найдена в вашей библиотеке.');
  return row;
}
async function classList(sql, user) {
  return await sql`SELECT c.id, c.name, c.code, c.owner_id AS "ownerId",
    (SELECT count(*)::int FROM class_members n WHERE n.class_id = c.id) AS count
    FROM learning_classes c WHERE c.owner_id = ${user.id} OR EXISTS (
      SELECT 1 FROM class_members m WHERE m.class_id = c.id AND m.user_id = ${user.id}
    ) ORDER BY c.created_at DESC`;
}
async function assignmentsForUser(sql, user, classId = null) {
  return await sql`SELECT a.id, a.class_id AS "classId", c.name AS "className",
    a.snapshot->>'title' AS title, a.snapshot->>'level' AS level,
    COALESCE(a.snapshot->>'skill', CASE a.snapshot->'items'->0->>'type' WHEN 'conversation' THEN 'conversation'
      WHEN 'listening' THEN 'listening' WHEN 'choice' THEN 'reading' WHEN 'multi' THEN 'reading' WHEN 'match' THEN 'reading' ELSE 'writing' END) AS skill,
    CASE WHEN a.owner_id=${user.id} THEN a.lesson_id ELSE null END AS "lessonId",
    jsonb_array_length(a.snapshot->'items') AS "itemCount", a.created_at AS "createdAt",
    a.due, a.available_from AS "availableFrom", COALESCE(a.available_from > now(),false) AS scheduled,
    a.shuffle_exercises AS "shuffleExercises", coalesce(a.feedback_mode,case when a.show_answers then 'explanations' else 'score' end) AS "feedbackMode",
    a.show_answers AS "showAnswers", a.max_attempts AS "maxAttempts", a.scope,
    cardinality(a.target_ids) AS "targetCount",
    p.done AS completed, p.tries AS attempts, p.best AS "bestScore", p.started,
    (a.due IS NOT NULL AND a.due <= now()) AS overdue
    FROM lesson_assignments a JOIN learning_classes c ON c.id = a.class_id
    CROSS JOIN LATERAL (
      SELECT count(*) FILTER (WHERE t.finished)::int AS tries,
        max(attempt_percent(t.items,t.answers,t.score)) FILTER (WHERE t.finished) AS best,
        COALESCE(bool_or(t.finished),false) AS done, COALESCE(bool_or(NOT t.finished),false) AS started
      FROM attempts t WHERE t.assignment_id = a.id AND t.user_id = ${user.id}
    ) p WHERE (${classId}::uuid IS NULL OR a.class_id = ${classId}) AND (
      a.owner_id = ${user.id} OR ((a.available_from IS NULL OR a.available_from <= now()) AND EXISTS (SELECT 1 FROM class_members m WHERE
        m.class_id = a.class_id AND m.user_id = ${user.id})
        AND (a.scope = 'class' OR ${user.id} = ANY(a.target_ids)))
    ) ORDER BY a.created_at DESC`;
}
export async function classroomSummary(sql, user) {
  const classes = await classList(sql, user);
  const assignments = await assignmentsForUser(sql, user);
  if(user.role!=='teacher')return {classes,assignments};
  return {classes,assignments,...await recentForTeacher(sql,user)};
}
async function recentForTeacher(sql,user){
  teacher(user);
  const recentLessons=await sql`SELECT d.id,d.title,d.level,d.updated_at AS "updatedAt",
    EXISTS(SELECT 1 FROM lesson_assignments a WHERE a.lesson_id=d.id) AS published
    FROM lesson_drafts d WHERE d.owner_id=${user.id} AND d.archived_at IS NULL ORDER BY d.updated_at DESC,d.id LIMIT 3`;
  const recentSubmissions=await sql`SELECT t.id,t.user_id AS "studentId",a.id AS "assignmentId",a.class_id AS "classId",
    COALESCE(NULLIF(u.name,''),u.username) AS "studentName",a.snapshot->>'title' AS title,t.finished_at AS "submittedAt",
    attempt_percent(t.items,t.answers,t.score) AS score
    FROM lesson_assignments a JOIN attempts t ON t.assignment_id=a.id JOIN accounts u ON u.id=t.user_id
    WHERE a.owner_id=${user.id} AND t.finished ORDER BY t.finished_at DESC NULLS LAST,t.id LIMIT 3`;
  return {recentLessons,recentSubmissions};
}

export async function assignmentForPractice(sql, user, assignmentId) {
  const [row] = await sql`SELECT a.snapshot, a.class_id AS "classId", a.max_attempts AS "maxAttempts",
    a.due, a.available_from AS "availableFrom", coalesce(a.available_from > now(),false) AS scheduled,
    a.shuffle_exercises AS "shuffleExercises",a.feedback_mode, a.show_answers AS "showAnswers",
    previous.items AS "startedItems", previous.finished AS "previousFinished",
    previous.level AS "startedLevel", previous.adaptation AS "startedAdaptation",previous.topic AS "startedTopic"
    FROM lesson_assignments a JOIN class_members m ON m.class_id = a.class_id AND m.user_id = ${user.id}
    LEFT JOIN LATERAL (SELECT t.items,t.finished,t.level,t.adaptation,t.topic FROM attempts t
      WHERE t.assignment_id=a.id AND t.user_id=${user.id} ORDER BY t.created_at DESC,t.id LIMIT 1) previous ON true
    WHERE a.id = ${id(assignmentId, 'назначение')} AND (a.scope = 'class' OR ${user.id} = ANY(a.target_ids))
    FOR UPDATE OF a`;
  if (!row) abort(404, 'Назначение недоступно для этого профиля.');
  if (row.scheduled) abort(409,'Преподаватель назначил начало работы на более позднее время.');
  const {variants={},...base}=row.snapshot;
  const lesson={...base,skill:base.skill || inferSkill(base.items[0]),adaptation:'main', availableFrom:row.availableFrom,
    classId:row.classId,maxAttempts:row.maxAttempts,due:row.due,showAnswers:row.showAnswers,
    feedbackMode:feedbackMode(row.feedback_mode,row.showAnswers),shuffleExercises:row.shuffleExercises};
  if (row.startedItems && !row.previousFinished) return {...lesson,items:row.startedItems,level:row.startedLevel,
    topic:row.startedTopic || undefined,adaptation:row.startedAdaptation || 'main'};
  if(variants.support || variants.challenge){
    const [rating]=await sql`SELECT rating FROM skill_ratings WHERE user_id=${user.id} AND skill=${lesson.skill}`;
    const baseline=BASE_RATING[base.level],estimate=rating?.rating ?? BASE_RATING[user.level] ?? baseline;
    const adaptation=estimate<=baseline-100?'support':estimate>=baseline+100?'challenge':'main';
    const selected=variants[adaptation];
    if(selected?.items?.length){
      const conversation=selected.items.find(item=>item.type==='conversation');
      Object.assign(lesson,{items:selected.items,level:selected.level,adaptation,topic:conversation?.topic || conversation?.prompt});
    }
  }
  lesson.items=assignmentOrder(lesson.items,row.shuffleExercises,(row.startedItems||[]).map(item=>item.id));
  return lesson;
}

async function createClass(sql, user, data) {
  teacher(user);
  const name = str(data.name, 90);
  if (!name) abort(400, 'Введите название группы.');
  for (let turn = 0; turn < 8; turn++) {
    const code = Array.from({ length: 7 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
    const [row] = await sql`INSERT INTO learning_classes(owner_id, name, code) VALUES (${user.id}, ${name}, ${code})
      ON CONFLICT (code) DO NOTHING RETURNING id, name, code, 0 AS count`;
    if (row) return { class: row };
  }
  abort(503, 'Не удалось создать код группы. Попробуйте ещё раз.');
}
async function joinClass(sql, user, data) {
  if (user.role === 'teacher') abort(403, 'Для входа в учебную группу нужен профиль ученика.');
  const code = str(data.code, 32).toUpperCase().replace(/[\s-]/g, '');
  const [row] = await sql`SELECT id, name, code FROM learning_classes WHERE code = ${code}`;
  if (!row) abort(404, 'Группа с этим кодом не найдена. Проверьте код у преподавателя.');
  await sql`INSERT INTO class_members(class_id, user_id) VALUES (${row.id}, ${user.id})
    ON CONFLICT (class_id,user_id) DO NOTHING`;
  return { class: row };
}
async function saveLesson(sql, user, data) {
  teacher(user);
  const title = str(data.title,150),topic=str(data.topic,150),rawSettings=data.generationSettings||{};
  let settings={};
  if(rawSettings.sourceMode){
    if(!['photo','text','scratch'].includes(rawSettings.sourceMode)||!['easier','standard','harder'].includes(rawSettings.difficulty)||!Number.isInteger(rawSettings.count)||rawSettings.count<1||rawSettings.count>12)abort(400,'Проверьте параметры урока.');
    settings={sourceMode:rawSettings.sourceMode,difficulty:rawSettings.difficulty,count:rawSettings.count,vocabulary:strings(rawSettings.vocabulary,20)};
    if(rawSettings.classId)settings.classId=id(rawSettings.classId,'группу');
    if(rawSettings.studentId){if(!settings.classId)abort(400,'Выберите группу ученика.');settings.studentId=id(rawSettings.studentId,'ученика');}
  }
  const items = cleanItems(data.items);
  const cefr = level(data.level || 'A2');
  const variants = cleanVariants(data.variants,cefr);
  const authoredItems = [...items,...Object.values(variants).flatMap(variant=>variant.items)];
  const mediaIds = [...new Set(authoredItems.flatMap(item=>[item.audioUrl,item.listening?.clipUrl].filter(Boolean).map(url=>url.slice(14))))];
  if (mediaIds.length) {
    const [media] = await sql`SELECT count(*)::int AS found FROM media_files
      WHERE owner_id=${user.id} AND id IN ${sql(mediaIds)}`;
    if (media.found !== mediaIds.length) abort(403, 'В работу можно добавить аудио, загруженное в вашем профиле.');
  }
  const blocks = cleanBlocks(data.blocks);
  const sourceIds=[...new Set(blocks.map(b=>b.sourceId).filter(Boolean))];
  if(sourceIds.length){const [sources]=await sql`select count(*)::int as n from worksheet_sources where owner_id=${user.id} and id=any(${sourceIds}::uuid[])`;if(sources.n!==sourceIds.length)abort(403,'В работу можно добавить только свои исходные файлы.');}
  const source = str(data.source, 40000);
  const skill = SKILLS.has(data.skill) ? data.skill : 'auto';
  let row;
  if (data.id) {
    const version = Number(data.version);
    if (!Number.isInteger(version) || version < 1) abort(400, 'Обновите редактор, чтобы загрузить версию работы.');
    [row] = await sql`UPDATE lesson_drafts SET title=${title}, topic=CASE WHEN ${Object.hasOwn(data,'topic')} THEN ${topic} ELSE topic END, generation_settings=CASE WHEN ${Object.hasOwn(data,'generationSettings')} THEN ${sql.json(settings)}::jsonb ELSE generation_settings END, level=${cefr}, skill=${skill}, items=${sql.json(items)},
      variants=CASE WHEN ${Object.hasOwn(data,'variants')} THEN ${sql.json(variants)}::jsonb ELSE variants END,
      blocks=${sql.json(blocks)}, source=${source}, updated_at=now(), version=version+1
      WHERE id=${id(data.id, 'работу')} AND owner_id=${user.id} AND version=${version}
      RETURNING ${sql.unsafe(DRAFT_FIELDS)}`;
    if (!row) {
      await ownedLesson(sql, user, data.id);
      abort(409, 'Работу изменили в другом окне. Откройте свежую версию из библиотеки.');
    }
  } else {
    const newId = data.clientDraftId ? id(data.clientDraftId, 'черновик') : randomUUID();
    [row] = await sql`INSERT INTO lesson_drafts(id,owner_id,title,topic,generation_settings,level,skill,items,variants,blocks,source)
      VALUES (${newId},${user.id},${title},${topic},${sql.json(settings)},${cefr},${skill},${sql.json(items)},${sql.json(variants)},${sql.json(blocks)},${source})
      ON CONFLICT (id) DO NOTHING RETURNING ${sql.unsafe(DRAFT_FIELDS)}`;
    if (!row) row=await ownedLesson(sql,user,newId);
  }
  return { lesson: row };
}
async function publish(sql, user, data) {
  const lesson = await ownedLesson(sql, user, data.lessonId, true);
  const token = id(data.publishToken, 'ключ назначения');
  const existing = await sql`SELECT id, class_id AS "classId" FROM lesson_assignments
    WHERE owner_id = ${user.id} AND publish_token = ${token} AND lesson_id = ${lesson.id}`;
  if (existing.length) return { assignments: existing };
  if (lesson.archivedAt) abort(400, 'Сначала верните работу из архива.');
  if (Number(data.version) !== lesson.version) abort(409, 'Версия работы изменилась. Обновите редактор перед назначением.');
  validForPublishing(lesson);
  for (const [key,variant] of Object.entries(lesson.variants)) {
    try {validForPublishing({title:lesson.title,items:variant.items});}
    catch(error) {if(error.status===400)abort(400,VARIANT_NAMES[key]+'. '+error.message);throw error;}
  }
  const max = Number(data.maxAttempts ?? 1);
  if (!Number.isInteger(max) || max < 1 || max > 30) abort(400, 'Укажите от 1 до 30 попыток.');
  const due = data.due ? new Date(data.due) : null;
  const availableFrom = data.availableFrom ? new Date(data.availableFrom) : null;
  if (availableFrom && !Number.isFinite(availableFrom.getTime())) abort(400,'Проверьте дату и время открытия.');
  if (availableFrom && due && availableFrom>=due) abort(400,'Срок сдачи должен быть позже открытия.');
  if (data.feedbackMode!=null && !feedbackModes.includes(data.feedbackMode)) abort(400,'Выберите режим обратной связи.');
  if (data.shuffleExercises!=null && typeof data.shuffleExercises!=='boolean') abort(400,'Проверьте настройку перемешивания.');
  const mode=feedbackMode(data.feedbackMode,data.showAnswers);
  const shuffleExercises=data.shuffleExercises===true;
  if (due && (!Number.isFinite(due.getTime()) || due.getTime() <= Date.now())) abort(400, 'Срок сдачи должен быть в будущем.');
  const targets = list(data.targets, 40, 'Группы');
  if (!targets.length) abort(400, 'Выберите хотя бы одну группу.');
  const groupIds = targets.map(x => id(x?.classId, 'группу'));
  if (new Set(groupIds).size !== groupIds.length) abort(400, 'Уберите повторяющиеся группы.');
  const owned = await sql`SELECT id FROM learning_classes WHERE owner_id=${user.id} AND id IN ${sql(groupIds)}`;
  if (owned.length !== targets.length) abort(404, 'Одна из групп недоступна.');
  const normalized = [];
  for (const target of targets) {
    const subgroup=target.scope==='subgroup';
    const scope = subgroup?'students':target.scope||'class';
    if (!['class','students'].includes(scope)) abort(400, 'Выберите получателей.');
    const ids = subgroup?(await sql`SELECT user_id FROM class_subgroup_members WHERE class_id=${target.classId} AND subgroup_id=${id(target.subgroupId,'подгруппу')}`).map(row=>row.user_id):scope === 'students' ? [...new Set(list(target.studentIds, 500, 'Ученики').map(value => id(value, 'ученика')))] : [];
    if (scope === 'students' && !ids.length) abort(400, 'Выберите хотя бы одного ученика.');
    if (ids.length) {
      const [row] = await sql`SELECT count(*)::int AS found FROM class_members WHERE class_id=${target.classId} AND user_id IN ${sql(ids)}`;
      if (row.found !== ids.length) abort(400, 'Один из выбранных учеников не состоит в этой группе.');
    }
    normalized.push({ class_id: target.classId, scope, target_ids: ids });
  }
  const firstConversation = lesson.items.find(x => x.type === 'conversation');
  const assignedSkill=lesson.skill==='auto' ? inferSkill(lesson.items[0]) : lesson.skill;
  const rated=(items,level)=>items.map(item=>{
    const skill=lesson.skill==='auto'?(item.type==='pronunciation'?'pronunciation':inferSkill(item)):assignedSkill;
    return {...item,skill,difficulty:textAdjustedDifficulty(item,skill,BASE_RATING[level])};
  });
  const variants=Object.fromEntries(Object.entries(lesson.variants).map(([key,v])=>[key,{...v,items:rated(v.items,v.level)}]));
  const snapshot = { version: lesson.version, title: lesson.title, level: lesson.level, items: rated(lesson.items,lesson.level),
    variants,skill:assignedSkill,learningTopic:lesson.topic||'',feedbackMode:mode,shuffleExercises,availableFrom:availableFrom?.toISOString()||null };
  if (firstConversation) snapshot.topic = firstConversation.topic || firstConversation.prompt;
  await sql`INSERT INTO lesson_assignments(owner_id, class_id, lesson_id, snapshot, scope, target_ids,
    max_attempts, show_answers, due, available_from, shuffle_exercises, feedback_mode, publish_token)
    SELECT ${user.id}, dest.class_id, ${lesson.id}, ${sql.json(snapshot)}, dest.scope, dest.target_ids,
      ${max}, ${mode!=='score'}, ${due}, ${availableFrom}, ${shuffleExercises}, ${mode}, ${token}
    FROM jsonb_to_recordset(${sql.json(normalized)}::jsonb) AS dest(class_id uuid, scope text, target_ids uuid[])
    ON CONFLICT (owner_id,publish_token,class_id) DO NOTHING`;
  const assignments = await sql`SELECT id, class_id AS "classId" FROM lesson_assignments
    WHERE owner_id=${user.id} AND publish_token=${token} AND lesson_id=${lesson.id} ORDER BY created_at, class_id`;
  return { assignments };
}

function formatResponse(value) {
  if (value === '__conversation__') return 'Диалог завершён';
  if (typeof value !== 'string') return Array.isArray(value) ? value.join(' · ') : '';
  if (value.startsWith('[')) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.join(' · ');
    } catch { /* Free text can also start with a bracket. */ }
  }
  return value;
}
function itemForResponse(items, answer) {
  return items.find(item => item.id === answer.itemId) || items[Number(answer.index)] || {};
}
function detailedAnswers(items, answers, mode) {
  if(mode==='score')return [];
  const showKey=mode==='answers'||mode==='explanations';
  return (answers||[]).map(answer=>{
    const item=itemForResponse(items,answer),skipped=answer.skipped===true||!String(answer.answer??'').trim();
    return {prompt:item.prompt||item.topic||'Упражнение',context:item.context||'',answer:formatResponse(answer.answer),
      correct:skipped?null:answer.correct===true,skipped,expected:showKey?formatResponse(item.answer||''):'',
      explanation:mode==='explanations'?answer.explanation||item.explanation||'':''};
  });
}
async function selfResults(sql, user, classId, assignmentId) {
  await classAccess(sql, user, classId);
  const rows = await sql`SELECT t.id, t.assignment_id AS "assignmentId", a.snapshot->>'title' AS title,
    attempt_percent(t.items,t.answers,t.score) AS score, t.finished_at AS "finishedAt",
    COALESCE(t.feedback_mode,a.feedback_mode,CASE WHEN t.show_answers THEN 'explanations' ELSE 'score' END) AS "feedbackMode",
    t.answers,t.items,t.level,t.adaptation
    FROM attempts t JOIN lesson_assignments a ON a.id=t.assignment_id
    JOIN class_members m ON m.class_id=a.class_id AND m.user_id=t.user_id
    WHERE t.finished AND t.user_id=${user.id} AND a.class_id=${classId}
      AND (a.available_from IS NULL OR a.available_from<=now())
      AND (${assignmentId}::uuid IS NULL OR a.id=${assignmentId})
      AND (a.scope='class' OR t.user_id=ANY(a.target_ids))
    ORDER BY t.finished_at DESC NULLS LAST,t.id LIMIT 30`;
  return {results:rows.map(({items,answers,...record})=>({...record,reveal:record.feedbackMode!=='score',
    answers:detailedAnswers(items,answers,record.feedbackMode)}))};
}
const distributionBands=[[0,39],[40,59],[60,79],[80,99],[100,100]];
function aggregate(records) {
  const scored=records.filter(record=>Number.isFinite(record.best));
  const durations=records.reduce((sum,r)=>sum+(r.timed||0),0);
  const pending=records.filter(record=>!record.scheduled && !record.tries);
  return {assigned:records.length,started:records.filter(r=>r.started).length,completed:records.filter(r=>r.tries>0).length,
    pending:pending.length,overdue:pending.filter(record=>record.pastDue).length,
    upcoming:records.filter(record=>record.scheduled).length,
    attempts:records.reduce((sum,r)=>sum+r.tries,0),
    average:scored.length?Math.round(scored.reduce((sum,r)=>sum+r.best,0)/scored.length):null,
    averageSeconds:durations?Math.round(records.reduce((sum,r)=>sum+(r.seconds||0),0)/durations):null,
    distribution:distributionBands.map(([min,max],i)=>({min,max,count:records.reduce((sum,r)=>sum+(r.bands?.[i]||0),0)}))};
}
function byOutcome(rows,field) {
  const groups=new Map();
  for(const row of rows) {
    const key=row[field];
    const entry=groups.get(key)||{name:key,correct:0,wrong:0,skipped:0,unanswered:0};
    for(const count of ['correct','wrong','skipped','unanswered'])entry[count]+=row[count];
    groups.set(key,entry);
  }
  return [...groups.values()].map(group=>({...group,answered:group.correct+group.wrong,
    percent:group.correct+group.wrong?Math.round(100*group.correct/(group.correct+group.wrong)):null}))
    .sort((a,b)=>(b.percent??-1)-(a.percent??-1)||b.answered-a.answered||a.name.localeCompare(b.name,'ru'));
}
async function classReport(sql, user, data) {
  teacher(user);
  const group = await classAccess(sql, user, data.classId, true);
  const allStudents = await roster(sql, group.id);
  const allAssignments = await sql`SELECT id, snapshot->>'title' AS title, snapshot->>'level' AS level,
    due,available_from AS "availableFrom",coalesce(available_from>now(),false) AS scheduled,coalesce(due<now(),false) AS "pastDue",
    created_at AS "createdAt", scope, target_ids AS "targetIds" FROM lesson_assignments
    WHERE class_id=${group.id} ORDER BY created_at DESC`;
  const studentId = data.studentId ? id(data.studentId, 'ученика') : null;
  const assignmentId = data.assignmentId ? id(data.assignmentId, 'назначение') : null;
  if (studentId && !allStudents.some(student => student.id === studentId)) abort(404, 'Ученик не найден в этой группе.');
  if (assignmentId && !allAssignments.some(a => a.id === assignmentId)) abort(404, 'Назначение не найдено в этой группе.');
  const selectedStudents = allStudents.filter(student => !studentId || student.id === studentId);
  const selectedAssignments = allAssignments.filter(a => !assignmentId || a.id === assignmentId);
  const filter = sql`a.class_id=${group.id} AND (${studentId}::uuid IS NULL OR t.user_id=${studentId})
    AND (${assignmentId}::uuid IS NULL OR t.assignment_id=${assignmentId})
    AND (a.scope='class' OR t.user_id=ANY(a.target_ids)) AND EXISTS
    (SELECT 1 FROM class_members cm WHERE cm.class_id=a.class_id AND cm.user_id=t.user_id)`;
  const rawProgress = await sql`WITH selected AS (
      SELECT t.user_id AS student,t.assignment_id AS assignment,t.finished,
        CASE WHEN t.finished THEN attempt_percent(t.items,t.answers,t.score) END AS percent,
        CASE WHEN t.finished AND t.finished_at>=t.created_at THEN extract(epoch FROM t.finished_at-t.created_at) END AS seconds
      FROM attempts t JOIN lesson_assignments a ON a.id=t.assignment_id WHERE ${filter}
    ) SELECT student,assignment,true AS started,count(*) FILTER (WHERE finished)::int AS tries,max(percent) AS best,
      count(seconds)::int AS timed,coalesce(sum(seconds),0)::float8 AS seconds,
      ARRAY[count(*) FILTER (WHERE percent BETWEEN 0 AND 39)::int,count(*) FILTER (WHERE percent BETWEEN 40 AND 59)::int,
        count(*) FILTER (WHERE percent BETWEEN 60 AND 79)::int,count(*) FILTER (WHERE percent BETWEEN 80 AND 99)::int,
        count(*) FILTER (WHERE percent=100)::int] AS bands
    FROM selected GROUP BY student,assignment`;
  const byStudent = new Map(selectedStudents.map(s => [s.id, []]));
  const byAssignment = new Map(selectedAssignments.map(a => [a.id, []]));
  const lookup = new Map(rawProgress.map(row => [row.student + row.assignment, row]));
  const all = [];
  for (const assignment of selectedAssignments) {
    const targets = new Set(assignment.targetIds);
    for (const student of selectedStudents) {
      if (assignment.scope !== 'class' && !targets.has(student.id)) continue;
      const progress = lookup.get(student.id + assignment.id);
      const record = {...progress,scheduled:assignment.scheduled,pastDue:assignment.pastDue,tries:progress?.tries || 0};
      byStudent.get(student.id).push(record);
      byAssignment.get(assignment.id).push(record);
      all.push(record);
    }
  }
  const counts = await sql`WITH expanded AS (
      SELECT a.id AS assignment,a.snapshot->>'title' AS title,t.adaptation,t.level,q.item,
        coalesce(nullif(a.snapshot->>'learningTopic',''),a.snapshot->>'title') AS theme,
        coalesce(q.item->>'id',q.n::text) AS item_id, t.answers, t.answers->((q.n-1)::int) AS positional
      FROM attempts t JOIN lesson_assignments a ON a.id=t.assignment_id
      CROSS JOIN LATERAL jsonb_array_elements(t.items) WITH ORDINALITY AS q(item,n)
      WHERE ${filter}
    ), resolved AS (
      SELECT *, CASE WHEN positional IS NULL OR positional->>'itemId' IS NULL OR positional->>'itemId'=item_id THEN positional
        ELSE (SELECT value FROM jsonb_array_elements(answers) WHERE value->>'itemId'=item_id LIMIT 1) END AS entry
      FROM expanded
    ), classified AS (
      SELECT assignment,title,adaptation,level,theme,item_id,coalesce(nullif(item->>'prompt',''),item->>'topic','Упражнение') AS prompt,
        coalesce(nullif(item->>'skill',''),CASE item->>'type' WHEN 'listening' THEN 'listening' WHEN 'gap' THEN 'grammar'
          WHEN 'pronunciation' THEN 'pronunciation' WHEN 'conversation' THEN 'conversation' WHEN 'order' THEN 'puzzle'
          WHEN 'match' THEN 'vocab' WHEN 'composition' THEN 'writing' ELSE 'reading' END) AS skill,
        CASE WHEN entry IS NULL THEN 'unanswered'
          WHEN entry->>'skipped'='true' OR coalesce(btrim(entry->>'answer'),'')='' THEN 'skipped'
          WHEN entry->>'correct'='true' THEN 'correct' ELSE 'wrong' END AS outcome,left(entry->>'answer',200) AS response
      FROM resolved
    ), tally AS (
      SELECT assignment,adaptation,item_id,level,title,theme,prompt,skill,count(*)::int AS present,
        count(*) FILTER (WHERE outcome='correct')::int AS correct,count(*) FILTER (WHERE outcome='wrong')::int AS wrong,
        count(*) FILTER (WHERE outcome='skipped')::int AS skipped,count(*) FILTER (WHERE outcome='unanswered')::int AS unanswered
      FROM classified GROUP BY assignment,adaptation,item_id,level,title,theme,prompt,skill
    ), frequent AS (
      SELECT DISTINCT ON (assignment,adaptation,item_id) assignment,adaptation,item_id,response
      FROM classified WHERE outcome='wrong' GROUP BY assignment,adaptation,item_id,response
      ORDER BY assignment,adaptation,item_id,count(*) DESC,response
    ) SELECT t.assignment AS "assignmentId",t.adaptation,t.item_id AS "itemId",t.level,t.title,t.theme,t.prompt,t.skill,
        t.present,t.correct,t.wrong,t.skipped,t.unanswered,f.response AS common
      FROM tally t LEFT JOIN frequent f USING(assignment,adaptation,item_id)
      ORDER BY t.title,t.adaptation,t.prompt,t.item_id`;
  const exercises=counts.map(row=>({...row,common:formatResponse(row.common),total:row.correct+row.wrong,
    percent:row.correct+row.wrong?Math.round(100*row.correct/(row.correct+row.wrong)):null}));
  const history = await sql`SELECT t.id, attempt_percent(t.items,t.answers,t.score) AS score,
    t.finished_at AS "finishedAt",t.created_at AS "startedAt",t.user_id AS "studentId",
    u.name, u.username, a.id AS "assignmentId", a.snapshot->>'title' AS title,
    t.items,t.level,t.adaptation,t.answers
    FROM attempts t JOIN lesson_assignments a ON a.id=t.assignment_id JOIN accounts u ON u.id=t.user_id
    WHERE t.finished AND ${filter} ORDER BY t.finished_at DESC NULLS LAST LIMIT 40`;
  return {
    class: group, filters: { students: allStudents, assignments: allAssignments.map(({id,title}) => ({id,title})) },
    totals: {...aggregate(all),studentsStarted:[...byStudent.values()].filter(rs=>rs.some(r=>r.started)).length,
      studentsCompleted:[...byStudent.values()].filter(rs=>rs.some(r=>r.tries>0)).length},
    exercises,skills:byOutcome(exercises,'skill'),topics:byOutcome(exercises,'theme'),
    trend:studentId?history.slice().reverse().map(({finishedAt,score,title,id})=>({finishedAt,score,title,id})):[],
    students: selectedStudents.map(s => ({ ...s, ...aggregate(byStudent.get(s.id)) })),
    assignments: selectedAssignments.map(({targetIds, ...a}) => ({ ...a, ...aggregate(byAssignment.get(a.id)) })),
    errors: exercises.filter(item => item.wrong)
      .sort((a,b) => b.wrong - a.wrong || (b.wrong / b.total) - (a.wrong / a.total)),
    history: history.map(({items,answers,...record}) => ({...record, answers: detailedAnswers(items,answers,'explanations')}))
  };
}

export async function classroomAction(action, data = {}, { sql, user, fail }) {
  if (!user?.id) return fail(401, 'Войдите в аккаунт.');
  switch (action) {
    case 'class.create': return createClass(sql, user, data);
    case 'class.join': return joinClass(sql, user, data);
    case 'class.list': return { classes: await classList(sql, user) };
    case 'class.get': {
      const group = await classAccess(sql, user, data.id);
      const students = group.ownerId === user.id ? await roster(sql, group.id) : [];
      return { class: group, students, assignments: await assignmentsForUser(sql, user, group.id) };
    }
    case 'class.subgroups': case 'class.subgroup.save': case 'class.subgroup.delete': {
      teacher(user);const group=await classAccess(sql,user,data.classId||data.id,true);
      if(action==='class.subgroups'){
        const subgroups=await sql`SELECT s.id,s.name,s.version,ARRAY(SELECT m.user_id FROM class_subgroup_members m WHERE m.subgroup_id=s.id ORDER BY m.user_id) AS "studentIds"
          FROM class_subgroups s WHERE s.class_id=${group.id} ORDER BY lower(s.name),s.id`;
        return {subgroups};
      }
      if(action==='class.subgroup.delete'){
        const [row]=await sql`DELETE FROM class_subgroups WHERE id=${id(data.subgroupId)} AND class_id=${group.id} AND version=${Number(data.version)||0} RETURNING id`;
        if(!row)abort(409,'Подгруппа изменилась. Обновите список.');return {ok:true};
      }
      const name=str(data.name,90),ids=[...new Set(list(data.studentIds||[],500,'Ученики').map(value=>id(value,'ученика')))];
      if(!name)abort(400,'Введите название подгруппы.');
      if(ids.length){const [members]=await sql`SELECT count(*)::int AS found FROM class_members WHERE class_id=${group.id} AND user_id IN ${sql(ids)}`;if(members.found!==ids.length)abort(400,'Выберите учеников этого класса.');}
      let subgroup;
      try{
        [subgroup]=data.subgroupId?await sql`UPDATE class_subgroups SET name=${name},version=version+1 WHERE id=${id(data.subgroupId)} AND class_id=${group.id} AND version=${Number(data.version)||0} RETURNING id,name,version`:
          await sql`INSERT INTO class_subgroups(class_id,name) VALUES (${group.id},${name}) RETURNING id,name,version`;
      }catch(error){if(error.code==='23505')abort(409,'Подгруппа с таким названием уже есть.');throw error;}
      if(!subgroup)abort(409,'Подгруппа изменилась. Обновите список.');
      await sql`DELETE FROM class_subgroup_members WHERE subgroup_id=${subgroup.id}`;
      if(ids.length)await sql`INSERT INTO class_subgroup_members ${sql(ids.map(user_id=>({class_id:group.id,subgroup_id:subgroup.id,user_id})))}`;
      return {subgroup:{...subgroup,studentIds:ids}};
    }
    case 'class.recent': return recentForTeacher(sql,user);
    case 'class.members': {
      teacher(user);
      const group = await classAccess(sql, user, data.id, true);
      return { students: await roster(sql, group.id) };
    }
    case 'lesson.list': {
      teacher(user);
      const lessons = await sql`SELECT d.id,d.title,d.topic,d.generation_settings->>'sourceMode' AS "generationMode",d.skill,d.level,jsonb_array_length(d.items) AS "itemCount",
        d.updated_at AS "updatedAt",d.version,(d.variants <> '{}'::jsonb) AS adaptive,
        (SELECT count(*)::int FROM lesson_assignments a WHERE a.lesson_id=d.id) AS published,
        (SELECT count(*)::int FROM lesson_assignments a WHERE a.lesson_id=d.id AND a.available_from>now()) AS scheduled,
        ARRAY(SELECT DISTINCT a.class_id FROM lesson_assignments a WHERE a.lesson_id=d.id) AS "classIds",
        ARRAY(SELECT DISTINCT CASE WHEN i->>'presentation'='translation' THEN 'translation' ELSE i->>'type' END FROM jsonb_array_elements(d.items) i) AS types
        FROM lesson_drafts d WHERE d.owner_id=${user.id}
        AND (d.archived_at IS NOT NULL)=${data.archived===true} ORDER BY d.updated_at DESC, d.id`;
      return { lessons };
    }
    case 'lesson.get': return { lesson: await ownedLesson(sql, user, data.id) };
    case 'lesson.save': return saveLesson(sql, user, data);
    case 'lesson.delete': {
      teacher(user);
      const [row]=await sql`SELECT id,version FROM lesson_drafts WHERE id=${id(data.id,'работу')} AND owner_id=${user.id} FOR UPDATE`;
      if(!row)abort(404,'Работа не найдена в вашей библиотеке.');
      if(data.version!=null&&Number(data.version)!==row.version)abort(409,'Работу изменили в другом окне. Обновите библиотеку.');
      const [assigned]=await sql`SELECT id FROM lesson_assignments WHERE lesson_id=${row.id} LIMIT 1`;
      if(assigned)abort(409,'Назначенную работу можно переместить в архив.');
      await sql`DELETE FROM lesson_drafts WHERE id=${row.id} AND owner_id=${user.id}`;
      return {ok:true};
    }
    case 'lesson.archive': {
      teacher(user);
      const [row]=await sql`UPDATE lesson_drafts SET archived_at=CASE WHEN ${data.archived===true} THEN now() ELSE NULL END,
        updated_at=now(),version=version+1 WHERE id=${id(data.id,'работу')} AND owner_id=${user.id}
        RETURNING id,archived_at AS "archivedAt"`;
      if (!row) abort(404,'Работа не найдена в вашей библиотеке.');
      return {lesson:row};
    }
    case 'lesson.duplicate': {
      const original = await ownedLesson(sql, user, data.id);
      const title = str((original.title || 'Без названия') + ' (копия)', 150);
      const [copy] = await sql`INSERT INTO lesson_drafts(owner_id,title,topic,generation_settings,level,skill,items,variants,blocks,source)
        VALUES (${user.id},${title},${original.topic||''},${sql.json(original.generationSettings||{})},${original.level},${original.skill},${sql.json(original.items)},${sql.json(original.variants)},${sql.json(original.blocks)},${original.source})
        RETURNING ${sql.unsafe(DRAFT_FIELDS)}`;
      return { lesson: copy };
    }
    case 'assignment.list': return { assignments: await assignmentsForUser(sql, user, data.classId ? id(data.classId) : null) };
    case 'assignment.publish': return publish(sql, user, data);
    case 'report.class': return classReport(sql, user, data);
    case 'report.self': return selfResults(sql, user, id(data.classId, 'группу'), data.assignmentId ? id(data.assignmentId,'назначение') : null);
    default: return fail(404, 'Действие не найдено.');
  }
}
