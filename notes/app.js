import { auth, db } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendEmailVerification,
  sendPasswordResetEmail,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// --- State ---
const state = {
  user: null,
  profile: null,
  currentView: "notes",
  viewHistory: [],
  remTab: "personal",
  people: [],
  notes: [],
  reminders: [],
  inbox: [],
  directory: [],
  sent: [],
  selectedTag: "ALL",
  unsubs: [],
  formDirty: false,
  deferredPrompt: null
};

const VIEW_TITLES = {
  notes: "Заметки",
  people: "Люди",
  reminders: "Напоминания",
  profile: "Профиль"
};

const STATUS_LABELS = {
  new: "Новое",
  sent: "Отправлено",
  accepted: "Принято",
  declined: "Отклонено",
  completed: "Выполнено"
};

// --- Helpers ---
const $ = (id) => document.getElementById(id);

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatDate(ts) {
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function generateMenyooCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "MN";
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  for (let i = 0; i < 6; i++) {
    code += chars[arr[i] % chars.length];
  }
  return code;
}

function toast(msg, type = "info") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  $("toastContainer").appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function friendlyError(err) {
  const code = err?.code || "";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Неверная почта или пароль.";
  }
  if (code === "auth/email-already-in-use") return "Эта почта уже зарегистрирована.";
  if (code === "auth/weak-password") return "Пароль должен содержать минимум 6 символов.";
  if (code === "auth/too-many-requests") return "Слишком много попыток. Попробуйте позже.";
  if (code === "permission-denied") return "Недостаточно прав для выполнения операции.";
  if (code === "unavailable") return "Нет связи с сервером. Проверьте интернет.";
  return err?.message || "Произошла ошибка. Попробуйте ещё раз.";
}

function notifyBrowser(title, body) {
  if ("Notification" in window && Notification.permission === "granted") {
    try {
      new Notification(title, { body, icon: "./icons/icon-192.png" });
    } catch (_) {}
  }
}

// --- Network status ---
function updateNetworkStatus() {
  const online = navigator.onLine;
  $("netBanner").classList.toggle("hidden", online);
  const dot = $("statusDot");
  if (dot) {
    dot.classList.toggle("offline", !online);
    dot.title = online ? "Онлайн" : "Офлайн";
  }
}
window.addEventListener("online", updateNetworkStatus);
window.addEventListener("offline", updateNetworkStatus);
updateNetworkStatus();

// --- PWA Service Worker ---
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./service-worker.js").catch(() => {});
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  state.deferredPrompt = e;
  $("installPwaBtn")?.classList.remove("hidden");
});
$("installPwaBtn")?.addEventListener("click", async () => {
  if (!state.deferredPrompt) return;
  state.deferredPrompt.prompt();
  await state.deferredPrompt.userChoice;
  state.deferredPrompt = null;
  $("installPwaBtn").classList.add("hidden");
});

// --- Navigation (Back button, History API, Swipe Right) ---
function navigateTo(view, push = true) {
  if (state.currentView === view) return;
  if (push) {
    state.viewHistory.push(state.currentView);
    history.pushState({ view }, "", `#${view}`);
  }
  state.currentView = view;
  document.querySelectorAll(".view").forEach((s) => s.classList.add("hidden"));
  $(`view-${view}`)?.classList.remove("hidden");
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  $("topbarTitle").textContent = VIEW_TITLES[view] || "Menyoo-notes";
  $("backBtn").classList.toggle("hidden", state.viewHistory.length === 0);
  $("quickAddBtn").classList.toggle("hidden", view === "profile");
}

function goBack() {
  if (!$("modalBackdrop").classList.contains("hidden")) {
    closeModal();
    return;
  }
  if (state.viewHistory.length > 0) {
    const prev = state.viewHistory.pop();
    navigateTo(prev, false);
  }
}

$("backBtn").addEventListener("click", goBack);
window.addEventListener("popstate", () => {
  if (!$("modalBackdrop").classList.contains("hidden")) {
    closeModal();
    return;
  }
  const hash = location.hash.replace("#", "");
  if (VIEW_TITLES[hash] && hash !== state.currentView) {
    state.viewHistory.pop();
    navigateTo(hash, false);
  }
});

// Swipe right to go back on mobile
let touchStartX = 0, touchStartY = 0;
document.addEventListener("touchstart", (e) => {
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}, { passive: true });
document.addEventListener("touchend", (e) => {
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = Math.abs(e.changedTouches[0].clientY - touchStartY);
  if (touchStartX < 36 && dx > 75 && dy < 60) {
    goBack();
  }
}, { passive: true });

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => navigateTo(btn.dataset.view));
});

// --- Modal with dirty-form guard ---
function openModal(title, html) {
  $("modalTitle").textContent = title;
  $("modalBody").innerHTML = html;
  state.formDirty = false;
  $("modalBackdrop").classList.remove("hidden");
  $("modalBody").querySelectorAll("input, textarea, select").forEach((el) => {
    el.addEventListener("input", () => { state.formDirty = true; });
  });
}

