import test from 'node:test'
import assert from 'node:assert/strict'
import { containsStudentDetails, mergeStudentDetails } from '../server/student-profile.js'

const empty = {age:null,schoolStatus:null,schoolGrade:null}
const pupil = {age:14,schoolStatus:'school',schoolGrade:7}

test('existing clients and teachers may omit student details', () => {
  assert.equal(containsStudentDetails({level:'A1',goal:2}),false)
  assert.equal(containsStudentDetails({age:null}),true)
  assert.deepEqual(mergeStudentDetails('teacher',{},{}),empty)
  assert.deepEqual(mergeStudentDetails('student',pupil,{}),pupil)
  assert.throws(()=>mergeStudentDetails('teacher',empty,{age:40}),{status:400})
})

test('children, adult school pupils and older independent students are accepted at the boundaries', () => {
  for (const [age,schoolGrade] of [[1,1],[18,11],[120,11]]) {
    assert.deepEqual(mergeStudentDetails('student',{}, {age,schoolStatus:'school',schoolGrade}),{age,schoolStatus:'school',schoolGrade})
  }
  assert.deepEqual(mergeStudentDetails('student',{}, {age:120,schoolStatus:'not_in_school'}),{age:120,schoolStatus:'not_in_school',schoolGrade:null})
})

test('a change in school status clears the previous grade; partial and explicitly cleared fields are preserved', () => {
  assert.deepEqual(mergeStudentDetails('student',pupil,{age:15}),{...pupil,age:15})
  assert.deepEqual(mergeStudentDetails('student',pupil,{schoolGrade:8}),{...pupil,schoolGrade:8})
  assert.deepEqual(mergeStudentDetails('student',pupil,{age:null}),{...pupil,age:null})
  assert.deepEqual(mergeStudentDetails('student',pupil,{schoolStatus:null}),{...empty,age:14})
  assert.deepEqual(mergeStudentDetails('student',pupil,{schoolStatus:'not_in_school'}),{age:14,schoolStatus:'not_in_school',schoolGrade:null})
})

test('invalid range values, types and contradictory school choices return a client error', () => {
  const values = [
    {age:0},{age:121},{age:7.5},{age:'15'},{age:false},{schoolStatus:'university'},
    {schoolStatus:'school'}, {schoolGrade:7}, {schoolStatus:'school',schoolGrade:0},
    {schoolStatus:'school',schoolGrade:12},{schoolStatus:'school',schoolGrade:'8'},
    {schoolStatus:'not_in_school',schoolGrade:8},
  ]
  for (const value of values) assert.throws(()=>mergeStudentDetails('student',empty,value),{status:400})
})
