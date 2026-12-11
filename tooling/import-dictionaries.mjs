import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {join} from 'node:path';
import {transaction} from '../server/db.js';
const dir=process.argv[2];if(!dir)throw Error('Provide directory with prepared CSV files');
await transaction(async sql=>{
 await sql`create temporary table speechy_import_forward (like lexicon) on commit drop`;
 await sql`create temporary table speechy_import_reverse (like lex_reverse) on commit drop`;
 await pipeline(createReadStream(join(dir,'forward.csv')),await sql`copy speechy_import_forward from stdin with (format csv, null '__SPEECHY_NULL__')`.writable());
 await pipeline(createReadStream(join(dir,'reverse.csv')),await sql`copy speechy_import_reverse from stdin with (format csv, null '__SPEECHY_NULL__')`.writable());
 await sql`insert into lexicon select * from speechy_import_forward on conflict(id) do update set term=excluded.term,norm=excluded.norm,ipa=excluded.ipa,meaning=excluded.meaning,ru_index=excluded.ru_index,senses=excluded.senses,pos=excluded.pos,frequency=excluded.frequency,band=excluded.band,practice=excluded.practice`;
 await sql`insert into lex_reverse select * from speechy_import_reverse on conflict(term) do update set targets=excluded.targets`;
 await sql`insert into catalog_sizes values('forward',(select count(*) from lexicon)),('reverse',(select count(*) from lex_reverse)),('trainable',(select count(*) from lexicon where practice)) on conflict(id) do update set entries=excluded.entries`;
 console.log(await sql`select id,entries from catalog_sizes order by id`);
});process.exit(0);
