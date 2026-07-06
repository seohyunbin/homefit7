const STORAGE_KEYS = {
  selectedDate: "homefit_selected_date_v3",
  customVideos: "homefit_custom_videos_v1",
};

const SLOT_CONFIG = [
  { key: "morning", label: "morning", listId: "morningList" },
  { key: "faceMorning", label: "face", listId: "faceMorningList" },
  { key: "night", label: "night", listId: "nightList" },
  { key: "faceNight", label: "face", listId: "faceNightList" },
];

const DEFAULT_VIDEOS = {
  morning: [],
  faceMorning: [],
  night: [],
  faceNight: [],
};

const els = {
  weekBar: document.getElementById("weekBar"),
  selectedDateText: document.getElementById("selectedDateText"),
  selectedDateSubtext: document.getElementById("selectedDateSubtext"),
  dayTitle: document.getElementById("dayTitle"),
  routineGrid: document.getElementById("routineGrid"),
  videoModal: document.getElementById("videoModal"),
  modalBackdrop: document.getElementById("modalBackdrop"),
  closeModal: document.getElementById("closeModal"),
  cancelModal: document.getElementById("cancelModal"),
  videoForm: document.getElementById("videoForm"),
  videoModalSlot: document.getElementById("videoModalSlot"),
  videoTemplate: document.getElementById("videoTemplate"),
  slotButtons: Array.from(document.querySelectorAll(".slot-add")),
  videoLists: {
    morning: document.getElementById("morningList"),
    faceMorning: document.getElementById("faceMorningList"),
    night: document.getElementById("nightList"),
    faceNight: document.getElementById("faceNightList"),
  },
};

const state = {
  today: startOfDay(new Date()),
  selectedDate: loadSelectedDate() ?? startOfDay(new Date()),
  customVideos: loadCustomVideos(),
  activeSlot: "morning",
  drag: null,
};

let clockTimer = null;

init();

function init() {
  bindEvents();
  renderAll();
  updateClock();
  clockTimer = window.setInterval(updateClock, 30000);
  registerServiceWorker();
}

function bindEvents() {
  els.slotButtons.forEach((button) => {
    button.addEventListener("click", () => {
      openModal(button.dataset.slot);
    });
  });

  els.closeModal.addEventListener("click", closeModal);
  els.cancelModal.addEventListener("click", closeModal);
  els.modalBackdrop.addEventListener("click", closeModal);

  els.videoForm.addEventListener("submit", handleVideoFormSubmit);
  els.videoLists.morning.addEventListener("dragover", handleListDragOver);
  els.videoLists.faceMorning.addEventListener("dragover", handleListDragOver);
  els.videoLists.night.addEventListener("dragover", handleListDragOver);
  els.videoLists.faceNight.addEventListener("dragover", handleListDragOver);
  els.videoLists.morning.addEventListener("drop", handleListDrop);
  els.videoLists.faceMorning.addEventListener("drop", handleListDrop);
  els.videoLists.night.addEventListener("drop", handleListDrop);
  els.videoLists.faceNight.addEventListener("drop", handleListDrop);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !els.videoModal.hidden) {
      closeModal();
    }
  });
}

function renderAll() {
  renderWeekBar();
  renderTopSummary();
  renderSlotLists();
}

function renderWeekBar() {
  els.weekBar.innerHTML = "";
  const start = startOfWeek(state.selectedDate);

  for (let index = 0; index < 7; index += 1) {
    const date = addDays(start, index);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "week-day";
    button.setAttribute("aria-label", formatLongDate(date));

    if (isSameDay(date, state.selectedDate)) button.classList.add("selected");
    if (isSameDay(date, state.today)) button.classList.add("today");

    button.addEventListener("click", () => {
      state.selectedDate = startOfDay(date);
      saveSelectedDate(state.selectedDate);
      renderAll();
    });

    const label = document.createElement("span");
    label.className = "week-day-name";
    label.textContent = formatWeekdayShort(date);

    const number = document.createElement("strong");
    number.className = "week-day-number";
    number.textContent = String(date.getDate());

    button.append(label, number);
    els.weekBar.appendChild(button);
  }
}

function renderTopSummary() {
  els.selectedDateText.textContent = formatSelectedDate(state.selectedDate);
  els.selectedDateSubtext.textContent = "";
  els.dayTitle.textContent = formatWeekdayFull(state.selectedDate);
}

