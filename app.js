const form = document.getElementById("form");
const regInput = document.getElementById("reg");
const regStatus = document.getElementById("reg-status");
const regDesc = document.getElementById("reg-desc");
const fromInput = document.getElementById("from");
const toInput = document.getElementById("to");
const fromStatus = document.getElementById("from-status");
const toStatus = document.getElementById("to-status");
const fuelTypeSelect = document.getElementById("fuel_type");
const priceInput = document.getElementById("price_gbx");
const priceSource = document.getElementById("price-source");
const priceHint = document.getElementById("price-hint");
const priceEvHint = document.getElementById("price-ev-hint");
const distanceInput = document.getElementById("distance");
const distanceLabel = document.getElementById("distance-label");
const distSource = document.getElementById("dist-source");
const efficiencyInput = document.getElementById("efficiency");
const efficiencyLabel = document.getElementById("efficiency-label");
const effSource = document.getElementById("eff-source");
const effPhevHint = document.getElementById("efficiency-phev-hint");
const imperialCb = document.getElementById("imperial");
const roundTripCb = document.getElementById("round_trip");
const splittingCb = document.getElementById("splitting");
const passengerFields = document.getElementById("passenger-fields");
const passengersInput = document.getElementById("passengers");
const includeDriverCb = document.getElementById("include_driver");
const phevSection = document.getElementById("phev-section");
const phevIceFuel = document.getElementById("phev-ice-fuel");
const phevJourneyType = document.getElementById("phev-journey-type");
const phevElectricPct = document.getElementById("phev-electric-pct");
const phevElectricityPrice = document.getElementById("phev-electricity-price");
const phevEvEfficiency = document.getElementById("phev-ev-efficiency");
const submitBtn = document.getElementById("submit-btn");
const resetBtn = document.getElementById("reset-btn");
const errorEl = document.getElementById("error");
const mapWrap = document.getElementById("map-wrap");
const routeInfo = document.getElementById("route-info");
const skeleton = document.getElementById("skeleton");
const resultArea = document.getElementById("result-area");
const resultBox = document.getElementById("result");
const shareBtn = document.getElementById("share-btn");

const rStation = document.getElementById("r-station");
const rAddress = document.getElementById("r-address");
const rFuel = document.getElementById("r-fuel");
const rPrice = document.getElementById("r-price");
const rDistance = document.getElementById("r-distance");
const rLitres = document.getElementById("r-litres");
const rTotal = document.getElementById("r-total");
const rStationDist = document.getElementById("r-station-dist");
const rPhevBreakdown = document.getElementById("r-phev-breakdown");
const rElectricKm = document.getElementById("r-electric-km");
const rKwhUsed = document.getElementById("r-kwh-used");
const rElectricCost = document.getElementById("r-electric-cost");
const rIceKm = document.getElementById("r-ice-km");
const rIceLitres = document.getElementById("r-ice-litres");
const rIceCost = document.getElementById("r-ice-cost");
const rPer = document.getElementById("r-per");
const rPerLabel = document.getElementById("r-per-label");

let map, routeLayer, markerFrom, markerTo;
let coordFrom = null;
let coordTo = null;
let lastRouteDistKm = 0;
let lastVehicleMPG = 0;

function setVisibility(element, visible) {
  if (visible) element.classList.remove("hidden");
  else element.classList.add("hidden");
}

function getEfficiencyLabel() {
  const isEV = fuelTypeSelect.value === "ELECTRIC";
  if (isEV) return imperialCb.checked ? "Efficiency (miles/kWh)" : "Efficiency (km/kWh)";
  return imperialCb.checked ? "Efficiency (MPG)" : "Efficiency (km/L)";
}

