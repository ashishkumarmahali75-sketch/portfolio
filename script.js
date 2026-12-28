"use strict";

/* Edit these public details before sharing. Never put API keys in this file.
   Empty fields leave platform searches and recipient pickers in place. */
const CONTACT = {
  email: "",     // Optional public mailto address, not the private delivery setting
  whatsapp: "",  // International number, including country code, without the +
  youtube: "",   // Full https://www.youtube.com/@... URL
  instagram: "", // Full https://www.instagram.com/... URL
  discord: ""    // Full https://discord.gg/... invite URL
};

const GAMES = {
  "free-fire": {
    site: "https://ff.garena.com/en/",
    description: "On Bermuda I like to land near Clock Tower, gear up quickly and rotate before the zone forces us out. The best rounds are the ones where a well-timed gloo wall gives the whole squad another chance."
  },
  minecraft: {
    site: "https://www.minecraft.net/",
    description: "A new seed, a cherry grove and a sketch for a hillside base are enough to keep me busy for a weekend. I like building in survival so that every material has a story behind it."
  },
  valorant: {
    site: "https://playvalorant.com/",
    description: "I enjoy the small decisions that swing a round: when to smoke an angle, hold a flank or take a site together. A coordinated retake on Ascent is one of my favorite ways to win."
  }
};

// Start fetching as early as possible, but keep the original HTML usable in
// a file preview, on Live Server, or during a temporary database outage.
const publishedPortfolio = (async () => {
  if (location.protocol !== "https:") return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch("/api/site", { cache: "no-store", signal: controller.signal });
    if (response.ok) return await response.json();
  } catch {
    // The bundled starter content remains available offline.
  } finally {
    clearTimeout(timer);
  }
  return null;
})();

