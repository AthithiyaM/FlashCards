const fileInput = document.getElementById("csvFile");
const statusEl = document.getElementById("status");
const cardEl = document.getElementById("card");
const frontEl = document.getElementById("cardFront");
const backEl = document.getElementById("cardBack");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const flipBtn = document.getElementById("flipBtn");
const shuffleBtn = document.getElementById("shuffleBtn");
const resetBtn = document.getElementById("resetBtn");
const clearBtn = document.getElementById("clearBtn");
const goodBtn = document.getElementById("goodBtn");
const badBtn = document.getElementById("badBtn");
const allTab = document.getElementById("allTab");
const badTab = document.getElementById("badTab");
const tagFilterSection = document.getElementById("tagFilterSection");
const tagFilterOptions = document.getElementById("tagFilterOptions");
const clearTagFiltersBtn = document.getElementById("clearTagFiltersBtn");
const indexLabel = document.getElementById("indexLabel");
const countLabel = document.getElementById("countLabel");
const editBtn = document.getElementById("editBtn");
const exportBtn = document.getElementById("exportBtn");
const editDialog = document.getElementById("editDialog");
const editForm = document.getElementById("editForm");
const editFront = document.getElementById("editFront");
const editBack = document.getElementById("editBack");
const editTags = document.getElementById("editTags");

let cards = [];
let originalCards = [];
let badCards = [];
let currentIndex = 0;
let currentView = "all";
let selectedTags = new Set();
let mediaAssets = new Map();
let mediaObjectUrls = [];
let sqlJsPromise;
let deckStorageKey = "";
let savedEdits = {};
let editingCard = null;
let deckName = "flashcards";

function setStatus(message) {
  statusEl.textContent = message;
}

function getActiveDeck() {
  const sourceDeck = currentView === "bad" ? badCards : cards;
  if (!selectedTags.size) return sourceDeck;
  return sourceDeck.filter((card) => [...selectedTags].every((tag) => card.tags.includes(tag)));
}

function getSourceDeck() {
  return currentView === "bad" ? badCards : cards;
}

function updateTagFilters() {
  const availableTags = [...new Set(originalCards.flatMap((card) => card.tags))].sort((a, b) => a.localeCompare(b));
  tagFilterSection.hidden = availableTags.length === 0;
  tagFilterOptions.replaceChildren();

  availableTags.forEach((tag, index) => {
    const label = document.createElement("label");
    label.className = "tag-option";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = tag;
    checkbox.checked = selectedTags.has(tag);
    checkbox.id = `tagFilter${index}`;
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) selectedTags.add(tag);
      else selectedTags.delete(tag);
      currentIndex = 0;
      updateTagFilters();
      showCard(currentIndex);
      updateControlState();
      setStatus(selectedTags.size ? `Filtering by ${[...selectedTags].join(" + ")}.` : `Loaded ${originalCards.length} cards.`);
    });
    const text = document.createElement("span");
    text.textContent = tag;
    label.append(checkbox, text);
    tagFilterOptions.append(label);
  });

  clearTagFiltersBtn.disabled = selectedTags.size === 0;
}

function updateTabs() {
  const isAll = currentView === "all";
  allTab.classList.toggle("is-active", isAll);
  badTab.classList.toggle("is-active", !isAll);
  allTab.setAttribute("aria-selected", String(isAll));
  badTab.setAttribute("aria-selected", String(!isAll));
}

function updateControlState() {
  const activeDeck = getActiveDeck();
  const hasActive = activeDeck.length > 0;
  const hasOriginal = originalCards.length > 0;

  prevBtn.disabled = !hasActive;
  nextBtn.disabled = !hasActive;
  flipBtn.disabled = !hasActive;
  editBtn.disabled = !hasActive;
  exportBtn.disabled = !hasOriginal;
  shuffleBtn.disabled = !hasActive;
  goodBtn.disabled = !hasActive;
  badBtn.disabled = !hasActive;
  resetBtn.disabled = !hasOriginal;
  clearBtn.disabled = !hasOriginal;
}

function updateProgress() {
  const activeDeck = getActiveDeck();
  indexLabel.textContent = activeDeck.length ? String(currentIndex + 1) : "0";
  countLabel.textContent = String(activeDeck.length);
}

const safeHtmlTags = new Set([
  "a", "b", "blockquote", "br", "code", "del", "div", "em", "font", "h1", "h2", "h3", "h4", "hr",
  "i", "img", "li", "ol", "p", "pre", "s", "small", "span", "strong", "sub", "sup", "table", "tbody",
  "td", "th", "thead", "tr", "u", "ul",
]);

