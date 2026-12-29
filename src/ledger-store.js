'use strict';

// One connection per company. All business hooks still run in the caller.
exports.createStore = function createStore(db) {
  const listRows = db.prepare('SELECT data FROM docs WHERE col = ? ORDER BY rowid DESC');
  const byId = db.prepare('SELECT data FROM docs WHERE col = ? AND id = ?');
  function list(col) {
    return listRows.all(col).map(row => JSON.parse(row.data));
  }
  function get(col, id) {
    const row = byId.get(col, String(id));
    return row ? JSON.parse(row.data) : null;
  }
  function tx(fn) {
    if (typeof fn !== 'function' || fn.constructor.name === 'AsyncFunction')
      throw new TypeError('Expected a synchronous transaction');
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      if (typeof result?.then === 'function') throw new TypeError('Async transaction result');
      db.exec('COMMIT');
      return result;
    } catch (error) {
      if (db.isTransaction !== false) db.exec('ROLLBACK');
      throw error;
    }
  }
  return {list, get, tx};
};
