import fs from 'node:fs';
import { createInterface } from 'node:readline';
import { referencePhones, alignmentFeatures, compilePhones } from '../server/pronunciation-phones.js';
const [source, weights, output] = process.argv.slice(2);
const model = compilePhones(JSON.parse(fs.readFileSync(weights, 'utf8'))), descriptor = fs.openSync(output,'w');
for await (const line of createInterface({input:fs.createReadStream(source),crlfDelay:Infinity})) {
  const row=JSON.parse(line); if(!row.frames) continue;
  const raw=Buffer.from(row.frames,'base64'), frames=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
  fs.writeSync(descriptor,JSON.stringify({id:row.id,...alignmentFeatures(frames, referencePhones(row.reference), model)})+'\n');
}
fs.closeSync(descriptor);