function closeModal(force = false) {
  if (!force && state.formDirty) {
    if (!confirm("Есть несохранённые изменения. Закрыть форму?")) return;
  }
  state.formDirty = false;
  $("modalBackdrop").classList.add("hidden");
  $("modalBody").innerHTML = "";
}

$("modalCloseBtn").addEventListener("click", () => closeModal(false));
$("modalBackdrop").addEventListener("click", (e) => {
  if (e.target === $("modalBackdrop")) closeModal(false);
});
window.addEventListener("beforeunload", (e) => {
  if (state.formDirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});

// --- Auth UI Tabs ---
document.querySelectorAll("[data-auth-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-auth-tab]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const isLogin = btn.dataset.authTab === "login";
    $("loginForm").classList.toggle("hidden", !isLogin);
    $("registerForm").classList.toggle("hidden", isLogin);
  });
});

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginBtn").disabled = true;
  try {
    await signInWithEmailAndPassword(auth, $("loginEmail").value.trim(), $("loginPassword").value);
  } catch (err) {
    toast(friendlyError(err), "error");
  } finally {
    $("loginBtn").disabled = false;
  }
});

$("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("regBtn").disabled = true;
  try {
    const cred = await createUserWithEmailAndPassword(auth, $("regEmail").value.trim(), $("regPassword").value);
    const displayName = $("regName").value.trim();
    await updateProfile(cred.user, { displayName });
    await sendEmailVerification(cred.user);
    toast("Аккаунт создан! Подтвердите почту из письма.", "success");
  } catch (err) {
    toast(friendlyError(err), "error");
  } finally {
    $("regBtn").disabled = false;
  }
});

$("resetPassBtn").addEventListener("click", async () => {
  const email = $("loginEmail").value.trim();
  if (!email) {
    toast("Введите электронную почту для восстановления пароля.", "error");
    return;
  }
  try {
    await sendPasswordResetEmail(auth, email);
    toast("Письмо для сброса пароля отправлено.", "success");
  } catch (err) {
    toast(friendlyError(err), "error");
  }
});

$("checkVerifyBtn").addEventListener("click", async () => {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await user.reload();
    await user.getIdToken(true);
    if (auth.currentUser.emailVerified) {
      await bootstrapUser(auth.currentUser);
    } else {
      toast("Почта пока не подтверждена. Проверьте входящие и спам.", "error");
    }
  } catch (err) {
    toast(friendlyError(err), "error");
  }
});

$("resendVerifyBtn").addEventListener("click", async () => {
  try {
    await sendEmailVerification(auth.currentUser);
    toast("Письмо отправлено повторно.", "success");
  } catch (err) {
    toast(friendlyError(err), "error");
  }
});

$("logoutVerifyBtn").addEventListener("click", () => signOut(auth));
$("logoutBtn").addEventListener("click", () => signOut(auth));

// --- Profile & Menyoo Code ---
async function ensureProfile(user) {
  const profileRef = doc(db, "users", user.uid, "profile", "main");
  const snap = await getDoc(profileRef);
  const displayName = (snap.exists() && snap.data().displayName)
    || user.displayName
    || (user.email ? user.email.split("@")[0] : "Пользователь");

  let code = snap.exists() ? snap.data().menyooCode : "";
  if (!code) {
    code = generateMenyooCode();
    for (let i = 0; i < 5; i++) {
      const pubSnap = await getDoc(doc(db, "usersPublic", code));
      if (!pubSnap.exists()) break;
      code = generateMenyooCode();
    }
  }

  const profileData = {
    displayName,
    menyooCode: code,
    email: user.email || (snap.exists() ? snap.data().email || "" : ""),
    emailVerified: Boolean(user.emailVerified),
    createdAt: snap.exists() && snap.data().createdAt ? snap.data().createdAt : serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  await setDoc(profileRef, profileData, { merge: true });

  const pubRef = doc(db, "usersPublic", code);
  const pubSnap = await getDoc(pubRef);
  const pubPayload = pubSnap.exists()
    ? { uid: user.uid, displayName }
    : { uid: user.uid, displayName, createdAt: serverTimestamp() };
  try {
    await setDoc(pubRef, pubPayload, { merge: true });
  } catch (err) {
    console.warn("usersPublic sync skipped:", err);
  }
  return profileData;
}

function renderProfile() {
  if (!state.profile || !state.user) return;
  $("profileCode").textContent = state.profile.menyooCode || "--------";
  $("profileNameInput").value = state.profile.displayName || "";
  $("profileEmail").value = state.user.email || "";
  $("profileCreated").value = formatDate(state.profile.createdAt);
}

$("copyCodeBtn").addEventListener("click", async () => {
  const code = state.profile?.menyooCode;
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    toast("Код Menyoo скопирован!", "success");
  } catch {
    toast("Не удалось скопировать код.", "error");
  }
});

