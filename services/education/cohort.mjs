export function inEducationCohort(account, ids){
  return typeof account==='string' && !!account && (ids || '').split(',').map(id=>id.trim()).includes(account);
}
