import { createHash, randomUUID } from 'node:crypto';

export function fail(message, status = 422) {
  throw Object.assign(Error(message), {status});
}

export function entity(kind, id = randomUUID()) {
  const prefix = {core:'MOD', variant:'ACT', program:'PRG', collection:'COL'}[kind];
  const code = prefix + '-' + createHash('sha256').update(id).digest('hex').slice(0,16).toUpperCase();
  return {kind, id, code, version:0, status:'DRAFT', approved:null, draft:null};
}
