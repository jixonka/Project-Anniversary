const STORAGE_KEY = "anniversary-life-events-v1";

/** Те же id, что в server.js — чтобы точки по умолчанию не плодились при каждом запуске */
const defaultEvents = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    title: "Наша первая встреча",
    date: "12.03.2021",
    description: "День, когда началась наша история.",
    photos: [
      "https://images.unsplash.com/photo-1529634899784-7e0f85f4f2b9?auto=format&fit=crop&w=600&q=80",
    ],
    x: 18,
    y: 65,
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    title: "Первое путешествие",
    date: "25.08.2022",
    description: "Невероятные выходные вместе и много счастливых моментов.",
    photos: [
      "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=600&q=80",
      "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=600&q=80",
    ],
    x: 43,
    y: 37,
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    title: "Наша 1-ая годовщина",
    date: "01.04.2026",
    description: "Празднуем еще один прекрасный год нашей жизни вместе.",
    photos: [
      "https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?auto=format&fit=crop&w=600&q=80",
    ],
    x: 74,
    y: 54,
  },
];

const mapEl = document.getElementById("life-map");
const timelineSvg = document.getElementById("timeline-svg");
const eventModal = document.getElementById("event-modal");
const addModal = document.getElementById("add-modal");
const addForm = document.getElementById("add-form");

const modalTitle = document.getElementById("modal-title");
const modalDate = document.getElementById("modal-date");
const modalText = document.getElementById("modal-text");
const modalPhotos = document.getElementById("modal-photos");
const modalPhotoActive = document.getElementById("modal-photo-active");
const photoPrevBtn = document.getElementById("photo-prev-btn");
const photoNextBtn = document.getElementById("photo-next-btn");
const photoCounter = document.getElementById("photo-counter");

const closeModalBtn = document.getElementById("close-modal-btn");
const addEventBtn = document.getElementById("add-event-btn");
const cancelAddBtn = document.getElementById("cancel-add-btn");
const editEventBtn = document.getElementById("edit-event-btn");
const deleteEventBtn = document.getElementById("delete-event-btn");
const formTitle = document.getElementById("form-title");
const submitFormBtn = document.getElementById("submit-form-btn");
const toggleDragBtn = document.getElementById("toggle-drag-btn");
const photoFilesInput = addForm.elements.photoFiles;
const draftPhotosPreview = document.getElementById("draft-photos-preview");
const draftPhotoActive = document.getElementById("draft-photo-active");
const draftPhotoPrevBtn = document.getElementById("draft-photo-prev-btn");
const draftPhotoNextBtn = document.getElementById("draft-photo-next-btn");
const draftPhotoCounter = document.getElementById("draft-photo-counter");
const draftPhotosList = document.getElementById("draft-photos-list");

let activeEventId = null;
let draggedEventId = null;
let isDragMode = false;
let activePhotos = [];
let activePhotoIndex = 0;
let draftPhotos = [];
let draftPhotoIndex = 0;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function parseCoordinate(value, fallback = 50) {
  const parsed = parseFloat(String(value));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function loadEventsFromLocalStorage() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [...defaultEvents];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [...defaultEvents];
    return parsed;
  } catch {
    return [...defaultEvents];
  }
}

async function fetchEventsFromServer() {
  try {
    const res = await fetch("/api/events");
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return null;
    return data;
  } catch {
    return null;
  }
}

let events = [];

