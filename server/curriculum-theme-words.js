// Five independent examples per level and topic. The marked span is the exact
// expression the learner restores; inflected or multiword answers remain intact.
const rows = {
  A1:{
    everyday:[
      ['чашка','This [cup] is for my tea.'],['ложка','I need a [spoon] for my soup.'],['завтрак','Our [breakfast] is on the table.'],
      ['полотенце','Put the [towel] by the bath.'],['хлеб','We eat [bread] with cheese.']],
    travel:[
      ['лодка','The [boat] is on the lake.'],['станция','We meet at the [station].'],['место для сидения','This [seat] is free.'],
      ['карта местности','There is a [map] in my bag.'],['автобусная остановка','The [bus stop] is near my home.']],
    study:[
      ['линейка','Use a [ruler] for this line.'],['тетрадь','My [notebook] is open.'],['урок','Our first [lesson] starts at nine.'],
      ['страница','Open the book on this [page].'],['мел','The teacher has white [chalk].']],
    work:[
      ['фартук','The cook puts on an [apron].'],['поднос','The cups are on the [tray].'],['магазин','My sister works in a [shop].'],
      ['стол для работы','My bag is under my [desk].'],['коробка','The new cups are in a [box].']],
    culture:[
      ['песня','We sing one [song] together.'],['рисунок','My [drawing] shows a cat.'],['танец','I know this [dance].'],
      ['фильм','The [film] starts at six.'],['барабан','I play a small [drum].']],
    community:[
      ['ворота','The garden [gate] is open.'],['лавочка','There is a [bench] by the tree.'],['парк','We play in the [park].'],
      ['стена','Put your bike by the [wall].'],['улица','Our [street] has five houses.']],
  },
  A2:{
    everyday:[
      ['чек','Keep the [receipt] in your pocket.'],['чайник','Fill the [kettle] with water.'],['холодильник','The milk is in the [fridge].'],
      ['покупатель','The [customer] wants a blue bag.'],['остатки еды','We ate the [leftovers] for lunch.']],
    travel:[
      ['паром','The [ferry] takes cars across the river.'],['причал','Our boat leaves from the east [pier].'],['чемодан','Her [suitcase] has two wheels.'],
      ['расписание','The new [timetable] starts on Monday.'],['туда и обратно','I bought a [return] ticket.']],
    study:[
      ['упражнение','The last [exercise] has five questions.'],['расписание занятий','Our [class timetable] is on the wall.'],['партнёр','Discuss the picture with a [partner].'],
      ['домашнее задание','I finished my [homework] before dinner.'],['оценка','She got a good [mark] for the story.']],
    work:[
      ['рабочая смена','My morning [shift] starts at seven.'],['именной значок','Wear your name [badge] at the counter.'],['прилавок','Please wipe the [counter] after work.'],
      ['коллега','A [colleague] can help us carry the boxes.'],['перерыв','We have a [break] at noon.']],
    culture:[
      ['сцена для выступления','The band walked onto the [stage].'],['зрители','The [audience] clapped at the end.'],['припев','We all sang the [chorus] together.'],
      ['плакат','The [poster] shows the date of the concert.'],['текст песни','I can read the [lyrics] on the screen.']],
    community:[
      ['перчатки','Bring your [gloves] to the garden.'],['обмен','The book [swap] is open to everyone.'],['мешок для мусора','Put the paper in a [rubbish bag].'],
      ['вход','Wait at the main [entrance].'],['сосед','My [neighbour] lives across the street.']],
  },
  B1:{
    everyday:[
      ['починка','The [repair] cost less than a new lamp.'],['запасной','I left a [spare] key downstairs.'],['подоконник','Put the plant on the [windowsill].'],
      ['забрать','Can you [collect] the toaster after work?'],['закончиться','We may [run out of] tea before Friday.']],
    travel:[
      ['багажная бирка','Write the hotel name on the [luggage tag].'],['стойка регистрации','Leave the case at [reception].'],['пересадка','We missed our [connection] at the small station.'],
      ['платформа','The train leaves from [platform] three.'],['приземлиться','The plane should [land] before sunset.']],
    study:[
      ['план работы','Send a short [outline] before writing the report.'],['черновик','Our first [draft] had no conclusion.'],['срок сдачи','The project [deadline] is next Friday.'],
      ['отзывы и замечания','Useful [feedback] helped me improve the introduction.'],['по желанию','The extra exercise is [optional].']],
    work:[
      ['посылка','The [parcel] is ready for the driver.'],['этикетка','Print the [label] before sealing the box.'],['дальнейшие указания','Wait for [further instructions] before sending the order.'],
      ['пополнять запасы','The shop needs to [restock] its empty shelves.'],['накладная о доставке','The driver gave us a [delivery note].']],
    culture:[
      ['концовка','The new [ending] surprised the film club.'],['режиссёр','The [director] introduced the actors.'],['пьеса','Our class watched a [play] at the theatre.'],
      ['главный герой','The [main character] returns in the last scene.'],['скучный','The first act was [boring], but the second was lively.']],
    community:[
      ['тропа','The [path] runs beside the river.'],['инструменты','Return the garden [tools] before dark.'],['пологий','A [gentle] hill is easier to climb.'],
      ['волонтёр','A [volunteer] showed us the shorter route.'],['поливочная лейка','Fill the [watering can] at the tap.']],
  },
  B2:{
    everyday:[
      ['бюллетень','Each flat received one [ballot].'],['испытательный срок проекта','The new rota will run for a [trial period].'],['график дежурств','Check the [rota] before booking a machine.'],
      ['большинство','A [majority] of respondents supported longer hours.'],['свободный промежуток','I reserved a late [slot] in the laundry room.']],
    travel:[
      ['бронирование','Both trains appear on one [booking].'],['возврат денег','The operator offered a full [refund].'],['цена проезда','The daily bus [fare] made the hostel less attractive.'],
      ['страховое покрытие','Separate bookings have no automatic [cover].'],['перебронировать','The desk can [rebook] the entire trip.']],
    study:[
      ['анонимный','The class gave [anonymous] comments on each draft.'],['исправленный вариант','The [revised version] answers the reader’s question.'],['критерий','Choose a single [criterion] for assessing clarity.'],
      ['экспертная проверка коллегами','The exercise introduces [peer review] in small groups.'],['оценивать','We need to [assess] the quality of the changes.']],
    work:[
      ['поставщик','The [supplier] sent two fabric samples.'],['характеристика изделия','The signed [specification] lists the exact dimensions.'],['нагрузка','The team’s [workload] varied from week to week.'],
      ['одобрить','Only the team leader can [approve] the purchase.'],['образец материала','We tested a [sample] before placing the order.']],
    culture:[
      ['выставочная подпись','The small [caption] names the photographer.'],['разоблачать развязку','The cover should not [give away] the ending.'],['расположение произведений','The [layout] guides visitors from room to room.'],
      ['намекать','The empty chair can [hint at] a missing character.'],['оговорка в отзыве','Her only [reservation] concerns the small print.']],
    community:[
      ['место для разгрузки','The bakery needs a [loading bay] close by.'],['пешеходный переход','Volunteers counted children at the [crossing].'],['данные наблюдений','The [observations] cover only the morning rush.'],
      ['затронуть','Late deliveries may [affect] nearby homes.'],['час пик','Traffic falls after the morning [rush hour].']],
  },
  C1:{
    everyday:[
      ['подтверждать получение','The provider must [acknowledge] a repair request within one day.'],['измеримый ориентир','The agreement sets a clear [benchmark] for response times.'],['условие договора','Each [clause] covers a different part of the service.'],
      ['обязательство','A vague promise is difficult to turn into a [commitment].'],['устранить неполадку','The technician returned to [remedy] the fault.']],
    travel:[
      ['границы расчёта','The [scope] of the estimate excludes travel to the port.'],['в расчёте на человека','The chart shows [per capita] emissions for the tour.'],['приписывать','It is misleading to [attribute] every saving to the new route.'],
      ['исходный ориентир','Last year’s timetable provides our [baseline].'],['доплата','A late arrival carries a transfer [surcharge].']],
    study:[
      ['воспроизведение исследования','The [replication] used a shorter reading passage.'],['различать объяснения','A new test could [distinguish] between the two accounts.'],['сопоставимость','Changing the instructions threatens [comparability].'],
      ['предварительный','The author describes the finding as [tentative].'],['другая возможная причина','The new task offers an [alternative explanation] for the difference.']],
    work:[
      ['знаменатель','Customer count is the relevant [denominator] here.'],['отношение показателей','The [ratio] fell after the team hired more people.'],['устранить очередь','Extra staff helped [clear the backlog] before Friday.'],
      ['распределение ресурсов','The [allocation] of staff changed during the trial.'],['подробно проверять','The board asked an analyst to [scrutinise] the figures.']],
    culture:[
      ['игра слов','The subtitle replaces the original [wordplay] with a new joke.'],['передавать оттенок','The pause can [convey] the character’s hesitation.'],['подразумевать','The line seems to [imply] a history the audience has not seen.'],
      ['повествовательный приём','The repeated silence is a [narrative device].'],['трактовка','Her [interpretation] depends on the pause before the answer.']],
    community:[
      ['консультация с жителями','The council extended the public [consultation].'],['участие в голосовании','Weekday hours may have affected [turnout].'],['обоснование решения','The report gives no [rationale] for ignoring late comments.'],
      ['представительность','Unequal internet access complicates claims of [representativeness].'],['доступность','The panel measured the [accessibility] of each participation route.']],
  },
  C2:{
    everyday:[
      ['право на получение','The inspection creates no automatic [entitlement] to replacement.'],['оговорённое средство исправления','The written [remedy] is limited to a second inspection.'],['успокаивающее заверение','The phrase offers [reassurance] without specifying a timetable.'],
      ['подразумеваться логически','Does a replacement [follow from] the wording of the guarantee?'],['придавать формальную силу','A signed amendment could [give effect to] the informal promise.']],
    travel:[
      ['объём утверждения','The word everywhere expands the [scope] of the account.'],['экстраполировать','It is risky to [extrapolate] beyond the homes visited.'],['выборочный','The itinerary gives a [selective] view of the island.'],
      ['первоисточник рассказа','The diary is a [firsthand account] of those visits.'],['неявное допущение','Random selection is a [tacit assumption] in the wider claim.']],
    study:[
      ['предсказательная способность','The test compares the [predictive power] of two accounts.'],['различающее свидетельство','The team looked for [discriminating evidence] rather than another shared prediction.'],['неполная определённость','The author discusses the [underdetermination] of theory by these data.'],
      ['подкреплять','The observation may [corroborate] more than one hypothesis.'],['исходная посылка','The disputed [premise] concerns how the sample was selected.']],
    work:[
      ['одобрение','Operational approval does not imply [endorsement] of the sales forecast.'],['с оговорками','The board gave [qualified] approval for purchasing only.'],['предел полномочий','The review falls outside the committee’s [remit].'],
      ['делать недействительным','Dropping the condition may [invalidate] the comparison.'],['оговорка','A written [proviso] limits how the figures may be used.']],
    culture:[
      ['происхождение документа','The archivist traced the [provenance] of the unsigned note.'],['свидетельство отсутствия','A gap in the box is not necessarily [evidence of absence].'],['приписывать мотив','It would be premature to [impute] a motive to the poet.'],
      ['недостающее место','The editor marks a [lacuna] in the sequence of letters.'],['сохранившийся','The [extant] copy has no closing paragraph.']],
    community:[
      ['молчаливое согласие','The chair interpreted absence as [tacit assent].'],['воздержание','A recorded [abstention] differs from a missing ballot.'],['единогласие','The minutes claim [unanimity] without listing votes.'],
      ['приравнять','The report appears to [equate] silence with approval.'],['не дающий определённого ответа','The voting record is [inconclusive] about the absent members.']],
  },
};

