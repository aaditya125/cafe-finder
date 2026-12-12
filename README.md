# Daily Grind — Cafe Finder

A responsive JavaScript cafe finder that searches nearby cafes with the Google Maps JavaScript API and Places API (New). Search by city or neighborhood, use your current location, adjust the search radius, and filter results by availability or rating.

## Google Maps setup

1. Create a Google Maps Platform project, enable billing, and enable **Maps JavaScript API**, **Places API (New)**, and **Geocoding API**.
2. Create an API key. Restrict it to those APIs and to the website referrers you use, such as `http://localhost:8000/*` and `https://aaditya125.github.io/*`.
3. In the GitHub repository, add the key as an Actions secret named `GOOGLE_MAPS_API_KEY` under **Settings → Secrets and variables → Actions**. The Pages workflow injects it into the generated site during deployment. The key is necessarily visible to visitors in the browser, so keep its website and API restrictions enabled.

## Run locally

For a local test, temporarily replace `YOUR_GOOGLE_MAPS_API_KEY` in `index.html` with your restricted key, then serve the folder:

```sh
cd /root/cafe-finder
python3 -m http.server 8000
```

Open `http://localhost:8000`. Geolocation requires a secure context; `localhost` is supported.

## Deploy on GitHub Pages

The workflow in `.github/workflows/pages.yml` deploys the site on pushes to `main`. GitHub does not allow this workflow token to create the Pages site, so first add the `GOOGLE_MAPS_API_KEY` repository secret, then set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. After that, pushes to `main` deploy automatically; you can also start a deployment from the Actions tab with **Deploy cafe finder to GitHub Pages → Run workflow**.

The page uses real-time Places data once a valid key and the required APIs are enabled. Results and opening status depend on the data Google has for each place.
