"use strict";

// Everything in the editor is a local, in-memory draft until Publish.
// Uploaded photos are private library entries until published in a visible section.
const $ = selector => document.querySelector(selector);
const el = (tag, classes = "", text = "") => {
  const node = document.createElement(tag);
  node.className = classes;
  node.textContent = text;
  return node;
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(svg.namespaceURI, "use");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}
function action(title, glyph, run, classes = "outline", compact = false) {
  const button = el("button", classes);
  button.type = "button";
  if (glyph) button.append(icon(glyph));
  if (compact) {
    button.title = title;
    button.setAttribute("aria-label", title);
  } else {
    button.append(document.createTextNode(title));
  }
  button.addEventListener("click", run);
  return button;
}
function photo(source, alt = "", className = "") {
  const image = el("img", className);
  image.loading = "lazy";
  image.src = source;
  image.alt = alt;
  return image;
}

const sections = {
  overview: ["Overview", "grid", ""],
  hero: ["Home", "home", "Headline, player identity, hero artwork and buttons."],
  about: ["About", "user", "Update your story, player card and interests."],
  games: ["Games", "pad", "Manage game cards, details and gallery links."],
  services: ["Services", "layers", "Show the ways people can play or collaborate with you."],
  gallery: ["Gallery", "gallery", "Arrange screenshots, artwork and personal photos."],
  extras: ["Extra sections", "add", "Add stories, announcements or featured content above your gallery."],
  contact: ["Contact & social", "mail", "Edit public contact details. Your private delivery settings stay in Vercel."],
  library: ["Photo library", "folder", "Choose from original artwork and private uploads. Publish to display a new image."],
  brand: ["Site settings", "globe", "Logo, navigation, search metadata and footer credits."]
};
const collectionNames = {
  games: ["game", "gameSettings"], services: ["service", "serviceSettings"],
  gallery: ["photo", "gallerySettings"], extras: ["section", null]
};
const groups = {
  hero: [
    ["Hero artwork", "image mobileImage alt"],
    ["First impression", "eyebrow title accent username role intro"],
    ["Buttons", "primary primaryLink secondary secondaryLink"]
  ],
  brand: [
    ["Brand", "logo name accent"], ["Search & sharing", "pageTitle description"],
    ["Navigation", "navHome navGames navAbout navServices navGallery navContact"],
    ["Footer", "copyright credits acknowledgment"]
  ],
  about: [
    ["Profile", "enabled image alt tag name nameAccent"],
    ["Your story", "eyebrow title accent bio more interests button link"]
  ],
  contact: [
    ["Contact section", "enabled eyebrow title accent description"],
    ["Social profiles", "showSocials youtube instagram discord"],
    ["WhatsApp & public email", "whatsapp whatsappLabel chatIntro email"],
    ["Contact form", "nameLabel namePlaceholder emailLabel emailPlaceholder subjectLabel subjectPlaceholder messageLabel messagePlaceholder submitLabel deliveryHint successText"]
  ]
};
const labels = {
  enabled:"Show section", showSocials:"Show social icons", title:"Title", accent:"Purple text",
  pageTitle:"Browser title", name:"Name", acknowledgment:"Additional credits", eyebrow:"Small heading",
  image:"Photo", mobileImage:"Mobile photo", logo:"Logo & favicon", alt:"Describe this image for screen readers",
  tag:"Profile badge", nameAccent:"Profile highlight", more:"Second paragraph", bio:"Introduction",
  intro:"Introduction", interests:"Interests, separated by commas", role:"Role", username:"Gaming username",
  primary:"First button", primaryLink:"First destination", secondary:"Second button", secondaryLink:"Second destination",
  url:"Official website", button:"Button label", gallery:"Gallery", viewGallery:"View gallery button",
  officialSite:"Official site button", link:"Button destination", category:"Gallery filter", label:"Caption label",
  summary:"Card description", details:"Game details", icon:"Icon", all:"All filter", photos:"Photos filter",
  navHome:"Home", navGames:"Games", navServices:"Services", navAbout:"About", navGallery:"Gallery", navContact:"Contact",
  chatIntro:"Prefilled WhatsApp message", whatsapp:"WhatsApp number", whatsappLabel:"WhatsApp button",
  email:"Public draft email (optional)", deliveryHint:"Delivery note", successText:"Confirmation message",
  youtube:"YouTube URL", instagram:"Instagram URL", discord:"Discord invite URL", description:"Description"
};
const longFields = new Set(["acknowledgment", "bio", "more", "description", "summary", "details", "intro", "chatIntro", "successText"]);
const allowedSections = Object.keys(sections);
const cache = {
  page:null, published:null, photos:[], revision:0, updatedAt:null, schema:null, stock:[], icons:[],
  tab:"overview", item:null, dirty:false, saving:false, uploading:false
};
const workspace = $("#workspace");
const auth = $("#auth");
const dashboard = $("#dashboard");
const picker = $("#picker");
let choosePhoto;
let returnToEditor;
let noticeTimer;
let resendTimer;

