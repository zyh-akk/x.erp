'use strict';

// Offline replica only. Each pool is bound to a single company's database.
// Never post, edit or write back to SQLite from this module.
const {createHash}=require('node:crypto');
const ddl=`
CREATE TABLE xerp.vouchers(
 id text PRIMARY KEY, book_id text NOT NULL, revision bigint NOT NULL CHECK(revision>0),
 snapshot jsonb NOT NULL
);
CREATE TABLE xerp.entries(
 voucher_id text REFERENCES xerp.vouchers ON DELETE CASCADE,
 book_id text NOT NULL, period_id text NOT NULL, posting_date text COLLATE "C" NOT NULL,
 voucher_no text NOT NULL, revision bigint NOT NULL, currency text NOT NULL, source_key text NOT NULL,
 ordinal integer NOT NULL, line_id text NOT NULL, subject_code text NOT NULL,
 debit_minor bigint NOT NULL, credit_minor bigint NOT NULL, line jsonb NOT NULL,
 PRIMARY KEY(voucher_id,line_id), UNIQUE(voucher_id,ordinal),
 CHECK((debit_minor>0 AND credit_minor=0) OR (credit_minor>0 AND debit_minor=0))
);
CREATE INDEX by_date ON xerp.entries(book_id,posting_date,voucher_id COLLATE "C",ordinal);
CREATE INDEX by_account ON xerp.entries(book_id,subject_code,posting_date,voucher_id COLLATE "C",ordinal);`;
const checksum=createHash('sha256').update(ddl).digest('hex');

function validate(v){
  if(![v.id,v.bookId,v.periodId,v.no,v.currency].every(x=>typeof x==='string'&&x)||
     !Number.isSafeInteger(v.version)||v.version<1||
     !['draft','approved','posted','cancelled'].includes(v.status)||
     !/^\d{4}-\d\d-\d\d$/.test(v.date)||new Date(v.date).toISOString().slice(0,10)!==v.date||
     !Array.isArray(v.lines)||v.lines.length<2||v.lines.length>1000)
    throw Error('Invalid voucher snapshot');
  let debit=0n,credit=0n;
  for(const {subjectCode,debitCents:d,creditCents:c} of v.lines){
    if(!subjectCode||!Number.isSafeInteger(d)||!Number.isSafeInteger(c)||
       !((d>0&&c===0)||(c>0&&d===0)))throw Error('Invalid voucher line');
    debit+=BigInt(d);
    credit+=BigInt(c);
  }
  if(debit!==credit||debit>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Invalid voucher balance');
}

function createReplica(pool,database){
  async function tx(work){
    const client=await pool.connect();
    let discard=false;
    try{
      await client.query('BEGIN');
      const result=await client.query('SELECT current_database() AS db');
      if(result.rows[0].db!==database)throw Error('Company database mismatch');
      const value=await work(client);
      await client.query('COMMIT');
      return value;
    }catch(error){
      try{await client.query('ROLLBACK');}catch{discard=true;}
      throw error;
    }finally{client.release(discard);}
  }

  function install(){
    return tx(async client=>{
      await client.query('SELECT pg_advisory_xact_lock(741019,1)');
      await client.query(`CREATE SCHEMA IF NOT EXISTS xerp;
        CREATE TABLE IF NOT EXISTS xerp.migrations(version int PRIMARY KEY,checksum text NOT NULL)`);
      const {rows}=await client.query('SELECT checksum FROM xerp.migrations WHERE version=1');
      if(rows.length){
        if(rows[0].checksum!==checksum)throw Error('Ledger migration checksum mismatch');
        return;
      }
      await client.query(ddl);
      await client.query('INSERT INTO xerp.migrations VALUES(1,$1)',[checksum]);
    });
  }

  function importBatch(vouchers){
    if(!Array.isArray(vouchers)||vouchers.length>1000)throw RangeError('Invalid snapshot batch');
    const batch=JSON.parse(JSON.stringify(vouchers));
    batch.forEach(validate);
    // Stable lock order across overlapping batches, one transaction per batch.
    batch.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:a.version-b.version);
    return tx(async client=>{
      let applied=0;
      for(const v of batch){
        const result=await client.query(`INSERT INTO xerp.vouchers AS old VALUES($1,$2,$3,$4)
          ON CONFLICT(id) DO UPDATE SET snapshot=excluded.snapshot, revision=excluded.revision
          WHERE old.book_id=excluded.book_id AND old.revision<excluded.revision`,
          [v.id,v.bookId,v.version,v]);
        if(!result.rowCount){
          const same=await client.query('SELECT 1 FROM xerp.vouchers WHERE id=$1 AND snapshot=$2::jsonb',[v.id,v]);
          if(!same.rowCount)throw Error('Stale or conflicting voucher');
          continue;
        }
        await client.query('DELETE FROM xerp.entries WHERE voucher_id=$1',[v.id]);
        if(v.status==='posted')await client.query(`INSERT INTO xerp.entries
          SELECT id,book_id,snapshot->>'periodId',snapshot->>'date',snapshot->>'no',revision,
            snapshot->>'currency',coalesce(snapshot->>'sourceKey',''),n-1,coalesce(l->>'id',(n-1)::text),
            l->>'subjectCode',(l->>'debitCents')::bigint,(l->>'creditCents')::bigint,l
          FROM xerp.vouchers, jsonb_array_elements(snapshot->'lines') WITH ORDINALITY AS item(l,n)
          WHERE id=$1`,[v.id]);
        applied++;
      }
      return applied;
    });
  }

  function entries(bookId,{from='',to='',subject='',offset=0,limit=100,after=null}={}){
    if(!Number.isSafeInteger(limit)||limit<1||limit>500||!Number.isSafeInteger(offset)||offset<0||
       (after&&(offset||!Array.isArray(after)||after.length!==3||!Number.isSafeInteger(after[2])||after[2]<0)))
      throw RangeError('Invalid page');
    const params=[bookId],where=['book_id=$1'];
    for(const [key,value] of [['posting_date>=',from],['posting_date<=',to],['subject_code=',subject]]){
      if(value)where.push(key+'$'+params.push(value));
    }
    if(after)where.push('(posting_date,voucher_id COLLATE "C",ordinal)>('+
      after.map(x=>'$'+params.push(x)).join(',')+')');
    return tx(async client=>{
      const {rows}=await client.query(`SELECT * FROM xerp.entries WHERE ${where.join(' AND ')}
        ORDER BY posting_date,voucher_id COLLATE "C",ordinal LIMIT $${params.push(limit+1)} OFFSET $${params.push(offset)}`,params);
      const items=rows.slice(0,limit);
      for(const row of items)for(const key of ['debit_minor','credit_minor','revision']){
        row[key]=Number(row[key]);
        if(!Number.isSafeInteger(row[key]))throw Error('Unsafe ledger integer');
      }
      const last=items.at(-1);
      return {items,nextCursor:rows.length>limit?JSON.stringify([last.posting_date,last.voucher_id,last.ordinal]):null,
        nextOffset:!after&&rows.length>limit?offset+limit:null};
    });
  }
  return {install,importBatch,entries};
}
module.exports={createReplica};
