import {getDefaultPermissionsForRole,normalizePermissionsForRole,hasPermission} from '../../services/accessControl.ts';
import {fail} from './domain.mjs';

export async function staffIdentity(header, auth, bindings) {
  if(!header)return null;
  if(typeof header!=='string' || !/^Bearer [^\s]+$/.test(header) || header.length>16000)fail('Phiên không hợp lệ',401);
  let token;
  try{token=await auth.verifyIdToken(header.slice(7),true);}catch{fail('Phiên hết hạn hoặc đã bị thu hồi',401);}
  const provider=token.firebase?.sign_in_provider;
  const binding=bindings.find(actor=>actor.subject===token.uid && actor.active===true);
  if(!binding || !provider || provider==='anonymous' || provider!==binding.provider || (binding.machine && provider!=='custom') ||
     typeof binding.id!=='string' || !binding.id || binding.id.includes('/') ||
     !Array.isArray(binding.rights) || (binding.sources && !Array.isArray(binding.sources)))fail('Danh tính chưa được cấp quyền Nội dung GD',403);
  return {id:binding.id,machine:binding.machine===true,rights:binding.machine?['suggest']:binding.rights,sources:binding.machine?[]:binding.sources || []};
}

const permissions={inventory:'INVENTORY_VIEW',package:'PACKAGES_VIEW',device:'INTERACTIVE_DEVICES_VIEW',
  track:'ELEARNING_VIEW',rdProject:'RND_VIEW',course:'COURSES_VIEW',event:'EVENTS_VIEW',quotation:'QUOTATIONS_VIEW'};

export function effectiveActor(binding,account){
  if(!account || account.isActive===false || !['ADMIN','MANAGER','STAFF'].includes(account.role))fail('Tài khoản EBUS chưa hoạt động',403);
  const granted={...account,permissions:account.permissions?.length
    ? normalizePermissionsForRole(account.role,account.permissions,account.permissionsVersion)
    : getDefaultPermissionsForRole(account.role)};
  if(!hasPermission(granted,'EDUCATION_VIEW'))fail('Tài khoản chưa có quyền Nội dung GD',403);
  const edit=hasPermission(granted,'EDUCATION_EDIT');
  return {...binding,rights:binding.rights.filter(right=>{
    if(['cost','finance'].includes(right))return hasPermission(granted,'QUOTATIONS_VIEW');
    if(['edit','review','test','publish'].includes(right))return edit;
    return true;
  }),sources:(binding.sources || []).filter(kind=>Object.hasOwn(permissions,kind) && hasPermission(granted,permissions[kind]))};
}