$("saveProfileBtn").addEventListener("click", async () => {
  const name = $("profileNameInput").value.trim();
  if (!name) return toast("Введите имя.", "error");
  try {
    await setDoc(
      doc(db, "users", state.user.uid, "profile", "main"),
      { displayName: name, updatedAt: serverTimestamp() },
      { merge: true }
    );
    try {
      await setDoc(
        doc(db, "usersPublic", state.profile.menyooCode),
        { uid: state.user.uid, displayName: name },
        { merge: true }
      );
    } catch (pubErr) {
      console.warn("usersPublic name sync skipped:", pubErr);
    }
    state.profile.displayName = name;
    toast("Имя сохранено.", "success");
  } catch (err) {
    toast(friendlyError(err), "error");
  }
});

$("enableNotifBtn").addEventListener("click", async () => {
  if (!("Notification" in window)) return toast("Браузер не поддерживает уведомления.", "error");
  const perm = await Notification.requestPermission();
  toast(perm === "granted" ? "Уведомления включены!" : "Разрешение не выдано.", perm === "granted" ? "success" : "error");
});

// --- Subscriptions ---
function clearUnsubs() {
  state.unsubs.forEach((fn) => fn());
  state.unsubs = [];
}

function subscribeCollections(uid) {
  clearUnsubs();
  let inboxInitialized = false;

  state.unsubs.push(
    onSnapshot(query(collection(db, "users", uid, "people"), orderBy("updatedAt", "desc"), limit(100)), (snap) => {
      state.people = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderPeople();
    }, (err) => {
      console.error("People snapshot error:", err);
      toast(`Ошибка загрузки людей: ${friendlyError(err)}`, "error");
    })
  );

  state.unsubs.push(
    onSnapshot(query(collection(db, "users", uid, "notes"), orderBy("updatedAt", "desc"), limit(150)), (snap) => {
      state.notes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderNotes();
    }, (err) => {
      console.error("Notes snapshot error:", err);
      toast(`Ошибка загрузки заметок: ${friendlyError(err)}`, "error");
    })
  );

  state.unsubs.push(
    onSnapshot(query(collection(db, "users", uid, "reminders"), orderBy("createdAt", "desc"), limit(150)), (snap) => {
      state.reminders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderPersonalReminders();
    }, (err) => {
      console.error("Reminders snapshot error:", err);
      toast(`Ошибка загрузки напоминаний: ${friendlyError(err)}`, "error");
    })
  );

  state.unsubs.push(
    onSnapshot(query(collection(db, "usersPublic"), limit(500)), (snap) => {
      const byUid = new Map();
      snap.docs.forEach((d) => {
        const data = d.data() || {};
        if (!data.uid || data.uid === uid) return;
        const entry = { code: d.id, ...data };
        const prev = byUid.get(data.uid);
        if (!prev || (entry.updatedAt?.seconds || 0) >= (prev.updatedAt?.seconds || 0)) {
          byUid.set(data.uid, entry);
        }
      });
      state.directory = Array.from(byUid.values()).sort((a, b) =>
        (a.displayName || "").localeCompare(b.displayName || "", "ru")
      );
      renderDirectory();
    }, (err) => console.warn("Directory snapshot error:", err)),

    onSnapshot(query(collection(db, "users", uid, "inbox"), orderBy("createdAt", "desc"), limit(100)), (snap) => {
      if (inboxInitialized) {
        snap.docChanges().forEach((c) => {
          if (c.type === "added") {
            const d = c.doc.data();
            toast(`Новое напоминание: ${d.title}`, "info");
            notifyBrowser("Menyoo-notes: новое напоминание", `${d.senderName}: ${d.title}`);
          }
        });
      }
      inboxInitialized = true;
      state.inbox = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderInbox();
      const newCount = state.inbox.filter((x) => x.status === "new").length;
      renderNotesInbox();
      const badge = $("inboxBadge");
      badge.textContent = newCount;
      badge.classList.toggle("hidden", newCount === 0);
    }, (err) => {
      console.error("Inbox snapshot error:", err);
      toast(`Ошибка загрузки входящих: ${friendlyError(err)}`, "error");
    })
  );

  state.unsubs.push(
    onSnapshot(query(collection(db, "users", uid, "sentReminders"), orderBy("createdAt", "desc"), limit(100)), (snap) => {
      state.sent = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderSent();
    }, (err) => {
      console.error("Sent snapshot error:", err);
      toast(`Ошибка загрузки отправленных: ${friendlyError(err)}`, "error");
    })
  );
}