export function topicWordFacts(level, theme) {
  return (rows[level]?.[theme] || []).map(([meaning,marked]) => ({meaning,term:marked.match(/\[([^\]]+)\]/)[1],marked}));
}

export function topicWordItems(level) {
  const result=[];
  for(const theme of Object.keys(rows[level] || {})) {
    const terms=topicWordFacts(level,theme);
    for(const [index,{term,meaning,marked}] of terms.entries()) {
      const base=level+'-topicword-'+theme+'-'+(index+1);
      const context=marked.replace(/\[|\]/g,''), explanation=term+' — '+meaning+'. '+context;
      const wrong=terms.filter(t=>t.term!==term);
      for(const [suffix,body] of [
        ['meaning',{type:'choice',context,prompt:'Что в этом предложении означает «'+term+'»?',options:[meaning,...wrong.slice(0,3).map(t=>t.meaning)],answer:meaning}],
        ['cloze',{type:'gap',context:marked.replace('['+term+']','___'),prompt:'Восстановите выражение со значением «'+meaning+'».',
          hint:'Начало выражения — '+term.slice(0,Math.min(2,term.length))+'.',answer:term}],
        ['hear',{type:'listening',audioText:context,prompt:'Какое выражение из записи передаёт значение «'+meaning+'»?',
          options:[term,...wrong.slice(-3).map(t=>t.term)],answer:term}],
      ]) result.push({...body,id:base+'-'+suffix,group:'vocab',skill:'vocab',theme,termId:base,explanation});
    }
    const pairs=terms.map(t=>[t.term,t.meaning]);
    result.push({id:level+'-topicword-'+theme+'-pairs',group:'vocab',skill:'vocab',theme,type:'match',
      prompt:'Соедините выражения с их значениями.',pairs,answer:JSON.stringify(pairs.map(p=>p[1])),
      explanation:pairs.map(p=>p.join(' — ')).join('. ')+'.'});
  }
  return result;
}