// User-authored values are assigned as text, never interpreted as HTML.
function displayPortfolio(page) {
  const data = page.content;
  const { brand, hero, about, contact, gameSettings, gallerySettings, serviceSettings } = data;
  const one = selector => document.querySelector(selector);
  const many = selector => [...document.querySelectorAll(selector)];
  const create = (tag, className = "", text = "") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    return element;
  };
  function text(element, value) {
    const label = typeof element === "string" ? one(element) : element;
    label.textContent = value;
    label.hidden = !value;
  }
  function label(element, value) {
    const node = typeof element === "string" ? one(element) : element;
    const existing = [...node.childNodes].find(child => child.nodeType === 3 && child.nodeValue.trim());
    if (existing) existing.nodeValue = ` ${value} `;
    else node.append(document.createTextNode(value));
    node.hidden = !value;
  }
  function heading(element, value, accent) {
    const node = typeof element === "string" ? one(element) : element;
    node.replaceChildren(document.createTextNode(value));
    if (accent) node.append(document.createTextNode(" "), create("span", "", accent));
    node.hidden = !(value || accent);
  }
  function image(element, source, alt) {
    element.hidden = !source;
    if (source) element.src = source;
    else element.removeAttribute("src");
    element.alt = alt || "";
  }
  function button(element, value, href) {
    const node = typeof element === "string" ? one(element) : element;
    label(node, value);
    if (!href || !value) {
      node.hidden = true;
      return;
    }
    node.href = href;
    if (href.startsWith("https://")) {
      node.target = "_blank";
      node.rel = "noopener noreferrer";
    } else if (one(href)?.hidden) {
      node.hidden = true;
    }
  }

  document.title = brand.pageTitle;
  one('meta[name="description"]').content = brand.description;
  one('meta[property="og:title"]').content = brand.pageTitle;
  one('meta[property="og:description"]').content = brand.description;
  if (hero.image) one('meta[property="og:image"]').content = new URL(hero.image, location.href).href;
  one('meta[property="og:image:alt"]').content = hero.alt;
  if (brand.logo) {
    const favicon = one('link[rel="icon"]');
    favicon.href = brand.logo;
    favicon.removeAttribute("type");
  }
  many(".brand").forEach(node => {
    const title = `${brand.name} ${brand.accent}`.trim();
    node.setAttribute("aria-label", `${title} home`);
    node.querySelector("span").replaceChildren(`${brand.name} `, create("b", "", brand.accent));
    node.classList.toggle("long-name", title.length > 16);
  });
  many(".brand img, .profile-tag img, .loader img").forEach(node => image(node, brand.logo, ""));
  const footer = one(".footer-inner p");
  footer.replaceChildren("© ", create("span"), ` ${brand.copyright}`);
  footer.firstElementChild.id = "year";
  text(".credits-link", brand.credits || "Credits & notices");
  if (brand.acknowledgment) one(".credits-dialog .modal-body").append(create("p", "", brand.acknowledgment));

  const visible = {
    home: true, games: gameSettings.enabled && data.games.length,
    about: about.enabled, services: serviceSettings.enabled && data.services.length,
    gallery: gallerySettings.enabled && data.gallery.length, contact: contact.enabled
  };
  for (const [id, enabled] of Object.entries(visible)) {
    one(`#${id}`).hidden = !enabled;
    const name = brand[`nav${id[0].toUpperCase()}${id.slice(1)}`];
    many(`.nav-links a[href="#${id}"], .header-contact[href="#${id}"]`).forEach(link => {
      if (name) label(link, name);
      link.hidden = !enabled || !name;
    });
  }
  label(".welcome", hero.eyebrow.toUpperCase());
  text(".hero-word", hero.title.toUpperCase());
  text(".hero-word.gradient-text", hero.accent.toUpperCase());
  text(".identity strong", hero.username);
  text(".identity span", hero.role);
  one(".identity").hidden = !hero.username && !hero.role;
  text(".hero-description", hero.intro);
  button(".hero-actions .btn-primary", hero.primary, hero.primaryLink);
  button(".hero-actions .btn-outline", hero.secondary, hero.secondaryLink);
  one(".scroll-cue").hidden = !visible.games;
  one(".hero-art").hidden = !hero.image && !hero.mobileImage;
  one(".hero").classList.toggle("no-art", one(".hero-art").hidden);
  one(".hero-art source").srcset = hero.mobileImage || hero.image;
  image(one(".hero-art img"), hero.image || hero.mobileImage, hero.alt);

  // Keep even an unusually long player name within the hero's column.
  function fitHeadline() {
    const words = many(".hero-word");
    const width = one(".hero-copy").clientWidth;
    words.forEach(word => word.style.removeProperty("font-size"));
    const max = Math.max(...words.map(word => word.offsetWidth));
    if (max > width) {
      const size = parseFloat(getComputedStyle(words[0]).fontSize) * width / max;
      words.forEach(word => { word.style.fontSize = `${Math.max(23, size)}px`; });
    }
  }
  document.fonts.ready.then(fitHeadline);
  window.addEventListener("resize", fitHeadline);

  heading("#games-title", gameSettings.title, gameSettings.accent);
  const gameCard = one(".game-card");
  const gameGrid = one(".game-grid");
  gameGrid.replaceChildren();
  data.games.forEach(game => {
    const card = gameCard.cloneNode(true);
    image(card.querySelector("img"), game.image, game.alt || game.title);
    card.querySelector(".game-cover").hidden = !game.image;
    text(card.querySelector(".game-type"), game.genre);
    text(card.querySelector("h3"), game.title);
    text(card.querySelector("p"), game.summary);
    const action = card.querySelector("button");
    const actionName = gameSettings.button || "Game details";
    action.dataset.game = game.id;
    action.setAttribute("aria-label", `${actionName}: ${game.title}`);
    label(action, actionName);
    GAMES[game.id] = {
      site: game.url, description: game.details || game.summary,
      hasGallery: Boolean(visible.gallery && data.gallery.some(shot => shot.category === game.id))
    };
    gameGrid.append(card);
  });
  label("#detail-gallery", gameSettings.viewGallery || "View gallery");
  label("#detail-site", gameSettings.officialSite || "Official site");

  label(".bio .eyebrow", about.eyebrow);
  heading("#about-title", about.title, about.accent);
  const [firstBio, secondBio] = many(".bio p");
  text(firstBio, about.bio);
  text(secondBio, about.more);
  image(one(".profile > img"), about.image, about.alt);
  one(".profile").hidden = !about.image;
  one(".about .split").classList.toggle("no-profile", !about.image);
  text(".profile-tag small", about.tag);
  heading(".profile-tag strong", about.name, about.nameAccent);
  one(".profile-tag").hidden = !about.tag && !about.name && !about.nameAccent;
  const interests = one(".interests");
  const samples = many(".interests li");
  interests.replaceChildren();
  about.interests.split(",").map(item => item.trim()).filter(Boolean).forEach((value, index) => {
    const chip = samples[index % samples.length].cloneNode(true);
    label(chip, value);
    interests.append(chip);
  });
  interests.hidden = !interests.childElementCount;
  button(".bio .text-action", about.button, about.link);

  text(".services .eyebrow", serviceSettings.eyebrow);
  heading("#services-title", serviceSettings.title, serviceSettings.accent);
  const serviceCard = one(".service-card");
  const serviceGrid = one(".service-grid");
  serviceGrid.replaceChildren();
  data.services.forEach(service => {
    const card = serviceCard.cloneNode(true);
    card.querySelector("use").setAttribute("href", `#i-${service.icon}`);
    text(card.querySelector("h3"), service.title);
    text(card.querySelector("p"), service.description);
    serviceGrid.append(card);
  });

  // Extra editorial blocks are optional and may contain text, a photo and a link.
  if (data.extras.length) {
    const container = create("div", "container feature-grid");
    for (const block of data.extras) {
      const article = create("article", "glass feature");
      if (block.image) {
        const photo = create("img");
        photo.loading = "lazy";
        image(photo, block.image, block.alt);
        article.append(photo);
      }
      const section = create("div");
      const title = create("h2", "section-title");
      heading(title, block.title, block.accent);
      section.append(title);
      if (block.description) section.append(create("p", "", block.description));
      if (block.button && block.link) {
        const action = create("a", "text-action");
        button(action, block.button, block.link);
        section.append(action);
      }
      article.append(section);
      article.setAttribute("data-reveal", "");
      container.append(article);
    }
    one("#gallery").before(container);
  }

  heading("#gallery-title", gallerySettings.title, gallerySettings.accent);
  const filterBar = one(".filters");
  const categories = [["all", gallerySettings.all || "All"],
    ...data.games.map(game => [game.id, game.title]), ["photos", gallerySettings.photos || "Photos"]];
  filterBar.replaceChildren();
  for (const [id, title] of categories) {
    if (id !== "all" && !data.gallery.some(shot => shot.category === id)) continue;
    const button = create("button", "", title);
    button.type = "button";
    button.dataset.filter = id;
    button.setAttribute("aria-pressed", String(id === "all"));
    filterBar.append(button);
  }
  const shot = one(".shot");
  const galleryGrid = one(".gallery-grid");
  galleryGrid.replaceChildren();
  data.gallery.forEach(item => {
    const tile = shot.cloneNode(true);
    tile.dataset.category = data.games.some(game => game.id === item.category) ? item.category : "photos";
    image(tile.querySelector("img"), item.image, item.alt || item.title);
    text(tile.querySelector("small"), item.label);
    text(tile.querySelector("strong"), item.title);
    galleryGrid.append(tile);
  });

  Object.assign(CONTACT, contact);
  many(".socials").forEach(row => { row.hidden = !contact.showSocials; });
  text(".contact-info .eyebrow", contact.eyebrow);
  heading("#contact-title", contact.title, contact.accent);
  text(".contact-info p", contact.description);
  for (const field of ["name", "email", "subject", "message"]) {
    const name = contact[`${field}Label`];
    if (name) text(`label[for="${field}"]`, name);
    one(`#${field}`).placeholder = contact[`${field}Placeholder`];
  }
  rootElement.dataset.revision = page.revision;
}

