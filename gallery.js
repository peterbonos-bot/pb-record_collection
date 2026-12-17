"use strict";

const catalogRoot = document.currentScript.dataset.catalogRoot || document.baseURI;
const recordFeed = "https://peterbonos.com/records/records.js";
const recordArtRoot = "https://peterbonos-bot.github.io/keith-terry-records/";

const search = document.querySelector("#search");
const sort = document.querySelector("#sort");
const format = document.querySelector("#format");
const records = document.querySelector("#records");
const statusLine = document.querySelector("#status");
const featured = document.querySelector("#featured");
const detail = document.querySelector("dialog");
const collator = new Intl.Collator("en", { sensitivity: "base" });
let inventory = [];
let visible = [];
const media = document.querySelector("#media");
const genre = document.querySelector("#genre");
const selectVisible = document.querySelector("#select-visible");
const openRequests = document.querySelector("#open-requests");
const requests = document.querySelector("#requests");
const fulfillment = document.querySelector("#fulfillment");
const noteField = document.querySelector("#request-note");
const email = document.querySelector("#email-request");
const copy = document.querySelector("#copy-request");
const download = document.querySelector("#download-request");
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const selectionKey = "pb-record-requests-v1";
// Direct-request prices for the copies selected for the $5 bin.
const binCopies = new Map([
  [4424895027, {}],
  [4424897130, {}],
  [4499379852, {}],
  [4424898360, { price: 2, note: "F vinyl / VG sleeve. This copy has a locked groove." }],
  [4424901906, { title: "Noël", catalog: "VSD 79230" }],
  [4424903499, {}],
]);
const requestOnlyBin = [
  { id: -1, artist: "P.D.Q. Bach", title: "Black Forest Bluegrass" },
  { id: -2, artist: "The Louisville Orchestra / Jorge Mester", title: "Three Views from The Open Window", catalog: "LS-691" },
  { id: -3, artist: "Leonard Bernstein / New York Philharmonic", title: "Mahler: Symphony No. 1", catalog: "M 31834" },
  { id: -4, artist: "P.D.Q. Bach", title: "The Wurst of P.D.Q. Bach", price: 2 },
];
const binFilter = document.querySelector("#price-bin");
const binNote = document.querySelector("#bin-note");
binFilter.checked = new URL(location.href).searchParams.get("bin") === "5";

function syncBinUrl() {
  const url = new URL(location.href);
  if (binFilter.checked) url.searchParams.set("bin", "5");
  else url.searchParams.delete("bin");
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}

function listingLabel(record) {
  if (record.inBin && record.discogsPrice !== record.price) {
    return Number.isFinite(record.discogsPrice)
      ? `Discogs · ${dollars.format(record.discogsPrice)}`
      : "View Discogs price";
  }
  return "View Discogs listing";
}
let selected = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(selectionKey));
  if (Array.isArray(saved)) selected = new Set(saved.filter(Number.isSafeInteger));
} catch {}


function normalize(text) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function coverImage(record, lazy) {
  const image = document.createElement("img");
  image.src = record.file;
  image.alt = "";
  image.width = record.width;
  image.height = record.height;
  image.decoding = "async";
  if (lazy) image.loading = "lazy";
  return image;
}

function showCover(record) {
  const image = detail.querySelector("img");
  image.src = record.file;
  image.alt = `Front cover of ${record.title}`;
  detail.querySelector("h2").textContent = record.title;
  detail.querySelector(".detail-artist").textContent = [record.artist, record.format, record.catalog].filter(Boolean).join(" · ");
  const note = detail.querySelector(".detail-note");
  note.textContent = record.note || "";
  note.hidden = !record.note;
  const listing = detail.querySelector(".detail-listing");
  listing.hidden = !record.listing;
  if (record.listing) {
    listing.href = record.listing;
    listing.textContent = listingLabel(record);
  }
  const source = detail.querySelector(".detail-source");
  source.hidden = !record.source;
  if (record.source) source.href = record.source;
  detail.showModal();
}