function updateModeUI(fuelType) {
  const isEV = fuelType === "ELECTRIC";
  const isPHEV = fuelType === "PHEV";
  document.getElementById("price-label-text").textContent = isEV ? "Electricity price (p/kWh)" : "Price per litre (p)";
  setVisibility(priceHint, !isEV);
  setVisibility(priceEvHint, isEV);
  efficiencyLabel.textContent = getEfficiencyLabel();
  efficiencyInput.placeholder = isEV ? "3.5" : "35";

  if (isEV) {
    priceInput.value = "";
    priceSource.textContent = "";
    setVisibility(priceSource, false);
  }

  if (isPHEV) setVisibility(phevSection, true);
  else if (!isPHEV && fuelType !== "") setVisibility(phevSection, false);
  setVisibility(effPhevHint, isPHEV);
}

function round(value, digits = 2) {
  return Number(value.toFixed(digits));
}

function formatCurrency(value) {
  return `£${round(value, 2).toLocaleString(undefined, {minimumFractionDigits: 2})}`;
}

async function geocode(query) {
  const postcodeRe = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
  if (postcodeRe.test(query.trim())) {
    const response = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(query.trim())}`);
    if (!response.ok) throw new Error("Postcode not found");
    const data = await response.json();
    return {lat: data.result.latitude, lng: data.result.longitude};
  }
  const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`);
  if (!response.ok) throw new Error("Geocoding failed");
  const results = await response.json();
  if (!results.length) throw new Error("Address not found");
  return {lat: parseFloat(results[0].lat), lng: parseFloat(results[0].lon)};
}

function ensureMap(lat, lng) {
  if (map) return;
  map = L.map("map").setView([lat, lng], 10);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(map);
}

function drawRoute(geojson, from, to) {
  if (routeLayer) map.removeLayer(routeLayer);
  if (markerFrom) map.removeLayer(markerFrom);
  if (markerTo) map.removeLayer(markerTo);

  if (geojson) {
    routeLayer = L.geoJSON(geojson, {
      style: {color: "#2563eb", weight: 4, opacity: 0.85},
    }).addTo(map);
  }

  const dot = (color) => ({
    radius: 7,
    color: "#fff",
    fillColor: color,
    fillOpacity: 1,
    weight: 2,
  });

  markerFrom = L.circleMarker([from.lat, from.lng], dot("#16a34a")).addTo(map);
  markerTo = L.circleMarker([to.lat, to.lng], dot("#dc2626")).addTo(map);
  map.fitBounds(routeLayer ? routeLayer.getBounds() : L.latLngBounds([from, to]));
}

function decodePolyline(encoded) {
  const points = [];
  let index = 0, lat = 0, lng = 0;

  while (index < encoded.length) {
    let b, shift = 0, result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lng += dlng;

    points.push([lat * 1e-5, lng * 1e-5]);
  }

  return points;
}

