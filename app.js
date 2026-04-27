const STORAGE_KEY = "anniversary-life-events-v1";

/** Те же id, что в server.js — чтобы точки по умолчанию не плодились при каждом запуске */
const defaultEvents = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    title: "Наша первая встреча",
    date: "12.03.2021",
    description: "День, когда началась наша история.",
    noteSema: "",
    noteElya: "",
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
    noteSema: "",
    noteElya: "",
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
    noteSema: "",
    noteElya: "",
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
const modalNoteSema = document.getElementById("modal-note-sema");
const modalNoteElya = document.getElementById("modal-note-elya");
const modalPhotosGrid = document.getElementById("modal-photos-grid");
const photoViewer = document.getElementById("photo-viewer");
const photoViewerStage = document.getElementById("photo-viewer-stage");
const photoViewerImg = document.getElementById("photo-viewer-img");
const addEventBtn = document.getElementById("add-event-btn");
const cancelAddBtn = document.getElementById("cancel-add-btn");
const editEventBtn = document.getElementById("edit-event-btn");
const deleteEventBtn = document.getElementById("delete-event-btn");
const formTitle = document.getElementById("form-title");
const submitFormBtn = document.getElementById("submit-form-btn");
const toggleDragBtn = document.getElementById("toggle-drag-btn");
const photoFilesInput = addForm.elements.photoFiles;
const draftPhotosList = document.getElementById("draft-photos-list");

let activeEventId = null;
let draggedEventId = null;
let isDragMode = false;
let activePhotos = [];
let draftPhotos = [];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function autoGrowTextarea(el) {
  if (!el) return;
  // scrollHeight корректный только когда элемент отображается,
  // поэтому рост дополнительно вызывается после открытия dialogs.
  el.style.height = "0px";
  const next = Math.max(44, el.scrollHeight);
  el.style.height = `${next}px`;
}

function autoGrowAllTextareasIn(container) {
  if (!container) return;
  container.querySelectorAll("textarea").forEach(autoGrowTextarea);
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

const PHOTO_DB_NAME = "anniversary-life-photos-v1";
const PHOTO_STORE = "photos";
let photoDbPromise = null;
const photoObjectUrlCache = new Map();

function openPhotoDb() {
  if (photoDbPromise) return photoDbPromise;
  photoDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(PHOTO_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PHOTO_STORE)) {
        db.createObjectStore(PHOTO_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Не удалось открыть базу фото"));
  });
  return photoDbPromise;
}

async function idbPutPhoto(blob) {
  const db = await openPhotoDb();
  const key = crypto.randomUUID();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Не удалось сохранить фото локально"));
    tx.objectStore(PHOTO_STORE).put(blob, key);
  });
  return key;
}

async function idbGetPhoto(key) {
  const db = await openPhotoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, "readonly");
    const req = tx.objectStore(PHOTO_STORE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error || new Error("Не удалось прочитать фото локально"));
  });
}