// --- Render People ---
function renderPeople() {
  const q = $("peopleSearch").value.trim().toLowerCase();
  const tags = new Set();
  state.people.forEach((p) => (p.tags || []).forEach((t) => tags.add(t)));

  const tagWrap = $("peopleTags");
  tagWrap.innerHTML = `<button class="chip ${state.selectedTag === "ALL" ? "active" : ""}" data-tag="ALL">Все</button>` +
    Array.from(tags).map((t) => `<button class="chip ${state.selectedTag === t ? "active" : ""}" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join("");
  tagWrap.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => {
    state.selectedTag = b.dataset.tag;
    renderPeople();
  }));

  const items = state.people.filter((p) => {
    const matchTag = state.selectedTag === "ALL" || (p.tags || []).includes(state.selectedTag);
    const hay = `${p.name || ""} ${p.description || ""} ${p.phone || ""} ${p.email || ""}`.toLowerCase();
    return matchTag && (!q || hay.includes(q));
  });

  if (!items.length) {
    $("peopleList").innerHTML = `<div class="empty-state glass">Нет карточек людей. Нажмите «+ Создать».</div>`;
    return;
  }

  $("peopleList").innerHTML = items.map((p) => `
    <article class="card glass">
      <div class="card-head">
        <div class="card-title">${escapeHtml(p.name)}</div>
      </div>
      ${p.description ? `<div class="card-body">${escapeHtml(p.description)}</div>` : ""}
      ${p.phone ? `<div class="card-meta">📞 ${escapeHtml(p.phone)}</div>` : ""}
      ${p.email ? `<div class="card-meta">✉️ ${escapeHtml(p.email)}</div>` : ""}
      <div class="tag-list">${(p.tags || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</div>
      <div class="card-meta">Обновлено: ${formatDate(p.updatedAt)}</div>
      <div class="card-actions">
        <button class="btn btn-sm" data-edit-person="${p.id}">Изменить</button>
        <button class="btn btn-sm btn-danger" data-del-person="${p.id}">Удалить</button>
      </div>
    </article>
  `).join("");

  $("peopleList").querySelectorAll("[data-edit-person]").forEach((b) => b.addEventListener("click", () => openPersonModal(b.dataset.editPerson)));
  $("peopleList").querySelectorAll("[data-del-person]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm("Удалить карточку?")) return;
    try {
      await deleteDoc(doc(db, "users", state.user.uid, "people", b.dataset.delPerson));
      toast("Карточка удалена.");
    } catch (err) { toast(friendlyError(err), "error"); }
  }));
}

function openPersonModal(id = null) {
  const p = id ? state.people.find((x) => x.id === id) : {};
  openModal(id ? "Редактировать карточку" : "Новая карточка человека", `
    <form id="personForm">
      <div class="field"><label>Имя *</label><input id="pfName" required maxlength="120" value="${escapeHtml(p?.name || "")}" /></div>
      <div class="field"><label>Описание</label><textarea id="pfDesc">${escapeHtml(p?.description || "")}</textarea></div>
      <div class="row-2">
        <div class="field"><label>Телефон</label><input id="pfPhone" value="${escapeHtml(p?.phone || "")}" /></div>
        <div class="field"><label>Email</label><input id="pfEmail" type="email" value="${escapeHtml(p?.email || "")}" /></div>
      </div>
      <div class="field"><label>Теги (через запятую)</label><input id="pfTags" placeholder="работа, друзья, семья" value="${escapeHtml((p?.tags || []).join(", "))}" /></div>
      <button type="submit" class="btn btn-primary btn-block">Сохранить</button>
    </form>
  `);
  $("personForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {
      name: $("pfName").value.trim(),
      description: $("pfDesc").value.trim(),
      phone: $("pfPhone").value.trim(),
      email: $("pfEmail").value.trim(),
      tags: $("pfTags").value.split(",").map((s) => s.trim()).filter(Boolean),
      updatedAt: serverTimestamp()
    };
    try {
      if (id) {
        await updateDoc(doc(db, "users", state.user.uid, "people", id), data);
      } else {
        data.createdAt = serverTimestamp();
        await addDoc(collection(db, "users", state.user.uid, "people"), data);
      }
      closeModal(true);
      toast(navigator.onLine ? "Сохранено." : "Сохранено локально (ждёт синхронизации).", "success");
    } catch (err) { toast(friendlyError(err), "error"); }
  });
}

// --- Render Notes ---
function renderNotes() {
  renderNotesInbox();
  const q = $("notesSearch").value.trim().toLowerCase();
  const sort = $("notesSort").value;
  let items = state.notes.filter((n) => !q || `${n.title || ""} ${n.body || ""}`.toLowerCase().includes(q));
  items.sort((a, b) => {
    const getMs = (ts) => ts?.toMillis ? ts.toMillis() : 0;
    if (sort === "createdDesc") return getMs(b.createdAt) - getMs(a.createdAt);
    if (sort === "createdAsc") return getMs(a.createdAt) - getMs(b.createdAt);
    return getMs(b.updatedAt) - getMs(a.updatedAt);
  });

  if (!items.length) {
    $("notesList").innerHTML = `<div class="empty-state glass">Заметок пока нет. Нажмите «+ Создать».</div>`;
    return;
  }

  $("notesList").innerHTML = items.map((n) => {
    const person = state.people.find((p) => p.id === n.personId);
    return `
      <article class="card glass">
        <div class="card-title">${escapeHtml(n.title)}</div>
        ${person ? `<div class="tag-list"><span class="tag">👤 ${escapeHtml(person.name)}</span></div>` : ""}
        <div class="card-body">${escapeHtml(n.body || "")}</div>
        <div class="card-meta">Изменено: ${formatDate(n.updatedAt)}</div>
        <div class="card-actions">
          <button class="btn btn-sm" data-edit-note="${n.id}">Изменить</button>
          <button class="btn btn-sm btn-danger" data-del-note="${n.id}">Удалить</button>
        </div>
      </article>
    `;
  }).join("");

  $("notesList").querySelectorAll("[data-edit-note]").forEach((b) => b.addEventListener("click", () => openNoteModal(b.dataset.editNote)));
  $("notesList").querySelectorAll("[data-del-note]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm("Удалить заметку?")) return;
    try {
      await deleteDoc(doc(db, "users", state.user.uid, "notes", b.dataset.delNote));
      toast("Заметка удалена.");
    } catch (err) { toast(friendlyError(err), "error"); }
  }));
}

function openNoteModal(id = null) {
  const n = id ? state.notes.find((x) => x.id === id) : {};
  const peopleOpts = `<option value="">— Без привязки —</option>` +
    state.people.map((p) => `<option value="${p.id}" ${n?.personId === p.id ? "selected" : ""}>${escapeHtml(p.name)}</option>`).join("");
  openModal(id ? "Редактировать заметку" : "Новая заметка", `
    <form id="noteForm">
      <div class="field"><label>Заголовок *</label><input id="nfTitle" required maxlength="160" value="${escapeHtml(n?.title || "")}" /></div>
      <div class="field"><label>Текст заметки</label><textarea id="nfBody" rows="5">${escapeHtml(n?.body || "")}</textarea></div>
      <div class="field"><label>Привязать к человеку</label><select id="nfPerson">${peopleOpts}</select></div>
      <button type="submit" class="btn btn-primary btn-block">Сохранить</button>
    </form>
  `);
  $("noteForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {
      title: $("nfTitle").value.trim(),
      body: $("nfBody").value.trim(),
      personId: $("nfPerson").value || "",
      updatedAt: serverTimestamp()
    };
    try {
      if (state.user) {
        await state.user.reload();
        await state.user.getIdToken(true);
      }
      if (id) {
        await updateDoc(doc(db, "users", state.user.uid, "notes", id), data);
      } else {
        data.createdAt = serverTimestamp();
        await addDoc(collection(db, "users", state.user.uid, "notes"), data);
      }
      closeModal(true);
      toast(navigator.onLine ? "Заметка сохранена." : "Сохранено локально (ждёт синхронизации).", "success");
    } catch (err) { toast(friendlyError(err), "error"); }
  });
}

// --- Reminders Tabs ---
document.querySelectorAll("[data-rem-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.remTab = btn.dataset.remTab;
    document.querySelectorAll("[data-rem-tab]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    $("remPersonalPane").classList.toggle("hidden", state.remTab !== "personal");
    $("remInboxPane").classList.toggle("hidden", state.remTab !== "inbox");
    $("remSentPane").classList.toggle("hidden", state.remTab !== "sent");
  });
});

function renderPersonalReminders() {
  const q = $("remSearch").value.trim().toLowerCase();
  const filter = $("remFilter").value;
  const items = state.reminders.filter((r) => {
    if (filter === "active" && r.completed) return false;
    if (filter === "done" && !r.completed) return false;
    return !q || `${r.title || ""} ${r.description || ""}`.toLowerCase().includes(q);
  });

  if (!items.length) {
    $("personalRemList").innerHTML = `<div class="empty-state glass">Нет личных напоминаний.</div>`;
    return;
  }

  $("personalRemList").innerHTML = items.map((r) => `
    <article class="card glass">
      <div class="card-head">
        <div class="card-title" style="${r.completed ? "text-decoration:line-through;opacity:.65" : ""}">${escapeHtml(r.title)}</div>
        <span class="badge ${r.completed ? "badge-completed" : "badge-new"}">${escapeHtml(r.priority || "обычный")}</span>
      </div>
      ${r.description ? `<div class="card-body">${escapeHtml(r.description)}</div>` : ""}
      <div class="card-meta">📅 ${escapeHtml(r.date || "—")} ${escapeHtml(r.time || "")}</div>
      <div class="card-actions">
        <button class="btn btn-sm ${r.completed ? "" : "btn-success"}" data-toggle-rem="${r.id}">${r.completed ? "Вернуть" : "Выполнено"}</button>
        <button class="btn btn-sm" data-edit-rem="${r.id}">Изменить</button>
        <button class="btn btn-sm btn-danger" data-del-rem="${r.id}">Удалить</button>
      </div>
    </article>
  `).join("");

  $("personalRemList").querySelectorAll("[data-toggle-rem]").forEach((b) => b.addEventListener("click", async () => {
    const r = state.reminders.find((x) => x.id === b.dataset.toggleRem);
    if (!r) return;
    await updateDoc(doc(db, "users", state.user.uid, "reminders", r.id), { completed: !r.completed });
  }));
  $("personalRemList").querySelectorAll("[data-edit-rem]").forEach((b) => b.addEventListener("click", () => openReminderModal(b.dataset.editRem)));
  $("personalRemList").querySelectorAll("[data-del-rem]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm("Удалить напоминание?")) return;
    await deleteDoc(doc(db, "users", state.user.uid, "reminders", b.dataset.delRem));
  }));
}

function openReminderModal(id = null) {
  const r = id ? state.reminders.find((x) => x.id === id) : {};
  openModal(id ? "Редактировать напоминание" : "Новое личное напоминание", `
    <form id="remForm">
      <div class="field"><label>Заголовок *</label><input id="rfTitle" required maxlength="160" value="${escapeHtml(r?.title || "")}" /></div>
      <div class="field"><label>Описание</label><textarea id="rfDesc">${escapeHtml(r?.description || "")}</textarea></div>
      <div class="row-2">
        <div class="field"><label>Дата</label><input id="rfDate" type="date" value="${escapeHtml(r?.date || "")}" /></div>
        <div class="field"><label>Время</label><input id="rfTime" type="time" value="${escapeHtml(r?.time || "")}" /></div>
      </div>
      <div class="field">
        <label>Приоритет</label>
        <select id="rfPriority">
          <option value="низкий" ${r?.priority === "низкий" ? "selected" : ""}>Низкий</option>
          <option value="обычный" ${!r?.priority || r?.priority === "обычный" ? "selected" : ""}>Обычный</option>
          <option value="высокий" ${r?.priority === "высокий" ? "selected" : ""}>Высокий</option>
        </select>
      </div>
      <button type="submit" class="btn btn-primary btn-block">Сохранить</button>
    </form>
  `);
  $("remForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {
      title: $("rfTitle").value.trim(),
      description: $("rfDesc").value.trim(),
      date: $("rfDate").value,
      time: $("rfTime").value,
      priority: $("rfPriority").value,
      completed: r?.completed || false
    };
    try {
      if (id) {
        await updateDoc(doc(db, "users", state.user.uid, "reminders", id), data);
      } else {
        data.createdAt = serverTimestamp();
        await addDoc(collection(db, "users", state.user.uid, "reminders"), data);
      }
      closeModal(true);
      toast("Напоминание сохранено.", "success");
    } catch (err) { toast(friendlyError(err), "error"); }
  });
}

// --- Send reminder to another user (writeBatch) ---
function openSendReminderModal() {
  openModal("Отправить напоминание по коду Menyoo", `
    <form id="sendRemForm">
      <div class="field">
        <label>Код Menyoo получателя</label>
        <div style="display:flex; gap:8px;">
          <input id="srCode" required placeholder="MNXXXXXX" style="text-transform:uppercase;" />
          <button type="button" class="btn" id="srLookupBtn">Найти</button>
        </div>
        <div id="srFoundInfo" class="card-meta" style="margin-top:6px;"></div>
      </div>
      <div class="field"><label>Заголовок *</label><input id="srTitle" required maxlength="160" /></div>
      <div class="field"><label>Описание</label><textarea id="srDesc"></textarea></div>
      <button type="submit" class="btn btn-primary btn-block" id="srSubmitBtn" disabled>Отправить напоминание</button>
    </form>
  `);

  let foundRecipient = null;
  $("srLookupBtn").addEventListener("click", async () => {
    const code = $("srCode").value.trim().toUpperCase();
    if (!code) return;
    if (code === state.profile?.menyooCode) {
      $("srFoundInfo").textContent = "Нельзя отправить напоминание самому себе.";
      foundRecipient = null;
      $("srSubmitBtn").disabled = true;
      return;
    }
    try {
      const snap = await getDoc(doc(db, "usersPublic", code));
      if (!snap.exists()) {
        $("srFoundInfo").textContent = "Пользователь с таким кодом не найден.";
        foundRecipient = null;
        $("srSubmitBtn").disabled = true;
      } else {
        foundRecipient = { code, ...snap.data() };
        $("srFoundInfo").textContent = `Найден пользователь: ${foundRecipient.displayName}`;
        $("srSubmitBtn").disabled = false;
      }
    } catch (err) {
      toast(friendlyError(err), "error");
    }
  });

  $("sendRemForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!foundRecipient) return;
    $("srSubmitBtn").disabled = true;
    try {
      const inboxRef = doc(collection(db, "users", foundRecipient.uid, "inbox"));
      const sentRef = doc(collection(db, "users", state.user.uid, "sentReminders"));
      const title = $("srTitle").value.trim();
      const description = $("srDesc").value.trim();
      const batch = writeBatch(db);
      batch.set(inboxRef, {
        sentId: sentRef.id,
        senderUid: state.user.uid,
        senderName: state.profile.displayName,
        recipientUid: foundRecipient.uid,
        title,
        description,
        status: "new",
        createdAt: serverTimestamp()
      });
      batch.set(sentRef, {
        inboxId: inboxRef.id,
        senderUid: state.user.uid,
        recipientUid: foundRecipient.uid,
        recipientName: foundRecipient.displayName,
        recipientCode: foundRecipient.code,
        title,
        description,
        status: "sent",
        createdAt: serverTimestamp()
      });
      await batch.commit();
      closeModal(true);
      toast("Напоминание отправлено!", "success");
    } catch (err) {
      toast(friendlyError(err), "error");
      $("srSubmitBtn").disabled = false;
    }
  });
}

// --- Inbox & Sent ---
function renderInbox() {
  const q = $("inboxSearch").value.trim().toLowerCase();
  const filter = $("inboxFilter").value;
  const items = state.inbox.filter((x) => {
    if (filter !== "all" && x.status !== filter) return false;
    return !q || `${x.title || ""} ${x.description || ""} ${x.senderName || ""}`.toLowerCase().includes(q);
  });

  if (!items.length) {
    $("inboxList").innerHTML = `<div class="empty-state glass">Входящих напоминаний нет.</div>`;
    return;
  }

  $("inboxList").innerHTML = items.map((x) => `
    <article class="card glass">
      <div class="card-head">
        <div class="card-title">${escapeHtml(x.title)}</div>
        <span class="badge badge-${x.status}">${STATUS_LABELS[x.status] || x.status}</span>
      </div>
      <div class="card-meta">От: ${escapeHtml(x.senderName || "Пользователь")} · ${formatDate(x.createdAt)}</div>
      ${x.description ? `<div class="card-body">${escapeHtml(x.description)}</div>` : ""}
      <div class="card-actions">
        ${x.status === "new" ? `
          <button class="btn btn-sm btn-success" data-inbox-status="accepted" data-id="${x.id}">Принять</button>
          <button class="btn btn-sm btn-danger" data-inbox-status="declined" data-id="${x.id}">Отклонить</button>
        ` : ""}
        ${x.status === "accepted" ? `
          <button class="btn btn-sm btn-success" data-inbox-status="completed" data-id="${x.id}">Выполнено</button>
        ` : ""}
      </div>
    </article>
  `).join("");

  $("inboxList").querySelectorAll("[data-inbox-status]").forEach((b) => b.addEventListener("click", async () => {
    const item = state.inbox.find((i) => i.id === b.dataset.id);
    if (!item) return;
    const nextStatus = b.dataset.inboxStatus;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "users", state.user.uid, "inbox", item.id), { status: nextStatus });
      batch.update(doc(db, "users", item.senderUid, "sentReminders", item.sentId), { status: nextStatus });
      await batch.commit();
      toast(`Статус обновлён: ${STATUS_LABELS[nextStatus]}`, "success");
    } catch (err) {
      toast(friendlyError(err), "error");
    }
  }));
}

function renderSent() {
  const q = $("sentSearch").value.trim().toLowerCase();
  const items = state.sent.filter((x) => !q || `${x.title || ""} ${x.description || ""} ${x.recipientName || ""}`.toLowerCase().includes(q));
  if (!items.length) {
    $("sentList").innerHTML = `<div class="empty-state glass">Вы ещё не отправляли напоминаний.</div>`;
    return;
  }
  $("sentList").innerHTML = items.map((x) => `
    <article class="card glass">
      <div class="card-head">
        <div class="card-title">${escapeHtml(x.title)}</div>
        <span class="badge badge-${x.status}">${STATUS_LABELS[x.status] || x.status}</span>
      </div>
      <div class="card-meta">Кому: ${escapeHtml(x.recipientName || "")} (${escapeHtml(x.recipientCode || "")}) · ${formatDate(x.createdAt)}</div>
      ${x.description ? `<div class="card-body">${escapeHtml(x.description)}</div>` : ""}
    </article>
  `).join("");
}

// --- Bind search & quick add ---
$("notesSearch").addEventListener("input", renderNotes);
$("notesSort").addEventListener("change", renderNotes);
$("peopleSearch").addEventListener("input", renderPeople);
$("remSearch").addEventListener("input", renderPersonalReminders);
$("remFilter").addEventListener("change", renderPersonalReminders);
$("inboxSearch").addEventListener("input", renderInbox);
$("inboxFilter").addEventListener("change", renderInbox);
$("sentSearch").addEventListener("input", renderSent);
$("openSendRemBtn").addEventListener("click", openSendReminderModal);

$("quickAddBtn").addEventListener("click", () => {
  if (state.currentView === "notes") openNoteModal();
  else if (state.currentView === "people") openPersonModal();
  else if (state.currentView === "reminders") {
    if (state.remTab === "sent") openSendReminderModal();
    else openReminderModal();
  }
});

// --- Auth Bootstrap ---
async function bootstrapUser(user) {
  state.user = user;
  $("authScreen").classList.add("hidden");
  $("verifyScreen").classList.add("hidden");
  $("appShell").classList.remove("hidden");

  // Subscribe immediately so cached/Firestore notes, people and reminders appear even if profile write fails
  subscribeCollections(user.uid);

  const fallbackProfile = {
    displayName: user.displayName || (user.email ? user.email.split("@")[0] : "Пользователь"),
    menyooCode: "",
    email: user.email || "",
    emailVerified: Boolean(user.emailVerified)
  };

  try {
    const profileRef = doc(db, "users", user.uid, "profile", "main");
    const existingSnap = await getDoc(profileRef);
    if (existingSnap.exists()) {
      state.profile = { ...fallbackProfile, ...existingSnap.data() };
      renderProfile();
    }
  } catch (err) {
    console.warn("Profile read fallback:", err);
  }

  try {
    state.profile = await ensureProfile(user);
    renderProfile();
  } catch (err) {
    console.error("ensureProfile failed:", err);
    if (!state.profile) {
      state.profile = fallbackProfile;
    }
    renderProfile();
    toast(`Профиль загружен с ограничениями: ${friendlyError(err)}`, "error");
  }
}

onAuthStateChanged(auth, async (user) => {
  clearUnsubs();
  if (!user) {
    state.user = null;
    state.profile = null;
    $("appShell").classList.add("hidden");
    $("verifyScreen").classList.add("hidden");
    $("authScreen").classList.remove("hidden");
    return;
  }
  if (!user.emailVerified) {
    toast("Почта ещё не подтверждена — открыт режим ограниченного доступа.", "info");
  }
  await bootstrapUser(user);
});


// --- Shared Notes between Users ---
async function sendSharedNote({ recipientCode, title, body }) {
  const code = String(recipientCode || "").trim().toUpperCase();
  if (!code) throw new Error("Укажите код Menyoo получателя.");
  const pubSnap = await getDoc(doc(db, "usersPublic", code));
  if (!pubSnap.exists()) throw new Error("Пользователь с таким кодом Menyoo не найден.");
  const recipientUid = pubSnap.data().uid;
  if (!recipientUid) throw new Error("Некорректный профиль получателя.");

  await state.user.reload();
  await state.user.getIdToken(true);

  const payload = {
    senderUid: state.user.uid,
    senderCode: state.profile?.menyooCode || "",
    senderName: state.profile?.displayName || state.user.email || "Пользователь",
    recipientUid,
    recipientCode: code,
    recipientName: pubSnap.data().displayName || code,
    title: String(title || "").trim(),
    body: String(body || "").trim(),
    description: String(body || "").trim(),
    status: "new",
    createdAt: serverTimestamp()
  };
  try {
    await addDoc(collection(db, "sharedNotes"), payload);
  } catch (err) {
    console.warn("sharedNotes write failed, fallback to inbox:", err);
    await addDoc(collection(db, "users", recipientUid, "inbox"), payload);
    await addDoc(collection(db, "users", state.user.uid, "sentReminders"), payload);
  }
}

async function acceptSharedNote(sharedNote) {
  if (!sharedNote?.id || !state.user) return;
  await addDoc(collection(db, "users", state.user.uid, "notes"), {
    title: sharedNote.title,
    body: sharedNote.body || "",
    personId: "",
    sharedFromCode: sharedNote.senderCode || "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  await updateDoc(doc(db, "sharedNotes", sharedNote.id), { status: "accepted" });
}


function renderDirectory() {
  const el = $("directoryList");
  if (!el) return;
  const q = ($("peopleSearch")?.value || "").trim().toLowerCase();
  const list = (state.directory || []).filter((u) => {
    if (!q) return true;
    return (u.displayName || "").toLowerCase().includes(q)
      || (u.code || "").toLowerCase().includes(q)
      || (u.email || "").toLowerCase().includes(q);
  });
  if (!list.length) {
    el.innerHTML = `<div class="empty-state glass">Других зарегистрированных пользователей пока нет.</div>`;
    return;
  }
  el.innerHTML = list.map((u) => `
    <div class="card glass">
      <div class="card-header">
        <div>
          <div class="card-title">${escapeHtml(u.displayName || "Пользователь")}</div>
          <div class="card-sub">Код Menyoo: <strong>${escapeHtml(u.code || "")}</strong></div>
        </div>
        <button class="btn btn-sm btn-primary" data-send-code="${escapeHtml(u.code || "")}">Отправить напоминание</button>
      </div>
    </div>
  `).join("");
  el.querySelectorAll("[data-send-code]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.sendCode;
      if (typeof openSendReminderModal === "function") {
        openSendReminderModal(code);
      } else {
        openModal(`
          <h3>Отправить напоминание</h3>
          <form id="quickRemForm">
            <div class="field">
              <label>Код получателя</label>
              <input id="qrCode" type="text" value="${escapeHtml(code)}" readonly />
            </div>
            <div class="field">
              <label>Заголовок</label>
              <input id="qrTitle" type="text" required maxlength="160" />
            </div>
            <button type="submit" class="btn btn-primary btn-block">Отправить</button>
          </form>
        `);
      }
    });
  });
}

function renderNotesInbox() {
  const el = $("notesInboxList");
  if (!el) return;
  const items = state.inbox || [];
  if (!items.length) {
    el.innerHTML = `<div class="empty-state glass">Входящих напоминаний от других пользователей нет.</div>`;
    return;
  }
  el.innerHTML = items.map((x) => `
    <div class="card glass">
      <div class="card-header">
        <div>
          <div class="card-title">${escapeHtml(x.title || "Напоминание")}</div>
          <div class="card-sub">От: ${escapeHtml(x.senderName || x.senderCode || "Пользователь")} · Статус: ${escapeHtml(STATUS_LABELS?.[x.status] || x.status || "new")}</div>
        </div>
      </div>
      ${x.body ? `<div class="card-body">${escapeHtml(x.body)}</div>` : ""}
    </div>
  `).join("");
}