function normalizedMediaName(value) {
  try {
    return decodeURIComponent(value).replace(/\\/g, "/").split("/").pop().toLowerCase();
  } catch {
    return value.replace(/\\/g, "/").split("/").pop().toLowerCase();
  }
}

function safeStyleValue(value) {
  return !/(url\s*\(|expression\s*\(|javascript:|[<>])/i.test(value)
    && /^[a-zA-Z0-9#(),.%\s-]+$/.test(value);
}

function copySafeStyle(source, target) {
  const allowedProperties = new Set([
    "background-color", "color", "font-size", "font-style", "font-weight", "text-align", "text-decoration", "vertical-align",
  ]);
  for (const property of source.style) {
    const value = source.style.getPropertyValue(property).trim();
    if (allowedProperties.has(property) && safeStyleValue(value)) {
      target.style.setProperty(property, value);
    }
  }
}

function appendSanitizedNode(parent, sourceNode) {
  if (sourceNode.nodeType === Node.TEXT_NODE) {
    parent.append(document.createTextNode(sourceNode.textContent ?? ""));
    return;
  }
  if (sourceNode.nodeType !== Node.ELEMENT_NODE) return;

  const tagName = sourceNode.tagName.toLowerCase();
  if (!safeHtmlTags.has(tagName)) {
    sourceNode.childNodes.forEach((child) => appendSanitizedNode(parent, child));
    return;
  }

  const element = document.createElement(tagName);
  if (tagName === "img") {
    const reference = sourceNode.getAttribute("src") ?? "";
    const imageUrl = mediaAssets.get(normalizedMediaName(reference));
    if (!imageUrl) return;
    element.src = imageUrl;
    element.dataset.mediaRef = reference;
    element.alt = sourceNode.getAttribute("alt") ?? "";
    for (const dimension of ["width", "height"]) {
      const value = sourceNode.getAttribute(dimension);
      if (value && /^\d{1,4}$/.test(value)) element.setAttribute(dimension, value);
    }
    copySafeStyle(sourceNode, element);
  } else {
    if (tagName === "a") {
      const href = sourceNode.getAttribute("href") ?? "";
      try {
        const parsed = new URL(href, window.location.href);
        if (["http:", "https:", "mailto:"].includes(parsed.protocol)) {
          element.href = parsed.href;
          element.rel = "noopener noreferrer";
          element.target = "_blank";
        }
      } catch { /* Drop malformed links while keeping their text. */ }
    }
    if (tagName === "font") {
      const color = sourceNode.getAttribute("color") ?? "";
      if (safeStyleValue(color)) element.style.color = color;
    }
    copySafeStyle(sourceNode, element);
    sourceNode.childNodes.forEach((child) => appendSanitizedNode(element, child));
  }
  parent.append(element);
}

function renderCardContent(target, content) {
  const parsed = new DOMParser().parseFromString(String(content ?? ""), "text/html");
  const fragment = document.createDocumentFragment();
  parsed.body.childNodes.forEach((node) => appendSanitizedNode(fragment, node));
  target.replaceChildren(fragment);
}

function clearMediaAssets() {
  mediaObjectUrls.forEach((url) => URL.revokeObjectURL(url));
  mediaObjectUrls = [];
  mediaAssets.clear();
}

// Identify the imported deck before applying any locally saved edits.
function getDeckStorageKey(deck) {
  const content = JSON.stringify(deck.map(({ front, back, tags }) => [front, back, tags]));
  let first = 2166136261;
  let second = 5381;
  for (let i = 0; i < content.length; i += 1) {
    const code = content.charCodeAt(i);
    first = Math.imul(first ^ code, 16777619);
    second = Math.imul(second, 33) ^ code;
  }
  return `flashcards.edits.v1.${content.length}.${first >>> 0}.${second >>> 0}`;
}

function restoreEdits(deck) {
  deckStorageKey = getDeckStorageKey(deck);
  savedEdits = {};
  try {
    const stored = JSON.parse(localStorage.getItem(deckStorageKey) || "{}");
    if (stored && typeof stored === "object" && !Array.isArray(stored)) savedEdits = stored;
    for (const card of deck) {
      const edit = savedEdits[card.id];
      if (!edit || typeof edit.front !== "string" || typeof edit.back !== "string" || !Array.isArray(edit.tags)) continue;
      card.front = edit.front;
      card.back = edit.back;
      card.tags = edit.tags.filter((tag) => typeof tag === "string");
    }
  } catch { /* The deck still works when browser storage is unavailable. */ }
}

function editorHtml(field) {
  const copy = field.cloneNode(true);
  copy.querySelectorAll("img").forEach((image) => {
    const reference = image.dataset.mediaRef;
    if (reference) image.setAttribute("src", reference);
    else image.remove();
    image.removeAttribute("data-media-ref");
  });
  return copy.innerHTML;
}

function showCard(index) {
  const activeDeck = getActiveDeck();
  if (!activeDeck.length) {
    frontEl.textContent =
      currentView === "bad"
        ? selectedTags.size && badCards.length ? "No bad cards match these tags" : "No bad cards yet"
        : selectedTags.size && cards.length ? "No cards match these tags" : "Load a file to begin";
    backEl.textContent = "Back of card";
    cardEl.classList.remove("is-flipped");
    updateProgress();
    return;
  }

  const card = activeDeck[index];
  renderCardContent(frontEl, card.front);
  renderCardContent(backEl, card.back);
  cardEl.classList.remove("is-flipped");
  updateProgress();
}

function clampIndex(index) {
  const activeDeck = getActiveDeck();
  if (index < 0) return activeDeck.length - 1;
  if (index >= activeDeck.length) return 0;
  return index;
}

function parseDelimited(text, delimiter) {
  const rows = [];
  let current = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      current.push(field);
      field = "";
    } else if (char === '\n') {
      current.push(field);
      rows.push(current);
      current = [];
      field = "";
    } else if (char !== '\r') {
      field += char;
    }
  }

  current.push(field);
  if (current.length > 1 || current[0].trim().length > 0) {
    rows.push(current);
  }

  return rows;
}

function parseCSV(text) {
  return parseDelimited(text, ",");
}

function parseTSV(text) {
  const ankiMetadataLine = /^#(?:separator:|html:|tags(?:\s+column)?:|deck column:|notetype column:|columns:)/i;
  const content = text.split(/\r?\n/).filter((line) => !ankiMetadataLine.test(line.trim())).join("\n");
  return parseDelimited(content, "\t");
}

function parseXLSX(data) {
  if (typeof XLSX === "undefined") {
    throw new Error("XLSX parser not available.");
  }
  const workbook = XLSX.read(data, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: false,
    defval: "",
  });
}

