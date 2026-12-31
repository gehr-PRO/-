import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  sendEmailVerification
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let mode = "login";
let currentUser = null;
let directoryCache = [];
let unsubs = [];

const $ = (id) => document.getElementById(id);

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function makeCode(uid) {
  return "MNY-" + uid.slice(0, 6).toUpperCase();
}

function cleanupListeners() {
  unsubs.forEach((fn) => fn());
  unsubs = [];
}

async function syncPublicProfile(user) {
  const ref = doc(db, "usersPublic", user.uid);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : {};
  const fallbackName = user.email ? user.email.split("@")[0] : "Пользователь";

  await setDoc(ref, {
    uid: user.uid,
    email: user.email || prev.email || "",
    displayName: user.displayName || prev.displayName || fallbackName,
    menyooCode: prev.menyooCode || makeCode(user.uid),
    emailVerified: Boolean(user.emailVerified),
    updatedAt: serverTimestamp()
  }, { merge: true });
}

function renderProfile(user) {
  $("meCode").textContent = makeCode(user.uid);
  $("profileInfo").innerHTML = `
    <div><strong>Имя:</strong> ${escapeHtml(user.displayName || "—")}</div>
    <div><strong>Почта:</strong> ${escapeHtml(user.email || "—")}</div>
    <div><strong>Статус почты:</strong> ${user.emailVerified ? "подтверждена" : "не подтверждена"}</div>
    <div><strong>UID:</strong> <code>${escapeHtml(user.uid)}</code></div>
  `;
}

function renderDirectory() {
  const qText = ($("peopleSearch").value || "").trim().toLowerCase();
  const list = directoryCache.filter((u) => {
    if (currentUser && u.uid === currentUser.uid) return false;
    if (!qText) return true;
    const hay = `${u.displayName || ""} ${u.email || ""} ${u.menyooCode || ""}`.toLowerCase();
    return hay.includes(qText);
  });

  if (!list.length) {
    $("directoryList").innerHTML = `<div class="card muted">Других зарегистрированных пользователей пока нет</div>`;
    return;
  }

  $("directoryList").innerHTML = list.map((u) => `
    <div class="person-card">
      <div>
        <div><strong>${escapeHtml(u.displayName || "Без имени")}</strong> <span class="badge">${u.emailVerified ? "✓" : "не подтв."}</span></div>
        <div class="muted">${escapeHtml(u.email || "")} · ${escapeHtml(u.menyooCode || "")}</div>
      </div>
      <button type="button" data-add-uid="${escapeHtml(u.uid)}">В контакты</button>
    </div>
  `).join("");
}

function startSubscriptions(user) {
  cleanupListeners();

  // 1. Все зарегистрированные пользователи (из usersPublic)
  unsubs.push(
    onSnapshot(collection(db, "usersPublic"), (snap) => {
      directoryCache = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.displayName || "").localeCompare(b.displayName || "", "ru"));
      renderDirectory();
    }, (err) => console.error("usersPublic error:", err))
  );

  // 2. Личные контакты
  unsubs.push(
    onSnapshot(collection(db, "users", user.uid, "people"), (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      $("contactsList").innerHTML = items.length
        ? items.map((p) => `
            <div class="person-card">
              <div>
                <strong>${escapeHtml(p.displayName || p.email || p.uid)}</strong>
                <div class="muted">${escapeHtml(p.menyooCode || "")}</div>
              </div>
              <button type="button" class="danger" data-remove-contact="${escapeHtml(p.id)}">Убрать</button>
            </div>
          `).join("")
        : `<div class="card muted">Контактов пока нет</div>`;
    })
  );

  // 3. Заметки
  unsubs.push(
    onSnapshot(
      query(collection(db, "users", user.uid, "notes"), orderBy("createdAt", "desc")),
      (snap) => {
        const notes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        $("notesList").innerHTML = notes.length
          ? notes.map((n) => `
              <div class="card">
                <strong>${escapeHtml(n.title || "Без заголовка")}</strong>
                <p class="muted">${escapeHtml(n.body || "")}</p>
                <button type="button" class="danger" data-del-note="${escapeHtml(n.id)}">Удалить</button>
              </div>
            `).join("")
          : `<div class="card muted">Заметок пока нет</div>`;
      }
    )
  );
}

// Переключение Вход / Регистрация
$("tabLogin").addEventListener("click", () => {
  mode = "login";
  $("tabLogin").classList.add("active");
  $("tabRegister").classList.remove("active");
  $("authName").classList.add("hidden");
  $("authSubmit").textContent = "Войти";
  $("authError").textContent = "";
});

$("tabRegister").addEventListener("click", () => {
  mode = "register";
  $("tabRegister").classList.add("active");
  $("tabLogin").classList.remove("active");
  $("authName").classList.remove("hidden");
  $("authSubmit").textContent = "Зарегистрироваться";
  $("authError").textContent = "";
});

$("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("authError").textContent = "";
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  const name = $("authName").value.trim();

  try {
    if (mode === "register") {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) await updateProfile(cred.user, { displayName: name });
      await syncPublicProfile(cred.user);
    } else {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await syncPublicProfile(cred.user);
    }
  } catch (err) {
    $("authError").textContent = err.message || "Ошибка авторизации";
  }
});

// Навигация по вкладкам
document.querySelectorAll(".nav button").forEach((btn) => {
  btn.addEventListener("click", () => {
    const view = btn.dataset.view;
    document.querySelectorAll(".nav button").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".view").forEach((sec) => sec.classList.toggle("hidden", sec.id !== `view-${view}`));
  });
});

$("peopleSearch").addEventListener("input", renderDirectory);

// Добавление в контакты из общего каталога
$("directoryList").addEventListener("click", async (e) => {
  const uid = e.target.dataset.addUid;
  if (!uid || !currentUser) return;
  const person = directoryCache.find((u) => u.uid === uid);
  if (!person) return;

  await setDoc(doc(db, "users", currentUser.uid, "people", uid), {
    uid: person.uid,
    displayName: person.displayName || "",
    email: person.email || "",
    menyooCode: person.menyooCode || makeCode(person.uid),
    addedAt: serverTimestamp()
  });
});

$("contactsList").addEventListener("click", async (e) => {
  const id = e.target.dataset.removeContact;
  if (!id || !currentUser) return;
  await deleteDoc(doc(db, "users", currentUser.uid, "people", id));
});

$("noteForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  const title = $("noteTitle").value.trim();
  const body = $("noteBody").value.trim();
  if (!title) return;

  await addDoc(collection(db, "users", currentUser.uid, "notes"), {
    title,
    body,
    createdAt: serverTimestamp()
  });
  $("noteForm").reset();
});

$("notesList").addEventListener("click", async (e) => {
  const id = e.target.dataset.delNote;
  if (!id || !currentUser) return;
  await deleteDoc(doc(db, "users", currentUser.uid, "notes", id));
});

$("btnVerifyEmail").addEventListener("click", async () => {
  if (!currentUser) return;
  await sendEmailVerification(currentUser);
  alert("Письмо подтверждения отправлено.");
});

$("btnLogout").addEventListener("click", async () => {
  cleanupListeners();
  await signOut(auth);
});

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  if (!user) {
    cleanupListeners();
    $("appScreen").classList.add("hidden");
    $("authScreen").classList.remove("hidden");
    return;
  }

  $("authScreen").classList.add("hidden");
  $("appScreen").classList.remove("hidden");
  renderProfile(user);
  await syncPublicProfile(user);
  startSubscriptions(user);
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./service-worker.js").catch(() => {});
}
