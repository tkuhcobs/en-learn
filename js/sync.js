// Google 登入與 Firestore 同步。每位使用者只有一份文件 users/{uid}，一次讀取就拿到全部單字。
import { firebaseConfig } from './config.js';
import { store } from './store.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
const has = (o) => o && Object.keys(o).length > 0;

export const syncEnabled = Boolean(firebaseConfig);

// onStatus({ user, state })，state：'loading' | 'out' | 'syncing' | 'synced' | 'error'
export async function startSync(onStatus) {
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const a = auth.getAuth(app);
  const db = fs.getFirestore(app);
  return connect({ auth, a, fs, db, onStatus });
}

export function connect({ auth, a, fs, db, onStatus }) {
  let ref = null;
  let stop = null;
  let user = null;
  const status = (state) => onStatus({ user, state });

  async function push(changes) {
    if (!ref || !(has(changes?.words) || has(changes?.scores))) return;
    const body = {};
    if (has(changes.words)) body.words = changes.words;
    if (has(changes.scores)) body.scores = changes.scores;
    const target = ref;
    status('syncing');
    try {
      await fs.setDoc(target, body, { merge: true });
      if (ref === target) status('synced');
    } catch {
      if (ref === target) status('error');
    }
  }
  store.onChange(push);

  auth.onAuthStateChanged(a, (next) => {
    stop?.();
    stop = ref = null;
    user = next;
    if (!user) return status('out');
    store.claim(user.uid);
    ref = fs.doc(db, 'users', user.uid);
    status('syncing');
    // 要收中繼資料變動：內容和快取相同時，「已由伺服器確認」只會以中繼資料變動通知。
    stop = fs.onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
      // 離線快取或自己剛寫入的暫態不是伺服器的最終內容，不拿來合併。
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
      const local = store.merge(snap.data());
      if (has(local.words) || has(local.scores)) push(local);
      else status('synced');
    }, () => status('error'));
  });

  return {
    signIn: () => auth.signInWithPopup(a, new auth.GoogleAuthProvider()),
    // 先確定單字都已上傳，再清掉這台裝置上的資料。回傳 false 表示還沒傳完，維持登入。
    async signOut() {
      const flushed = await Promise.race([
        fs.waitForPendingWrites(db).then(() => true),
        new Promise((r) => setTimeout(r, 5000, false)),
      ]);
      if (!flushed) return false;
      await auth.signOut(a);
      store.clear();
      return true;
    },
  };
}
