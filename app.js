const chats = [
  { name: "مجموعة القدس", last: "عبد الرحمن: لا تنسوا دعاءكم لأهلنا", time: "٩:٥١ ص", unread: 3, avatar: "ف", active: true },
  { name: "سارة خالد", last: "جزاك الله خيرًا 🤍", time: "٩:٤٠ ص", unread: 0, avatar: "س" },
  { name: "مجموعة تحفيظ القرآن", last: "وصلنا إلى ختم الآية ٤٢", time: "أمس", unread: 5, avatar: "ق" },
  { name: "عبد الرحمن", last: "صوتية ٠:٣٢", time: "أمس", unread: 0, avatar: "ع" },
  { name: "أسرة هدهد", last: "مبارك عليكم الشهر", time: "السبت", unread: 0, avatar: "ه" },
  { name: "مبادرة الخير", last: "تم جمع التبرعات لهذا الأسبوع", time: "الجمعة", unread: 1, avatar: "خ" }
];

const chatList = document.querySelector("#chatList");
const searchInput = document.querySelector("#chatSearch");
const conversationTitle = document.querySelector("#conversationTitle");
const conversationStatus = document.querySelector("#conversationStatus");
const conversation = document.querySelector("#conversation");
const chatColumn = document.querySelector("#chatColumn");
const featureView = document.querySelector("#featureView");

function renderChats(items = chats) {
  chatList.innerHTML = items.map((chat) => `
    <button class="chat-item ${chat.active ? "active" : ""}" data-name="${chat.name}">
      <span class="avatar">${chat.avatar}</span>
      <span class="chat-item-content">
        <strong>${chat.name}</strong>
        <p>${chat.last}</p>
      </span>
      <span class="chat-meta">
        <time>${chat.time}</time>
        ${chat.unread ? `<span class="unread">${chat.unread}</span>` : ""}
      </span>
    </button>
  `).join("");
}

renderChats();

chatList.addEventListener("click", (event) => {
  const item = event.target.closest(".chat-item");
  if (!item) return;
  const chat = chats.find(candidate => candidate.name === item.dataset.name);
  document.querySelectorAll(".chat-item").forEach(el => el.classList.remove("active"));
  item.classList.add("active");
  conversationTitle.textContent = chat.name;
  conversationStatus.textContent = chat.name.includes("مجموعة") ? "١٤ عضوًا · نشط الآن" : "متصل الآن";
  chat.unread = 0;
  renderChats(chats.filter(c => c.name.toLowerCase().includes(searchInput.value.toLowerCase())));
  if (window.innerWidth <= 720) {
    conversation.classList.add("open");
    chatColumn.classList.add("hidden-mobile");
  }
});

searchInput.addEventListener("input", () => {
  const query = searchInput.value.trim();
  renderChats(chats.filter(chat => chat.name.includes(query) || chat.last.includes(query)));
});

document.querySelector("#searchButton").addEventListener("click", () => {
  searchInput.focus();
});

document.querySelector("#backButton").addEventListener("click", () => {
  conversation.classList.remove("open");
  chatColumn.classList.remove("hidden-mobile");
});

document.querySelector("#messageForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#messageInput");
  const text = input.value.trim();
  if (!text) return;
  const message = document.createElement("div");
  message.className = "message outgoing";
  message.innerHTML = `
    <div>
      <p></p>
      <time>الآن <span>✓✓</span></time>
    </div>
  `;
  message.querySelector("p").textContent = text;
  document.querySelector("#messages").appendChild(message);
  input.value = "";
  document.querySelector("#messages").scrollTop = document.querySelector("#messages").scrollHeight;
});

const toast = document.querySelector("#toast");
function showToast(text) {
  toast.textContent = text;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 1800);
}

