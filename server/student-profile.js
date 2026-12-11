import { fail } from './db.js';

const fields = ['age', 'schoolStatus', 'schoolGrade'];
export const containsStudentDetails = data => fields.some(key => Object.hasOwn(data, key));

function inRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

export function mergeStudentDetails(role, previous, data) {
  if (role !== 'student' && fields.some(key => data[key] != null)) {
    fail(400, 'Возраст и класс доступны в профиле ученика.');
  }
  const age = Object.hasOwn(data, 'age') ? data.age : previous.age ?? null;
  const schoolStatus = Object.hasOwn(data, 'schoolStatus') ? data.schoolStatus : previous.schoolStatus ?? null;
  if (age !== null && !inRange(age, 1, 120)) fail(400, 'Выберите возраст от 1 до 120 лет.');
  if (schoolStatus !== null && schoolStatus !== 'school' && schoolStatus !== 'not_in_school') {
    fail(400, 'Выберите, учитесь ли вы в школе.');
  }
  const schoolGrade = Object.hasOwn(data, 'schoolGrade')
    ? data.schoolGrade
    : schoolStatus === 'school' ? previous.schoolGrade ?? null : null;
  if (schoolStatus === 'school' && !inRange(schoolGrade, 1, 11)) {
    fail(400, 'Выберите класс от 1 до 11.');
  }
  if (schoolStatus !== 'school' && schoolGrade !== null) {
    fail(400, 'Класс можно указать, если вы учитесь в школе.');
  }
  return { age, schoolStatus, schoolGrade };
}