function renderSlotLists() {
  SLOT_CONFIG.forEach((slot) => {
    const container = els.videoLists[slot.key];
    const videos = getVideosForDate(state.selectedDate, slot.key);

    container.innerHTML = "";

    if (!videos.length) {
      const empty = document.createElement("li");
      empty.className = "empty-state";
      empty.textContent = "Tap + to add a video.";
      container.appendChild(empty);
      return;
    }

    videos.forEach((video) => {
      const node = els.videoTemplate.content.cloneNode(true);
      const item = node.querySelector(".video-card");
      const main = node.querySelector(".video-main");
      const handle = node.querySelector(".video-handle");
      const title = node.querySelector(".video-title");
      const note = node.querySelector(".video-note");
      const thumb = node.querySelector(".video-thumb");
      const remove = node.querySelector(".video-delete");

      title.textContent = video.title;
      note.textContent = video.memo?.trim() || " ";
      thumb.src = resolveThumbnailUrl(video.url);
      thumb.alt = video.title || "Workout thumbnail";

      main.addEventListener("click", () => {
        window.open(resolveVideoUrl(video), "_blank", "noopener,noreferrer");
      });

      handle.addEventListener("click", (event) => event.stopPropagation());

      if (video.source === "custom") {
        remove.addEventListener("click", (event) => {
          event.stopPropagation();
          removeVideo(video.id, state.selectedDate, slot.key);
        });
      } else {
        remove.hidden = true;
      }

      item.draggable = video.source === "custom";
      if (video.source === "custom") {
        item.addEventListener("dragstart", (event) => handleDragStart(event, state.selectedDate, slot.key, video.id));
        item.addEventListener("dragend", handleDragEnd);
        item.addEventListener("dragover", handleCardDragOver);
        item.addEventListener("drop", (event) => handleCardDrop(event, state.selectedDate, slot.key, video.id));
      } else {
        handle.hidden = true;
      }

      item.dataset.source = video.source;
      item.dataset.slot = slot.key;
      item.dataset.videoId = video.id;
      container.appendChild(node);
    });
  });
}

function getVideosForDate(date, slotKey) {
  const dateKey = formatDateKey(date);
  const custom = state.customVideos[dateKey]?.[slotKey] ?? [];
  return [...DEFAULT_VIDEOS[slotKey], ...custom];
}

function openModal(slotKey) {
  state.activeSlot = slotKey;
  els.videoModalSlot.textContent = `${slotKey} / ${formatLongDate(state.selectedDate)}`;
  els.videoForm.reset();
  els.videoModal.hidden = false;
  els.modalBackdrop.hidden = false;
  requestAnimationFrame(() => {
    const firstInput = els.videoForm.querySelector("input[name='title']");
    firstInput?.focus();
  });
}

function closeModal() {
  els.videoModal.hidden = true;
  els.modalBackdrop.hidden = true;
  els.videoForm.reset();
}

function handleVideoFormSubmit(event) {
  event.preventDefault();
  const formData = new FormData(els.videoForm);
  const title = String(formData.get("title") ?? "").trim();
  const url = String(formData.get("url") ?? "").trim();
  const memo = String(formData.get("memo") ?? "").trim();

  if (!title) return;

  const dateKey = formatDateKey(state.selectedDate);
  const next = structuredCloneSafe(state.customVideos);
  next[dateKey] ??= {};
  next[dateKey][state.activeSlot] ??= [];
  next[dateKey][state.activeSlot].push({
    id: createId(),
    title,
    url,
    memo,
    source: "custom",
  });

  state.customVideos = next;
  saveCustomVideos(next);
  closeModal();
  renderSlotLists();
}

function removeVideo(videoId, date, slotKey) {
  const dateKey = formatDateKey(date);
  const next = structuredCloneSafe(state.customVideos);
  const current = next[dateKey]?.[slotKey] ?? [];

  if (!next[dateKey]) return;

  next[dateKey][slotKey] = current.filter((video) => video.id !== videoId);

  if (!next[dateKey][slotKey].length) {
    delete next[dateKey][slotKey];
  }

  if (next[dateKey] && Object.keys(next[dateKey]).length === 0) {
    delete next[dateKey];
  }

  state.customVideos = next;
  saveCustomVideos(next);
  renderSlotLists();
}

function handleDragStart(event, date, slotKey, videoId) {
  state.drag = {
    dateKey: formatDateKey(date),
    slotKey,
    videoId,
  };
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", videoId);
  event.currentTarget.classList.add("dragging");
}

function handleDragEnd(event) {
  event.currentTarget.classList.remove("dragging");
  state.drag = null;
}

function handleListDragOver(event) {
  if (!state.drag) return;
  event.preventDefault();
}

function handleCardDragOver(event) {
  if (!state.drag) return;
  event.preventDefault();
}

function handleListDrop(event) {
  if (!state.drag) return;
  event.preventDefault();
  const slotKey = event.currentTarget.id.replace("List", "");
  moveVideoWithinList(state.drag.dateKey, state.drag.slotKey, state.drag.videoId, slotKey, null);
}