function dataUrlToBlob(dataUrl) {
  const parts = String(dataUrl).split(",");
  if (parts.length < 2) throw new Error("Некорректные данные фото");
  const header = parts[0];
  const b64 = parts.slice(1).join(",");
  const mimeMatch = header.match(/data:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function extFromMime(mime) {
  const m = String(mime || "").toLowerCase();
  if (m.includes("png")) return ".png";
  if (m.includes("webp")) return ".webp";
  if (m.includes("gif")) return ".gif";
  if (m.includes("svg")) return ".svg";
  if (m.includes("bmp")) return ".bmp";
  return ".jpg";
}

async function uploadImageBlob(blob, filename) {
  const fd = new FormData();
  fd.append("file", blob, filename);
  const res = await fetch("/api/upload", { method: "POST", body: fd });
  if (!res.ok) throw new Error("Не удалось загрузить фото на сервер");
  const data = await res.json();
  const url = String(data.url || "").trim();
  if (!url) throw new Error("Сервер не вернул адрес фото");
  return url;
}

/** Перед сохранением события: data URL → файл на сервере; уже загруженные URL оставляем */
async function resolvePhotosForServer(photos) {
  const list = Array.isArray(photos) ? photos : [];
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    const src = String(list[i] || "").trim();
    if (!src) continue;
    if (src.startsWith("data:")) {
      const blob = dataUrlToBlob(src);
      const name = `photo-${i + 1}${extFromMime(blob.type)}`;
      const url = await uploadImageBlob(blob, name);
      out.push(url);
    } else {
      out.push(src);
    }
  }
  return out;
}

async function saveEvents() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch {
    /* quota / приватный режим */
  }
  try {
    const res = await fetch("/api/events", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(events),
    });
    if (!res.ok) console.warn("Сервер не сохранил события:", res.status);
  } catch (e) {
    console.warn("Нет связи с сервером — данные только в этом браузере.", e);
  }
}

function updateDragModeUi() {
  mapEl.classList.toggle("drag-mode", isDragMode);
  toggleDragBtn.textContent = isDragMode ? "Готово" : "Редактировать точки";
}

function renderPhotoSlider() {
  if (!activePhotos.length) {
    modalPhotoActive.removeAttribute("src");
    modalPhotos.classList.add("no-photo");
    modalPhotos.classList.remove("single-photo");
    photoCounter.textContent = "";
    return;
  }

  activePhotos = activePhotos.map((src) => String(src || "").trim()).filter(Boolean);
  if (!activePhotos.length) {
    modalPhotoActive.removeAttribute("src");
    modalPhotos.classList.add("no-photo");
    modalPhotos.classList.remove("single-photo");
    photoCounter.textContent = "";
    return;
  }

  if (activePhotoIndex < 0) activePhotoIndex = activePhotos.length - 1;
  if (activePhotoIndex >= activePhotos.length) activePhotoIndex = 0;

  modalPhotos.classList.remove("no-photo");
  modalPhotos.classList.toggle("single-photo", activePhotos.length === 1);
  modalPhotoActive.src = activePhotos[activePhotoIndex];
  photoCounter.textContent = `${activePhotoIndex + 1} / ${activePhotos.length}`;
}

function moveDraftPhoto(index, direction) {
  const newIndex = index + direction;
  if (newIndex < 0 || newIndex >= draftPhotos.length) return;
  const temp = draftPhotos[index];
  draftPhotos[index] = draftPhotos[newIndex];
  draftPhotos[newIndex] = temp;
  draftPhotoIndex = newIndex;
  renderDraftPhotos();
}

