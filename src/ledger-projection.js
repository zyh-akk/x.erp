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
function install(db,tx,{size=250,onBatch}={}){
  if(!Number.isInteger(size)||size<1||size>1000)throw RangeError('Invalid migration batch');
  const pending=tx(()=>{
    db.exec(`CREATE TABLE IF NOT EXISTS erp_schema_migrations(version TEXT PRIMARY KEY,checksum TEXT NOT NULL,applied_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS erp_backfill(version TEXT PRIMARY KEY, checksum TEXT NOT NULL, last_id TEXT NOT NULL)`);
    const current=db.prepare('SELECT checksum FROM erp_schema_migrations WHERE version=?').get(version);
    const cursor=db.prepare('SELECT checksum FROM erp_backfill WHERE version=?').get(version);
    if([current,cursor].some(row=>row&&row.checksum!==checksum))throw Error('Ledger migration checksum mismatch');
    db.exec(ddl);
    if(current)return false;
    if(!cursor){
      db.exec('DELETE FROM gl_entry_projection');
      db.prepare("INSERT INTO erp_backfill VALUES(?,?,'')").run(version,checksum);
    }
    return true;
  });
  // Triggers cover concurrent changes, including IDs preceding the high-water mark.
  if(pending)for(;;){
    const result=tx(()=>{
      const progress=db.prepare('SELECT last_id FROM erp_backfill WHERE version=?').get(version);
      if(!progress)return null;
      const ids=db.prepare("SELECT id FROM docs WHERE col='glVouchers' AND id>? ORDER BY id LIMIT ?").all(progress.last_id,size);
      if(!ids.length){
        if(!verify(db).ok)throw Error('Ledger backfill mismatch');
        db.prepare('INSERT INTO erp_schema_migrations VALUES(?,?,?)').run(version,checksum,new Date().toISOString());
        db.prepare('DELETE FROM erp_backfill WHERE version=?').run(version);
        return null;
      }
      const end=ids.at(-1).id;
      db.prepare('DELETE FROM gl_entry_projection WHERE voucher_id>? AND voucher_id<=?').run(progress.last_id,end);
      db.prepare('INSERT INTO gl_entry_projection SELECT * FROM gl_entry_source WHERE voucher_id>? AND voucher_id<=?').run(progress.last_id,end);
      db.prepare('UPDATE erp_backfill SET last_id=? WHERE version=?').run(end,version);
      return end;
    });
    if(result===null)break;
    onBatch?.(result);
  }
}
const eventDDL=`
CREATE TABLE IF NOT EXISTS erp_outbox(
 sequence INTEGER PRIMARY KEY AUTOINCREMENT,event_id TEXT NOT NULL UNIQUE,
 source_key TEXT NOT NULL, revision INTEGER NOT NULL,payload_hash TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0,next_at INTEGER NOT NULL DEFAULT 0,
 last_error TEXT, UNIQUE(source_key,revision)
);
CREATE TABLE IF NOT EXISTS erp_consumed(
 consumer TEXT NOT NULL, event_id TEXT NOT NULL,sequence INTEGER NOT NULL,
 PRIMARY KEY(consumer,event_id)
);
CREATE TABLE IF NOT EXISTS erp_source_head(
 source_key TEXT PRIMARY KEY,revision INTEGER NOT NULL,event_id TEXT NOT NULL,active INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS erp_enqueue AFTER INSERT ON docs WHEN new.col='glEvents'
BEGIN
 INSERT INTO erp_outbox(event_id,source_key,revision,payload_hash)
 VALUES(new.id,new.data->>'$.sourceKey',new.data->>'$.revision',new.data->>'$.hash');
END;
CREATE TRIGGER IF NOT EXISTS erp_clear_event AFTER DELETE ON docs WHEN old.col='glEvents'
BEGIN
 DELETE FROM erp_consumed WHERE event_id=old.id;
 DELETE FROM erp_source_head WHERE event_id=old.id;
 DELETE FROM erp_outbox WHERE event_id=old.id;
END;
INSERT INTO erp_outbox(event_id,source_key,revision,payload_hash)
 SELECT id,data->>'$.sourceKey',data->>'$.revision',data->>'$.hash'
 FROM docs WHERE col='glEvents' ORDER BY rowid;`;