document.querySelector("#newChatButton").addEventListener("click", () => {
  showToast("اختر اسم المستخدم لبدء محادثة جديدة");
});

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    const labels = {
      chats: "المحادثات",
      groups: "المجموعات",
      quran: "القرآن الكريم",
      adhkar: "الأذكار"
    };
    const view = button.dataset.view;
    document.querySelector(".topbar h1").textContent = labels[view];
    if (view === "chats") {
      featureView.classList.remove("active");
      chatColumn.style.display = "";
      conversation.style.display = "";
    } else {
      chatColumn.style.display = "none";
      conversation.style.display = "none";
      featureView.classList.add("active");
      renderFeature(view);
    }
  });
});

function renderFeature(view) {
  if (view === "groups") {
    featureView.innerHTML = `
      <header class="feature-header">
        <div><h2>المجموعات</h2><p>مجتمعات فلسطين تنظم الدعم والمعرفة والعبادة</p></div>
        <button class="icon-button primary" aria-label="إضافة مجموعة">＋</button>
      </header>
      <div class="feature-grid">
        ${[
          ["ف", "مجموعة القدس", "متابعة أخبار المسجد الأقصى والأنشطة المحلية"],
          ["ق", "تحفيظ القرآن", "حلقة يومية لتلاوة وحفظ سور القرآن الكريم"],
          ["خ", "مبادرة الخير", "تنسيق التبرعات والمساعدات الإنسانية"],
          ["ر", "مركز الرواية", "توثيق القصص والهوية الفلسطينية"],
          ["ع", "الحوار الهادف", "محادثات ثقافية وإيمانية بمعايير الاحترام"],
          ["م", "مبادرة المحبة", "أنشطة تطوعية ومساندة للأسر"]
        ].map(([icon, title, text]) => `
          <article class="feature-card">
            <span class="card-icon">${icon}</span>
            <h3>${title}</h3>
            <p>${text}</p>
          </article>
        `).join("")}
      </div>
    `;
  } else if (view === "quran") {
    featureView.innerHTML = `
      <header class="feature-header">
        <div><h2>القرآن الكريم</h2><p>اقرأ واستمع إلى سور القرآن الكريم</p></div>
        <button class="icon-button" aria-label="حفظ القراءة">♡</button>
      </header>
      <div class="surah-list">
        ${[
          ["١", "الفاتحة", "٧ آيات"],
          ["٢", "البقرة", "٢٨٦ آية"],
          ["٣", "آل عمران", "٢٠٠ آية"],
          ["١٢", "يوسف", "١١١ آية"],
          ["١٨", "الكهف", "١١٠ آيات"],
          ["٣٦", "يس", "٨٣ آية"],
          ["١١٢", "الإخلاص", "٤ آيات"],
          ["١١٣", "الفلق", "٥ آيات"],
          ["١١٤", "الناس", "٦ آيات"]
        ].map(([number, title, count]) => `
          <article class="surah-row">
            <span class="surah-number">${number}</span>
            <strong>${title}</strong>
            <small>${count}</small>
          </article>
        `).join("")}
      </div>
    `;
  } else if (view === "adhkar") {
    featureView.innerHTML = `
      <header class="feature-header">
        <div><h2>الأذكار</h2><p>أذكار الصباح والمساء وأذكار مستحبة</p></div>
        <button class="icon-button" aria-label="تذكير الأذكار">◷</button>
      </header>
      <div class="feature-grid">
        ${[
          ["أذكار الصباح", "أصبحنا وأصبح الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له."],
          ["أذكار المساء", "أمسينا وأمسى الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له."],
          ["دعاء السفر", "سبحان الذي سخر لنا هذا وما كنا له مقرنين وإنا إلى ربنا لمنقلبون."],
          ["دعاء النوم", "باسمك اللهم أموت وأحيا."],
          ["الصلاة على النبي", "اللهم صل وسلم وبارك على نبينا محمد."],
          ["دعاء الثبات", "يا مثبت القلوب ثبت قلبي على دينك."]
        ].map(([title, text]) => `
          <article class="feature-card dhikr-card">
            <h3>${title}</h3>
            <p>${text}</p>
          </article>
        `).join("")}
      </div>
    `;
  }
}
