"use strict";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const DISPLAY_NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'-]{0,39}$/u;
const AREA_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} '-]{0,39}$/u;

const donorList = document.querySelector("#donor-list");
const donorEmpty = document.querySelector("#donor-empty");
const searchForm = document.querySelector("#search-form");
const searchArea = document.querySelector("#search-area");
const registerForm = document.querySelector("#register-form");
const requestForm = document.querySelector("#request-form");
const requestResults = document.querySelector("#request-results");
const registerName = document.querySelector("#display-name");
const registerArea = document.querySelector("#register-area");
const requestArea = document.querySelector("#request-area");

function showMessage(elementId, message, isError = false) {
  const element = document.getElementById(elementId);
  element.textContent = message;
  element.classList.toggle("message-error", isError);
}

function cleanText(value) {
  return value.trim().replace(/\s+/g, " ");
}

function validateProfileInputs() {
  const name = cleanText(registerName.value);
  const area = cleanText(registerArea.value);
  registerName.setCustomValidity(!name
    ? "Enter a fictional display name."
    : !DISPLAY_NAME_PATTERN.test(name)
      ? "Use a fictional display name with letters, spaces, apostrophes, periods, or hyphens only."
      : "");
  registerArea.setCustomValidity(!area
    ? "Enter a general area."
    : !AREA_PATTERN.test(area)
      ? "Enter a general area using letters, spaces, apostrophes, or hyphens only. Do not enter an address."
      : "");
  return registerForm.reportValidity();
}

function validateRequestArea() {
  const area = cleanText(requestArea.value);
  requestArea.setCustomValidity(!area
    ? "Enter a general area."
    : !AREA_PATTERN.test(area)
      ? "Enter a general area using letters, spaces, apostrophes, or hyphens only. Do not enter an address."
      : "");
  return requestForm.reportValidity();
}

async function apiRequest(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      method: options.method || "GET",
      headers: options.body ? { "Content-Type": "application/json" } : {},
      body: options.body ? JSON.stringify(options.body) : undefined
    });
  } catch (error) {
    throw new Error("Cannot reach the local demo server. Start it with npm start, then try again.");
  }

  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error("The server returned an unreadable response. Please try again.");
  }
  if (!response.ok) throw new Error(result.error || "The server could not complete that request.");
  return result;
}

function makeDonorCard(donor) {
  const card = document.createElement("article");
  card.className = "donor-card";
  const top = document.createElement("div");
  top.className = "donor-card-top";
  const name = document.createElement("h3");
  name.textContent = donor.displayName;
  const group = document.createElement("span");
  group.className = "blood-badge";
  group.textContent = donor.bloodGroup;
  const area = document.createElement("p");
  area.className = "donor-area";
  area.textContent = `General area: ${donor.area}`;
  const status = document.createElement("span");
  status.className = "available-label";
  status.textContent = "Available in this demo";
  top.append(name, group);
  card.append(top, area, status);
  return card;
}

function renderDonors(donors) {
  donorList.replaceChildren(...donors.map(makeDonorCard));
  donorEmpty.hidden = donors.length > 0;
}

function updateAreaOptions(donors) {
  const previousValue = searchArea.value;
  const areas = Array.from(new Set(donors.map((donor) => donor.area)))
    .sort((a, b) => a.localeCompare(b));
  searchArea.replaceChildren(new Option("All areas", ""));
  areas.forEach((area) => searchArea.add(new Option(area, area)));
  if (areas.includes(previousValue)) searchArea.value = previousValue;
}

function searchUrl(filters = {}) {
  const params = new URLSearchParams();
  if (filters.bloodGroup) params.set("bloodGroup", filters.bloodGroup);
  if (filters.area) params.set("area", filters.area);
  const query = params.toString();
  return `/api/donors${query ? `?${query}` : ""}`;
}

async function loadDonors(filters = {}) {
  const result = await apiRequest(searchUrl(filters));
  return result.donors;
}

