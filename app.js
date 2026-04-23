const form = document.getElementById("journey-form");
const calculateBtn = document.getElementById("calculate");
const resetBtn = document.getElementById("reset");
const splitToggle = document.getElementById("split");
const splitControls = document.getElementById("split-controls");
const resultsEl = document.getElementById("results");
const fromInput = document.getElementById("from");
const toInput = document.getElementById("to");
const distanceInput = document.getElementById("distance");
const imperialInput = document.getElementById("imperial");
const roundTripInput = document.getElementById("roundTrip");
const passengersInput = document.getElementById("passengers");
const includeDriverInput = document.getElementById("includeDriver");

function parseQueryData() {
  const url = new URL(window.location.href);
  const dataParam = url.searchParams.get("data");
  if (!dataParam) return null;
  try {
    return JSON.parse(atob(dataParam));
  } catch (err) {
    return null;
  }
}

function setSplitVisibility() {
  splitControls.classList.toggle("active", splitToggle.checked);
}

function round(value, digits = 2) {
  return Number(value.toFixed(digits));
}

function convertMpgToL100km(mpg) {
  return 282.481 / mpg;
}

function convertMilesToKm(miles) {
  return miles * 1.60934;
}

function convertKmToMiles(km) {
  return km / 1.60934;
}

function formatCurrency(value) {
  return `£${round(value, 2).toLocaleString(undefined, {minimumFractionDigits: 2})}`;
}

function buildResultRow(label, value) {
  const row = document.createElement("div");
  row.className = "result-row";
  const key = document.createElement("div");
  key.className = "result-key";
  key.textContent = label;
  const val = document.createElement("div");
  val.textContent = value;
  row.appendChild(key);
  row.appendChild(val);
  return row;
}

async function geocode(query) {
  const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(query)}&limit=1`);
  const results = await response.json();
  if (!results.length) throw new Error(`Location not found: ${query}`);
  return results[0];
}

async function routeDistance(fromLocation, toLocation) {
  const fromCoords = `${fromLocation.lon},${fromLocation.lat}`;
  const toCoords = `${toLocation.lon},${toLocation.lat}`;
  const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${fromCoords};${toCoords}?overview=false&alternatives=false&steps=false`);
  const data = await response.json();
  if (!data.routes?.length) throw new Error("Unable to calculate a route for the supplied locations.");
  return data.routes[0].distance / 1000;
}

async function calculate() {
  resultsEl.innerHTML = "";
  const plate = document.getElementById("plate").value.trim();
  const from = fromInput.value.trim();
  const to = toInput.value.trim();
  const fuelType = document.getElementById("fuelType").value;
  const price = Number(document.getElementById("price").value);
  let distance = Number(distanceInput.value);
  const mpg = Number(document.getElementById("mpg").value);
  const useImperial = imperialInput.checked;
  const roundTrip = roundTripInput.checked;
  const split = splitToggle.checked;
  const passengers = Number(passengersInput.value);
  const includeDriver = includeDriverInput.checked;

  if (!from || !to) {
    resultsEl.textContent = "Please enter both From and To locations.";
    return;
  }
  if (!price || price <= 0) {
    resultsEl.textContent = "Please enter a valid price per litre.";
    return;
  }
  if (!mpg || mpg <= 0) {
    resultsEl.textContent = "Please enter a valid MPG value.";
    return;
  }

  try {
    if (!distance || distance <= 0) {
      resultsEl.textContent = "Calculating route distance...";
      const fromLocation = await geocode(from);
      const toLocation = await geocode(to);
      let km = await routeDistance(fromLocation, toLocation);
      if (useImperial) {
        distance = convertKmToMiles(km);
      } else {
        distance = km;
      }
      distanceInput.value = round(distance, 1);
    }

    if (roundTrip) distance *= 2;
    const distanceKm = useImperial ? convertMilesToKm(distance) : distance;
    const consumption = convertMpgToL100km(mpg);
    const litres = (distanceKm * consumption) / 100;
    const totalCost = (litres * price) / 100;
    const perPerson = split ? totalCost / (passengers + (includeDriver ? 1 : 0)) : totalCost;
    const passengerShare = split ? totalCost / (passengers || 1) : 0;

    const title = document.createElement("h2");
    title.textContent = "Journey estimate";
    resultsEl.appendChild(title);
    resultsEl.appendChild(buildResultRow("Fuel type", fuelType));
    resultsEl.appendChild(buildResultRow("Distance", `${round(distance, 1)} ${useImperial ? "miles" : "km"}`));
    resultsEl.appendChild(buildResultRow("Estimated consumption", `${round(consumption, 1)} l/100 km`));
    resultsEl.appendChild(buildResultRow("Litres used", `${round(litres, 1)} L`));
    resultsEl.appendChild(buildResultRow("Total cost", formatCurrency(totalCost)));

    if (split) {
      resultsEl.appendChild(buildResultRow("Passengers", passengers));
      resultsEl.appendChild(buildResultRow("Include driver", includeDriver ? "Yes" : "No"));
      resultsEl.appendChild(buildResultRow("Per person", formatCurrency(perPerson)));
      if (!includeDriver) {
        resultsEl.appendChild(buildResultRow("Passenger share", formatCurrency(passengerShare)));
      }
    }

    if (plate) {
      const note = document.createElement("div");
      note.style.marginTop = "14px";
      note.style.color = "#475569";
      note.textContent = `Number plate ${plate.toUpperCase()} is stored locally for reference only.`;
      resultsEl.appendChild(note);
    }

    const share = document.createElement("button");
    share.type = "button";
    share.textContent = "Copy share link";
    share.style.marginTop = "18px";
    share.style.background = "#2563eb";
    share.style.color = "#fff";
    share.style.borderRadius = "14px";
    share.style.padding = "12px 18px";
    share.addEventListener("click", () => {
      const payload = {
        plate,
        from,
        to,
        fuelType,
        price,
        distance: round(distance, 1),
        mpg,
        imperial: useImperial,
        roundTrip,
        split,
        passengers,
        includeDriver,
      };
      const data = btoa(JSON.stringify(payload));
      navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?data=${data}`);
      share.textContent = "Copied!";
      setTimeout(() => (share.textContent = "Copy share link"), 1500);
    });
    resultsEl.appendChild(share);
  } catch (error) {
    resultsEl.textContent = error.message || "Unable to calculate journey.";
  }
}

function restoreFromLink(data) {
  if (!data) return;
  document.getElementById("plate").value = data.plate || "";
  document.getElementById("from").value = data.from || "";
  document.getElementById("to").value = data.to || "";
  document.getElementById("fuelType").value = data.fuelType || "E10";
  document.getElementById("price").value = data.price || "";
  document.getElementById("distance").value = data.distance || "";
  document.getElementById("mpg").value = data.mpg || "";
  imperialInput.checked = data.imperial ?? true;
  roundTripInput.checked = data.roundTrip || false;
  splitToggle.checked = data.split || false;
  passengersInput.value = data.passengers ?? 1;
  includeDriverInput.checked = data.includeDriver ?? true;
  setSplitVisibility();
}

splitToggle.addEventListener("change", setSplitVisibility);
calculateBtn.addEventListener("click", calculate);
resetBtn.addEventListener("click", () => {
  form.reset();
  splitToggle.checked = false;
  setSplitVisibility();
  resultsEl.innerHTML = "";
});

const initialData = parseQueryData();
restoreFromLink(initialData);
setSplitVisibility();