const rootElement = document.documentElement;
const themeKey = "ashish-gamers.theme";
rootElement.classList.add("js");

// Local files and some privacy modes block storage. The toggle still works in memory.
try {
  if (localStorage.getItem(themeKey) === "light") rootElement.dataset.theme = "light";
} catch {
  // Start in the default dark theme.
}

document.addEventListener("DOMContentLoaded", async () => {
  const page = await publishedPortfolio;
  if (page?.content) displayPortfolio(page);
  const select = selector => document.querySelector(selector);
  const selectAll = selector => [...document.querySelectorAll(selector)];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const themeButton = select(".theme-toggle");
  const header = select(".site-header");
  const nav = select("#navigation");
  const menuButton = select(".menu-toggle");
  const backTop = select(".back-top");
  const sections = selectAll("main > section[id]:not([hidden])");
  const links = selectAll(".nav-links a, .header-contact");

  select("#year").textContent = new Date().getFullYear();

  // Do not gate the entire page on the lazy-loaded gallery.
  const finishLoading = () => rootElement.classList.add("ready");
  if (reduceMotion.matches || window.location.hash) finishLoading();
  else window.setTimeout(finishLoading, 460);

  function updateThemeButton() {
    const dark = rootElement.dataset.theme === "dark";
    const label = `Switch to ${dark ? "light" : "dark"} mode`;
    themeButton.setAttribute("aria-label", label);
    themeButton.title = label;
    select('meta[name="theme-color"]').content = dark ? "#07060c" : "#f7f5fc";
  }

  themeButton.addEventListener("click", () => {
    rootElement.dataset.theme = rootElement.dataset.theme === "dark" ? "light" : "dark";
    updateThemeButton();
    try {
      localStorage.setItem(themeKey, rootElement.dataset.theme);
    } catch {
      // The selected theme will last until this page is closed.
    }
  });
  updateThemeButton();

  // The collapsed menu is a disclosure, not a modal. Escape returns to its button.
  function setMenu(open) {
    nav.classList.toggle("open", open);
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (open) nav.querySelector("a").focus({ preventScroll: true });
  }

  menuButton.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  header.addEventListener("click", event => {
    if (event.target.closest("a")) setMenu(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && nav.classList.contains("open")) {
      setMenu(false);
      menuButton.focus();
    }
  });
  function closeOutside(event) {
    if (!header.contains(event.target) && nav.classList.contains("open")) setMenu(false);
  }
  document.addEventListener("pointerdown", closeOutside);
  document.addEventListener("focusin", closeOutside);
  window.matchMedia("(max-width: 940px)").addEventListener("change", () => setMenu(false));

  // Limit scroll work to one update per animation frame.
  let activeSection = "";
  let scrollPending = false;
  function refreshNavigation() {
    const mark = header.offsetHeight + Math.min(140, window.innerHeight * 0.24);
    const nearEnd = window.scrollY + window.innerHeight >= rootElement.scrollHeight - 3;
    let current = sections[0];
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= mark || nearEnd) current = section;
    }
    if (current.id !== activeSection) {
      activeSection = current.id;
      links.forEach(link => {
        if (link.hash === `#${activeSection}`) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    }
    backTop.hidden = window.scrollY < 450;
    scrollPending = false;
  }
  function scheduleNavigation() {
    if (!scrollPending) window.requestAnimationFrame(refreshNavigation);
    scrollPending = true;
  }
  window.addEventListener("scroll", scheduleNavigation, { passive: true });
  window.addEventListener("resize", scheduleNavigation);
  refreshNavigation();

  // Only hide elements below the fold. Everything stays visible without this API.
  if ("IntersectionObserver" in window && !reduceMotion.matches) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.remove("reveal-wait");
        entry.target.classList.add("reveal-in");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px 80px" });
    selectAll("[data-reveal]").forEach(element => {
      if (element.getBoundingClientRect().top < window.innerHeight) return;
      element.classList.add("reveal-wait");
      observer.observe(element);
    });
    document.addEventListener("focusin", event => {
      event.target.closest(".reveal-wait")?.classList.remove("reveal-wait");
    });
  }

  // Shared dialog behavior. Native <dialog> restores focus and supports Escape.
  selectAll("dialog").forEach(dialog => {
    dialog.querySelector(".dialog-close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    });
  });
  select(".credits-link").addEventListener("click", () => select(".credits-dialog").showModal());

  const gameDialog = select(".game-dialog");
  const detailGallery = select("#detail-gallery");
  selectAll("[data-game]").forEach(button => {
    button.addEventListener("click", () => {
      const game = GAMES[button.dataset.game];
      const card = button.closest(".game-card");
      select("#detail-title").textContent = card.querySelector("h3").textContent;
      select("#detail-genre").textContent = card.querySelector(".game-type").textContent;
      const image = card.querySelector("img");
      select(".detail-image").hidden = image.hidden;
      if (!image.hidden) select(".detail-image").src = image.src;
      detailGallery.hidden = game.hasGallery === false;
      select("#detail-site").hidden = !game.site;
      select("#detail-description").textContent = game.description;
      select("#detail-site").href = game.site;
      detailGallery.dataset.category = button.dataset.game;
      gameDialog.showModal();
      gameDialog.scrollTop = 0;
    });
  });
  detailGallery.addEventListener("click", () => {
    gameDialog.close();
    filterGallery(detailGallery.dataset.category);
  });

  // Gallery filters also define the set of images navigable inside the lightbox.
  const filters = selectAll("[data-filter]");
  const shots = selectAll(".shot");
  const lightbox = select(".lightbox");
  const fullImage = select(".lightbox-image");
  let visibleShots = shots;
  let imageIndex = 0;

  function filterGallery(category) {
    filters.forEach(filter => {
      filter.setAttribute("aria-pressed", String(filter.dataset.filter === category));
    });
    shots.forEach(shot => {
      shot.hidden = category !== "all" && shot.dataset.category !== category;
    });
    visibleShots = shots.filter(shot => !shot.hidden);
    select("#filter-status").textContent = `${visibleShots.length} images shown.`;
    scheduleNavigation();
  }
  filters.forEach(button => {
    button.addEventListener("click", () => filterGallery(button.dataset.filter));
  });

  function showImage(index) {
    imageIndex = (index + visibleShots.length) % visibleShots.length;
    const shot = visibleShots[imageIndex];
    const thumbnail = shot.querySelector("img");
    fullImage.src = thumbnail.src;
    fullImage.alt = thumbnail.alt;
    const category = shot.querySelector("small").textContent;
    const title = shot.querySelector("strong").textContent;
    select(".lightbox-title").textContent = category ? `${category} — ${title}` : title;
    select(".lightbox-counter").textContent = `${imageIndex + 1} / ${visibleShots.length}`;
  }
  shots.forEach(shot => {
    shot.addEventListener("click", () => {
      showImage(visibleShots.indexOf(shot));
      lightbox.showModal();
    });
  });
  select(".previous").addEventListener("click", () => showImage(imageIndex - 1));
  select(".next").addEventListener("click", () => showImage(imageIndex + 1));
  lightbox.addEventListener("keydown", event => {
    if (event.key === "ArrowRight") showImage(imageIndex + 1);
    if (event.key === "ArrowLeft") showImage(imageIndex - 1);
  });

  let touchStart;
  lightbox.addEventListener("touchstart", event => {
    touchStart = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  lightbox.addEventListener("touchend", event => {
    if (!touchStart) return;
    const dx = event.changedTouches[0].clientX - touchStart.clientX;
    const dy = event.changedTouches[0].clientY - touchStart.clientY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      showImage(imageIndex + (dx < 0 ? 1 : -1));
    }
    touchStart = null;
  });

  // Missing social URLs intentionally fall back to platform searches, not guessed accounts.
  selectAll("[data-social]").forEach(link => {
    const destination = CONTACT[link.dataset.social].trim();
    if (!destination.startsWith("https://")) return;
    link.href = destination;
    const label = link.title.replace("Search for ", "");
    link.title = label;
    link.setAttribute("aria-label", label);
  });

  const number = CONTACT.whatsapp.replace(/\D/g, "");
  const phone = /^[1-9]\d{6,14}$/.test(number) ? number : "";
  const recipient = CONTACT.email.trim();
  const whatsappLink = text => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  const chatLink = select(".whatsapp-link");
  chatLink.href = whatsappLink(CONTACT.chatIntro || "Hey Ashish YT! I found your gaming portfolio.");
  if (phone) chatLink.querySelector("span").textContent = CONTACT.whatsappLabel || "Chat on WhatsApp";

  // On HTTPS, ask only whether delivery is enabled. Never fetch account details.
  const form = select("#contact-form");
  const fields = [...form.querySelectorAll(".field input, .field textarea")];
  const draft = select(".draft-dialog");
  const preview = select("#draft-content");
  const copyStatus = select("#copy-status");
  const submit = form.querySelector("button[type=submit]");
  const submitLabel = submit.querySelector("span");
  const deliveryHint = select("#delivery-hint");
  const status = select("#contact-status");
  let directDelivery = false;
  let sending = false;
  form.noValidate = true;

  function report(message, state) {
    status.dataset.state = state;
    status.textContent = message;
  }

  async function checkDelivery() {
    if (window.location.protocol === "https:") {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 10000);
      try {
        const result = await fetch(form.action, {
          cache: "no-store",
          mode: "same-origin",
          signal: controller.signal
        });
        directDelivery = result.ok && (await result.json()).enabled === true;
      } catch {
        directDelivery = false;
      } finally {
        window.clearTimeout(timeout);
      }
    }
    if (directDelivery) {
      submitLabel.textContent = CONTACT.submitLabel || "Send message";
      deliveryHint.textContent = CONTACT.deliveryHint || "Sends directly to Ashish’s inbox.";
    } else if (window.location.protocol === "https:") {
      deliveryHint.textContent = "Direct delivery is offline. You can still prepare a draft.";
    }
    submit.disabled = false;
  }
  checkDelivery();

  function validate(field) {
    const value = field.value.trim();
    let error = "";
    if (!value) {
      error = `Please enter your ${field.name}.`;
    } else if (field.type === "email" && (field.validity.typeMismatch || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))) {
      error = "Enter a valid email address, like you@example.com.";
    } else if (value.length < field.minLength) {
      error = `Use at least ${field.minLength} characters.`;
    }
    field.setAttribute("aria-invalid", String(Boolean(error)));
    select(`#${field.id}-error`).textContent = error;
    return !error;
  }
  fields.forEach(field => {
    field.addEventListener("blur", () => validate(field));
    field.addEventListener("input", () => {
      if (field.getAttribute("aria-invalid") === "true") validate(field);
    });
  });

  async function sendMessage(values) {
    sending = true;
    submit.disabled = true;
    submitLabel.textContent = "Sending…";
    form.setAttribute("aria-busy", "true");
    fields.forEach(field => { field.readOnly = true; });
    report("Sending your message…", "pending");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        mode: "same-origin",
        redirect: "error",
        signal: controller.signal,
        body: JSON.stringify({ ...values, website: form.elements.website.value })
      });
      if (response.ok && (await response.json()).ok === true) {
        form.reset();
        report(CONTACT.successText || "Message sent! Thanks for getting in touch with Ashish.", "success");
      } else if (response.status === 429) {
        report("Too many messages. Please wait ten minutes before trying again.", "error");
      } else if (response.status === 400) {
        report("Please check the form, especially your email address, and try again.", "error");
      } else {
        report("Delivery failed. Your message is still here. Please try again later.", "error");
      }
    } catch {
      report("Couldn’t confirm delivery. Your message has been kept in the form.", "error");
    } finally {
      window.clearTimeout(timeout);
      fields.forEach(field => { field.readOnly = false; });
      sending = false;
      submit.disabled = false;
      submitLabel.textContent = CONTACT.submitLabel || "Send message";
      form.removeAttribute("aria-busy");
    }
  }

  form.addEventListener("input", () => {
    if (!sending) report("", "");
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (sending || submit.disabled) return;
    const invalid = fields.filter(field => !validate(field));
    if (invalid.length) {
      invalid[0].focus();
      return;
    }
    const values = Object.fromEntries(fields.map(field => [field.name, field.value.trim()]));
    if (directDelivery) {
      sendMessage(values);
      return;
    }

    // Local file or SMTP not configured: do not claim that an email was sent.
    const body = `${values.message}\n\n${values.name}\n${values.email}`;
    preview.value = `${values.subject}\n\n${body}`;
    select("#draft-email").href = `mailto:${recipient}?subject=${encodeURIComponent(values.subject)}&body=${encodeURIComponent(body)}`;
    select("#draft-chat").href = whatsappLink(preview.value);
    const hint = select("#draft-hint");
    if (!recipient && !phone) {
      hint.textContent = "Direct delivery is unavailable. Select Ashish in your email app or WhatsApp to send this draft. Nothing has been sent.";
    } else {
      hint.textContent = "Nothing has been sent yet. Choose an app, confirm the recipient and send your message there.";
    }
    copyStatus.textContent = "";
    draft.showModal();
    draft.scrollTop = 0;
  });

  select("#copy-draft").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(preview.value);
      copyStatus.textContent = "Message copied.";
    } catch {
      preview.focus();
      preview.select();
      copyStatus.textContent = "Your message is selected. Use your device’s Copy command.";
    }
  });
});