function setBusy(form, busy) {
  form.querySelector('button[type="submit"]').disabled = busy;
}

function renderRequestResults(result, area, urgency) {
  requestResults.replaceChildren();
  const heading = document.createElement("h3");
  heading.textContent = `${result.matches.length} demo ${result.matches.length === 1 ? "match" : "matches"} in ${area}`;
  const explanation = document.createElement("p");
  explanation.textContent = `${result.message} Selected urgency: ${urgency}. Matches are for demo filtering only and do not confirm compatibility or eligibility.`;
  requestResults.append(heading, explanation);

  if (result.matches.length) {
    const list = document.createElement("ul");
    result.matches.forEach((donor) => {
      const item = document.createElement("li");
      item.textContent = `${donor.displayName} · ${donor.bloodGroup} · ${donor.area}`;
      list.append(item);
    });
    requestResults.append(list);
  } else {
    const noMatches = document.createElement("p");
    noMatches.textContent = "No available demo profiles match these filters. Try Northside, Lakeside, or Riverside.";
    requestResults.append(noMatches);
  }
  requestResults.hidden = false;
}

registerName.addEventListener("input", () => registerName.setCustomValidity(""));
registerArea.addEventListener("input", () => registerArea.setCustomValidity(""));
requestArea.addEventListener("input", () => requestArea.setCustomValidity(""));

searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setBusy(searchForm, true);
  try {
    const donors = await loadDonors({
      bloodGroup: searchForm.elements.bloodGroup.value,
      area: searchForm.elements.area.value
    });
    renderDonors(donors);
    showMessage("search-message", "Showing available demo profiles only. Search results contain only display names, blood groups, and general areas.");
  } catch (error) {
    donorList.replaceChildren();
    donorEmpty.hidden = true;
    showMessage("search-message", error.message, true);
  } finally {
    setBusy(searchForm, false);
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!validateProfileInputs()) return;

  const profile = {
    displayName: cleanText(registerName.value),
    bloodGroup: registerForm.elements.bloodGroup.value,
    area: cleanText(registerArea.value),
    available: registerForm.elements.available.checked
  };
  if (!BLOOD_GROUPS.includes(profile.bloodGroup)) {
    showMessage("register-message", "Choose one of the listed blood groups.", true);
    return;
  }

  setBusy(registerForm, true);
  try {
    const result = await apiRequest("/api/donors", { method: "POST", body: profile });
    registerForm.reset();
    const donors = await loadDonors();
    updateAreaOptions(donors);
    renderDonors(donors);
    showMessage("register-message", `${result.message} Nothing was sent to a hospital, blood bank, or donor.`);
  } catch (error) {
    showMessage("register-message", error.message, true);
  } finally {
    setBusy(registerForm, false);
  }
});

requestForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!validateRequestArea()) return;

  const request = {
    bloodGroup: requestForm.elements.bloodGroup.value,
    area: cleanText(requestArea.value),
    urgency: requestForm.elements.urgency.value
  };
  if (!BLOOD_GROUPS.includes(request.bloodGroup)
    || !["routine", "soon", "urgent"].includes(request.urgency)) {
    showMessage("request-message", "Choose a listed blood group and a demo urgency.", true);
    return;
  }

  setBusy(requestForm, true);
  try {
    const result = await apiRequest("/api/requests", { method: "POST", body: request });
    renderRequestResults(result, request.area, request.urgency);
    showMessage("request-message", "Your fictional request was saved to the local demo database only.");
  } catch (error) {
    requestResults.hidden = true;
    showMessage("request-message", error.message, true);
  } finally {
    setBusy(requestForm, false);
  }
});

async function startDirectory() {
  try {
    const donors = await loadDonors();
    updateAreaOptions(donors);
    renderDonors(donors);
  } catch (error) {
    showMessage("search-message", error.message, true);
  }
}

startDirectory();