async function getRoute(from, to) {
  const coords = `${from.lng},${from.lat};${to.lng},${to.lat}`;
  const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&alternatives=false&steps=false`);
  const body = await response.json();
  if (!body.routes?.length) throw new Error("Unable to calculate route.");
  const geometry = body.routes[0].geometry;
  let geojson = null;
  if (geometry) {
    const coordinates = decodePolyline(geometry);
    geojson = {
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: coordinates
      }
    };
  }
  return {distanceKm: body.routes[0].distance / 1000, geojson: geojson};
}

function convertMilesToKm(miles) {
  return miles * 1.60934;
}

function convertKmToMiles(km) {
  return km / 1.60934;
}

function fillDistance(km) {
  lastRouteDistKm = km;
  const value = imperialCb.checked ? convertKmToMiles(km) : km;
  distanceInput.value = round(value, 1);
  distSource.textContent = "— auto";
  setVisibility(distSource, true);
}

function fillEfficiency(mpg) {
  lastVehicleMPG = mpg;
  const value = imperialCb.checked ? mpg : mpg * 0.354006;
  efficiencyInput.value = round(value, 1);
  effSource.textContent = "— auto";
  setVisibility(effSource, true);
}

function fillPriceSource() {
  priceSource.textContent = "— auto";
  setVisibility(priceSource, true);
}

async function calculateCost(event) {
  event.preventDefault();
  setVisibility(errorEl, false);
  setVisibility(resultArea, false);
  setVisibility(resultBox, false);
  setVisibility(skeleton, true);

  const fromValue = fromInput.value.trim();
  const toValue = toInput.value.trim();
  const fuelType = fuelTypeSelect.value;
  const priceValue = Number(priceInput.value);
  const efficiencyValue = Number(efficiencyInput.value);
  const distanceValue = Number(distanceInput.value);
  const roundTrip = roundTripCb.checked;
  const splitting = splittingCb.checked;
  const passengers = Number(passengersInput.value) || 0;
  const includeDriver = !includeDriverCb.checked;

  if (!fromValue || !toValue) {
    return showError("Please enter both From and To locations.");
  }

  if (!priceValue || priceValue <= 0) {
    return showError("Please enter a valid price.");
  }

  if (!efficiencyValue || efficiencyValue <= 0) {
    return showError("Please enter a valid efficiency figure.");
  }

  try {
    if (!coordFrom) coordFrom = await geocode(fromValue);
    if (!coordTo) coordTo = await geocode(toValue);

    const route = await getRoute(coordFrom, coordTo);
    if (!route.geojson) {
      throw new Error("Route geometry unavailable.");
    }

    ensureMap(coordFrom.lat, coordFrom.lng);
    drawRoute(route.geojson, coordFrom, coordTo);
    setVisibility(mapWrap, true);
    routeInfo.textContent = `Route found from ${fromValue} to ${toValue}`;

    let distanceKm = route.distanceKm;
    if (distanceValue > 0) {
      distanceKm = imperialCb.checked ? convertMilesToKm(distanceValue) : distanceValue;
    } else {
      fillDistance(route.distanceKm);
    }

    if (roundTrip) distanceKm *= 2;

    const consumptionL100 = fuelType === "ELECTRIC"
      ? convertMpgToL100km(efficiencyValue)
      : imperialCb.checked ? convertMpgToL100km(efficiencyValue) : efficiencyValue > 0 ? 100 / efficiencyValue : 0;

    const litresUsed = fuelType === "ELECTRIC" ? 0 : (distanceKm * consumptionL100) / 100;
    const totalCost = fuelType === "ELECTRIC"
      ? (distanceKm / Number(efficiencyValue)) * priceValue / 100
      : litresUsed * priceValue / 100;

    setVisibility(skeleton, false);
    setVisibility(resultArea, true);
    setVisibility(resultBox, true);

    rStation.textContent = "Nearest station data not available";
    rAddress.textContent = "";
    rFuel.textContent = fuelType.replace(/_/g, " ");
    rPrice.textContent = `${priceValue.toFixed(1)}p`;
    rDistance.textContent = `${round(imperialCb.checked ? convertKmToMiles(distanceKm) : distanceKm, 1)} ${imperialCb.checked ? "miles" : "km"}`;
    rLitres.textContent = `${fuelType === "ELECTRIC" ? "N/A" : round(litresUsed, 1)} L`;
    rTotal.textContent = formatCurrency(totalCost);
    rStationDist.textContent = "N/A";

    if (fuelType === "PHEV") {
      const electricPct = Number(phevElectricPct.value) / 100;
      const icePct = 1 - electricPct;
      const electricKm = round(distanceKm * electricPct, 1);
      const iceKm = round(distanceKm * icePct, 1);
      const kwhUsed = round(electricKm / Number(phevEvEfficiency.value), 1);
      const electricCost = (kwhUsed * Number(phevElectricityPrice.value)) / 100;
      const iceLitres = round((iceKm * consumptionL100) / 100, 1);
      const iceCost = (iceLitres * priceValue) / 100;

      rElectricKm.textContent = electricKm;
      rKwhUsed.textContent = kwhUsed;
      rElectricCost.textContent = formatCurrency(electricCost);
      rIceKm.textContent = iceKm;
      rIceLitres.textContent = iceLitres;
      rIceCost.textContent = formatCurrency(iceCost);
      setVisibility(rPhevBreakdown, true);
    } else {
      setVisibility(rPhevBreakdown, false);
    }

    const participants = splitting ? passengers + (includeDriver ? 1 : 0) : 1;
    const personalCost = splitting && participants > 0 ? totalCost / participants : totalCost;
    rPer.textContent = formatCurrency(personalCost);
    rPerLabel.textContent = splitting ? "Your fuel cost" : "Your fuel cost";

    shareBtn.onclick = () => {
      const payload = {
        reg: regInput.value.trim(),
        from: fromValue,
        to: toValue,
        fuel_type: fuelType,
        price: priceValue,
        distance: distanceInput.value,
        efficiency: efficiencyInput.value,
        imperial: imperialCb.checked,
        round_trip: roundTripCb.checked,
        splitting: splittingCb.checked,
        passengers: passengersInput.value,
        include_driver: includeDriverCb.checked,
      };
      const data = btoa(JSON.stringify(payload));
      navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?data=${data}`);
      shareBtn.textContent = "Copied!";
      setTimeout(() => (shareBtn.textContent = "Share with passengers"), 1500);
    };
  } catch (err) {
    setVisibility(skeleton, false);
    showError(err.message || "Unable to calculate journey.");
  }
}

