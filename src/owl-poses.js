const poses = {
  listening:['headphones','listen-calm','listen-curious','listen-player'],
  writing:['writing','write-note','write-think','write-letter'],
  reading:['reading','read-glasses','read-curious'],
  building:['welcome','word-tiles','puzzle-think'],
  vocabulary:['detective','word','owl-discover'],
  success:['win','owl-cheer','streak-party'],
  speaking:['headphones','speak-mic','listen-curious'],
}
export function owlFor(activity, seed, index = 0) {
  const available = poses[activity]
  let hash = 0
  for (const char of String(seed || 'speechy')) hash = (Math.imul(hash,31) + char.charCodeAt(0)) >>> 0
  return '/owls/' + available[(hash % available.length + index) % available.length] + '.webp'
}