function toCards(rows) {
  let nextId = 1;
  const mapped = rows
    .map((row) => {
      const front = String(row[0] ?? "").trim();
      const back = String(row[1] ?? "").trim();
      const tags = String(row[2] ?? "").trim().split(/\s+/).filter(Boolean);
      return { id: nextId++, front, back, tags };
    })
    .filter((card) => card.front.length > 0 || card.back.length > 0);

  return mapped;
}

function loadCardsFromText(text, isTabSeparated = false) {
  const rows = isTabSeparated ? parseTSV(text) : parseCSV(text);
  loadCardsFromRows(rows);
}

function loadCardsFromRows(rows) {
  const mappedCards = toCards(rows);

  if (mappedCards.length === 0) {
    deckStorageKey = "";
    savedEdits = {};
    setStatus("No usable rows found. Make sure the file has front and back columns.");
    cards = [];
    originalCards = [];
    badCards = [];
    selectedTags.clear();
    currentIndex = 0;
    currentView = "all";
    updateTabs();
    updateTagFilters();
    showCard(0);
    updateControlState();
    return;
  }

  restoreEdits(mappedCards);
  cards = mappedCards;
  originalCards = mappedCards.slice();
  badCards = [];
  selectedTags.clear();
  currentIndex = 0;
  currentView = "all";
  updateTabs();
  updateTagFilters();
  setStatus(`Loaded ${cards.length} cards.`);
  showCard(currentIndex);
  updateControlState();
}

