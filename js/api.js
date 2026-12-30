(function () {
  const SETTINGS_KEY = "moviesfunda.settings";
  const LEGACY_SETTINGS_KEY = "cinevault.settings";

  function migrateSettings() {
    try {
      if (localStorage.getItem(SETTINGS_KEY)) return;
      const legacy = localStorage.getItem(LEGACY_SETTINGS_KEY);
      if (legacy) localStorage.setItem(SETTINGS_KEY, legacy);
    } catch {
      // Ignore storage access errors and keep using in-memory defaults.
    }
  }

  function readSettings() {
    migrateSettings();
    try {
      return JSON.parse(
        localStorage.getItem(SETTINGS_KEY) || localStorage.getItem(LEGACY_SETTINGS_KEY) || "{}"
      );
    } catch {
      return {};
    }
  }

  function writeSettings(next) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    localStorage.setItem(LEGACY_SETTINGS_KEY, JSON.stringify(next));
  }

  function getSiteConfig() {
    return window.MOVIESFUNDA_CONFIG || window.CINEVAULT_CONFIG || {};
  }

  function getConfig() {
    const saved = readSettings();
    const base = getSiteConfig();
    return {
      siteName: base.siteName || "MoviesFunda",
      siteUrl: base.siteUrl || "https://moviesfunda.online",
      provider: saved.provider || base.provider || "tmdb",
      tmdb: {
        ...(base.tmdb || {}),
        apiKey: saved.tmdbApiKey || base.tmdb?.apiKey || "",
        readAccessToken: saved.tmdbToken || base.tmdb?.readAccessToken || "",
      },
      custom: {
        ...(base.custom || {}),
        baseUrl: saved.customBaseUrl || base.custom?.baseUrl || "",
        apiKey: saved.customApiKey || base.custom?.apiKey || "",
      },
    };
  }

  function hasLiveApi() {
    const cfg = getConfig();
    if (cfg.provider === "custom") {
      return Boolean(cfg.custom.baseUrl);
    }
    return Boolean(cfg.tmdb.apiKey || cfg.tmdb.readAccessToken);
  }

  function imageUrl(path, size) {
    if (!path) return "";
    if (/^https?:\/\//i.test(path)) return path;
    const cfg = getConfig();
    return `${cfg.tmdb.imageBase}/${size || "w500"}${path}`;
  }

  function yearOf(movie) {
    return (movie.release_date || movie.first_air_date || "").slice(0, 4) || "—";
  }

  function genreNames(movie, genres) {
    const ids = movie.genre_ids || (movie.genres || []).map((g) => g.id);
    return ids
      .map((id) => (genres || []).find((g) => g.id === id)?.name)
      .filter(Boolean);
  }

  async function tmdbFetch(path, params) {
    const cfg = getConfig();
    const url = new URL(cfg.tmdb.baseUrl + path);
    url.searchParams.set("language", cfg.tmdb.language || "en-US");
    Object.entries(params || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, value);
      }
    });

    const headers = { Accept: "application/json" };
    if (cfg.tmdb.readAccessToken) {
      headers.Authorization = `Bearer ${cfg.tmdb.readAccessToken}`;
    } else if (cfg.tmdb.apiKey) {
      url.searchParams.set("api_key", cfg.tmdb.apiKey);
    }

    const res = await fetch(url, { headers });
    if (!res.ok) {
      throw new Error(`TMDB request failed (${res.status})`);
    }
    return res.json();
  }

  async function customFetch(path, params) {
    const cfg = getConfig();
    const url = new URL(path.replace(/^\//, ""), cfg.custom.baseUrl.replace(/\/?$/, "/"));
    Object.entries(params || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, value);
      }
    });
    const headers = { Accept: "application/json" };
    if (cfg.custom.apiKey) {
      headers.Authorization = `Bearer ${cfg.custom.apiKey}`;
    }
    const res = await fetch(url, { headers });
    if (!res.ok) {
      throw new Error(`Custom API request failed (${res.status})`);
    }
    return res.json();
  }

  function demoMovies() {
    const demo = window.MOVIESFUNDA_DEMO || window.CINEVAULT_DEMO || {};
    return (demo.movies || []).map((movie) => ({ ...movie }));
  }

  function demoGenres() {
    const demo = window.MOVIESFUNDA_DEMO || window.CINEVAULT_DEMO || {};
    return demo.genres || [];
  }

  function sortByRating(list) {
    return [...list].sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
  }

  function sortByDate(list) {
    return [...list].sort((a, b) => String(b.release_date).localeCompare(String(a.release_date)));
  }

  const api = {
    getConfig,
    getSiteConfig,
    readSettings,
    writeSettings,
    hasLiveApi,
    imageUrl,
    yearOf,
    genreNames,

    async genres() {
      if (!hasLiveApi()) return demoGenres();
      const cfg = getConfig();
      if (cfg.provider === "custom") {
        const data = await customFetch("/genres");
        return data.genres || data;
      }
      const data = await tmdbFetch("/genre/movie/list");
      return data.genres || [];
    },

    async home() {
      if (!hasLiveApi()) {
        const movies = demoMovies();
        return {
          featured: movies[0],
          rows: [
            { title: "Trending", items: movies.slice(0, 12) },
            { title: "Top Rated", items: sortByRating(movies).slice(0, 12) },
            { title: "New & Notable", items: sortByDate(movies).slice(0, 12) },
            { title: "Action & Adventure", items: movies.filter((m) => m.genre_ids.includes(28) || m.genre_ids.includes(12)) },
            { title: "Drama", items: movies.filter((m) => m.genre_ids.includes(18)) },
          ],
        };
      }

      const cfg = getConfig();
      if (cfg.provider === "custom") {
        return customFetch("/home");
      }

      const [trending, popular, topRated, upcoming, nowPlaying] = await Promise.all([
        tmdbFetch("/trending/movie/week"),
        tmdbFetch("/movie/popular"),
        tmdbFetch("/movie/top_rated"),
        tmdbFetch("/movie/upcoming"),
        tmdbFetch("/movie/now_playing"),
      ]);

      return {
        featured: trending.results?.[0] || popular.results?.[0],
        rows: [
          { title: "Trending This Week", items: trending.results || [] },
          { title: "Popular", items: popular.results || [] },
          { title: "Top Rated", items: topRated.results || [] },
          { title: "Now Playing", items: nowPlaying.results || [] },
          { title: "Upcoming", items: upcoming.results || [] },
        ],
      };
    },

    async discover(genreId, page) {
      if (!hasLiveApi()) {
        const movies = demoMovies().filter((movie) =>
          genreId ? movie.genre_ids.includes(Number(genreId)) : true
        );
        return { results: movies, page: 1, total_pages: 1 };
      }

      const cfg = getConfig();
      if (cfg.provider === "custom") {
        return customFetch("/movies", { genre: genreId, page: page || 1 });
      }

      return tmdbFetch("/discover/movie", {
        with_genres: genreId || "",
        sort_by: "popularity.desc",
        page: page || 1,
        include_adult: "false",
      });
    },

    async search(query) {
      const q = String(query || "").trim();
      if (!q) return { results: [] };

      if (!hasLiveApi()) {
        const needle = q.toLowerCase();
        return {
          results: demoMovies().filter(
            (movie) =>
              movie.title.toLowerCase().includes(needle) ||
              movie.overview.toLowerCase().includes(needle)
          ),
        };
      }

      const cfg = getConfig();
      if (cfg.provider === "custom") {
        return customFetch("/search", { q });
      }
      return tmdbFetch("/search/movie", { query: q, include_adult: "false" });
    },

    async details(id) {
      if (!hasLiveApi()) {
        const movie = demoMovies().find((item) => String(item.id) === String(id));
        if (!movie) throw new Error("Movie not found");
        const genres = demoGenres();
        return {
          ...movie,
          genres: movie.genre_ids
            .map((gid) => genres.find((g) => g.id === gid))
            .filter(Boolean),
          credits: {
            cast: (movie.cast || []).map((name, index) => ({
              id: index + 1,
              name,
              character: "Cast",
              profile_path: "",
            })),
          },
          videos: {
            results: movie.trailer
              ? [{ key: movie.trailer, site: "YouTube", type: "Trailer" }]
              : [],
          },
          similar: {
            results: demoMovies()
              .filter((item) => item.id !== movie.id)
              .filter((item) => item.genre_ids.some((gid) => movie.genre_ids.includes(gid)))
              .slice(0, 12),
          },
        };
      }

      const cfg = getConfig();
      if (cfg.provider === "custom") {
        return customFetch(`/movies/${id}`);
      }

      return tmdbFetch(`/movie/${id}`, {
        append_to_response: "credits,videos,similar",
      });
    },
  };

  window.CineAPI = api;
})();