function convertMpgToL100km(mpg) {
  return 282.481 / mpg;
}

function showError(message) {
  errorEl.textContent = message;
  setVisibility(errorEl, true);
  setVisibility(skeleton, false);
  setVisibility(resultArea, false);
  return false;
}

function restoreFromLink() {
  const url = new URL(window.location.href);
  const data = url.searchParams.get("data");
  if (!data) return;

  try {
    const parsed = JSON.parse(atob(data));
    regInput.value = parsed.reg || "";
    fromInput.value = parsed.from || "";
    toInput.value = parsed.to || "";
    fuelTypeSelect.value = parsed.fuel_type || "E10";
    priceInput.value = parsed.price || "";
    distanceInput.value = parsed.distance || "";
    efficiencyInput.value = parsed.efficiency || "";
    imperialCb.checked = parsed.imperial ?? true;
    roundTripCb.checked = parsed.round_trip || false;
    splittingCb.checked = parsed.splitting || false;
    passengersInput.value = parsed.passengers || 1;
    includeDriverCb.checked = parsed.include_driver || false;
    if (splittingCb.checked) setVisibility(passengerFields, true);
    updateModeUI(fuelTypeSelect.value);
  } catch (err) {
    console.warn("Unable to parse share link", err);
  }
}

fuelTypeSelect.addEventListener("change", () => {
  updateModeUI(fuelTypeSelect.value);
});

imperialCb.addEventListener("change", () => {
  distanceLabel.textContent = imperialCb.checked ? "Distance (miles)" : "Distance (km)";
  efficiencyLabel.textContent = getEfficiencyLabel();
  if (lastRouteDistKm) fillDistance(lastRouteDistKm);
  if (lastVehicleMPG) fillEfficiency(lastVehicleMPG);
});

splittingCb.addEventListener("change", () => {
  setVisibility(passengerFields, splittingCb.checked);
});

phevJourneyType.addEventListener("change", function () {
  phevElectricPct.value = this.value;
});

phevIceFuel.addEventListener("change", () => {
  // Keep current price in sync with blended fuel, if used.
});

resetBtn.addEventListener("click", () => {
  form.reset();
  setVisibility(passengerFields, false);
  setVisibility(phevSection, false);
  setVisibility(mapWrap, false);
  setVisibility(resultArea, false);
  setVisibility(resultBox, false);
  setVisibility(errorEl, false);
  distanceLabel.textContent = "Distance (miles)";
  efficiencyLabel.textContent = getEfficiencyLabel();
  fuelTypeSelect.value = "E10";
  if (routeLayer) { map.removeLayer(routeLayer); routeLayer = null; }
  if (markerFrom) { map.removeLayer(markerFrom); markerFrom = null; }
  if (markerTo) { map.removeLayer(markerTo); markerTo = null; }
  coordFrom = null;
  coordTo = null;
  lastRouteDistKm = 0;
  lastVehicleMPG = 0;
  history.replaceState(null, "", location.pathname);
});

form.addEventListener("submit", calculateCost);

restoreFromLink();
updateModeUI(fuelTypeSelect.value);