function installEvents(db,tx){
  const key='ledger.local-outbox.v1',digest=createHash('sha256').update(eventDDL).digest('hex');
  tx(()=>{
    const row=db.prepare('SELECT checksum FROM erp_schema_migrations WHERE version=?').get(key);
    if(row){
      if(row.checksum!==digest)throw Error('Outbox migration checksum mismatch');
      return;
    }
    db.exec(eventDDL);
    db.prepare('INSERT INTO erp_schema_migrations VALUES(?,?,?)').run(key,digest,new Date().toISOString());
  });
}
const consumer='source-index-v1';
const pendingSQL=`SELECT q.* FROM erp_outbox q WHERE NOT EXISTS(
  SELECT 1 FROM erp_consumed c WHERE c.consumer=? AND c.event_id=q.event_id)
  ORDER BY sequence LIMIT 1`;
function drain(db,tx,{limit=50,now=Date.now()}={}){
  if(!Number.isInteger(limit)||limit<1||limit>500)throw RangeError('Invalid queue limit');
  const pending=db.prepare(pendingSQL);
  let processed=0;
  for(;processed<limit;processed++){
    const head=pending.get(consumer);
    if(!head||head.next_at>now)break;
    const ok=tx(()=>{
      const job=pending.get(consumer);
      if(!job||job.sequence!==head.sequence||job.next_at>now)return false;
      db.exec('SAVEPOINT consume_source');
      try{
        const raw=db.prepare("SELECT data FROM docs WHERE col='glEvents' AND id=?").get(job.event_id);
        const event=JSON.parse(raw.data);
        if(event.hash!==job.payload_hash||event.revision!==job.revision||event.sourceKey!==job.source_key)
          throw Error('Event changed');
        db.prepare(`INSERT INTO erp_source_head VALUES(?,?,?,?)
          ON CONFLICT(source_key) DO UPDATE SET revision=excluded.revision,event_id=excluded.event_id,active=excluded.active
          WHERE excluded.revision>erp_source_head.revision`)
          .run(event.sourceKey,event.revision,event.id,Number(!!event.snapshot.active));
        db.prepare('INSERT INTO erp_consumed VALUES(?,?,?)').run(consumer,event.id,job.sequence);
        db.prepare('UPDATE erp_outbox SET next_at=0,last_error=NULL WHERE sequence=?').run(job.sequence);
        db.exec('RELEASE consume_source');
        return true;
      }catch(e){
        db.exec('ROLLBACK TO consume_source; RELEASE consume_source');
        db.prepare('UPDATE erp_outbox SET attempts=attempts+1,next_at=?,last_error=? WHERE sequence=?')
          .run(now+Math.min(300000,1000*2**Math.min(job.attempts,9)),String(e.code||'INVALID_EVENT'),job.sequence);
        return false;
      }
    });
    if(!ok)break;
  }
  const next=pending.get(consumer);
  return {processed,nextSequence:next?.sequence??null,attempts:next?.attempts??0,retryAt:next?.next_at??0,error:next?.last_error??null};
}
function entries(db,bookId,{from='',to='',subject='',offset=0,limit=100,after=null}={}){
  const clauses=['book_id=?'],params=[bookId];
  for(const [column,value] of [['posting_date>=?',from],['posting_date<=?',to],['subject_code=?',subject]]){
    if(value){clauses.push(column);params.push(value);}
  }
  if(after){
    clauses.push('(posting_date,voucher_id,ordinal) > (?,?,?)');
    params.push(...after);
  }
  const rows=db.prepare(`SELECT * FROM gl_entry_projection WHERE ${clauses.join(' AND ')}
    ORDER BY posting_date,voucher_id,ordinal LIMIT ? OFFSET ?`).all(...params,limit+1,offset);
  return {items:rows.slice(0,limit).map(({line_json,...row})=>({...row,line:JSON.parse(line_json)})),
    nextCursor:rows.length>limit?JSON.stringify([rows[limit-1].posting_date,rows[limit-1].voucher_id,rows[limit-1].ordinal]):null,
    nextOffset:!after&&rows.length>limit?offset+limit:null};
}
function register({db,tx,route,fail,audit,request},bookOf,perm,date){
  install(db,tx);
  installEvents(db,tx);
  // The timer is local only and never contacts a third-party service.
  const timer=setInterval(()=>{
    try{drain(db,tx);}catch(error){console.error('Local ledger queue',error.code||error.message);}
  },2000);
  timer.unref();
  route('GET','/api/accounting/queue',()=>{
    const head=db.prepare(pendingSQL).get(consumer);
    const total=db.prepare('SELECT count(*) n FROM erp_outbox').get().n;
    const done=db.prepare('SELECT count(*) n FROM erp_consumed WHERE consumer=?').get(consumer).n;
    return {total,done,pending:total-done,nextSequence:head?.sequence??null,error:head?.last_error??null};
  },{admin:true});
  route('POST','/api/accounting/queue/replay',ctx=>request(ctx,'gl-queue-replay',()=>{
    const id=ctx.body.eventId;
    if(typeof id!=='string'||!db.prepare('SELECT 1 FROM erp_outbox WHERE event_id=?').get(id))fail('Unknown ledger event',404);
    db.prepare('DELETE FROM erp_consumed WHERE consumer=? AND event_id=?').run(consumer,id);
    db.prepare('UPDATE erp_outbox SET next_at=0 WHERE event_id=?').run(id);
    audit(ctx,'GL event replay',id);
    return {eventId:id,queued:true};
  }),{admin:true});
  const root='/api/accounting/books/:id/';
  route('GET',root+'entries',ctx=>{
    const q=ctx.query,from=q.get('from')||'',to=q.get('to')||'';
    if(from)date(from);
    if(to)date(to);
    if(from&&to&&from>to)fail('Invalid date range');
    const offset=Number(q.get('offset')??0),limit=Number(q.get('limit')??100);
    if(!Number.isSafeInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>500)fail('Invalid page');
    let after=null;
    if(q.has('cursor')){
      if(q.has('offset')||q.get('cursor').length>512)fail('Invalid cursor');
      try{after=JSON.parse(q.get('cursor'));}catch{fail('Invalid cursor');}
      if(!Array.isArray(after)||after.length!==3||typeof after[0]!=='string'||
        typeof after[1]!=='string'||!after[1]||!Number.isSafeInteger(after[2])||after[2]<0)fail('Invalid cursor');
      date(after[0]);
    }
    return entries(db,bookOf(ctx.params.id).id,{from,to,offset,limit,after,subject:q.get('subjectCode')});
  },{perm:perm('view')});
  route('GET',root+'entries/export',ctx=>{
    const q=ctx.query,bookId=bookOf(ctx.params.id).id;
    const from=q.get('from')||'',to=q.get('to')||'',subject=q.get('subjectCode')||'';
    if(from)date(from);
    if(to)date(to);
    if(from&&to&&from>to)fail('Invalid date range');
    if(q.has('limit')||q.has('offset'))fail('Export requires an entire range');
    // One ordered SQLite statement gives one snapshot, even with another WAL writer.
    const filters=['book_id=?'],params=[bookId];
    for(const [predicate,value] of [['posting_date>=?',from],['posting_date<=?',to],['subject_code=?',subject]]){
      if(value){filters.push(predicate);params.push(value);}
    }
    const fields=['book_id','period_id','posting_date','voucher_id','voucher_no','revision','ordinal',
      'line_id','source_key','currency','subject_code','debit_minor','credit_minor'];
    const stmt=db.prepare('SELECT '+fields.join(',')+' FROM gl_entry_projection WHERE '+filters.join(' AND ')+
      ' ORDER BY posting_date,voucher_id,ordinal LIMIT 10001');
    const escape=value=>{
      const text=String(value);
      const prefix=/^\s*[=+@-]|^[\t\r\n]/u.test(text)?"'":'';
      return '"'+prefix+text.replaceAll('"','""')+'"';
    };
    const rows=[fields.join(',')];
    let bytes=0,debit=0n,credit=0n;
    for(const row of stmt.iterate(...params)){
      const line=fields.map(k=>escape(row[k])).join(',');
      bytes+=Buffer.byteLength(line)+2;
      if(rows.length>10000||bytes>8*1024*1024)fail('Narrow the export range',413);
      debit+=BigInt(row.debit_minor);
      credit+=BigInt(row.credit_minor);
      rows.push(line);
    }
    const csv=rows.join('\r\n')+'\r\n';
    const sha256=createHash('sha256').update(csv).digest('hex');
    audit(ctx,'GL export',JSON.stringify({bookId,from,to,subject,count:rows.length-1,sha256}));
    return {bookId,from,to,subject,count:rows.length-1,debitMinor:String(debit),creditMinor:String(credit),sha256,csv};
  },{perm:'finance'});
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
module.exports={register,verify,install,entries,installEvents,drain};