function renderDraftPhotos() {
  draftPhotos = draftPhotos.map((src) => String(src || "").trim()).filter(Boolean);
  if (!draftPhotos.length) {
    draftPhotosPreview.classList.add("no-photo");
    draftPhotoActive.removeAttribute("src");
    draftPhotoCounter.textContent = "";
    draftPhotosList.innerHTML = "";
    return;
  }

  if (draftPhotoIndex < 0) draftPhotoIndex = draftPhotos.length - 1;
  if (draftPhotoIndex >= draftPhotos.length) draftPhotoIndex = 0;

  draftPhotosPreview.classList.remove("no-photo");
  draftPhotoActive.src = draftPhotos[draftPhotoIndex];
  draftPhotoCounter.textContent = `${draftPhotoIndex + 1} / ${draftPhotos.length}`;

  draftPhotosList.innerHTML = "";
  draftPhotos.forEach((_, index) => {
    const row = document.createElement("div");
    row.className = `draft-photo-row${index === draftPhotoIndex ? " active" : ""}`;

    const name = document.createElement("button");
    name.type = "button";
    name.className = "draft-photo-name mini-btn";
    name.style.width = "auto";
    name.style.padding = "0 8px";
    name.textContent = `Фото ${index + 1}`;
    name.addEventListener("click", () => {
      draftPhotoIndex = index;
      renderDraftPhotos();
    });

    const upBtn = document.createElement("button");
    upBtn.type = "button";
    upBtn.className = "mini-btn";
    upBtn.textContent = "↑";
    upBtn.addEventListener("click", () => moveDraftPhoto(index, -1));

    const downBtn = document.createElement("button");
    downBtn.type = "button";
    downBtn.className = "mini-btn";
    downBtn.textContent = "↓";
    downBtn.addEventListener("click", () => moveDraftPhoto(index, 1));

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "mini-btn";
    removeBtn.textContent = "x";
    removeBtn.addEventListener("click", () => {
      draftPhotos.splice(index, 1);
      if (draftPhotoIndex >= draftPhotos.length) draftPhotoIndex = draftPhotos.length - 1;
      renderDraftPhotos();
    });

    row.append(name, upBtn, downBtn, removeBtn);
    draftPhotosList.append(row);
  });
}

function openEvent(eventItem) {
  activeEventId = eventItem.id;
  modalTitle.textContent = eventItem.title;
  modalDate.textContent = eventItem.date;
  modalText.textContent = eventItem.description;
  activePhotos = Array.isArray(eventItem.photos) ? [...eventItem.photos] : [];
  activePhotoIndex = 0;
  modalPhotoActive.alt = eventItem.title || "Фото события";
  renderPhotoSlider();

  eventModal.showModal();
}

function parseDate(value) {
  const normalized = String(value || "").trim();
  const parts = normalized.split(".");
  if (parts.length === 3) {
    const [day, month, year] = parts.map(Number);
    const maybe = new Date(year, month - 1, day);
    if (!Number.isNaN(maybe.getTime())) return maybe;
  }
  const fallback = new Date(normalized);
  return Number.isNaN(fallback.getTime()) ? new Date(8640000000000000) : fallback;
}

function getSortedEvents() {
  return [...events].sort((a, b) => parseDate(a.date) - parseDate(b.date));
}

function drawTimeline(sortedEvents) {
  timelineSvg.innerHTML = "";
  if (sortedEvents.length < 2) return;

  const mapWidth = mapEl.clientWidth;
  const mapHeight = mapEl.clientHeight;
  const markerRadiusPx = 11;
  timelineSvg.setAttribute("viewBox", `0 0 ${mapWidth} ${mapHeight}`);
  timelineSvg.setAttribute("preserveAspectRatio", "none");

  for (let i = 0; i < sortedEvents.length - 1; i += 1) {
    const current = sortedEvents[i];
    const next = sortedEvents[i + 1];

    const x1 = (current.x / 100) * mapWidth;
    const y1 = (current.y / 100) * mapHeight;
    const x2 = (next.x / 100) * mapWidth;
    const y2 = (next.y / 100) * mapHeight;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const distance = Math.hypot(dx, dy);
    if (distance <= markerRadiusPx * 2) continue;

    const ux = dx / distance;
    const uy = dy / distance;

    const startX = x1 + ux * markerRadiusPx;
    const startY = y1 + uy * markerRadiusPx;
    const endX = x2 - ux * markerRadiusPx;
    const endY = y2 - uy * markerRadiusPx;

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("class", "timeline-path");
    line.setAttribute("x1", String(startX));
    line.setAttribute("y1", String(startY));
    line.setAttribute("x2", String(endX));
    line.setAttribute("y2", String(endY));
    timelineSvg.append(line);
  }
}

