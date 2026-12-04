import { getApp, initializeApp } from 'firebase/app';
import { getAuth, initializeAuth as createAuth, inMemoryPersistence, browserPopupRedirectResolver, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';

let educationLogin: ReturnType<typeof getAuth> | undefined;
export async function signOutEducation(){
  if(educationLogin)await signOut(educationLogin);
}
export async function educationToken(prompt = false) {
  if (!educationLogin) {
    const scopedApp = initializeApp(getApp().options, 'education-staging');
    educationLogin = createAuth(scopedApp, {persistence:inMemoryPersistence, popupRedirectResolver:browserPopupRedirectResolver});
  }
  if (prompt) {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({prompt:'select_account'});
    await signInWithPopup(educationLogin, provider);
  }
  const user = educationLogin.currentUser || getAuth(getApp()).currentUser;
  return user && !user.isAnonymous ? user.getIdToken() : null;
}