function showNotice(message, failure = false) {
  const notice = $("#notice");
  notice.textContent = message;
  notice.classList.toggle("error", failure);
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, failure ? 7500 : 3700);
}
function confirmAction(title, message, label, danger = false) {
  const dialog = $("#confirm");
  $("#confirm-title").textContent = title;
  $("#confirm-info").textContent = message;
  $("#confirm-action").textContent = label;
  $("#confirm-action").className = danger ? "danger" : "primary";
  dialog.returnValue = "cancel";
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), {once:true});
  });
}

// Sign-in, saves and private image actions share the same-origin server API.
async function api(body) {
  const request = {cache:"no-store", mode:"same-origin", credentials:"same-origin", redirect:"error"};
  if (body) {
    request.method = "POST";
    request.headers = {"Content-Type":"application/json", "X-Ashish-Studio":"1"};
    request.body = JSON.stringify(body);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 40000);
  try {
    const response = await fetch("/api/studio", {...request, signal:controller.signal});
    const result = await response.json();
    if (response.status === 401) {
      if (picker.open) picker.close();
      returnToEditor = Boolean(cache.page);
      loginView();
    }
    if (!response.ok || !result.ok) throw new Error(result.error || "Couldn’t reach Studio. Please try again.");
    return result;
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError || error.name === "AbortError") {
      throw new Error("Couldn’t confirm the request. Check your connection and try again.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function loginView(code = false, message = "") {
  $("#splash").hidden = true;
  dashboard.hidden = true;
  auth.hidden = false;
  $("#auth-title").textContent = code ? "Check your inbox" : "Welcome back";
  $("#auth-info").textContent = code
    ? "If this is the owner’s address, a sign-in code is on its way. Use it here within 10 minutes."
    : "Sign in with the Gmail address connected to your portfolio.";
  $("#email-form").hidden = code;
  $("#code-form").hidden = !code;
  $("#login-feedback").textContent = message;
  if (code) {
    $("#access-code").value = "";
    $("#access-code").focus();
  }
}
function countdown() {
  clearInterval(resendTimer);
  const button = $("#send-again");
  let seconds = 60;
  button.disabled = true;
  button.textContent = `Resend in ${seconds}s`;
  resendTimer = setInterval(() => {
    seconds -= 1;
    button.textContent = seconds ? `Resend in ${seconds}s` : "Resend code";
    if (!seconds) {
      button.disabled = false;
      clearInterval(resendTimer);
    }
  }, 1000);
}
async function authRequest(action) {
  const feedback = $("#login-feedback");
  const buttons = [...auth.querySelectorAll("button")];
  buttons.forEach(button => { button.disabled = true; });
  feedback.textContent = action === "request" ? "Requesting code…" : "Checking code…";
  try {
    const data = await api(action === "request"
      ? {action, email:$("#owner-email").value.trim()}
      : {action, code:$("#access-code").value.trim()});
    if (action === "verify") enterStudio(data);
    else loginView(true, data.wait ? "Use the last code sent to this browser, or wait before requesting another." : "");
  } catch (error) {
    feedback.textContent = error.message;
  } finally {
    buttons.forEach(button => { button.disabled = false; });
    if (action === "request" && !$("#code-form").hidden) countdown();
  }
}
$("#email-form").addEventListener("submit", event => {
  event.preventDefault();
  authRequest("request");
});
$("#code-form").addEventListener("submit", event => {
  event.preventDefault();
  authRequest("verify");
});
$("#change-email").addEventListener("click", () => loginView());
$("#send-again").addEventListener("click", () => authRequest("request"));

function enterStudio(data) {
  if (!data.authenticated) {
    loginView(false, data.ready ? "" : "Owner sign-in needs the portfolio’s Gmail settings.");
    return;
  }
  clearInterval(resendTimer);
  $("#access-code").value = "";
  Object.assign(cache, {schema:data.schema, stock:data.stockImages, icons:data.icons, photos:data.photos});
  if (!returnToEditor || !cache.dirty) {
    cache.page = data.content;
    cache.published = structuredClone(data.content);
    cache.updatedAt = data.updatedAt;
    cache.revision = data.revision;
    cache.dirty = false;
  }
  $("#splash").hidden = true;
  auth.hidden = true;
  dashboard.hidden = false;
  const tab = returnToEditor ? cache.tab : location.hash.slice(1);
  returnToEditor = false;
  renderNav();
  navigate(allowedSections.includes(tab) ? tab : "overview");
}
$("#logout").addEventListener("click", async () => {
  if (cache.dirty && !await confirmAction("Sign out?", "Unpublished edits will be lost.", "Sign out", true)) return;
  try {
    await api({action:"logout"});
    cache.dirty = false;
    location.replace("/");
  } catch (error) {
    showNotice(error.message, true);
  }
});

function setMenu(show) {
  $("#sidebar").classList.toggle("open", show);
  $(".shade").hidden = !show;
  $(".open-menu").setAttribute("aria-expanded", String(show));
  $(".app-main").inert = show;
  if (show) $(".dismiss-menu").focus();
}
$(".open-menu").addEventListener("click", () => setMenu(true));
$(".dismiss-menu").addEventListener("click", () => setMenu(false));
$(".shade").addEventListener("click", () => setMenu(false));
window.matchMedia("(max-width: 880px)").addEventListener("change", () => setMenu(false));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && $("#sidebar").classList.contains("open")) {
    setMenu(false);
    $(".open-menu").focus();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" && !dashboard.hidden) {
    event.preventDefault();
    if (!document.querySelector("dialog[open]")) publish();
  }
});