function makeCard(record) {
  const card = document.createElement("li");
  card.className = "record";
  const artwork = document.createElement(record.file ? "button" : "div");
  artwork.className = "artwork";
  if (record.file) {
    artwork.type = "button";
    artwork.setAttribute("aria-label", `View cover for ${record.title}`);
    artwork.append(coverImage(record, true));
    artwork.addEventListener("click", () => showCover(record));
  } else {
    if (record.listing && !record.inBin) {
      const link = document.createElement("a");
      link.href = record.listing;
      link.textContent = listingLabel(record);
      artwork.append(link);
    } else {
      artwork.textContent = record.media || record.format;
    }
  }
  const title = document.createElement("h2");
  title.textContent = record.title;
  const artist = document.createElement("p");
  artist.textContent = [record.artist, record.format, record.catalog].filter(Boolean).join(" · ");
  const price = typeof record.price === "number" ? dollars.format(record.price) : "Price on request";
  const info = document.createElement("p");
  info.textContent = [...record.genres, price].join(" · ");
  const toggle = document.createElement("button");
  toggle.className = "request-toggle";
  toggle.type = "button";
  toggle.dataset.requestId = record.id;
  toggle.setAttribute("aria-label", `Request ${record.title}`);
  toggle.addEventListener("click", () => changeSelection([record], !selected.has(record.id)));
  card.append(artwork, title, artist, info);
  if (record.inBin && record.note) {
    const note = document.createElement("p");
    note.textContent = record.note;
    card.append(note);
  }
  card.append(toggle);
  if (record.listing) {
    const link = document.createElement("a");
    link.className = "sale-link";
    link.href = record.listing;
    link.textContent = listingLabel(record);
    card.append(link);
  }
  return card;
}

function render() {
  const terms = search.value.trim().split(/\s+/).map(normalize).filter(Boolean);
  binNote.hidden = !binFilter.checked;
  visible = inventory.filter(record => (!binFilter.checked || record.inBin) &&
    (!format.value || record.format === format.value) &&
    (!media.value || record.media === media.value) &&
    (!genre.value || record.genres.includes(genre.value)) &&
    terms.every(term => record.searchText.includes(term)));
  const key = sort.value;
  visible.sort((a, b) => collator.compare(a[key], b[key]) || a.id - b.id);
  records.replaceChildren(...visible.map(makeCard));
  updateSelection();
  statusLine.textContent = visible.length === 0 ? "No matching records." :
    `${visible.length} ${visible.length === 1 ? "record" : "records"}`;
}

async function fetchCatalog(url, asText = false) {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(`Catalog request returned ${response.status}`);
  return asText ? response.text() : response.json();
}

function loadListedRecords(feed) {
  // The collection site publishes a JSON array wrapped in a window assignment.
  const json = feed.match(/^\s*window\.RECORDS\s*=\s*(\[[\s\S]*\])\s*;?\s*$/)?.[1];
  if (!json) throw new Error("Unexpected record feed format");

  return JSON.parse(json).flatMap(record => {
    const listingId = record.discogs_sale_url?.match(/^https:\/\/www\.discogs\.com\/sell\/item\/(\d+)\/?$/)?.[1];
    if (!listingId) return [];

    const format = /^(?:HD)?CD$/i.test(record.format || "") ? "CD" : "Vinyl";
    return [{
      id: Number(listingId),
      artist: record.artist,
      title: record.title,
      catalog: record.catalog,
      format,
      media: record.format || "LP",
      genres: record.genre ? [record.genre] : [],
      listing: record.discogs_sale_url,
      source: record.url,
      file: record.cover ? new URL(record.cover, recordArtRoot).href : "",
      width: 300,
      height: 300,
      price: record.discogs_sale_price,
      featured: record.featured,
    }];
  });
}

async function loadCollection() {
  try {
    const [data, listingDetails, feed] = await Promise.all([
      fetchCatalog(new URL("covers.json?v=2", catalogRoot)),
      fetchCatalog(new URL("listing-details.json?v=3", catalogRoot)),
      fetchCatalog(recordFeed, true),
    ]);
    const catalogRecords = data.map(record => ({
      ...record,
      genres: [],
      ...listingDetails[record.id],
      file: record.file ? new URL(record.file, catalogRoot).href : "",
    }));
    const listedRecords = loadListedRecords(feed);
    // Deduplicate the same Discogs listing while keeping distinct copies.
    const byListing = new Map([...listedRecords, ...catalogRecords].map(record => [record.id, record]));
    for (const [id, overrides] of binCopies) {
      const record = byListing.get(id);
      if (record) byListing.set(id, {
        ...record, inBin: true, discogsPrice: record.price, price: 5, ...overrides,
      });
    }
    for (const copy of requestOnlyBin) {
      byListing.set(copy.id, {
        price: 5, ...copy, inBin: true, format: "Vinyl", media: "LP", genres: ["Classical/New Music"],
      });
    }
    inventory = [...byListing.values()].map(record => ({
      ...record,
      searchText: normalize([record.artist, record.title, record.catalog, ...record.genres].filter(Boolean).join(" ")),
    }));

    selected = new Set(inventory.filter(record => selected.has(record.id)).map(record => record.id));
    const genres = new Set(inventory.flatMap(record => record.genres));
    for (const value of [...genres].sort(collator.compare)) genre.add(new Option(value, value));
    updateMediaOptions();
    const picks = [
      ...catalogRecords.filter(record => record.format === "Vinyl" && record.file).slice(0, 2),
      ...listedRecords.filter(record => record.featured && record.file).slice(0, 1),
    ];
    featured.replaceChildren(...picks.map(record => coverImage(record, false)));
    render();
  } catch (error) {
    console.error(error);
    statusLine.textContent = "The collection could not be loaded. Refresh the page or browse on Discogs.";
  }
}