async function getSqlJs() {
  if (typeof initSqlJs !== "function") throw new Error("Anki package support could not be loaded.");
  if (!sqlJsPromise) {
    sqlJsPromise = initSqlJs({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/${file}`,
    });
  }
  return sqlJsPromise;
}

function decompressAnkiData(bytes) {
  if (typeof fzstd === "undefined") throw new Error("Anki decompression support could not be loaded.");
  try {
    return fzstd.decompress(bytes);
  } catch {
    throw new Error("This Anki package contains invalid compressed data.");
  }
}

// Anki's modern media index is a protobuf MediaEntries message.
function* readProtoFields(bytes) {
  let offset = 0;
  function readVarint() {
    let value = 0;
    let multiplier = 1;
    for (let i = 0; i < 10 && offset < bytes.length; i += 1) {
      const byte = bytes[offset++];
      value += (byte & 0x7f) * multiplier;
      if (!(byte & 0x80)) return value;
      multiplier *= 128;
    }
    throw new Error("This Anki package has an invalid media index.");
  }
  while (offset < bytes.length) {
    const tag = readVarint();
    const number = Math.floor(tag / 8);
    const wire = tag % 8;
    if (!number) throw new Error("This Anki package has an invalid media index.");
    if (wire === 0) {
      yield { number, wire, value: readVarint() };
    } else if (wire === 2) {
      const length = readVarint();
      if (!Number.isSafeInteger(length) || length > bytes.length - offset) {
        throw new Error("This Anki package has an invalid media index.");
      }
      const value = bytes.subarray(offset, offset + length);
      offset += length;
      yield { number, wire, value };
    } else if (wire === 1 || wire === 5) {
      offset += wire === 1 ? 8 : 4;
      if (offset > bytes.length) throw new Error("This Anki package has an invalid media index.");
    } else {
      throw new Error("This Anki package has an invalid media index.");
    }
  }
}

function parseAnkiMediaIndex(bytes) {
  const decoder = new TextDecoder();
  const entries = [];
  for (const field of readProtoFields(bytes)) {
    if (field.number !== 1 || field.wire !== 2) continue;
    let name = "";
    for (const entryField of readProtoFields(field.value)) {
      if (entryField.number === 1 && entryField.wire === 2) name = decoder.decode(entryField.value);
    }
    entries.push(name);
  }
  return entries;
}

function mediaMimeType(name) {
  const extension = name.toLowerCase().split(".").pop();
  return {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif",
    webp: "image/webp", avif: "image/avif", svg: "image/svg+xml", bmp: "image/bmp",
    ico: "image/x-icon",
  }[extension] || "application/octet-stream";
}

async function loadAnkiPackage(file) {
  if (typeof JSZip === "undefined") throw new Error("Anki package support could not be loaded.");
  clearMediaAssets();
  setStatus("Reading Anki deck package…");

  const zip = await JSZip.loadAsync(file);
  // Modern packages can also contain a legacy compatibility database.
  const modernDatabase = zip.file("collection.anki21b");
  const databaseEntry = modernDatabase || ["collection.anki21", "collection.anki2"].map((name) => zip.file(name)).find(Boolean);
  if (!databaseEntry) {
    throw new Error("This Anki package has no supported collection database.");
  }

  const SQL = await getSqlJs();
  let databaseBytes = await databaseEntry.async("uint8array");
  if (modernDatabase) databaseBytes = decompressAnkiData(databaseBytes);
  const database = new SQL.Database(databaseBytes);
  let queryResult;
  try {
    queryResult = database.exec(
      "SELECT n.flds, n.tags, MIN(c.id) AS first_card "
      + "FROM notes n INNER JOIN cards c ON c.nid = n.id "
      + "GROUP BY n.id ORDER BY first_card",
    );
  } finally {
    database.close();
  }
  const records = queryResult[0]?.values ?? [];
  const rows = records.map(([fields, tags]) => [
    String(fields ?? "").split("\x1f")[0] ?? "",
    String(fields ?? "").split("\x1f")[1] ?? "",
    String(tags ?? "").trim(),
  ]);

  const mediaEntry = zip.file("media");
  if (mediaEntry) {
    let entries;
    if (modernDatabase) {
      const mediaBytes = decompressAnkiData(await mediaEntry.async("uint8array"));
      entries = parseAnkiMediaIndex(mediaBytes).map((name, index) => [String(index), name]);
    } else {
      entries = Object.entries(JSON.parse(await mediaEntry.async("string")));
    }
    for (const [packedName, originalName] of entries) {
      const asset = zip.file(packedName);
      if (!asset || typeof originalName !== "string" || !originalName) continue;
      let bytes = await asset.async("uint8array");
      if (modernDatabase) bytes = decompressAnkiData(bytes);
      const blob = new Blob([bytes], { type: mediaMimeType(originalName) });
      const url = URL.createObjectURL(blob);
      mediaObjectUrls.push(url);
      mediaAssets.set(normalizedMediaName(originalName), url);
    }
  }

  loadCardsFromRows(rows);
  setStatus(`Loaded ${cards.length} cards from the Anki package${mediaAssets.size ? ` with ${mediaAssets.size} media files` : ""}.`);
}

function shuffleDeck(deck) {
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
}

function switchView(view) {
  currentView = view;
  currentIndex = 0;
  updateTabs();
  showCard(currentIndex);
  updateControlState();
}

fileInput.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  deckName = file.name.replace(/\.[^.]+$/, "") || "flashcards";

  const fileName = file.name.toLowerCase();
  const isXlsx = fileName.endsWith(".xlsx");
  const isAnkiPackage = fileName.endsWith(".apkg");
  const isTabSeparated = fileName.endsWith(".tsv") || fileName.endsWith(".txt");

  if (isAnkiPackage) {
    loadAnkiPackage(file).catch((error) => {
      clearMediaAssets();
      setStatus(error instanceof Error ? error.message : "Failed to read the Anki package.");
    });
    return;
  }

  clearMediaAssets();

  const reader = new FileReader();
  reader.onload = () => {
    try {
      if (isXlsx) {
        const data = reader.result instanceof ArrayBuffer ? reader.result : null;
        if (!data) throw new Error("Invalid XLSX data.");
        const rows = parseXLSX(data);
        loadCardsFromRows(rows);
      } else {
        const text = String(reader.result ?? "");
        const hasTabs = text.includes("\t");
        loadCardsFromText(text, isTabSeparated || hasTabs);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to parse the file. Check the format and try again.");
    }
  };
  reader.onerror = () => {
    setStatus("Failed to read the file. Try again.");
  };

  if (isXlsx) {
    reader.readAsArrayBuffer(file);
  } else {
    reader.readAsText(file);
  }
});

editBtn.addEventListener("click", () => {
  editingCard = getActiveDeck()[currentIndex];
  if (!editingCard) return;
  renderCardContent(editFront, editingCard.front);
  renderCardContent(editBack, editingCard.back);
  editTags.value = editingCard.tags.join(" ");
  editDialog.showModal();
  editFront.focus();
});

document.querySelectorAll("[data-format]").forEach((button) => {
  // Keep the selection in the editable field when using the toolbar.
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => document.execCommand(button.dataset.format));
});

[editFront, editBack].forEach((field) => {
  field.addEventListener("paste", (event) => {
    event.preventDefault();
    document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
  });
  field.addEventListener("drop", (event) => event.preventDefault());
});

document.getElementById("cancelEditBtn").addEventListener("click", () => editDialog.close());
editDialog.addEventListener("close", () => { editingCard = null; });

editForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!editingCard) return;
  if (![editFront, editBack].some((field) => field.textContent.trim() || field.querySelector("img"))) {
    setStatus("A card needs a front or a back.");
    return;
  }
  editingCard.front = editorHtml(editFront);
  editingCard.back = editorHtml(editBack);
  editingCard.tags = [...new Set(editTags.value.trim().split(/\s+/).filter(Boolean))];
  savedEdits[editingCard.id] = { front: editingCard.front, back: editingCard.back, tags: editingCard.tags };
  let stored = false;
  try {
    localStorage.setItem(deckStorageKey, JSON.stringify(savedEdits));
    stored = true;
  } catch { /* Keep the edit in memory if browser storage is unavailable. */ }
  const availableTags = new Set(originalCards.flatMap((card) => card.tags));
  selectedTags = new Set([...selectedTags].filter((tag) => availableTags.has(tag)));
  const editedIndex = getActiveDeck().indexOf(editingCard);
  currentIndex = editedIndex >= 0 ? editedIndex : 0;
  editDialog.close();
  updateTagFilters();
  showCard(currentIndex);
  updateControlState();
  setStatus(stored ? "Card saved in this browser." : "Card saved for this session. Export TSV to keep your changes.");
});

exportBtn.addEventListener("click", () => {
  const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
  const rows = originalCards.map((card) => [card.front, card.back, card.tags.join(" ")].map(quote).join("\t"));
  const content = ["#separator:tab", "#html:true", "#tags column:3", ...rows].join("\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/tab-separated-values;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${deckName}-edited.tsv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

prevBtn.addEventListener("click", () => {
  if (!getActiveDeck().length) return;
  currentIndex = clampIndex(currentIndex - 1);
  showCard(currentIndex);
});

nextBtn.addEventListener("click", () => {
  if (!getActiveDeck().length) return;
  currentIndex = clampIndex(currentIndex + 1);
  showCard(currentIndex);
});

flipBtn.addEventListener("click", () => {
  cardEl.classList.toggle("is-flipped");
});

shuffleBtn.addEventListener("click", () => {
  const activeDeck = getActiveDeck();
  if (!activeDeck.length) return;
  const sourceDeck = getSourceDeck();
  if (!selectedTags.size) {
    shuffleDeck(sourceDeck);
  } else {
    shuffleDeck(activeDeck);
    let nextMatch = 0;
    sourceDeck.forEach((card, index) => {
      if ([...selectedTags].every((tag) => card.tags.includes(tag))) {
        sourceDeck[index] = activeDeck[nextMatch++];
      }
    });
  }
  currentIndex = 0;
  showCard(currentIndex);
  setStatus("Shuffled cards.");
});

resetBtn.addEventListener("click", () => {
  if (!originalCards.length) return;
  cards = originalCards.slice();
  badCards = [];
  selectedTags.clear();
  currentView = "all";
  currentIndex = 0;
  updateTabs();
  updateTagFilters();
  showCard(currentIndex);
  setStatus("Restored original order.");
  updateControlState();
});

clearBtn.addEventListener("click", () => {
  fileInput.value = "";
  clearMediaAssets();
  deckStorageKey = "";
  savedEdits = {};
  cards = [];
  originalCards = [];
  badCards = [];
  selectedTags.clear();
  currentIndex = 0;
  currentView = "all";
  updateTabs();
  updateTagFilters();
  setStatus("No file loaded.");
  showCard(0);
  updateControlState();
});

clearTagFiltersBtn.addEventListener("click", () => {
  selectedTags.clear();
  currentIndex = 0;
  updateTagFilters();
  showCard(currentIndex);
  updateControlState();
  setStatus("Tag filters cleared.");
});

function removeFromBad(cardId) {
  const index = badCards.findIndex((card) => card.id === cardId);
  if (index >= 0) {
    badCards.splice(index, 1);
  }
}

goodBtn.addEventListener("click", () => {
  const activeDeck = getActiveDeck();
  if (!activeDeck.length) return;
  const removed = activeDeck[currentIndex];

  if (currentView === "all") {
    const cardIndex = cards.findIndex((card) => card.id === removed.id);
    if (cardIndex >= 0) cards.splice(cardIndex, 1);
    removeFromBad(removed.id);
    if (cards.length === 0) {
      currentIndex = 0;
      setStatus("All cards marked good. Use Reset Order to review again.");
      showCard(0);
      updateControlState();
      return;
    }
  } else if (currentView === "bad") {
    removeFromBad(removed.id);
    if (badCards.length === 0) {
      currentIndex = 0;
      setStatus("No bad cards left.");
      showCard(0);
      updateControlState();
      return;
    }
  }

  currentIndex = clampIndex(currentIndex);
  showCard(currentIndex);
  setStatus("Marked good.");
  updateControlState();
});

badBtn.addEventListener("click", () => {
  const activeDeck = getActiveDeck();
  if (!activeDeck.length) return;

  if (currentView === "all") {
    const card = activeDeck[currentIndex];
    if (!badCards.some((badCard) => badCard.id === card.id)) {
      badCards.push(card);
    }
    setStatus("Marked bad. Review in the Bad tab.");
  } else {
    setStatus("Kept card in bad deck.");
  }

  currentIndex = clampIndex(currentIndex + 1);
  showCard(currentIndex);
  updateControlState();
});

allTab.addEventListener("click", () => {
  if (currentView !== "all") switchView("all");
});

badTab.addEventListener("click", () => {
  if (currentView !== "bad") switchView("bad");
});

cardEl.addEventListener("click", (event) => {
  if (event.target.closest("a")) return;
  if (!getActiveDeck().length) return;
  cardEl.classList.toggle("is-flipped");
});

cardEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    cardEl.classList.toggle("is-flipped");
  }
});

document.addEventListener("keydown", (event) => {
  if (editDialog.open) return;
  const activeElement = document.activeElement;
  if (activeElement && (activeElement.tagName === "INPUT" || activeElement.tagName === "TEXTAREA")) {
    return;
  }

  if (!getActiveDeck().length) return;

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    currentIndex = clampIndex(currentIndex - 1);
    showCard(currentIndex);
    return;
  }

  if (event.key === "ArrowRight") {
    event.preventDefault();
    currentIndex = clampIndex(currentIndex + 1);
    showCard(currentIndex);
    return;
  }

  if (event.key === " " || event.code === "Space") {
    event.preventDefault();
    cardEl.classList.toggle("is-flipped");
  }
});

updateTabs();
updateControlState();
showCard(0);