function renderNav() {
  const tools = $("#tools");
  tools.replaceChildren();
  for (const [id, [name, glyph]] of Object.entries(sections)) {
    if (id === "hero" || id === "library") tools.append(el("p", "nav-label", id === "hero" ? "Portfolio" : "Manage"));
    const button = action(name, glyph, () => navigate(id), "nav-button");
    button.dataset.tab = id;
    tools.append(button);
  }
}
function navigate(tab, item = null, preserveScroll = false) {
  setMenu(false);
  cache.tab = tab;
  cache.item = item;
  $(".account strong").textContent = cache.page.hero.username || "Owner";
  history.replaceState(null, "", `#${tab}`);
  document.title = `${sections[tab][0]} | Ashish Studio`;
  document.querySelectorAll("[data-tab]").forEach(button => {
    if (button.dataset.tab === tab) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  workspace.replaceChildren();
  if (tab === "overview") overview();
  else if (tab === "library") renderLibrary();
  else if (item) editItem(tab, item);
  else if (collectionNames[tab]) collection(tab);
  else singleSection(tab);
  changeStatus();
  if (!preserveScroll) {
    window.scrollTo({top:0, behavior:"instant"});
    workspace.focus({preventScroll:true});
  }
}
function markDirty() {
  cache.dirty = true;
  changeStatus();
}
function changeStatus() {
  const status = $("#save-state");
  status.textContent = cache.saving ? "Publishing…" : cache.dirty ? "Unpublished edits" : "Up to date";
  status.classList.toggle("dirty", cache.dirty);
  $("#publish").disabled = !cache.dirty || cache.saving || cache.uploading;
  $("#discard").hidden = !cache.dirty;
  $("#discard").disabled = cache.saving;
  workspace.inert = cache.saving;
  $("#sidebar").inert = cache.saving;
}
window.addEventListener("beforeunload", event => {
  if (cache.dirty || cache.uploading) {
    event.preventDefault();
    event.returnValue = "";
  }
});
async function publish() {
  if (cache.saving || !cache.dirty || cache.uploading) return;
  if (!await confirmAction("Publish changes?", "All your current edits will replace the live portfolio. This includes removed items.", "Publish now")) return;
  cache.saving = true;
  changeStatus();
  try {
    const currentID = cache.item?.id;
    const result = await api({action:"publish", revision:cache.revision, content:cache.page});
    cache.page = result.content;
    cache.published = structuredClone(result.content);
    cache.revision = result.revision;
    cache.updatedAt = result.updatedAt;
    cache.dirty = false;
    const same = currentID ? cache.page[cache.tab]?.find(row => row.id === currentID) : null;
    navigate(cache.tab, same, true);
    showNotice("Published. Refresh your portfolio to see the changes.");
  } catch (error) {
    showNotice(error.message, true);
  } finally {
    cache.saving = false;
    changeStatus();
  }
}
$("#publish").addEventListener("click", publish);
$("#discard").addEventListener("click", async () => {
  if (!await confirmAction("Discard edits?", "Revert all unsaved changes. Files already uploaded will stay in your photo library.", "Discard edits", true)) return;
  cache.page = structuredClone(cache.published);
  cache.dirty = false;
  navigate(cache.tab);
  showNotice("Unpublished edits discarded.");
});

function pageHeader(title, description, control) {
  const head = el("header", "page-heading");
  const main = el("div");
  main.append(el("h1", "", title));
  if (description) main.append(el("p", "subtle", description));
  head.append(main);
  if (control) head.append(control);
  workspace.append(head);
}
function overview() {
  const page = cache.page;
  const updated = new Date(cache.updatedAt).toLocaleString(undefined, {dateStyle:"medium", timeStyle:"short"});
  pageHeader("Overview", `Last published ${updated}`);
  const feature = el("div", "site-cover");
  if (page.hero.image) feature.append(photo(page.hero.image));
  const caption = el("div", "site-cover-copy");
  const headline = el("h2", "", page.hero.title);
  headline.append(el("b", "", page.hero.accent));
  caption.append(el("p", "eyebrow", "Portfolio home"), headline, action("Edit home", "edit", () => navigate("hero"), "primary"));
  feature.append(caption);
  workspace.append(feature);
  const cards = el("div", "stats");
  for (const tab of ["games","services","gallery","library"]) {
    const [title, glyph] = sections[tab];
    const button = action("Manage " + title, null, () => navigate(tab), "stat panel", true);
    const qty = tab === "library" ? cache.photos.length : page[tab].length;
    button.removeAttribute("aria-label");
    const top = el("span", "stat-icon");
    top.append(icon(glyph));
    button.append(top, el("strong", "", qty), el("span", "", tab === "library" ? "Uploads" : title), icon("diagonal"));
    cards.append(button);
  }
  workspace.append(cards);
  const recent = el("div", "section-heading");
  recent.append(el("h2", "", "Gallery"), action("Add photo", "add", () => addItem("gallery"), "quiet"));
  workspace.append(recent);
  if (!page.gallery.length) {
    workspace.append(empty("No photos yet", "Add a screenshot or a personal photo."));
    return;
  }
  const row = el("div", "recent");
  page.gallery.slice(0,4).forEach(item => {
    const button = action("Edit " + item.title, null, () => navigate("gallery", item), "recent-shot", true);
    button.removeAttribute("aria-label");
    if (item.image) button.append(photo(item.image, item.alt));
    button.append(el("span", "", item.title || "Untitled"));
    row.append(button);
  });
  workspace.append(row);
}
function empty(title, message) {
  const node = el("div", "empty");
  node.append(icon("folder"), el("h3", "", title), el("p", "subtle", message));
  return node;
}

// Form builders reuse the server's list of fields and length limits.
function titleCase(value) {
  return value.replace(/([A-Z])/g, " $1").replace(/^./, char => char.toUpperCase());
}
function fieldFor(model, key, rule, section) {
  if (rule === "image") return imageField(model, key);
  const label = el("label", "field");
  const title = section === "hero" && key === "image" ? "Desktop artwork" : labels[key] || titleCase(key);
  label.append(el("span", "", title));
  const long = longFields.has(key);
  let input;
  if (key === "category" || rule === "icon") {
    input = el("select");
    const options = rule === "icon"
      ? cache.icons.map(glyph => [glyph, titleCase(glyph)])
      : [["photos",cache.page.gallerySettings.photos || "Photos"], ...cache.page.games.map(game => [game.id,game.title || "Untitled game"])];
    for (const [id,name] of options) input.append(new Option(name, id));
  } else if (long) {
    input = el("textarea");
    input.rows = ["details","bio","more","description"].includes(key) ? 5 : 3;
    label.classList.add("wide");
  } else {
    input = el("input");
    if (rule === "boolean") {
      label.classList.add("wide", "toggle");
      input.type = "checkbox";
      input.checked = model[key];
    } else if (rule === "phone") {
      input.type = "tel";
      input.placeholder = "Country code + number, digits only";
    } else if (rule === "email") {
      input.type = "email";
      input.placeholder = "Optional public address";
    } else if (rule === "url") {
      input.type = "url";
      input.placeholder = "https://…";
    } else if (rule === "link") {
      input.setAttribute("list", "internal-links");
      input.placeholder = "#gallery or https://…";
    } else {
      input.type = "text";
    }
  }
  if (typeof rule === "number") input.maxLength = rule;
  if (rule !== "boolean") input.value = model[key] || "";
  input.name = key;
  input.addEventListener("input", () => {
    model[key] = rule === "boolean" ? input.checked : input.value;
    markDirty();
  });
  label.append(input);
  if (["alt","pageTitle","successText","interests"].includes(key)) label.classList.add("wide");
  return label;
}
function imageField(model, key) {
  const group = el("div", "field image-field");
  group.append(el("span", "", key === "image" && cache.tab === "hero" ? "Desktop artwork" : labels[key]));
  const preview = el("div", "img-preview");
  function update() {
    preview.replaceChildren();
    if (model[key]) preview.append(photo(model[key], "Selected artwork"));
    else preview.append(icon("gallery"), el("span", "", "No photo selected"));
    remove.hidden = !model[key];
  }
  const select = action("Choose photo", "gallery", () => openPicker(source => {
    model[key] = source;
    update();
    markDirty();
  }), "outline");
  const remove = action("Remove photo", "trash", () => {
    model[key] = "";
    update();
    markDirty();
  },"square delete",true);
  const controls = el("div", "image-controls");
  controls.append(select, remove);
  group.append(preview, controls);
  update();
  return group;
}
function group(title, model, fields, schema, section, collapsible = false) {
  const block = el(collapsible ? "details" : "section", "panel field-block");
  block.append(el(collapsible ? "summary" : "h2", "", title));
  const grid = el("div", "field-grid");
  for (const key of fields) {
    if (key === "id") continue;
    grid.append(fieldFor(model, key, schema[key], section));
  }
  block.append(grid);
  return block;
}
function singleSection(tab) {
  const [name,, description] = sections[tab];
  pageHeader(name, description);
  for (const [heading, fields] of groups[tab]) {
    workspace.append(group(heading, cache.page[tab], fields.split(" "), cache.schema[tab], tab));
  }
}
function collection(tab) {
  const [singular, settings] = collectionNames[tab];
  const [name,,description] = sections[tab];
  const entries = cache.page[tab];
  pageHeader(name, description, action("Add " + singular, "add", () => addItem(tab), "primary"));
  if (settings) {
    const schema = cache.schema[settings];
    const state = cache.page[settings].enabled ? "Section settings" : "Section settings · Hidden";
    workspace.append(group(state, cache.page[settings], Object.keys(schema), schema, settings, true));
  }
  if (!entries.length) {
    workspace.append(empty("No items yet", `Choose Add ${singular} to get started.`));
    return;
  }
  const grid = el("div", tab === "gallery" ? "gallery-items" : "entries");
  entries.forEach((item, index) => {
    const row = el("article", "panel entry");
    const edit = () => navigate(tab, item);
    const main = action(`Edit ${item.title || singular}`, null, edit, "entry-main", true);
    main.removeAttribute("aria-label");
    const thumb = el("span", "thumb");
    if (item.image) thumb.append(photo(item.image, item.alt));
    else thumb.append(icon(item.icon || sections[tab][1]));
    const info = el("span", "entry-copy");
    info.append(el("strong", "", item.title || "Untitled " + singular),
      el("small", "", item.label || item.genre || item.description || "Edit details"));
    main.append(thumb, info);
    const controls = el("div", "entry-actions");
    const up = action("Move up", "up", () => reorder(tab,index,-1), "square", true);
    const down = action("Move down", "down", () => reorder(tab,index,1), "square", true);
    up.disabled = index === 0;
    down.disabled = index === entries.length-1;
    controls.append(up, down, action("Edit", "edit", edit, "square edit", true),
      action("Delete", "trash", () => removeItem(tab,item), "square delete", true));
    row.append(main, controls);
    grid.append(row);
  });
  workspace.append(grid);
}
function reorder(tab, index, move) {
  const entries = cache.page[tab];
  const dest = index + move;
  if (dest < 0 || dest >= entries.length) return;
  [entries[dest], entries[index]] = [entries[index], entries[dest]];
  markDirty();
  navigate(tab, null, true);
  const moved = workspace.querySelectorAll(".entry")[dest];
  moved.querySelector(".entry-main").focus({preventScroll:true});
  moved.scrollIntoView({block:"nearest"});
}
function addItem(tab) {
  const [fields, max] = cache.schema[tab];
  if (cache.page[tab].length >= max) {
    showNotice(`You can have up to ${max} ${tab} items.`, true);
    return;
  }
  const entry = Object.fromEntries(Object.keys(fields).map(key => [key, ""]));
  entry.id = "entry-" + crypto.randomUUID();
  if (tab === "gallery") entry.category = "photos";
  if (tab === "services") entry.icon = "pad";
  cache.page[tab].push(entry);
  markDirty();
  navigate(tab, entry);
}
async function removeItem(tab, item) {
  const type = collectionNames[tab][0];
  const note = tab === "games" ? " Related gallery images will move to Photos." : "";
  if (!await confirmAction(`Delete this ${type}?`, `“${item.title || "Untitled"}” will disappear after you publish.${note}`, "Delete", true)) return;
  cache.page[tab] = cache.page[tab].filter(row => row.id !== item.id);
  if (tab === "games") {
    cache.page.gallery.forEach(shot => {
      if (shot.category === item.id) shot.category = "photos";
    });
  }
  markDirty();
  navigate(tab);
}
function editItem(tab, item) {
  const [name] = sections[tab];
  const [itemType] = collectionNames[tab];
  const back = () => navigate(tab);
  workspace.append(action("Back to " + name.toLowerCase(), "left", back, "quiet back"));
  pageHeader(item.title || `Add ${itemType}`, "Changes are kept in this draft until you publish.",
    action("Delete", "trash", () => removeItem(tab, item), "outline delete"));
  const fields = cache.schema[tab][0];
  const keys = Object.keys(fields);
  workspace.append(group("Details", item, keys.filter(key => !["image","alt"].includes(key)), fields, tab));
  if (keys.includes("image")) workspace.append(group("Artwork", item, ["image","alt"], fields, tab));
  workspace.append(action("Done editing", "check", back, "primary"));
}

// Keep original assets read-only, with an explicit delete operation for uploads.
const pathFor = file => `/api/media?id=${file.id}`;
function mediaGrid(selectImage, filter = "") {
  const block = el("div", "media-sections");
  const drafts = JSON.stringify(cache.page);
  const published = JSON.stringify(cache.published);
  const wanted = filter.trim().toLowerCase();
  const sources = [
    ["Your uploads",cache.photos.map(file => ({source:pathFor(file), name:file.name, id:file.id}))],
    ["Original artwork",cache.stock.map(source => ({source,name:titleCase(source.split("/").pop().split(".")[0].replaceAll("-", " "))}))]
  ];
  for (const [title, items] of sources) {
    const matching = items.filter(item => item.name.toLowerCase().includes(wanted));
    if (wanted && !matching.length) continue;
    block.append(el("h3", "", `${title} · ${matching.length}`));
    if (!matching.length) {
      block.append(empty("No uploads yet", "Choose Upload to add photos from your device."));
      continue;
    }
    const grid = el("div", "media-grid");
    for (const item of matching) {
      const card = el("article", "photo-card");
      const inUse = drafts.includes(item.source) || published.includes(item.source);
      const show = selectImage
        ? action("Choose " + item.name, null, () => selectImage(item.source), "photo-choice", true)
        : el("div", "photo-choice");
      show.append(photo(item.source), el("span", "", item.name));
      card.append(show);
      if (!selectImage) {
        const controls = el("div", "photo-options");
        controls.append(el("small", "", inUse ? "In use" : item.id ? "Private" : "Original"));
        const add = action("Add to gallery", "add", () => {
          if (cache.page.gallery.length >= cache.schema.gallery[1]) {
            showNotice("Gallery is full.", true);
            return;
          }
          addItem("gallery");
          cache.item.image = item.source;
          cache.item.title = item.name.replace(/\.[^.]+$/, "").slice(0,96);
          navigate("gallery", cache.item);
        }, "square", true);
        controls.append(add);
        if (item.id) {
          const remove = action("Delete uploaded photo", "trash", () => deleteUpload(item), "square delete", true);
          if (inUse) remove.title = "Remove all references and publish before deleting";
          remove.disabled = inUse;
          controls.append(remove);
        }
        card.append(controls);
      }
      grid.append(card);
    }
    block.append(grid);
  }
  if (!block.childElementCount) block.append(empty("No matches", "Try a different photo name."));
  return block;
}
function renderLibrary() {
  pageHeader("Photo library", sections.library[2], action("Upload", "upload", () => selectFiles(true), "primary"));
  const used = (cache.photos.reduce((total,photo) => total + photo.size, 0) / 1048576).toFixed(1);
  const row = el("div", "library-status");
  const search = el("input");
  search.type = "search";
  search.setAttribute("aria-label", "Search photos");
  search.placeholder = "Search photos…";
  row.append(search, el("span", "subtle", `${used} of 150 MB used`));
  const content = el("div");
  content.append(mediaGrid(null));
  search.addEventListener("input", () => content.replaceChildren(mediaGrid(null, search.value)));
  workspace.append(row, content);
}
function openPicker(onSelect) {
  choosePhoto = source => {
    onSelect(source);
    picker.close();
  };
  $("#picker-feedback").textContent = "";
  $("#picker-grid").replaceChildren(mediaGrid(choosePhoto));
  picker.showModal();
  picker.scrollTop = 0;
}
$("#close-picker").addEventListener("click", () => picker.close());
picker.addEventListener("close", () => { choosePhoto = null; });
$("#upload-new").addEventListener("click", () => selectFiles(false));
function selectFiles(multiple) {
  if (cache.uploading) return;
  const input = $("#upload-input");
  input.value = "";
  input.multiple = multiple;
  input.click();
}
async function optimize(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20000000) {
    throw new Error("Choose a JPG, PNG or WebP image smaller than 20 MB.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    // Canvas encoding strips camera metadata and converts large shots to web-sized files.
    const canvas = document.createElement("canvas");
    const ratio = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width*ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height*ratio));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.73, 0.58]) {
      const webp = canvas.toDataURL("image/webp", quality);
      if (webp.startsWith("data:image/webp;base64,") && webp.length <= 2600000) return webp.split(",")[1];
    }
    throw new Error("This photo is too large after compression. Try a smaller one.");
  } finally {
    bitmap.close();
  }
}
$("#upload-input").addEventListener("change", async event => {
  const files = Array.from(event.target.files);
  if (!files.length || cache.uploading) return;
  const single = choosePhoto;
  cache.uploading = true;
  changeStatus();
  $("#upload-new").disabled = true;
  let total = 0;
  try {
    for (const file of files) {
      const feedback = `Uploading ${total+1} of ${files.length}…`;
      if (picker.open) $("#picker-feedback").textContent = feedback;
      else showNotice(feedback);
      const data = await optimize(file);
      const result = await api({action:"upload", name:file.name, data});
      cache.photos.unshift(result.photo);
      total += 1;
      if (single && choosePhoto === single) single(pathFor(result.photo));
    }
    showNotice(total === 1 ? "Photo uploaded." : `${total} photos uploaded.`);
  } catch (error) {
    if (picker.open) $("#picker-feedback").textContent = error.message;
    else showNotice(error.message, true);
  } finally {
    cache.uploading = false;
    $("#upload-new").disabled = false;
    changeStatus();
    if (!dashboard.hidden && cache.tab === "library") navigate("library", null, true);
  }
});
async function deleteUpload(file) {
  if (!await confirmAction("Permanently delete photo?", `${file.name} will be removed from the library immediately. This can't be undone.`, "Delete photo", true)) return;
  try {
    await api({ action:"removePhoto", id:file.id });
    cache.photos = cache.photos.filter(item => item.id !== file.id);
    navigate("library", null, true);
    showNotice("Photo deleted.");
  } catch (error) {
    showNotice(error.message, true);
  }
}

const links = el("datalist");
links.id = "internal-links";
["#home","#games","#about","#services","#gallery","#contact"].forEach(value => links.append(new Option(value,value)));
document.body.append(links);
api().then(enterStudio).catch(error => loginView(false, error.message));
