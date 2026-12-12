const DEFAULT_CENTER = { lat: 37.7749, lng: -122.4194 };
const CAFE_FIELDS = [
  "displayName",
  "location",
  "formattedAddress",
  "rating",
  "userRatingCount",
  "currentOpeningHours",
  "googleMapsURI",
  "priceLevel",
];

let map;
let geocoder;
let markerLibrary;
let PlaceType;
let cafes = [];
let markers = [];
let activeFilter = "all";
let infoWindow;
let searchCenter = DEFAULT_CENTER;

window.addEventListener("DOMContentLoaded", () => {
  const mapsScript = Array.from(document.scripts).find((script) =>
    script.src.includes("maps.googleapis.com/maps/api/js")
  );
  if (mapsScript?.src.includes("key=YOUR_GOOGLE_MAPS_API_KEY")) {
    setStatus("Google Maps is not configured. Add the GOOGLE_MAPS_API_KEY repository secret.", true);
  }
});

window.initCafeFinder = async function initCafeFinder() {
  const status = document.querySelector("#status-message");
  try {
    const [{ Map, InfoWindow }, places, marker, geocoding] = await Promise.all([
      google.maps.importLibrary("maps"),
      google.maps.importLibrary("places"),
      google.maps.importLibrary("marker"),
      google.maps.importLibrary("geocoding"),
    ]);

    PlaceType = places.Place;
    markerLibrary = marker;
    geocoder = new geocoding.Geocoder();
    map = new Map(document.querySelector("#map"), {
      center: searchCenter,
      zoom: 13,
      mapId: "DEMO_MAP_ID",
      disableDefaultUI: true,
      zoomControl: true,
      clickableIcons: false,
    });
    infoWindow = new InfoWindow();

    bindEvents();
    await searchNearby(PlaceType);
  } catch (error) {
    console.error("Could not initialize the cafe finder:", error);
    status.textContent = "The map could not load. Check your Google Maps API key and enabled APIs.";
    status.classList.add("error");
  }
};

window.gm_authFailure = function gmAuthFailure() {
  const status = document.querySelector("#status-message");
  if (status) {
    status.textContent = "Google Maps could not authenticate this API key. Check its setup and restrictions.";
    status.classList.add("error");
  }
};

function bindEvents() {
  document.querySelector("#search-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const query = document.querySelector("#location-input").value.trim();
    if (!query) {
      await searchNearby(PlaceType);
      return;
    }

    setStatus("Finding that neighborhood…");
    try {
      const { results } = await geocoder.geocode({ address: query });
      if (!results.length) {
        throw new Error("No matching location was found.");
      }
      searchCenter = results[0].geometry.location.toJSON();
      document.querySelector("#map-label-text").textContent = results[0].formatted_address;
      map.setCenter(searchCenter);
      map.setZoom(14);
      await searchNearby(PlaceType);
    } catch (error) {
      setStatus(error.message || "Could not find that location.", true);
    }
  });

  document.querySelector("#radius-select").addEventListener("change", () => {
    searchNearby(PlaceType);
  });

  document.querySelector("#locate-button").addEventListener("click", () => {
    if (!navigator.geolocation) {
      setStatus("Location sharing is not available in this browser.", true);
      return;
    }
    setStatus("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        searchCenter = { lat: coords.latitude, lng: coords.longitude };
        document.querySelector("#map-label-text").textContent = "Your location";
        document.querySelector("#location-input").value = "";
        map.setCenter(searchCenter);
        map.setZoom(14);
        await searchNearby(PlaceType);
      },
      () => setStatus("Could not access your location. Check your browser permissions.", true),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  });

  document.querySelectorAll(".filter-chip").forEach((button) => {
    button.addEventListener("click", () => {
      activeFilter = button.dataset.filter;
      document.querySelectorAll(".filter-chip").forEach((chip) => {
        chip.classList.toggle("active", chip === button);
      });
      renderCafes();
    });
  });
}

async function searchNearby(Place) {
  if (!Place || !map) return;
  setStatus("Looking for great coffee nearby…");
  clearMarkers();
  cafes = [];

  try {
    const { places: results = [] } = await Place.searchNearby({
      fields: CAFE_FIELDS,
      locationRestriction: {
        center: searchCenter,
        radius: Number(document.querySelector("#radius-select").value),
      },
      includedTypes: ["cafe"],
      maxResultCount: 20,
      rankPreference: "POPULARITY",
    });
    cafes = results;
    renderCafes();
    addMarkers();
  } catch (error) {
    console.error("Cafe search failed:", error);
    renderCafes();
    setStatus("Could not load cafés. Check that Places API (New) is enabled for your Google Maps key.", true);
  }
}

