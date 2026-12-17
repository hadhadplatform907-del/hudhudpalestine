(() => {
  const chatList = document.querySelector("#chatList");
  const chatSearch = document.querySelector("#chatSearch");
  const chatColumn = document.querySelector("#chatColumn");
  const conversation = document.querySelector("#conversation");
  const featureView = document.querySelector("#featureView");
  const messages = document.querySelector("#messages");
  const messageInput = document.querySelector("#messageInput");
  const connectButton = document.querySelector("#connectButton");
  const loginDialog = document.querySelector("#loginDialog");
  const loginForm = document.querySelector("#loginForm");
  const roomDialog = document.querySelector("#roomDialog");
  const roomForm = document.querySelector("#roomForm");
  const inviteDialog = document.querySelector("#inviteDialog");
  const inviteForm = document.querySelector("#inviteForm");
  const toast = document.querySelector("#toast");
  const rooms = new Map();
  let session = null;
  let selectedRoomId = null;
  let syncToken = null;
  let syncing = false;

  try {
    session = JSON.parse(sessionStorage.getItem("hudhud-matrix-session") || "null");
    syncToken = null;
    sessionStorage.removeItem("hudhud-matrix-sync-token");
  } catch {
    session = null;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function showToast(text) {
    toast.textContent = text;
    toast.classList.add("show");
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2800);
  }

  function setLoginError(text = "") {
    document.querySelector("#loginError").textContent = text;
  }

  function normalizeHomeserver(value) {
    let url;
    try {
      url = new URL(value.trim());
    } catch {
      throw new Error("أدخل عنوان خادم صالحًا، مثل https://matrix.example.org.");
    }
    const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && localHosts.has(url.hostname))) {
      throw new Error("يجب أن يستخدم الخادم HTTPS. يُسمح بـ HTTP على localhost فقط.");
    }
    if (url.pathname !== "/" || url.search || url.hash) {
      throw new Error("أدخل عنوان الخادم الأساسي فقط، دون مسار أو معاملات.");
    }
    return url.origin;
  }

  async function matrixRequest(path, { method = "GET", body, authenticated = true } = {}) {
    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (authenticated && session) headers.Authorization = `Bearer ${session.accessToken}`;
    const response = await fetch(`${session.homeserver}/_matrix/client/v3${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && authenticated) {
        showToast("انتهت صلاحية الجلسة. سجّل الدخول مجددًا.");
      }
      throw new Error(result.error || `تعذر الاتصال بالخادم (${response.status}).`);
    }
    return result;
  }

  function roomName(roomId, roomData) {
    const events = roomData?.state?.events || [];
    const nameEvent = events.find(event => event.type === "m.room.name" && event.content?.name);
    const aliasEvent = events.find(event => event.type === "m.room.canonical_alias" && event.content?.alias);
    return nameEvent?.content.name || aliasEvent?.content.alias || roomData?.name || roomId;
  }

  function updateRoom(roomId, roomData) {
    const previous = rooms.get(roomId) || {};
    const timeline = roomData.timeline?.events || [];
    const lastMessage = [...timeline].reverse().find(event =>
      event.type === "m.room.message" && typeof event.content?.body === "string"
    );
    rooms.set(roomId, {
      ...previous,
      roomId,
      name: roomName(roomId, roomData) || previous.name || roomId,
      last: lastMessage?.content.body || previous.last || "ابدأ المحادثة",
      timestamp: lastMessage?.origin_server_ts || previous.timestamp || 0,
      unread: roomData.unread_notifications?.notification_count || 0
    });
    if (roomData.timeline?.events?.length && selectedRoomId === roomId) {
      for (const event of roomData.timeline.events) appendMatrixMessage(event);
    }
  }

  function sortedRooms(query = "") {
    const normalized = query.trim().toLocaleLowerCase();
    return [...rooms.values()]
      .filter(room => !normalized || room.name.toLocaleLowerCase().includes(normalized) || room.last.toLocaleLowerCase().includes(normalized))
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  function formatTime(timestamp) {
    if (!timestamp) return "";
    return new Date(timestamp).toLocaleTimeString("ar", { hour: "numeric", minute: "2-digit" });
  }

  function renderRooms(query = chatSearch.value) {
    const list = sortedRooms(query);
    if (!list.length) {
      chatList.innerHTML = `<p class="empty-state">${query ? "لا توجد محادثات مطابقة." : "لا توجد غرف بعد. أنشئ مجموعة أو انضم إلى غرفة على خادمك."}</p>`;
      return;
    }
    chatList.innerHTML = list.map(room => `
      <button class="chat-item ${room.roomId === selectedRoomId ? "active" : ""}" data-room-id="${escapeHtml(room.roomId)}">
        <span class="avatar">${escapeHtml(room.name.slice(0, 1))}</span>
        <span class="chat-item-content">
          <strong>${escapeHtml(room.name)}</strong>
          <p>${escapeHtml(room.last)}</p>
        </span>
        <span class="chat-meta">
          <time>${escapeHtml(formatTime(room.timestamp))}</time>
          ${room.unread ? `<span class="unread">${escapeHtml(room.unread)}</span>` : ""}
        </span>
      </button>
    `).join("");
  }

  function appendMatrixMessage(event) {
    if (event.type !== "m.room.message" || typeof event.content?.body !== "string") return;
    const duplicate = event.event_id && [...messages.querySelectorAll("[data-event-id]")]
      .some(message => message.dataset.eventId === event.event_id);
    if (duplicate) return;
    const outgoing = event.sender === session.userId;
    const article = document.createElement("div");
    article.className = `message ${outgoing ? "outgoing" : "incoming"}`;
    if (event.event_id) article.dataset.eventId = event.event_id;
    if (!outgoing) {
      const avatar = document.createElement("span");
      avatar.className = "avatar avatar-small green";
      avatar.textContent = (event.sender || "?").replace(/^@/, "").slice(0, 1);
      article.appendChild(avatar);
    }
    const content = document.createElement("div");
    const sender = document.createElement("small");
    sender.textContent = outgoing ? "أنت" : (event.sender || "عضو").replace(/^@/, "").split(":")[0];
    const body = document.createElement("p");
    body.textContent = event.content.body;
    const time = document.createElement("time");
    time.textContent = formatTime(event.origin_server_ts) || "الآن";
    content.append(sender, body, time);
    article.appendChild(content);
    messages.appendChild(article);
  }

  async function loadRoomMessages(roomId) {
    const data = await matrixRequest(`/rooms/${encodeURIComponent(roomId)}/messages?dir=b&limit=50`);
    messages.replaceChildren();
    const divider = document.createElement("div");
    divider.className = "date-divider";
    divider.innerHTML = "<span>المحادثة</span>";
    messages.appendChild(divider);
    for (const event of [...(data.chunk || [])].reverse()) appendMatrixMessage(event);
    messages.scrollTop = messages.scrollHeight;
  }

  async function selectRoom(roomId) {
    const room = rooms.get(roomId);
    if (!room) return;
    selectedRoomId = roomId;
    document.querySelector("#conversationTitle").textContent = room.name;
    document.querySelector("#conversationStatus").textContent = "غرفة على خادم مجتمعك";
    room.unread = 0;
    renderRooms();
    if (window.innerWidth <= 720) {
      conversation.classList.add("open");
      chatColumn.classList.add("hidden-mobile");
    }
    try {
      await loadRoomMessages(roomId);
    } catch (error) {
      showToast(error.message);
    }
  }

  async function applySync(data) {
    for (const [roomId, roomData] of Object.entries(data.rooms?.join || {})) updateRoom(roomId, roomData);
    for (const roomId of Object.keys(data.rooms?.leave || {})) rooms.delete(roomId);
    if (data.next_batch) {
      syncToken = data.next_batch;
      sessionStorage.setItem("hudhud-matrix-sync-token", syncToken);
    }
    renderRooms();
    if (!selectedRoomId || !rooms.has(selectedRoomId)) {
      const firstRoom = sortedRooms()[0];
      if (firstRoom) await selectRoom(firstRoom.roomId);
      else {
        messages.replaceChildren();
        document.querySelector("#conversationTitle").textContent = "اختر مجموعة للبدء";
        document.querySelector("#conversationStatus").textContent = session.userId;
      }
    }
  }

  async function syncOnce(timeout = 0) {
    const params = new URLSearchParams({ timeout: String(timeout) });
    if (syncToken) params.set("since", syncToken);
    return matrixRequest(`/sync?${params.toString()}`);
  }

  async function startSyncLoop() {
    if (syncing) return;
    syncing = true;
    while (session) {
      try {
        const update = await syncOnce(30000);
        if (!session) break;
        await applySync(update);
      } catch (error) {
        if (!session) break;
        showToast(error.message);
        await new Promise(resolve => window.setTimeout(resolve, 12000));
      }
    }
    syncing = false;
  }

  function setConnectedUI() {
    connectButton.textContent = session ? "تسجيل الخروج" : "اتصل بخادم";
    connectButton.classList.toggle("connected", Boolean(session));
    document.querySelector("#inviteButton").style.display = session ? "inline-grid" : "none";
    const profile = document.querySelector(".profile-text");
    if (session) {
      profile.querySelector("strong").textContent = session.userId;
      profile.querySelector("small").textContent = "متصل بخادم Matrix";
    } else {
      profile.querySelector("strong").textContent = "محمد أحمد";
      profile.querySelector("small").textContent = "وضع تجريبي";
    }
  }

  async function login(homeserver, username, password) {
    const response = await fetch(`${homeserver}/_matrix/client/v3/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        type: "m.login.password",
        identifier: { type: "m.id.user", user: username },
        password
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `تعذر تسجيل الدخول (${response.status}).`);
    if (!result.access_token || !result.user_id) throw new Error("استجابة تسجيل الدخول من الخادم غير مكتملة.");
    session = {
      homeserver,
      userId: result.user_id,
      accessToken: result.access_token,
      deviceId: result.device_id
    };
    sessionStorage.setItem("hudhud-matrix-session", JSON.stringify(session));
    sessionStorage.setItem("hudhud-matrix-homeserver", homeserver);
    sessionStorage.removeItem("hudhud-matrix-sync-token");
    syncToken = null;
    rooms.clear();
    selectedRoomId = null;
    setConnectedUI();
    try {
      await applySync(await syncOnce());
    } catch (error) {
      session = null;
      rooms.clear();
      sessionStorage.removeItem("hudhud-matrix-session");
      sessionStorage.removeItem("hudhud-matrix-sync-token");
      setConnectedUI();
      throw error;
    }
    loginDialog.close();
    loginForm.reset();
    setLoginError();
    startSyncLoop();
    showToast("تم الاتصال بخادم المجتمع بنجاح.");
  }

  async function restoreSession() {
    if (!session?.homeserver || !session?.accessToken || !session?.userId) {
      session = null;
      sessionStorage.removeItem("hudhud-matrix-session");
      setConnectedUI();
      return;
    }
    setConnectedUI();
    try {
      await applySync(await syncOnce());
      startSyncLoop();
    } catch (error) {
      session = null;
      sessionStorage.removeItem("hudhud-matrix-session");
      sessionStorage.removeItem("hudhud-matrix-sync-token");
      setConnectedUI();
      showToast(`تعذرت استعادة الجلسة: ${error.message}`);
    }
  }

  async function logout() {
    let remoteLogoutSucceeded = true;
    try {
      await matrixRequest("/logout", { method: "POST", body: {} });
    } catch (error) {
      remoteLogoutSucceeded = false;
      console.error("Matrix logout failed:", error);
    } finally {
      session = null;
      syncToken = null;
      selectedRoomId = null;
      rooms.clear();
      sessionStorage.removeItem("hudhud-matrix-session");
      sessionStorage.removeItem("hudhud-matrix-sync-token");
      setConnectedUI();
      if (typeof window.renderChats === "function") window.renderChats();
      document.querySelector('[data-view="chats"]').click();
      document.querySelector("#conversationTitle").textContent = "مجموعة القدس";
      document.querySelector("#conversationStatus").textContent = "١٤ عضوًا · نشط الآن";
      messages.innerHTML = `
        <div class="date-divider"><span>اليوم</span></div>
        <div class="message incoming"><span class="avatar avatar-small green">س</span><div><small>سارة خالد</small><p>السلام عليكم، كيف حالكم يا أصدقاء؟</p><time>٩:٤٥ ص</time></div></div>
        <div class="message outgoing"><div><p>وعليكم السلام ورحمة الله، بخير والحمد لله 🤍</p><time>٩:٤٧ ص <span>✓✓</span></time></div></div>
        <div class="message incoming"><span class="avatar avatar-small gold">ع</span><div><small>عبد الرحمن</small><p>جزاكم الله خيرًا، لا تنسوا دعاءكم لأهلنا في غزة والقدس.</p><time>٩:٥١ ص</time></div></div>
      `;
      showToast(remoteLogoutSucceeded
        ? "تم تسجيل الخروج من خادم المجتمع."
        : "انتهت الجلسة محليًا، لكن تعذر إبطال الرمز على الخادم.");
    }
  }

  function renderGroups() {
    const list = sortedRooms();
    featureView.innerHTML = `
      <header class="feature-header">
        <div><h2>مجموعات خادمك</h2><p>غرف التواصل الجماعي على خادم Matrix المتصل</p></div>
        <button class="icon-button primary" id="createGroupButton" aria-label="إنشاء مجموعة">＋</button>
      </header>
      ${list.length ? `<div class="feature-grid">${list.map(room => `
        <button class="feature-card matrix-room-card" data-room-id="${escapeHtml(room.roomId)}">
          <span class="card-icon">${escapeHtml(room.name.slice(0, 1))}</span>
          <h3>${escapeHtml(room.name)}</h3>
          <p>${escapeHtml(room.last)}</p>
        </button>
      `).join("")}</div>` : `<p class="empty-state">لا توجد مجموعات على هذا الخادم بعد. أنشئ أول مجموعة وادعُ أعضاء مجتمعك.</p>`}
    `;
    document.querySelector("#createGroupButton").addEventListener("click", () => roomDialog.showModal());
  }

  async function createRoom(name) {
    const result = await matrixRequest("/createRoom", {
      method: "POST",
      body: { name, preset: "private_chat", visibility: "private" }
    });
    if (!result.room_id) throw new Error("لم يُرجع الخادم معرّف المجموعة المنشأة.");
    rooms.set(result.room_id, { roomId: result.room_id, name, last: "ابدأ المحادثة", timestamp: Date.now(), unread: 0 });
    roomDialog.close();
    roomForm.reset();
    renderRooms();
    await selectRoom(result.room_id);
    showToast("تم إنشاء المجموعة الخاصة.");
  }

  async function inviteMember(userId) {
    if (!selectedRoomId) throw new Error("اختر مجموعة أولًا.");
    if (!/^@[^:\s]+:[^\s]+$/.test(userId)) {
      throw new Error("أدخل معرّف Matrix صالحًا، مثل @user:server.org.");
    }
    await matrixRequest(`/rooms/${encodeURIComponent(selectedRoomId)}/invite`, {
      method: "POST",
      body: { user_id: userId }
    });
    inviteDialog.close();
    inviteForm.reset();
    document.querySelector("#inviteError").textContent = "";
    showToast("تم إرسال دعوة المجموعة.");
  }

  async function sendMessage() {
    const body = messageInput.value.trim();
    if (!body) return;
    if (!selectedRoomId) {
      showToast("اختر غرفة أو أنشئ مجموعة قبل إرسال رسالة.");
      return;
    }
    const txnId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      const result = await matrixRequest(
        `/rooms/${encodeURIComponent(selectedRoomId)}/send/m.room.message/${encodeURIComponent(txnId)}`,
        { method: "PUT", body: { msgtype: "m.text", body } }
      );
      appendMatrixMessage({
        type: "m.room.message",
        event_id: result.event_id,
        sender: session.userId,
        origin_server_ts: Date.now(),
        content: { body }
      });
      const room = rooms.get(selectedRoomId);
      if (room) {
        room.last = body;
        room.timestamp = Date.now();
        renderRooms();
      }
      messageInput.value = "";
      messages.scrollTop = messages.scrollHeight;
    } catch (error) {
      showToast(`تعذر إرسال الرسالة: ${error.message}`);
    }
  }

  connectButton.addEventListener("click", () => {
    if (session) {
      logout();
      return;
    }
    const savedHomeserver = sessionStorage.getItem("hudhud-matrix-homeserver");
    if (savedHomeserver) document.querySelector("#homeserverInput").value = savedHomeserver;
    loginDialog.showModal();
  });

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = document.querySelector("#loginSubmit");
    submit.disabled = true;
    setLoginError();
    try {
      const homeserver = normalizeHomeserver(document.querySelector("#homeserverInput").value);
      await login(homeserver, document.querySelector("#usernameInput").value.trim(), document.querySelector("#passwordInput").value);
    } catch (error) {
      setLoginError(error.message);
    } finally {
      submit.disabled = false;
    }
  });

  roomForm.addEventListener("submit", async event => {
    event.preventDefault();
    const name = document.querySelector("#roomNameInput").value.trim();
    if (!name) return;
    try {
      await createRoom(name);
    } catch (error) {
      showToast(`تعذر إنشاء المجموعة: ${error.message}`);
    }
  });

  inviteForm.addEventListener("submit", async event => {
    event.preventDefault();
    const userId = document.querySelector("#inviteUserInput").value.trim();
    const error = document.querySelector("#inviteError");
    error.textContent = "";
    try {
      await inviteMember(userId);
    } catch (reason) {
      error.textContent = reason.message;
    }
  });

  document.querySelector("#inviteButton").addEventListener("click", () => {
    if (!selectedRoomId) {
      showToast("اختر مجموعة أولًا لدعوة عضو.");
      return;
    }
    document.querySelector("#inviteError").textContent = "";
    inviteDialog.showModal();
  });

  document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", () => document.querySelector(`#${button.dataset.close}`).close());
  });

  document.querySelector("#chatList").addEventListener("click", event => {
    if (!session) return;
    const item = event.target.closest("[data-room-id]");
    if (!item) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    selectRoom(item.dataset.roomId);
  }, true);

  chatSearch.addEventListener("input", event => {
    if (!session) return;
    event.stopImmediatePropagation();
    renderRooms(chatSearch.value);
  }, true);

  document.querySelector("#messageForm").addEventListener("submit", event => {
    if (!session) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    sendMessage();
  }, true);

  document.querySelector("#newChatButton").addEventListener("click", event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (session) roomDialog.showModal();
    else loginDialog.showModal();
  }, true);

  document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", event => {
      if (!session || button.dataset.view !== "groups") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      document.querySelectorAll(".nav-item").forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      document.querySelector(".topbar h1").textContent = "المجموعات";
      chatColumn.style.display = "none";
      conversation.style.display = "none";
      featureView.classList.add("active");
      renderGroups();
    }, true);
  });

  featureView.addEventListener("click", event => {
    if (!session) return;
    const roomCard = event.target.closest("[data-room-id]");
    if (!roomCard) return;
    const chatsNav = document.querySelector('[data-view="chats"]');
    chatsNav.click();
    selectRoom(roomCard.dataset.roomId);
  });

  document.querySelector("#backButton").addEventListener("click", () => {
    conversation.classList.remove("open");
    chatColumn.classList.remove("hidden-mobile");
  });

  setConnectedUI();
  restoreSession();

  window.hudhudMatrix = {
    get connected() { return Boolean(session); },
    selectRoom,
    search: renderRooms,
    sendMessage,
    renderGroups
  };
})();
