import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import '../../services/firebaseService';
import {EducationLibrary} from './Library';
import {api,signInStaff} from './client';
import {signOutEducation} from '../../services/education/staffLogin';

function StagingLibrary(){
  const [workspace,setWorkspace]=useState<any>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function enter(){
    setBusy(true);setError('');
    try{await signInStaff();setWorkspace(await api('workspace'));}
    catch(e){setError(e instanceof Error?e.message:'Không thể đăng nhập.');}
    finally{setBusy(false);}
  }
  if(workspace)return <><header className="edu2"><button onClick={async()=>{setWorkspace(null);await signOutEducation();}}>Đăng xuất</button></header><EducationLibrary {...workspace}/></>;
  return <main className="edu2"><article><h1>Nghiệm thu Nội dung giáo dục</h1>
    <p>Dùng tài khoản Google đã được mời vào nhóm thử nghiệm EBUS.</p>
    <button disabled={busy} onClick={enter}>{busy?'Đang xác minh…':'Đăng nhập bằng Google'}</button>
    {error&&<p role="alert">{error}</p>}</article></main>;
}

createRoot(document.getElementById('root')!).render(<StagingLibrary/>);
