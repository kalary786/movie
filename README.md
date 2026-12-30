# MoviesFunda

A cinematic movie discovery website for [https://moviesfunda.online](https://moviesfunda.online). Browse titles, search, open details, watch official trailers, and keep a local watchlist.

The live catalog is built for a third-party movies API. TMDB is already wired in. Until an API key is added, the site uses a built-in demo catalog.

This project is branded for **moviesfunda.online**. The public domain still needs DNS and hosting before visitors can open the live URL.

## Run

This machine can serve the site with PHP:

```bat
start.bat
```

Or:

```bat
php -S 127.0.0.1:8080
```

Then open [http://127.0.0.1:8080](http://127.0.0.1:8080).

Site name and URL live in `js/config.js`:

```js
siteName: "MoviesFunda",
siteUrl: "https://moviesfunda.online",
```

## Connect the API

1. Create a free TMDB account and request an API key: https://www.themoviedb.org/settings/api
2. Open **API** in the site header, or go to `#/settings`
3. Paste the TMDB API key or Read Access Token
4. Save and reload

You can also put the key in `js/config.js`. Leave that file empty of secrets if the key is already saved in the browser Settings.

If you bring a different third-party API, switch Settings to **Custom API** and share the endpoint docs so the adapter can be matched to that service.

Saved API settings and the watchlist migrate automatically from the previous CineVault browser keys, so an existing TMDB key keeps working.

## Pages

- Home with featured title and movie rows
- Movies browse and genre filters
- Search
- Movie details, cast, trailer, similar titles
- Watchlist saved in the browser
- API settings