function updateMediaOptions() {
  const current = media.value;
  const options = new Set(inventory.filter(record => !format.value || record.format === format.value)
    .map(record => record.media).filter(Boolean));
  media.replaceChildren(new Option("All media", ""));
  for (const value of [...options].sort(collator.compare)) media.add(new Option(value, value));
  if (options.has(current)) media.value = current;
}

function changeSelection(list, add) {
  for (const record of list) {
    if (add) selected.add(record.id);
    else selected.delete(record.id);
  }
  try { localStorage.setItem(selectionKey, JSON.stringify([...selected])); } catch {}
  updateSelection();
  if (requests.open) renderRequests();
}

function updateSelection() {
  for (const button of records.querySelectorAll("[data-request-id]")) {
    const added = selected.has(Number(button.dataset.requestId));
    button.textContent = added ? "Added ✓ · Remove" : "Add to Request";
    button.setAttribute("aria-pressed", String(added));
  }
  openRequests.textContent = `View My Requests (${selected.size})`;
  selectVisible.disabled = visible.length === 0;
  const complete = visible.length > 0 && visible.every(record => selected.has(record.id));
  selectVisible.textContent = `${complete ? "Deselect" : "Select"} ${visible.length} results`;
}

function requestText(list, total) {
  const lines = list.map(record => {
    const price = typeof record.price === "number" ? dollars.format(record.price) : "Price on request";
    const link = record.listing || record.source;
    return `- ${record.artist} — ${record.title} (${record.media || record.format}) — ${price}${link ? `\n  ${link}` : ""}`;
  });
  return ["Hi Peter, I’d like to request these records:", ...lines, `Estimated merchandise subtotal: ${total}`,
    `Delivery preference: ${fulfillment.value}`, noteField.value.trim()].filter(Boolean).join("\n\n");
}

function renderRequests() {
  const list = inventory.filter(record => selected.has(record.id));
  const subtotal = dollars.format(list.reduce((sum, record) => sum + Math.round((record.price ?? 0) * 100), 0) / 100);
  document.querySelector("#request-items").replaceChildren(...list.map(record => {
    const item = document.createElement("li");
    const title = document.createElement("span");
    title.textContent = `${record.artist} — ${record.title} · ${typeof record.price === "number" ? dollars.format(record.price) : "Price on request"}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-request";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove ${record.title}`);
    remove.addEventListener("click", () => {
      changeSelection([record], false);
      (requests.querySelector(".remove-request") || requests.querySelector(".close")).focus();
    });
    item.append(title, remove);
    return item;
  }));
  document.querySelector("#request-total").textContent = list.length
    ? `Estimated subtotal ${subtotal}${list.some(record => typeof record.price !== "number") ? " plus items priced on request" : ""}`
    : "Your request basket is empty.";
  const contents = requestText(list, subtotal);
  const encoded = encodeURIComponent(contents);
  email.hidden = list.length === 0;
  copy.disabled = list.length === 0;
  download.disabled = list.length === 0;
  download.onclick = () => {
    const url = URL.createObjectURL(new Blob([contents], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "record-request.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  email.href = `mailto:peterbonos@gmail.com?subject=Record%20collection%20request&body=${encoded.length <= 6000 ? encoded : encodeURIComponent("Paste your copied record request here.")}`;
  const status = document.querySelector("#request-status");
  status.textContent = encoded.length > 6000 ? "For a large request, copy the list and paste it into your email draft." : "";
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(contents);
      status.textContent = "Request copied.";
    } catch {
      status.textContent = "Copy is unavailable. Use the email draft for shorter requests.";
    }
  };
}

search.addEventListener("input", render);
sort.addEventListener("change", render);
genre.addEventListener("change", render);
binFilter.addEventListener("change", () => {
  syncBinUrl();
  render();
});
media.addEventListener("change", render);
format.addEventListener("change", () => { updateMediaOptions(); render(); });
document.querySelector("#view-all").addEventListener("click", () => {
  search.value = "";
  binFilter.checked = false;
  syncBinUrl();
  format.value = "";
  media.value = "";
  genre.value = "";
  updateMediaOptions();
  render();
});
selectVisible.addEventListener("click", () => changeSelection(visible, !visible.every(record => selected.has(record.id))));
openRequests.addEventListener("click", () => { renderRequests(); requests.showModal(); });
fulfillment.addEventListener("change", renderRequests);
noteField.addEventListener("input", renderRequests);
loadCollection();
