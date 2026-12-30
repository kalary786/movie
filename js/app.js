(function () {
  const app = document.getElementById("app");
  const header = document.getElementById("siteHeader");
  const menuBtn = document.getElementById("menuBtn");
  const searchForm = document.getElementById("searchForm");
  const searchInput = document.getElementById("searchInput");
  const watchlistCount = document.getElementById("watchlistCount");
  const demoBanner = document.getElementById("demoBanner");
  const toastEl = document.getElementById("toast");
  const WATCHLIST_KEY = "moviesfunda.watchlist";
  const LEGACY_WATCHLIST_KEY = "cinevault.watchlist";

  function siteInfo() {
    const cfg = CineAPI.getConfig();
    return {
      siteName: cfg.siteName || "MoviesFunda",
      siteUrl: cfg.siteUrl || "https://moviesfunda.online",
    };
  }

  function applyBranding() {
    const { siteName, siteUrl } = siteInfo();
    const host = siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
    document.title = `${siteName} — Discover Movies`;
    document.querySelectorAll("[data-site-name]").forEach((el) => {
      el.textContent = siteName;
    });
    document.querySelectorAll("[data-site-url]").forEach((el) => {
      el.setAttribute("href", siteUrl);
      if (el.hasAttribute("data-site-host")) el.textContent = host;
    });
    const logo = document.querySelector(".logo");
    if (logo) logo.setAttribute("aria-label", `${siteName} home`);
    const mark = document.querySelector(".logo-mark");
    if (mark) mark.textContent = "MF";
  }

  function migrateWatchlist() {
    try {
      if (localStorage.getItem(WATCHLIST_KEY)) return;
      const legacy = localStorage.getItem(LEGACY_WATCHLIST_KEY);
      if (legacy) localStorage.setItem(WATCHLIST_KEY, legacy);
    } catch {
      // Keep going with an empty list if storage is unavailable.
    }
  }

  const state = {
    genres: [],
    toastTimer: null,
  };

  function parseRoute() {
    const hash = location.hash.replace(/^#/, "") || "/";
    const [path, queryString] = hash.split("?");
    const parts = path.split("/").filter(Boolean);
    const query = Object.fromEntries(new URLSearchParams(queryString || ""));

    if (parts[0] === "movie" && parts[1]) return { name: "movie", id: parts[1] };
    if (parts[0] === "genre" && parts[1]) return { name: "genre", id: parts[1] };
    if (parts[0] === "search") return { name: "search", q: query.q || "" };
    if (parts[0] === "movies") return { name: "movies", genre: query.genre || "" };
    if (parts[0] === "genres") return { name: "genres" };
    if (parts[0] === "watchlist") return { name: "watchlist" };
    if (parts[0] === "settings") return { name: "settings" };
    return { name: "home" };
  }

  function setActiveNav(route) {
    document.querySelectorAll("[data-nav]").forEach((link) => {
      const key = link.getAttribute("data-nav");
      const active =
        (route.name === "home" && key === "home") ||
        ((route.name === "movies" || route.name === "genre" || route.name === "search") &&
          key === "movies") ||
        (route.name === "genres" && key === "genres") ||
        (route.name === "watchlist" && key === "watchlist");
      link.classList.toggle("active", active);
    });
  }

  function getWatchlist() {
    migrateWatchlist();
    try {
      return JSON.parse(
        localStorage.getItem(WATCHLIST_KEY) || localStorage.getItem(LEGACY_WATCHLIST_KEY) || "[]"
      );
    } catch {
      return [];
    }
  }

  function saveWatchlist(list) {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(list));
    localStorage.setItem(LEGACY_WATCHLIST_KEY, JSON.stringify(list));
    watchlistCount.textContent = String(list.length);
  }

  function isSaved(id) {
    return getWatchlist().some((item) => String(item.id) === String(id));
  }

  function toggleWatchlist(movie) {
    const list = getWatchlist();
    const exists = list.some((item) => String(item.id) === String(movie.id));
    const next = exists
      ? list.filter((item) => String(item.id) !== String(movie.id))
      : [
          {
            id: movie.id,
            title: movie.title,
            poster_path: movie.poster_path,
            vote_average: movie.vote_average,
            release_date: movie.release_date,
          },
          ...list,
        ];
    saveWatchlist(next);
    showToast(exists ? "Removed from watchlist" : "Saved to watchlist");
    return !exists;
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.remove("hidden");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 1800);
  }

  function posterStyle(path) {
    const url = CineAPI.imageUrl(path, "w500");
    return url ? `style="background-image:url('${url}')"` : "";
  }

  function initials(name) {
    return String(name || "?")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("");
  }

  function backdropUrl(movie) {
    return CineAPI.imageUrl(movie.backdrop_path || movie.poster_path, "original");
  }

  function rating(movie) {
    return movie.vote_average ? Number(movie.vote_average).toFixed(1) : "NR";
  }

  function card(movie) {
    const saved = isSaved(movie.id);
    return `
      <article class="card">
        <a href="#/movie/${movie.id}">
          <div class="poster ${movie.poster_path ? "" : "fallback"}" ${posterStyle(movie.poster_path)}></div>
          <div class="card-body">
            <h3>${escapeHtml(movie.title || movie.name || "Untitled")}</h3>
            <p>${CineAPI.yearOf(movie)} · ★ ${rating(movie)}</p>
          </div>
        </a>
        <button class="card-save" data-save="${movie.id}" aria-label="Toggle watchlist">${saved ? "✓" : "+"}</button>
      </article>
    `;
  }

  function cards(movies) {
    if (!movies || !movies.length) {
      return `<div class="empty">No movies found.</div>`;
    }
    return movies.map(card).join("");
  }

  function escapeHtml(value) {
    return String(value || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function loading() {
    app.innerHTML = `
      <div class="skeleton-hero"></div>
      <div class="skeleton-row"></div>
      <div class="skeleton-row"></div>
    `;
  }

  function bindSaveButtons(movies) {
    app.querySelectorAll("[data-save]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const movie = movies.find((item) => String(item.id) === String(btn.dataset.save));
        if (!movie) return;
        const saved = toggleWatchlist(movie);
        btn.textContent = saved ? "✓" : "+";
      });
    });
  }

  async function renderHome() {
    const data = await CineAPI.home();
    const featured = data.featured;
    const bg = backdropUrl(featured);
    const { siteName } = siteInfo();
    app.innerHTML = `
      <section class="hero">
        <div class="hero-bg ${bg ? "" : "fallback"}" style="${bg ? `background-image:url('${bg}')` : ""}"></div>
        <div class="hero-content">
          <div class="kicker">${escapeHtml(siteName)} · Featured tonight</div>
          <h1>${escapeHtml(featured.title)}</h1>
          <div class="meta-row">
            <span class="pill gold">★ ${rating(featured)}</span>
            <span class="pill">${CineAPI.yearOf(featured)}</span>
            ${CineAPI.genreNames(featured, state.genres)
              .slice(0, 3)
              .map((name) => `<span class="pill">${escapeHtml(name)}</span>`)
              .join("")}
          </div>
          <p>${escapeHtml(featured.overview || "")}</p>
          <div class="hero-actions">
            <a class="btn btn-gold" href="#/movie/${featured.id}">View details</a>
            <button class="btn btn-ghost" data-hero-save="${featured.id}">
              ${isSaved(featured.id) ? "In watchlist" : "Add to watchlist"}
            </button>
          </div>
        </div>
      </section>
      ${data.rows
        .map(
          (row) => `
            <section class="section">
              <div class="section-head">
                <h2>${escapeHtml(row.title)}</h2>
              </div>
              <div class="row">${cards(row.items)}</div>
            </section>
          `
        )
        .join("")}
    `;

    const allMovies = [featured, ...data.rows.flatMap((row) => row.items)];
    bindSaveButtons(allMovies);
    app.querySelector("[data-hero-save]")?.addEventListener("click", () => {
      const saved = toggleWatchlist(featured);
      app.querySelector("[data-hero-save]").textContent = saved ? "In watchlist" : "Add to watchlist";
    });
  }

  async function renderMovies(genreId) {
    const data = await CineAPI.discover(genreId);
    const genre = state.genres.find((item) => String(item.id) === String(genreId));
    app.innerHTML = `
      <div class="page-pad">
        <div class="kicker">Browse</div>
        <h1 class="page-title">${genre ? escapeHtml(genre.name) : "Movies"}</h1>
        <div class="filters">
          <a class="chip ${genreId ? "" : "active"}" href="#/movies">All</a>
          ${state.genres
            .map(
              (item) =>
                `<a class="chip ${String(item.id) === String(genreId) ? "active" : ""}" href="#/movies?genre=${item.id}">${escapeHtml(item.name)}</a>`
            )
            .join("")}
        </div>
        <div class="grid">${cards(data.results)}</div>
      </div>
    `;
    bindSaveButtons(data.results || []);
  }

  async function renderGenres() {
    app.innerHTML = `
      <div class="page-pad">
        <div class="kicker">Collections</div>
        <h1 class="page-title">Genres</h1>
        <div class="genre-grid">
          ${state.genres
            .map(
              (genre) => `
                <a class="genre-card" href="#/movies?genre=${genre.id}">
                  <strong>${escapeHtml(genre.name)}</strong>
                  <span class="muted">Explore titles</span>
                </a>
              `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  async function renderSearch(query) {
    searchInput.value = query;
    const data = await CineAPI.search(query);
    app.innerHTML = `
      <div class="page-pad">
        <div class="kicker">Search</div>
        <h1 class="page-title">${query ? `Results for “${escapeHtml(query)}”` : "Search movies"}</h1>
        <div class="grid">${cards(data.results)}</div>
      </div>
    `;
    bindSaveButtons(data.results || []);
  }

  async function renderMovie(id) {
    const movie = await CineAPI.details(id);
    const bg = backdropUrl(movie);
    const trailer = (movie.videos?.results || []).find(
      (video) => video.site === "YouTube" && (video.type === "Trailer" || video.type === "Teaser")
    );
    const similar = movie.similar?.results || [];
    const cast = (movie.credits?.cast || []).slice(0, 12);

    app.innerHTML = `
      <section class="detail-hero">
        <div class="detail-bg ${bg ? "" : "fallback"}" style="${bg ? `background-image:url('${bg}')` : ""}"></div>
        <div class="page-pad detail-layout">
          <div class="detail-poster">
            <div class="poster ${movie.poster_path ? "" : "fallback"}" ${posterStyle(movie.poster_path)}></div>
          </div>
          <div class="detail-copy">
            <div class="kicker">Movie details</div>
            <h1>${escapeHtml(movie.title)}</h1>
            <div class="detail-meta">
              <span class="pill gold">★ ${rating(movie)}</span>
              <span class="pill">${CineAPI.yearOf(movie)}</span>
              ${movie.runtime ? `<span class="pill">${movie.runtime} min</span>` : ""}
              ${(movie.genres || [])
                .map((genre) => `<span class="pill">${escapeHtml(genre.name)}</span>`)
                .join("")}
            </div>
            <p>${escapeHtml(movie.overview || "No overview available.")}</p>
            <div class="detail-actions">
              <button class="btn btn-gold" data-detail-save>${isSaved(movie.id) ? "In watchlist" : "Add to watchlist"}</button>
              <a class="btn btn-ghost" href="#/movies">Back to movies</a>
            </div>
          </div>
        </div>
      </section>
      <div class="page-pad">
        ${
          trailer
            ? `<div class="trailer-wrap">
                <h2>Trailer</h2>
                <iframe
                  src="https://www.youtube.com/embed/${encodeURIComponent(trailer.key)}"
                  title="${escapeHtml(movie.title)} trailer"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowfullscreen
                ></iframe>
              </div>`
            : ""
        }
        <div class="cast-row-wrap">
          <h2>Cast</h2>
          <div class="cast-row">
            ${
              cast.length
                ? cast
                    .map(
                      (person) => `
                        <article class="cast-card">
                          <div class="poster ${person.profile_path ? "" : "fallback cast-fallback"}" ${posterStyle(person.profile_path)}>
                            ${person.profile_path ? "" : `<span>${escapeHtml(initials(person.name))}</span>`}
                          </div>
                          <div>
                            <strong>${escapeHtml(person.name)}</strong><br />
                            <span class="muted">${escapeHtml(person.character || "")}</span>
                          </div>
                        </article>
                      `
                    )
                    .join("")
                : `<div class="empty">Cast information is unavailable.</div>`
            }
          </div>
        </div>
        <section class="section" style="width:100%; padding-left:0; padding-right:0;">
          <div class="section-head"><h2>More like this</h2></div>
          <div class="row">${cards(similar)}</div>
        </section>
      </div>
    `;

    app.querySelector("[data-detail-save]")?.addEventListener("click", () => {
      const saved = toggleWatchlist(movie);
      app.querySelector("[data-detail-save]").textContent = saved ? "In watchlist" : "Add to watchlist";
    });
    bindSaveButtons(similar);
  }

  function renderWatchlist() {
    const list = getWatchlist();
    app.innerHTML = `
      <div class="page-pad">
        <div class="kicker">Your list</div>
        <h1 class="page-title">Watchlist</h1>
        <div class="grid">${cards(list)}</div>
      </div>
    `;
    bindSaveButtons(list);
  }

  function renderSettings() {
    const cfg = CineAPI.getConfig();
    const saved = CineAPI.readSettings();
    const { siteName, siteUrl } = siteInfo();
    app.innerHTML = `
      <div class="page-pad">
        <div class="kicker">Third-party API</div>
        <h1 class="page-title">Settings</h1>
        <form class="settings-card" id="settingsForm">
          <p class="help">
            ${escapeHtml(siteName)} is configured for
            <a href="${escapeHtml(siteUrl)}" target="_blank" rel="noreferrer">${escapeHtml(siteUrl.replace(/^https?:\/\//, ""))}</a>.
            Live movies load from a third-party API. TMDB is wired in by default.
            Create a free key at
            <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">themoviedb.org</a>,
            paste it here, and save. If your provider is different, switch to Custom API
            and share the docs so the adapter can be matched to that service.
          </p>
          <label for="provider">Provider</label>
          <select id="provider" name="provider">
            <option value="tmdb" ${cfg.provider === "tmdb" ? "selected" : ""}>TMDB</option>
            <option value="custom" ${cfg.provider === "custom" ? "selected" : ""}>Custom API</option>
          </select>
          <label for="tmdbApiKey">TMDB API key</label>
          <input id="tmdbApiKey" name="tmdbApiKey" type="password" value="${escapeHtml(saved.tmdbApiKey || cfg.tmdb.apiKey || "")}" placeholder="Paste TMDB API key" />
          <label for="tmdbToken">TMDB Read Access Token (optional)</label>
          <input id="tmdbToken" name="tmdbToken" type="password" value="${escapeHtml(saved.tmdbToken || cfg.tmdb.readAccessToken || "")}" placeholder="Paste TMDB token" />
          <label for="customBaseUrl">Custom API base URL</label>
          <input id="customBaseUrl" name="customBaseUrl" type="url" value="${escapeHtml(saved.customBaseUrl || cfg.custom.baseUrl || "")}" placeholder="https://api.example.com" />
          <label for="customApiKey">Custom API key</label>
          <input id="customApiKey" name="customApiKey" type="password" value="${escapeHtml(saved.customApiKey || cfg.custom.apiKey || "")}" placeholder="Optional bearer token" />
          <div class="form-actions">
            <button class="btn btn-gold" type="submit">Save and reload</button>
            <button class="btn btn-ghost" type="button" id="clearApi">Use demo catalog</button>
          </div>
        </form>
      </div>
    `;

    document.getElementById("settingsForm").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      CineAPI.writeSettings({
        provider: form.get("provider"),
        tmdbApiKey: String(form.get("tmdbApiKey") || "").trim(),
        tmdbToken: String(form.get("tmdbToken") || "").trim(),
        customBaseUrl: String(form.get("customBaseUrl") || "").trim(),
        customApiKey: String(form.get("customApiKey") || "").trim(),
      });
      showToast("API settings saved");
      location.hash = "#/";
      location.reload();
    });

    document.getElementById("clearApi").addEventListener("click", () => {
      CineAPI.writeSettings({});
      showToast("Demo catalog enabled");
      location.reload();
    });
  }

  async function render() {
    const route = parseRoute();
    setActiveNav(route);
    header.classList.remove("open");
    demoBanner.classList.toggle("hidden", CineAPI.hasLiveApi());
    loading();

    try {
      if (!state.genres.length) {
        state.genres = await CineAPI.genres();
      }
      if (route.name === "home") await renderHome();
      else if (route.name === "movies") await renderMovies(route.genre);
      else if (route.name === "genre") await renderMovies(route.id);
      else if (route.name === "genres") await renderGenres();
      else if (route.name === "search") await renderSearch(route.q);
      else if (route.name === "movie") await renderMovie(route.id);
      else if (route.name === "watchlist") renderWatchlist();
      else if (route.name === "settings") renderSettings();
      window.scrollTo(0, 0);
    } catch (error) {
      app.innerHTML = `
        <div class="page-pad">
          <div class="status">
            <h1 class="page-title">Could not load movies</h1>
            <p class="muted">${escapeHtml(error.message || "Unknown error")}</p>
            <div class="hero-actions">
              <a class="btn btn-gold" href="#/settings">Open API settings</a>
              <a class="btn btn-ghost" href="#/">Go home</a>
            </div>
          </div>
        </div>
      `;
    }
  }

  menuBtn.addEventListener("click", () => header.classList.toggle("open"));
  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const q = searchInput.value.trim();
    location.hash = q ? `#/search?q=${encodeURIComponent(q)}` : "#/movies";
  });
  window.addEventListener("hashchange", render);

  applyBranding();
  saveWatchlist(getWatchlist());
  if (!location.hash) location.hash = "#/";
  render();
})();
