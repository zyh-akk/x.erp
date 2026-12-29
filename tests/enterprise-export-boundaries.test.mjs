import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {start} from './helpers/open-api.mjs';

test('D04 at most 10000 rows and 8 MiB without truncation', async t=>{
  const h=await start('server',{env:{XERP_GL_PROJECTION:'1'}});
  t.after(()=>h.close());
  await h.ok('PUT','/api/settings',{modules:['finance']});
  const book=await h.ok('POST','/api/accounting/books',{code:'export',name:'export',startDate:'2025-01-01',idempotencyKey:randomUUID()});
  const db=new DatabaseSync(join(h.dir,'erp.db'));
  t.after(()=>db.close());
  // Only seed the disposable read model in this isolated process.
  db.prepare(`WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<10001)
    INSERT INTO gl_entry_projection
    SELECT 'v'||i,?,'period',CASE WHEN i=10001 THEN '2025-02-01' ELSE '2025-01-01' END,
    'ref',1,'CNY','',0,'1','1001',1,0,'{}' FROM n`).run(book.id);
  const url='/api/accounting/books/'+book.id+'/entries/export';
  const limited=url+'?to=2025-01-31';
  const result=await h.ok('GET',limited);
  assert.equal(result.count,10000);
  assert.equal(result.debitMinor,'10000');
  assert.equal(result.csv.split('\r\n').length,10002);
  assert.equal((await h.admin('GET',url)).status,413);
  db.prepare('UPDATE gl_entry_projection SET source_key=?').run('x'.repeat(900));
  assert.equal((await h.admin('GET',limited)).status,413);
});
