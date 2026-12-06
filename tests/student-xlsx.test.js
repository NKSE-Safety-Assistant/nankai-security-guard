const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readStudentRows,studentTemplate}=require('../lib/student-xlsx');
test('offline Excel template is a real workbook with original required fields',()=>{
  const rows=readStudentRows(studentTemplate());
  assert.deepEqual(rows[0],['培养层次','年级','学院','专业','学号','姓名','飞书号']);
  assert.deepEqual(rows[1],['本科生','2026','计算机学院','计算机科学与技术','26100001','张三','ou_xxxxxxxxxxxxxxxx']);
  assert.equal(rows.length,2);
});
test('invalid or truncated XLSX fails rather than importing partial data',()=>{
  assert.throws(()=>readStudentRows(Buffer.from('not an xlsx')));
  assert.throws(()=>readStudentRows(studentTemplate().subarray(0,400)));
});