function buildPoint(eventItem) {
  const btn = document.createElement("button");
  btn.className = "map-point";
  btn.style.left = `${eventItem.x}%`;
  btn.style.top = `${eventItem.y}%`;
  const safeDate = String(eventItem.date || "").trim();
  btn.title = safeDate ? `${eventItem.title} (${safeDate})` : eventItem.title;
  btn.setAttribute("aria-label", eventItem.title);

  const label = document.createElement("span");
  label.className = "point-label";
  label.style.left = `${eventItem.x}%`;
  label.style.top = `${eventItem.y}%`;
  label.textContent = eventItem.title;

  btn.addEventListener("click", () => {
    if (isDragMode) return;
    if (draggedEventId === eventItem.id) {
      draggedEventId = null;
      return;
    }
    openEvent(eventItem);
  });

  btn.addEventListener("pointerdown", (downEvent) => {
    if (!isDragMode) return;
    if (downEvent.button !== 0) return;
    downEvent.preventDefault();

    let moved = false;

    const moveHandler = (moveEvent) => {
      const mapRect = mapEl.getBoundingClientRect();
      const xPercent = clamp(((moveEvent.clientX - mapRect.left) / mapRect.width) * 100, 3, 97);
      const yPercent = clamp(((moveEvent.clientY - mapRect.top) / mapRect.height) * 100, 5, 95);

      if (
        Math.abs(xPercent - Number(eventItem.x)) > 0.1 ||
        Math.abs(yPercent - Number(eventItem.y)) > 0.1
      ) {
        moved = true;
      }

      eventItem.x = xPercent;
      eventItem.y = yPercent;
      btn.style.left = `${xPercent}%`;
      btn.style.top = `${yPercent}%`;
      label.style.left = `${xPercent}%`;
      label.style.top = `${yPercent}%`;
      drawTimeline(getSortedEvents());
    };

    const upHandler = () => {
      window.removeEventListener("pointermove", moveHandler);
      window.removeEventListener("pointerup", upHandler);
      window.removeEventListener("pointercancel", upHandler);
      if (!moved) return;
      draggedEventId = eventItem.id;
      void saveEvents();
      render();
    };

    window.addEventListener("pointermove", moveHandler);
    window.addEventListener("pointerup", upHandler);
    window.addEventListener("pointercancel", upHandler);
  });

  mapEl.append(btn, label);
}

function render() {
  mapEl.querySelectorAll(".map-point, .point-label").forEach((node) => node.remove());
  const sortedEvents = getSortedEvents();
  drawTimeline(sortedEvents);
  sortedEvents.forEach(buildPoint);
}

function resetFormMode() {
  addForm.reset();
  addForm.elements.eventId.value = "";
  formTitle.textContent = "Новое событие";
  submitFormBtn.textContent = "Сохранить";
  draftPhotos = [];
  draftPhotoIndex = 0;
  renderDraftPhotos();
}

function openEditForm(eventItem) {
  addForm.elements.eventId.value = eventItem.id;
  addForm.elements.title.value = eventItem.title;
  addForm.elements.date.value = eventItem.date;
  addForm.elements.description.value = eventItem.description;
  addForm.elements.x.value = eventItem.x;
  addForm.elements.y.value = eventItem.y;
  addForm.elements.photoFiles.value = "";
  draftPhotos = Array.isArray(eventItem.photos) ? [...eventItem.photos] : [];
  draftPhotoIndex = 0;
  renderDraftPhotos();
  formTitle.textContent = "Редактировать событие";
  submitFormBtn.textContent = "Сохранить изменения";
  addModal.showModal();
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Не удалось прочитать файл"));
    reader.readAsDataURL(file);
  });
}

async function readUploadedFiles(files) {
  const list = Array.from(files || []);
  const imageFiles = list.filter(
    (file) =>
      String(file.type || "").startsWith("image/") ||
      /\.(jpe?g|png|gif|webp|bmp|svg|heic|heif)$/i.test(file.name || ""),
  );
  return Promise.all(imageFiles.map(fileToDataUrl));
}

addForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = new FormData(addForm);
  const selectedFiles = photoFilesInput.files;
  const uploadedPhotos = await readUploadedFiles(selectedFiles);
  if (uploadedPhotos.length > 0) {
    draftPhotos.push(...uploadedPhotos);
    draftPhotoIndex = draftPhotos.length - uploadedPhotos.length;
    photoFilesInput.value = "";
  }
  const formEventId = String(data.get("eventId") || "").trim();
  renderDraftPhotos();

  submitFormBtn.disabled = true;
  try {
    const photosOnServer = await resolvePhotosForServer(draftPhotos);

    const eventPayload = {
      id: formEventId || crypto.randomUUID(),
      title: String(data.get("title") || "").trim(),
      date: String(data.get("date") || "").trim(),
      description: String(data.get("description") || "").trim(),
      photos: photosOnServer,
      x: parseCoordinate(data.get("x"), 50.0),
      y: parseCoordinate(data.get("y"), 50.0),
    };

    if (formEventId) {
      events = events.map((eventItem) =>
        eventItem.id === formEventId ? { ...eventItem, ...eventPayload } : eventItem,
      );
    } else {
      events.push(eventPayload);
    }

    await saveEvents();
    render();
    resetFormMode();
    addModal.close();
  } catch (err) {
    console.error(err);
    window.alert(
      err instanceof Error
        ? err.message
        : "Не удалось сохранить. Запустите сайт через npm start и попробуйте снова.",
    );
  } finally {
    submitFormBtn.disabled = false;
  }
});

addEventBtn.addEventListener("click", () => {
  resetFormMode();
  addModal.showModal();
});

cancelAddBtn.addEventListener("click", () => {
  resetFormMode();
  addModal.close();
});

function closeEventModal() {
  activeEventId = null;
  if (eventModal.open) eventModal.close();
}

closeModalBtn.addEventListener("click", () => {
  closeEventModal();
});

eventModal.addEventListener("click", (e) => {
  if (e.target === eventModal) closeEventModal();
});

eventModal.addEventListener("cancel", () => {
  activeEventId = null;
});

photoPrevBtn.addEventListener("click", () => {
  if (!activePhotos.length) return;
  activePhotoIndex -= 1;
  renderPhotoSlider();
});

photoNextBtn.addEventListener("click", () => {
  if (!activePhotos.length) return;
  activePhotoIndex += 1;
  renderPhotoSlider();
});

draftPhotoPrevBtn.addEventListener("click", () => {
  if (!draftPhotos.length) return;
  draftPhotoIndex -= 1;
  renderDraftPhotos();
});

draftPhotoNextBtn.addEventListener("click", () => {
  if (!draftPhotos.length) return;
  draftPhotoIndex += 1;
  renderDraftPhotos();
});

photoFilesInput.addEventListener("change", async () => {
  const uploadedPhotos = await readUploadedFiles(photoFilesInput.files);
  if (!uploadedPhotos.length) return;
  draftPhotos.push(...uploadedPhotos);
  draftPhotoIndex = draftPhotos.length - uploadedPhotos.length;
  photoFilesInput.value = "";
  renderDraftPhotos();
});

editEventBtn.addEventListener("click", () => {
  const eventItem = events.find((item) => item.id === activeEventId);
  if (!eventItem) return;
  closeEventModal();
  openEditForm(eventItem);
});

deleteEventBtn.addEventListener("click", () => {
  if (!activeEventId) return;
  const confirmed = window.confirm("Удалить это событие?");
  if (!confirmed) return;
  events = events.filter((item) => item.id !== activeEventId);
  void saveEvents();
  render();
  closeEventModal();
});

toggleDragBtn.addEventListener("click", () => {
  isDragMode = !isDragMode;
  updateDragModeUi();
});

window.addEventListener("resize", render);

async function bootstrap() {
  const remote = await fetchEventsFromServer();
  if (remote) {
    events = remote;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
    } catch {
      /* ignore */
    }
  } else {
    events = loadEventsFromLocalStorage();
  }
  updateDragModeUi();
  renderDraftPhotos();
  render();
}

void bootstrap();