async function resolvePhotoSrc(ref) {
  const src = String(ref || "").trim();
  if (!src) return "";
  if (!src.startsWith("idb:")) return src;
  const key = src.slice(4);
  if (!key) return "";
  if (photoObjectUrlCache.has(src)) return photoObjectUrlCache.get(src);
  try {
    const blob = await idbGetPhoto(key);
    if (!blob) return "";
    const url = URL.createObjectURL(blob);
    photoObjectUrlCache.set(src, url);
    return url;
  } catch {
    return "";
  }
}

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
    if (src.startsWith("idb:")) {
      try {
        const key = src.slice(4);
        const blob = key ? await idbGetPhoto(key) : null;
        if (!blob) {
          out.push(src);
          continue;
        }
        const name = `photo-${i + 1}${extFromMime(blob.type)}`;
        const url = await uploadImageBlob(blob, name);
        out.push(url);
      } catch (e) {
        console.warn("Не удалось загрузить фото на сервер — оставляем локально.", e);
        out.push(src);
      }
    } else if (src.startsWith("data:")) {
      try {
        const blob = dataUrlToBlob(src);
        const name = `photo-${i + 1}${extFromMime(blob.type)}`;
        const url = await uploadImageBlob(blob, name);
        out.push(url);
      } catch (e) {
        console.warn("Не удалось загрузить фото на сервер — оставляем локально.", e);
        out.push(src);
      }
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

function openPhotoViewer(src, title) {
  if (!photoViewer || !photoViewerImg) return;
  void (async () => {
    const resolved = await resolvePhotoSrc(src);
    photoViewerImg.src = resolved;
    photoViewerImg.alt = title || "Фото";
  })();
  photoViewerImg.style.transform = "translate(0px, 0px) scale(1)";
  photoViewerImg.dataset.zoom = "1";
  photoViewerImg.dataset.tx = "0";
  photoViewerImg.dataset.ty = "0";
  photoViewerImg.style.cursor = "zoom-in";
  photoViewerImg.draggable = false;
  photoViewer.showModal();
}

function renderPhotoGrid(title) {
  if (!modalPhotosGrid) return;
  modalPhotosGrid.innerHTML = "";
  activePhotos = activePhotos.map((src) => String(src || "").trim()).filter(Boolean);
  const section = modalPhotosGrid.closest(".modal-photos-grid");
  if (!activePhotos.length) {
    if (section) section.hidden = true;
    return;
  }
  if (section) section.hidden = false;

  activePhotos.forEach((src, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "photo-thumb";
    btn.setAttribute("aria-label", `Открыть фото ${index + 1}`);
    btn.addEventListener("click", () => openPhotoViewer(src, title));

    const img = document.createElement("img");
    img.loading = "lazy";
    img.alt = title ? `${title} — фото ${index + 1}` : `Фото ${index + 1}`;
    img.draggable = false;
    img.src = "";
    void (async () => {
      const resolved = await resolvePhotoSrc(src);
      if (resolved) img.src = resolved;
    })();

    btn.append(img);
    modalPhotosGrid.append(btn);
  });
}

function moveDraftPhoto(index, direction) {
  const newIndex = index + direction;
  if (newIndex < 0 || newIndex >= draftPhotos.length) return;
  const temp = draftPhotos[index];
  draftPhotos[index] = draftPhotos[newIndex];
  draftPhotos[newIndex] = temp;
  renderDraftPhotos();
}

function renderDraftPhotos() {
  draftPhotos = draftPhotos.map((src) => String(src || "").trim()).filter(Boolean);
  if (!draftPhotos.length) {
    draftPhotosList.innerHTML = "";
    return;
  }

  draftPhotosList.innerHTML = "";
  draftPhotos.forEach((src, index) => {
    const wrap = document.createElement("div");
    wrap.className = "draft-thumb";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "draft-thumb-btn";
    btn.setAttribute("aria-label", `Фото ${index + 1}`);

    const img = document.createElement("img");
    img.className = "draft-thumb-img";
    img.loading = "lazy";
    img.alt = `Фото ${index + 1}`;
    img.draggable = false;
    img.src = "";
    void (async () => {
      const resolved = await resolvePhotoSrc(src);
      if (resolved) img.src = resolved;
    })();
    btn.append(img);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "draft-thumb-remove";
    removeBtn.textContent = "×";
    removeBtn.setAttribute("aria-label", `Удалить фото ${index + 1}`);
    removeBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ok = window.confirm("Удалить это фото из события?");
      if (!ok) return;
      draftPhotos.splice(index, 1);
      renderDraftPhotos();
    });

    wrap.append(btn, removeBtn);
    draftPhotosList.append(wrap);
  });
}