function handleCardDrop(event, date, slotKey, targetVideoId) {
  if (!state.drag) return;
  event.preventDefault();
  moveVideoWithinList(state.drag.dateKey, state.drag.slotKey, state.drag.videoId, slotKey, targetVideoId);
}

function moveVideoWithinList(dateKey, fromSlotKey, videoId, toSlotKey, targetVideoId) {
  const next = structuredCloneSafe(state.customVideos);
  next[dateKey] ??= {};
  next[dateKey][fromSlotKey] ??= [];
  next[dateKey][toSlotKey] ??= [];

  const sourceList = next[dateKey][fromSlotKey];
  const sourceIndex = sourceList.findIndex((video) => video.id === videoId);
  if (sourceIndex < 0) return;

  const [moved] = sourceList.splice(sourceIndex, 1);

  if (fromSlotKey === toSlotKey) {
    const sameList = next[dateKey][toSlotKey];
    if (!targetVideoId) {
      sameList.push(moved);
    } else if (targetVideoId !== videoId) {
      const targetIndex = sameList.findIndex((video) => video.id === targetVideoId);
      if (targetIndex >= 0) {
        sameList.splice(targetIndex, 0, moved);
      } else {
        sameList.push(moved);
      }
    } else {
      sameList.splice(sourceIndex, 0, moved);
    }
  } else {
    if (!sourceList.length) {
      delete next[dateKey][fromSlotKey];
    }

    const targetList = next[dateKey][toSlotKey];
    if (targetVideoId) {
      const targetIndex = targetList.findIndex((video) => video.id === targetVideoId);
      if (targetIndex >= 0) {
        targetList.splice(targetIndex, 0, moved);
      } else {
        targetList.push(moved);
      }
    } else {
      targetList.push(moved);
    }
  }

  state.customVideos = next;
  saveCustomVideos(next);
  renderSlotLists();
}

function resolveVideoUrl(video) {
  const url = video.url?.trim();
  if (url) return url;
  const query = video.title?.trim() || "homefit workout";
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

function resolveThumbnailUrl(url) {
  const videoId = extractYouTubeVideoId(url);
  if (videoId) {
    return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  }
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(createFallbackThumbnailSvg())}`;
}

function extractYouTubeVideoId(url) {
  const value = String(url || "").trim();
  if (!value) return "";

  const patterns = [
    /(?:youtube\.com\/watch\?v=)([A-Za-z0-9_-]{6,})/i,
    /(?:youtu\.be\/)([A-Za-z0-9_-]{6,})/i,
    /(?:youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/i,
  ];

  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match?.[1]) return match[1];
  }

  try {
    const parsed = new URL(value);
    const id = parsed.searchParams.get("v");
    if (id) return id;
  } catch {
    return "";
  }

  return "";
}

function createFallbackThumbnailSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f4b9cc"/>
          <stop offset="100%" stop-color="#f4f1a4"/>
        </linearGradient>
      </defs>
      <rect width="320" height="180" rx="24" fill="url(#g)"/>
      <circle cx="160" cy="90" r="34" fill="#ffffff" fill-opacity="0.55"/>
      <polygon points="150,72 150,108 182,90" fill="#4b3144"/>
    </svg>
  `.trim();
}

function formatSelectedDate(date) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatLongDate(date) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatWeekdayShort(date) {
  return new Intl.DateTimeFormat("en-US", { weekday: "short" })
    .format(date)
    .toUpperCase();
}

function formatWeekdayFull(date) {
  return new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(date);
}

function formatClock(date) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatTimeLabel(timeString) {
  const [hours, minutes] = String(timeString).split(":").map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function timeToMinutes(timeString) {
  const [hours, minutes] = String(timeString)
    .split(":")
    .map((value) => Number(value) || 0);
  return hours * 60 + minutes;
}

function startOfDay(date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function startOfWeek(date) {
  const day = startOfDay(date).getDay();
  return addDays(date, -day);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return startOfDay(next);
}

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate()
  );
}

function formatDateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function loadSelectedDate() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.selectedDate);
    if (!raw) return null;
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : startOfDay(parsed);
  } catch {
    return null;
  }
}

function saveSelectedDate(date) {
  localStorage.setItem(STORAGE_KEYS.selectedDate, date.toISOString());
}

function loadCustomVideos() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.customVideos);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveCustomVideos(data) {
  localStorage.setItem(STORAGE_KEYS.customVideos, JSON.stringify(data));
}

function structuredCloneSafe(value) {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

function createId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `video-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function updateClock() {
  if (!state.selectedDate) return;
  els.selectedDateSubtext.textContent = "";
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
