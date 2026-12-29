'use strict';

// Disposable read model. No balances may be written back to docs.
const {createHash}=require('node:crypto');
const version='ledger.entries.v1';
const source=`
SELECT d.id AS voucher_id, d.data->>'$.bookId' AS book_id,
 d.data->>'$.periodId' AS period_id,d.data->>'$.date' AS posting_date,
 d.data->>'$.no' AS voucher_no,d.data->>'$.version' AS revision,
 d.data->>'$.currency' AS currency,coalesce(d.data->>'$.sourceKey','') AS source_key,
 j.key AS ordinal,coalesce(j.value->>'$.id',cast(j.key as text)) AS line_id,
 j.value->>'$.subjectCode' AS subject_code,j.value->>'$.debitCents' AS debit_minor,
 j.value->>'$.creditCents' AS credit_minor,j.value AS line_json
FROM docs d,json_each(d.data,'$.lines') j
WHERE d.col='glVouchers' AND d.data->>'$.status'='posted'`;
const ddl=`
CREATE TABLE IF NOT EXISTS gl_entry_projection(
 voucher_id TEXT NOT NULL, book_id TEXT NOT NULL,period_id TEXT NOT NULL,
 posting_date TEXT NOT NULL,voucher_no TEXT NOT NULL,revision INTEGER NOT NULL,
 currency TEXT NOT NULL,source_key TEXT NOT NULL,ordinal INTEGER NOT NULL,line_id TEXT NOT NULL,
 subject_code TEXT NOT NULL,debit_minor INTEGER NOT NULL,credit_minor INTEGER NOT NULL,
 line_json TEXT NOT NULL CHECK(json_valid(line_json)),
 PRIMARY KEY(book_id,voucher_id,revision,line_id),
 CHECK((debit_minor>0 AND credit_minor=0) OR (credit_minor>0 AND debit_minor=0))
) STRICT;
CREATE INDEX IF NOT EXISTS gl_entry_by_date ON gl_entry_projection(book_id,posting_date,voucher_id,ordinal);
CREATE INDEX IF NOT EXISTS gl_entry_by_account ON gl_entry_projection(book_id,subject_code,posting_date,voucher_id,ordinal);
CREATE INDEX IF NOT EXISTS gl_entry_by_source ON gl_entry_projection(book_id,source_key);
CREATE INDEX IF NOT EXISTS gl_entry_by_voucher ON gl_entry_projection(voucher_id);
CREATE VIEW IF NOT EXISTS gl_entry_source AS ${source};
CREATE TRIGGER IF NOT EXISTS gl_project_insert AFTER INSERT ON docs WHEN new.col='glVouchers'
BEGIN
 INSERT INTO gl_entry_projection SELECT * FROM gl_entry_source WHERE voucher_id=new.id;
END;
CREATE TRIGGER IF NOT EXISTS gl_project_update AFTER UPDATE OF data ON docs WHEN new.col='glVouchers'
BEGIN
 DELETE FROM gl_entry_projection WHERE voucher_id=old.id;
 INSERT INTO gl_entry_projection SELECT * FROM gl_entry_source WHERE voucher_id=new.id;
END;
CREATE TRIGGER IF NOT EXISTS gl_project_delete AFTER DELETE ON docs WHEN old.col='glVouchers'
BEGIN
 DELETE FROM gl_entry_projection WHERE voucher_id=old.id;
END;`;
const checksum=createHash('sha256').update(ddl).digest('hex');
function verify(db,bookId){
  const where=bookId?' WHERE book_id=?':'';
  const difference=(left,right)=>db.prepare(`SELECT count(*) n FROM (
    SELECT * FROM ${left}${where} EXCEPT SELECT * FROM ${right}${where})`).get(...(bookId?[bookId,bookId]:[])).n;
  const missing=difference('gl_entry_source','gl_entry_projection');
  const unexpected=difference('gl_entry_projection','gl_entry_source');
  return {missing,unexpected,ok:!missing&&!unexpected};
}
function install(db,tx){
  tx(()=>{
    db.exec('CREATE TABLE IF NOT EXISTS erp_schema_migrations(version TEXT PRIMARY KEY,checksum TEXT NOT NULL,applied_at TEXT NOT NULL)');
    const current=db.prepare('SELECT checksum FROM erp_schema_migrations WHERE version=?').get(version);
    if(current&&current.checksum!==checksum)throw Error('Ledger migration checksum mismatch');
    db.exec(ddl);
    if(!current){
      db.exec('DELETE FROM gl_entry_projection;INSERT INTO gl_entry_projection SELECT * FROM gl_entry_source');
      if(!verify(db).ok)throw Error('Ledger backfill mismatch');
      db.prepare('INSERT INTO erp_schema_migrations VALUES(?,?,?)').run(version,checksum,new Date().toISOString());
    }
  });
}
function entries(db,bookId,{from='',to='',subject='',offset=0,limit=100}={}){
  const clauses=['book_id=?'],params=[bookId];
  for(const [column,value] of [['posting_date>=?',from],['posting_date<=?',to],['subject_code=?',subject]]){
    if(value){clauses.push(column);params.push(value);}
  }
  const rows=db.prepare(`SELECT * FROM gl_entry_projection WHERE ${clauses.join(' AND ')}
    ORDER BY posting_date,voucher_id,ordinal LIMIT ? OFFSET ?`).all(...params,limit+1,offset);
  return {items:rows.slice(0,limit).map(({line_json,...row})=>({...row,line:JSON.parse(line_json)})),
    nextOffset:rows.length>limit?offset+limit:null};
}
function register({db,tx,route,fail,audit,request},bookOf,perm,date){
  install(db,tx);
  const root='/api/accounting/books/:id/';
  route('GET',root+'entries',ctx=>{
    const q=ctx.query,from=q.get('from')||'',to=q.get('to')||'';
    if(from)date(from);
    if(to)date(to);
    if(from&&to&&from>to)fail('Invalid date range');
    const offset=Number(q.get('offset')??0),limit=Number(q.get('limit')??100);
    if(!Number.isSafeInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>500)fail('Invalid page');
    return entries(db,bookOf(ctx.params.id).id,{from,to,offset,limit,subject:q.get('subjectCode')});
  },{perm:perm('view')});
  route('GET',root+'projection/check',ctx=>verify(db,bookOf(ctx.params.id).id),{admin:true});
  route('POST',root+'projection/rebuild',ctx=>request(ctx,'gl-rebuild:'+ctx.params.id,()=>{
    const book=bookOf(ctx.params.id);
    db.prepare('DELETE FROM gl_entry_projection WHERE book_id=?').run(book.id);
    db.prepare('INSERT INTO gl_entry_projection SELECT * FROM gl_entry_source WHERE book_id=?').run(book.id);
    const result=verify(db,book.id);
    if(!result.ok)fail('Ledger rebuild mismatch',409);
    audit(ctx,'GL projection rebuild',book.code);
    return result;
  }),{admin:true});
}
module.exports={register,verify,install,entries};