function openEvent(eventItem) {
  activeEventId = eventItem.id;
  modalTitle.textContent = eventItem.title;
  const dateText = String(eventItem.date || "").trim();
  const descText = String(eventItem.description || "").trim();
  if (modalDate) {
    modalDate.textContent = dateText || descText;
  }
  if (modalText) {
    // Если даты нет — описание уже показано на месте даты, чтобы не дублировать.
    modalText.textContent = dateText ? descText : "";
  }
  if (modalNoteSema) modalNoteSema.value = String(eventItem.noteSema || "");
  if (modalNoteElya) modalNoteElya.value = String(eventItem.noteElya || "");
  activePhotos = Array.isArray(eventItem.photos) ? [...eventItem.photos] : [];
  renderPhotoGrid(eventItem.title || "Фото события");
  eventModal.showModal();
  window.requestAnimationFrame(() => autoGrowAllTextareasIn(eventModal));
  window.requestAnimationFrame(() => autoGrowAllTextareasIn(eventModal));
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
    if (downEvent.pointerType === "mouse" && downEvent.button !== 0) return;
    downEvent.preventDefault();
    downEvent.stopPropagation();

    try {
      btn.setPointerCapture(downEvent.pointerId);
    } catch {
      /* ignore */
    }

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

    const stopDragging = () => {
      btn.removeEventListener("pointermove", moveHandler);
      btn.removeEventListener("pointerup", stopDragging);
      btn.removeEventListener("pointercancel", stopDragging);
      try {
        btn.releasePointerCapture(downEvent.pointerId);
      } catch {
        /* ignore */
      }
      if (!moved) return;
      draggedEventId = eventItem.id;
      void saveEvents();
      render();
    };

    btn.addEventListener("pointermove", moveHandler);
    btn.addEventListener("pointerup", stopDragging);
    btn.addEventListener("pointercancel", stopDragging);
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
  renderDraftPhotos();
}

function openEditForm(eventItem) {
  addForm.elements.eventId.value = eventItem.id;
  addForm.elements.title.value = eventItem.title;
  addForm.elements.date.value = eventItem.date;
  if (addForm.elements.description) {
    addForm.elements.description.value = String(eventItem.description || "");
  }
  if (addForm.elements.noteSema) addForm.elements.noteSema.value = String(eventItem.noteSema || "");
  if (addForm.elements.noteElya) addForm.elements.noteElya.value = String(eventItem.noteElya || "");
  addForm.elements.x.value = eventItem.x;
  addForm.elements.y.value = eventItem.y;
  addForm.elements.photoFiles.value = "";
  draftPhotos = Array.isArray(eventItem.photos) ? [...eventItem.photos] : [];
  renderDraftPhotos();
  formTitle.textContent = "Редактировать событие";
  submitFormBtn.textContent = "Сохранить изменения";
  addModal.showModal();
  window.requestAnimationFrame(() => autoGrowAllTextareasIn(addForm));
  window.requestAnimationFrame(() => autoGrowAllTextareasIn(addForm));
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
  const out = [];
  for (let i = 0; i < imageFiles.length; i += 1) {
    const file = imageFiles[i];
    try {
      const key = await idbPutPhoto(file);
      out.push(`idb:${key}`);
    } catch (e) {
      console.warn("Не удалось сохранить фото локально, используем data URL.", e);
      // fallback: data URL (может не влезть в localStorage)
      // eslint-disable-next-line no-await-in-loop
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Не удалось прочитать файл"));
        reader.readAsDataURL(file);
      });
      out.push(dataUrl);
    }
  }
  return out;
}

addForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = new FormData(addForm);
  const selectedFiles = photoFilesInput.files;
  const uploadedPhotos = await readUploadedFiles(selectedFiles);
  if (uploadedPhotos.length > 0) {
    draftPhotos.push(...uploadedPhotos);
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
      noteSema: String(data.get("noteSema") || "").trim(),
      noteElya: String(data.get("noteElya") || "").trim(),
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

    // После редактирования — не "пропадаем", а возвращаемся в окно события с обновленными данными.
    const reopenId = formEventId || eventPayload.id;
    const updated = events.find((item) => item.id === reopenId);
    if (updated) openEvent(updated);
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

// Крестик закрытия убрали — закрытие по клику на фон / Esc.

eventModal.addEventListener("click", (e) => {
  if (e.target === eventModal) closeEventModal();
});

eventModal.addEventListener("cancel", () => {
  activeEventId = null;
});

if (photoViewer) {
  if (photoViewerImg) {
    photoViewerImg.addEventListener("dragstart", (e) => e.preventDefault());
    photoViewerImg.draggable = false;
  }

  const clampZoom = (z) => Math.max(1, Math.min(5, z));

  const applyTransform = () => {
    if (!photoViewerImg) return;
    const z = Number(photoViewerImg.dataset.zoom || "1") || 1;
    const tx = Number(photoViewerImg.dataset.tx || "0") || 0;
    const ty = Number(photoViewerImg.dataset.ty || "0") || 0;
    photoViewerImg.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
    photoViewerImg.style.cursor = z > 1 ? "grab" : "zoom-in";
  };

  const setZoomAt = (newZoom, clientX, clientY) => {
    if (!photoViewerImg || !photoViewerStage) return;
    const z0 = Number(photoViewerImg.dataset.zoom || "1") || 1;
    const z1 = clampZoom(newZoom);
    const tx0 = Number(photoViewerImg.dataset.tx || "0") || 0;
    const ty0 = Number(photoViewerImg.dataset.ty || "0") || 0;

    const rect = photoViewerStage.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;

    // Сохраняем точку под курсором при зуме
    const tx1 = px - ((px - tx0) * z1) / z0;
    const ty1 = py - ((py - ty0) * z1) / z0;

    photoViewerImg.dataset.zoom = String(z1);
    photoViewerImg.dataset.tx = String(tx1);
    photoViewerImg.dataset.ty = String(ty1);
    applyTransform();
  };

  photoViewer.addEventListener("click", (e) => {
    if (e.target === photoViewer && photoViewer.open) photoViewer.close();
  });
  photoViewer.addEventListener("cancel", () => {
    /* noop */
  });

  if (photoViewerStage) {
    photoViewerStage.addEventListener(
      "wheel",
      (e) => {
        if (!photoViewerImg) return;
        e.preventDefault();
        const current = Number(photoViewerImg.dataset.zoom || "1") || 1;
        const delta = e.deltaY;
        const factor = delta > 0 ? 0.9 : 1.1;
        setZoomAt(current * factor, e.clientX, e.clientY);
      },
      { passive: false },
    );

    let isPanning = false;
    let panStartX = 0;
    let panStartY = 0;
    let startTx = 0;
    let startTy = 0;

    photoViewerStage.addEventListener("pointerdown", (e) => {
      if (!photoViewerImg) return;
      const z = Number(photoViewerImg.dataset.zoom || "1") || 1;
      if (z <= 1) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      isPanning = true;
      panStartX = e.clientX;
      panStartY = e.clientY;
      startTx = Number(photoViewerImg.dataset.tx || "0") || 0;
      startTy = Number(photoViewerImg.dataset.ty || "0") || 0;
      photoViewerStage.setPointerCapture(e.pointerId);
      photoViewerImg.style.cursor = "grabbing";
    });

    photoViewerStage.addEventListener("pointermove", (e) => {
      if (!isPanning || !photoViewerImg) return;
      const dx = e.clientX - panStartX;
      const dy = e.clientY - panStartY;
      photoViewerImg.dataset.tx = String(startTx + dx);
      photoViewerImg.dataset.ty = String(startTy + dy);
      applyTransform();
    });

    const endPan = (e) => {
      if (!isPanning) return;
      isPanning = false;
      try {
        photoViewerStage.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      applyTransform();
    };

    photoViewerStage.addEventListener("pointerup", endPan);
    photoViewerStage.addEventListener("pointercancel", endPan);

    photoViewerStage.addEventListener("dblclick", (e) => {
      if (!photoViewerImg) return;
      const current = Number(photoViewerImg.dataset.zoom || "1") || 1;
      const target = current > 1 ? 1 : 2;
      setZoomAt(target, e.clientX, e.clientY);
    });
  }
}

photoFilesInput.addEventListener("change", async () => {
  const uploadedPhotos = await readUploadedFiles(photoFilesInput.files);
  if (!uploadedPhotos.length) return;
  draftPhotos.push(...uploadedPhotos);
  photoFilesInput.value = "";
  renderDraftPhotos();
  autoGrowAllTextareasIn(addForm);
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

document.querySelectorAll("textarea").forEach((ta) => {
  autoGrowTextarea(ta);
  ta.addEventListener("input", () => autoGrowTextarea(ta));
});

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
