// Only resolved by the loopback pilot Vite server. Never load a cloud SDK here.
export const RD_STATE_KEYS=['rdGoals','rdProjects','rdTasks','rdUpdates'];
export const initializeAuth=async()=>{};
export const ensureCollectionModelInitialized=initializeAuth;
export const syncCollectionStateDiff=initializeAuth;
export const setSessionOnline=initializeAuth;
export const setSessionOffline=initializeAuth;
export const saveLearningUserState=initializeAuth;
export const deleteLearningUserState=initializeAuth;
export const uploadBroadcastAudioFile=async()=>{throw Error('Pilot offline');};
export const subscribeToCollectionState=()=>()=>{};
export const subscribeToSessions=subscribeToCollectionState;
export const subscribeToLearningUsers=subscribeToCollectionState;
export const subscribeToLearningUserState=subscribeToCollectionState;
export const loadCollectionState=async()=>({userAccounts:[{id:'pilot-editor',name:'Biên tập pilot',phone:'0000000001',role:'ADMIN',permissions:[],isActive:true}]});