function visibleCafes() {
  return cafes.filter((cafe) => {
    const openNow = cafe.currentOpeningHours?.openNow;
    if (activeFilter === "open" && openNow !== true) return false;
    if (activeFilter === "top" && (cafe.rating ?? 0) < 4.5) return false;
    return true;
  });
}

function renderCafes() {
  const list = document.querySelector("#cafe-list");
  const displayedCafes = visibleCafes();
  list.replaceChildren();
  document.querySelector("#results-title").textContent = activeFilter === "open"
    ? "Open right now"
    : activeFilter === "top"
      ? "Top rated cafés"
      : "Cafés near you";

  displayedCafes.forEach((cafe) => {
    const card = document.createElement("article");
    card.className = "cafe-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Show ${cafe.displayName?.text || "cafe"} on map`);
    card.innerHTML = `
      <span class="cafe-icon" aria-hidden="true">☕</span>
      <div class="cafe-info">
        <h3 class="cafe-name"></h3>
        <p class="cafe-address"></p>
        <div class="cafe-meta"></div>
      </div>
      <a class="card-arrow" target="_blank" rel="noopener noreferrer" aria-label="Open in Google Maps">↗</a>
    `;
    card.querySelector(".cafe-name").textContent = cafe.displayName?.text || "Local café";
    card.querySelector(".cafe-address").textContent = cafe.formattedAddress || "Address unavailable";
    const meta = card.querySelector(".cafe-meta");
    if (cafe.rating != null) {
      const rating = document.createElement("span");
      rating.className = "rating";
      rating.innerHTML = `<span class="stars" aria-hidden="true">★</span> ${cafe.rating.toFixed(1)}`;
      if (cafe.userRatingCount) rating.append(` (${formatCount(cafe.userRatingCount)})`);
      meta.append(rating);
    }
    const open = cafe.currentOpeningHours?.openNow;
    if (open !== undefined) {
      const openLabel = document.createElement("span");
      openLabel.className = open ? "open-label" : "closed-label";
      openLabel.textContent = open ? "Open" : "Closed";
      meta.append(openLabel);
    }
    if (cafe.priceLevel) {
      const price = document.createElement("span");
      price.textContent = "$".repeat(priceLevelValue(cafe.priceLevel));
      meta.append(price);
    }

    const mapLink = card.querySelector(".card-arrow");
    mapLink.href = cafe.googleMapsURI || "https://maps.google.com";
    mapLink.addEventListener("click", (event) => event.stopPropagation());
    const selectCafe = () => focusCafe(cafe, card);
    card.addEventListener("click", selectCafe);
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectCafe();
      }
    });
    list.append(card);
  });

  if (!cafes.length) {
    setStatus("No cafés found in this area. Try a wider search radius.", true);
  } else if (!displayedCafes.length) {
    setStatus(activeFilter === "open"
      ? "No cafés currently listed as open. Try All cafés."
      : "No cafés match this filter. Try All cafés.");
  } else {
    setStatus(`${displayedCafes.length} cafés shown`);
  }
}

function addMarkers() {
  markers = cafes.map((cafe) => {
    if (!cafe.location) return null;
    const marker = new markerLibrary.AdvancedMarkerElement({
      map,
      position: cafe.location,
      title: cafe.displayName?.text || "Local café",
    });
    marker.addListener("click", () => showInfo(cafe, marker));
    return { cafe, marker };
  }).filter(Boolean);
}

function focusCafe(cafe, card) {
  document.querySelectorAll(".cafe-card").forEach((item) => item.classList.remove("selected"));
  card.classList.add("selected");
  if (cafe.location) {
    map.panTo(cafe.location);
    map.setZoom(16);
  }
  const entry = markers.find((item) => item.cafe === cafe);
  if (entry) showInfo(cafe, entry.marker);
}

function showInfo(cafe, marker) {
  const content = document.createElement("div");
  content.style.cssText = "font: 13px 'DM Sans', sans-serif; max-width: 220px; padding: 3px;";
  const name = document.createElement("strong");
  name.textContent = cafe.displayName?.text || "Local café";
  const address = document.createElement("p");
  address.textContent = cafe.formattedAddress || "";
  address.style.cssText = "margin: 5px 0 0; color: #73746c; font-size: 11px;";
  content.append(name, address);
  infoWindow.setContent(content);
  infoWindow.open({ map, anchor: marker });
}

function clearMarkers() {
  markers.forEach(({ marker }) => { marker.map = null; });
  markers = [];
}

function setStatus(message, isError = false) {
  const status = document.querySelector("#status-message");
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function formatCount(count) {
  return new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(count);
}

function priceLevelValue(level) {
  const levels = { PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 };
  return levels[level] || 1;
}
