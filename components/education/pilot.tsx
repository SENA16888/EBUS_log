import React from 'react';
import {createRoot} from 'react-dom/client';
import {EducationLibrary} from './Library';
createRoot(document.getElementById('root')!).render(<EducationLibrary inventory={[{id:'paper',name:'Giấy'}]} packages={[{id:'kit-paper',name:'Bộ giấy',items:[{itemId:'paper',quantity:2}]}]} learningTracks={[{id:'pilot-track',title:'Pilot',lessons:[{id:'pilot-lesson',title:'Quan sát'}]}]} onOpenLesson={link=>alert('Bài pilot: '+link.lessonId)} events={[{id:'pilot-event',name:'Đoàn EH thử nghiệm'}]} classes={[{id:'pilot-class',name:'Lớp thử nghiệm'}]}/>);
