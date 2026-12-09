/**
 * Affiche tous les matchs futurs depuis le fichier public agrégé par le moteur V2.
 * Les dates sources sont UTC ; l'affichage est converti en heure de Paris.
 */
(() => {
  const DATA_URL = "./data/matches_future.json";
  const NOW = Date.now();
  const STANDINGS_URL = "./data/standings.json";
  const GOAL_PREDICTIONS_URL = "./data/goal-predictions.json";
  const OVER_UNDER_V2_URL = "./data/over-under-v2-predictions.json";
  const O15_V1_URL = "./data/o15-v1-predictions.json";
  const O15_V2_URL = "./data/o15-v2-predictions.json";
  const O15_V21_URL = "./data/o15-v2-1-predictions.json";
  const O15_V22_URL = "./data/o15-v2-2-predictions.json";
  const O15_V23_URL = "./data/o15-v2-3-predictions.json";
  const O25_V2_URL = "./data/o25-v2-predictions.json";
  const O25_V21_URL = "./data/o25-v2-1-predictions.json";
  const O25_V22_URL = "./data/o25-v2-2-predictions.json";
  const O25_V23_URL = "./data/o25-v2-3-predictions.json";
  const O25_V1_URL = "./data/o25-v1-predictions.json";
  const BTTS_V1_URL = "./data/btts-v1-predictions.json";
  const BTTS_V2_URL = "./data/btts-v2-predictions.json";
  const BTTS_V21_URL = "./data/btts-v2-1-predictions.json";
  const BTTS_V22_URL = "./data/btts-v2-2-predictions.json";
  const BTTS_V23_URL = "./data/btts-v2-3-predictions.json";

  // Codes d'affichage uniques des 12 compétitions suivies.
  // Les identifiants PitchAPI et les slugs de données restent inchangés.
  const COMPETITION_DISPLAY_CODES = {
    "gb-premier-league":"PL", "premier league":"PL",
    "de-bundesliga":"BUN", "bundesliga":"BUN",
    "es-la-liga":"LL", "la liga":"LL", "laliga":"LL",
    "it-serie-a":"SA", "serie a":"SA",
    "fr-ligue-1":"L1", "ligue 1":"L1",
    "fr-ligue-2":"L2", "ligue 2":"L2",
    "be-first-division-a":"BPL", "belgian pro league":"BPL", "first division a":"BPL",
    "pt-primeira-liga":"PPL", "primeira liga":"PPL", "liga portugal":"PPL",
    "us-mls":"MLS", "mls":"MLS",
    "uefa-champions-league":"LDC", "champions league":"LDC", "uefa champions league":"LDC",
    "uefa-europa-league":"UEL", "europa league":"UEL", "uefa europa league":"UEL",
    "jp-j1-league":"J1", "j1 league":"J1", "japan j1 league":"J1", "j league":"J1"
  };
  const normalizeCompetitionKey = (value) => String(value || "")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .trim().toLowerCase().replace(/\s+/g, " ");
  const getCompetitionDisplayCode = (value, fallbackName = "") => {
    const key = normalizeCompetitionKey(value);
    const nameKey = normalizeCompetitionKey(fallbackName);
    return COMPETITION_DISPLAY_CODES[key] || COMPETITION_DISPLAY_CODES[nameKey] || "";
  };

  const list = document.getElementById("upcomingMatchesList");
  const template = document.getElementById("upcomingMatchTemplate");
  if (!list || !template) return;

  // Les infobulles sont montées directement dans body pour échapper aux overflow:hidden.
  const historyTooltip = document.createElement("div");
  historyTooltip.className = "history-tooltip-portal";
  historyTooltip.setAttribute("role", "tooltip");
  historyTooltip.hidden = true;
  document.body.appendChild(historyTooltip);
  let activeHistoryTooltip = null;
  const hideHistoryTooltip = () => {
    historyTooltip.hidden = true;
    activeHistoryTooltip = null;
  };
  const showHistoryTooltip = (chip) => {
    const content = chip?.getAttribute("data-tooltip");
    if (!content) return hideHistoryTooltip();
    activeHistoryTooltip = chip;
    historyTooltip.textContent = content;
    historyTooltip.hidden = false;
    const rect = chip.getBoundingClientRect();
    const tip = historyTooltip.getBoundingClientRect();
    const margin = 8;
    let left = rect.left + rect.width / 2 - tip.width / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - tip.width - margin));
    let top = rect.top - tip.height - 9;
    if (top < margin) top = rect.bottom + 9;
    if (top + tip.height > window.innerHeight - margin) top = Math.max(margin, window.innerHeight - tip.height - margin);
    historyTooltip.style.left = left + "px";
    historyTooltip.style.top = top + "px";
  };
  document.addEventListener("pointerover", (event) => {
    const chip = event.target.closest?.(".history-form-chip[data-tooltip]");
    if (chip) showHistoryTooltip(chip);
  });
  document.addEventListener("pointerout", (event) => {
    const chip = event.target.closest?.(".history-form-chip[data-tooltip]");
    if (chip && !chip.contains(event.relatedTarget)) hideHistoryTooltip();
  });
  document.addEventListener("focusin", (event) => {
    const chip = event.target.closest?.(".history-form-chip[data-tooltip]");
    if (chip) showHistoryTooltip(chip);
  });
  document.addEventListener("focusout", (event) => {
    if (event.target.closest?.(".history-form-chip[data-tooltip]")) hideHistoryTooltip();
  });
  window.addEventListener("scroll", hideHistoryTooltip, true);
  window.addEventListener("resize", hideHistoryTooltip);

  const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
    weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "Europe/Paris"
  });
  const timeFormatter = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris"
  });

  const safeLogoUrl = (value) => {
    if (typeof value !== "string") return "";
    try {
      const url = new URL(value, window.location.href);
      return url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  };

  const setText = (root, field, value) => {
    const node = root.querySelector('[data-field="' + field + '"]');
    if (node) node.textContent = value == null ? "" : String(value);
    return node;
  };

  const setLogo = (root, field, value, teamName) => {
    const image = root.querySelector('[data-field="' + field + '"]');
    const url = safeLogoUrl(value);
    if (!image || !url) return;
    image.src = url;
    image.alt = "Logo " + teamName;
    image.hidden = false;
    image.addEventListener("error", () => {
      image.hidden = true;
      image.removeAttribute("src");
    }, { once: true });
  };

  // Indexe les statistiques de classement par compétition et identifiant d'équipe.
  const buildStandingsIndex = (data) => {
    const index = new Map();
    const competitions = Array.isArray(data?.competitions) ? data.competitions : [];
    competitions.forEach((competition) => {
      const teams = new Map();
      (Array.isArray(competition.standings) ? competition.standings : []).forEach((row) => {
        const teamId = row.team_id || row.team?.id;
        if (!teamId) return;
        const played = Number(row.played ?? row.matches_played);
        const position = Number(row.position);
        teams.set(String(teamId), {
          played: Number.isInteger(played) && played >= 0 ? played : null,
          position: Number.isInteger(position) && position > 0 ? position : null
        });
      });
      if (teams.size) index.set(String(competition.id), { season: competition.season || data.season, teams });
    });
    return index;
  };

  const buildGoalPredictionsIndex = (data) => {
    const source = data?.matches && typeof data.matches === "object" ? data.matches : {};
    return new Map(Object.entries(source).map(([key, value]) => [String(key), value]));
  };
  const buildOverUnderV2Index = (data) => {
    const source = data?.matches && typeof data.matches === "object" ? data.matches : {};
    return new Map(Object.entries(source).map(([key, value]) => [String(key), value]));
  };

  const competitionCountryFlags = {
    "be-first-division-a":"BE",
    "de-bundesliga":"DE",
    "es-la-liga":"ES",
    "fr-ligue-1":"FR",
    "fr-ligue-2":"FR",
    "gb-premier-league":"GB",
    "it-serie-a":"IT",
    "jp-j1-league":"JP",
    "pt-primeira-liga":"PT",
    "us-mls":"US",
    "uefa-champions-league":"EU",
    "uefa-europa-league":"EU"
  };
  const getCompetitionCountryFlag = (match) => {
    const slug = String(match?.competition_slug || "").trim().toLowerCase();
    if (competitionCountryFlags[slug]) return competitionCountryFlags[slug];
    const name = normalizeCompetitionKey(match?.competition);
    if (name.includes("champions league") || name.includes("ligue des champions")
      || name.includes("europa league") || name.includes("ligue europa")) return "EU";
    if (name === "ligue 1" || name === "ligue 2") return "FR";
    if (name === "mls" || name.includes("major league soccer")) return "US";
    return "";
  };
  const countryFlagHtml = (code, className) => code
    ? '<img class="' + className + '" src="./assets/flags/' + code.toLowerCase() + '.svg" alt="Drapeau ' + code + '" width="20" height="14" loading="lazy" decoding="async">'
    : "";

  let selectedMatchKey = "";

  const getEstimatedPhase = (match, standingsIndex) => {
    const competition = standingsIndex.get(String(match.competition_slug || ""));
    if (!competition || (competition.season && match.season && competition.season !== match.season)) return "";
    const homePlayed = competition.teams.get(String(match.home_team_id || ""))?.played;
    const awayPlayed = competition.teams.get(String(match.away_team_id || ""))?.played;
    if (!Number.isInteger(homePlayed) || !Number.isInteger(awayPlayed)) return "";
    return "Journée " + (Math.min(homePlayed, awayPlayed) + 1);
  };

  const renderMatch = (match, standingsIndex) => {
    const kickoff = new Date(match.kickoff_utc);
    if (!match.home_team || !match.away_team || !Number.isFinite(kickoff.getTime())) return null;

    const fragment = template.content.cloneNode(true);
    const card = fragment.querySelector(".upcoming-match-card");
    const time = card.querySelector('[data-field="kickoff"]');
    if (time) {
      time.innerHTML = '<span class="match-date"></span><span class="match-time"></span>';
      time.querySelector(".match-date").textContent = dateFormatter.format(kickoff);
      time.querySelector(".match-time").textContent = timeFormatter.format(kickoff);
      time.dateTime = kickoff.toISOString();
    }

    const competitionName = match.competition || "";
    const competitionDisplayName = ({
      "uefa-champions-league":"Ligue des champions",
      "uefa-europa-league":"Ligue Europa"
    })[String(match.competition_slug || "").trim().toLowerCase()] || competitionName;
    const competitionKey = competitionName.trim().toLowerCase();
    const competitionCodes = {
      "premier league":"PL", "championship":"CH", "ligue 1":"L1", "ligue 2":"L2",
      "la liga":"LL", "laliga":"LL", "serie a":"SA", "bundesliga":"BL",
      "eredivisie":"ED", "primeira liga":"P", "pro league":"BPL", "belgian pro league":"BPL",
      "champions league":"C1", "uefa champions league":"C1", "europa league":"EL",
      "uefa europa league":"EL", "conference league":"C4", "coupe de france":"CDF"
    };
    const competitionCode = competitionCodes[competitionKey]
      || competitionName.trim().split(/\s+/).filter(Boolean).map(word => word[0]).join("").slice(0, 3).toUpperCase()
      || "—";
    const competitionElement = setText(card, "competition", competitionDisplayName || competitionCode);
    if (competitionElement) competitionElement.title = competitionName || competitionCode;
    const phase = getEstimatedPhase(match, standingsIndex);
    const roundLabel = phase || match.round || "";
    const roundDisplay = typeof roundLabel === "string"
      ? roundLabel.replace(/\bJournée\s*(\d+)\b/gi, "J$1")
      : roundLabel;
    const round = setText(card, "round", roundDisplay);
    if (round) round.hidden = !phase && !match.round;

    setText(card, "home-name", match.home_team);
    setText(card, "away-name", match.away_team);
    const competitionStandings = standingsIndex.get(String(match.competition_slug || ""));
    const seasonMatches = !competitionStandings?.season || !match.season || competitionStandings.season === match.season;
    const homePosition = seasonMatches ? competitionStandings?.teams.get(String(match.home_team_id || ""))?.position : null;
    const awayPosition = seasonMatches ? competitionStandings?.teams.get(String(match.away_team_id || ""))?.position : null;
    const formatPosition = (position) => {
      const rankText = String(position ?? "").trim().replace(/^#\s*/, "").replace(/(?:er|e|ème|eme)$/i, "");
      const rank = Number(rankText);
      return Number.isInteger(rank) && rank > 0 ? "# " + rank : "";
    };
    const homePositionNode = setText(card, "home-position", formatPosition(homePosition));
    const awayPositionNode = setText(card, "away-position", formatPosition(awayPosition));
    if (homePositionNode) homePositionNode.hidden = !homePosition;
    if (awayPositionNode) awayPositionNode.hidden = !awayPosition;
    setLogo(card, "home-logo", match.provider_record?.home_team?.image_url, match.home_team);
    setLogo(card, "away-logo", match.provider_record?.away_team?.image_url, match.away_team);
    const matchKey = String(match.id || [match.competition_slug, match.kickoff_utc, match.home_team, match.away_team].join("|"));
    card.dataset.matchKey = matchKey;
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    card.setAttribute("aria-pressed", String(matchKey === selectedMatchKey));
    card.setAttribute("aria-label", "Sélectionner le match " + match.home_team + " contre " + match.away_team);
    if (matchKey === selectedMatchKey) card.classList.add("is-selected");
    return fragment;
  };

  const loadMatchAnalytics = async () => {
    const cacheBust = "?v=" + Date.now();
    try {
      const manifestResponse = await fetch("./data/match-analytics-manifest.json" + cacheBust, { cache: "no-store" });
      if (!manifestResponse.ok) throw new Error("Manifest HTTP " + manifestResponse.status);
      const manifest = await manifestResponse.json();
      const chunkRefs = (manifest.partitions || []).flatMap((partition) => partition.files || []);
      const chunks = await Promise.all(chunkRefs.map(async (file) => {
        const response = await fetch("./data/match-analytics/" + file.path + cacheBust, { cache: "no-store" });
        if (!response.ok) throw new Error("Chunk HTTP " + response.status + " : " + file.path);
        return response.json();
      }));
      const competitions = new Map();
      chunks.forEach((chunk) => {
        const comp = chunk.competition || {};
        const id = String(comp.id || "unknown");
        if (!competitions.has(id)) competitions.set(id, { id, name: comp.name || id, teams: new Map(), matches: [] });
        const target = competitions.get(id);
        (chunk.teams || []).forEach((team) => {
          const teamId = String(team.team_id || "");
          if (!teamId) return;
          const existing = target.teams.get(teamId) || { ...team, recent_match_ids: [] };
          existing.recent_match_ids = [...new Set([...(existing.recent_match_ids || []), ...(team.recent_match_ids || [])])];
          existing.season_matches_count = Math.max(Number(existing.season_matches_count || 0), Number(team.season_matches_count || 0));
          target.teams.set(teamId, existing);
        });
        target.matches.push(...(chunk.matches || []));
      });
      return { schema_version: 1, generated_at_utc: manifest.generated_at_utc, competitions: [...competitions.values()].map((item) => ({ ...item, teams: [...item.teams.values()] })) };
    } catch (error) {
      console.error("Chargement des statistiques partitionnées indisponible.", error);
      return null;
    }
  };
  Promise.all([
    fetch(DATA_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); }),
    fetch(STANDINGS_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Classements indisponibles : numéros de classement et de journée masqués.", error); return null; }),
    fetch(GOAL_PREDICTIONS_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Estimations de buts attendus indisponibles.", error); return null; }),
    fetch(OVER_UNDER_V2_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Pronostics V2 Over/Under indisponibles.", error); return null; }),
    fetch(O15_V2_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données O15 V2 Poisson indisponibles.", error); return null; }),
    fetch(O15_V21_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données O15 V2.1 repos/fatigue indisponibles.", error); return null; }),
    fetch(O15_V22_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données O15 V2.2 dynamique indisponibles.", error); return null; }),
    fetch(O15_V23_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données O15 V2.3 météo indisponibles.", error); return null; }),
    fetch(O25_V2_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données O25 V2 Poisson indisponibles.", error); return null; }),
    fetch(O25_V21_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données O25 V2.1 repos/fatigue indisponibles.", error); return null; }),
    fetch(O25_V22_URL + "?v=" + Date.now(), { cache: "no-store" }).then(r => { if (!r.ok) throw new Error("HTTP "+r.status); return r.json(); }).catch(e => { console.warn("Données O25 V2.2 indisponibles.",e); return null; }),
    fetch(O25_V23_URL + "?v=" + Date.now(), { cache: "no-store" }).then(r => { if (!r.ok) throw new Error("HTTP "+r.status); return r.json(); }).catch(e => { console.warn("Données O25 V2.3 indisponibles.",e); return null; }),
    fetch(O15_V1_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données O15 V1 indisponibles.", error); return null; }),
    fetch(O25_V1_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données O25 V1 indisponibles.", error); return null; }),
    fetch(BTTS_V1_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données BTTS V1 indisponibles.", error); return null; }),
    fetch(BTTS_V2_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données BTTS V2 indisponibles.", error); return null; }),
    fetch(BTTS_V21_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données BTTS V2.1 indisponibles.", error); return null; }),
    fetch(BTTS_V22_URL + "?v=" + Date.now(), { cache: "no-store" }).then(r => { if (!r.ok) throw new Error("HTTP "+r.status); return r.json(); }).catch(e => { console.warn("Données BTTS V2.2 indisponibles.",e); return null; }),
    fetch(BTTS_V23_URL + "?v=" + Date.now(), { cache: "no-store" }).then(r => { if (!r.ok) throw new Error("HTTP "+r.status); return r.json(); }).catch(e => { console.warn("Données BTTS V2.3 indisponibles.",e); return null; }),
    fetch("./data/prediction-engine-results.json?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Résultats pré-calculés V1/V2/V3 indisponibles.", error); return null; }),
    fetch("./data/prediction-engine-v1-1.json?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Résultats indépendants V1.1 indisponibles.", error); return null; }),
    fetch("./data/team-diagnostics.json?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Diagnostics équipes indépendants indisponibles.", error); return null; }),
    loadMatchAnalytics(),
    fetch("./data/prediction-history.json?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Archive des pronostics expérimentaux indisponible.", error); return null; }),
  ])
     .then(([matches, standings, goalPredictions, overUnderV2, o15V2Data, o15V21Data, o15V22Data, o15V33Data, o25V2Data, o25V21Data, o25V22Data, o25V23Data, o15V1Data, o25V1Data, bttsV1Data, bttsV2Data, bttsV21Data, bttsV22Data, bttsV23Data, unifiedResults, v1_1Results, teamDiagnosticsPayload, matchAnalytics, predictionHistory]) => {
      const matchRecords = matches;
      if (!Array.isArray(matchRecords)) throw new Error("Format de données inattendu");

      const standingsIndex = buildStandingsIndex(standings);
      const goalPredictionsIndex = buildGoalPredictionsIndex(goalPredictions);
      const overUnderV2Index = buildOverUnderV2Index(overUnderV2);
      const o15V2Index = new Map(Object.entries(o15V2Data?.matches && typeof o15V2Data.matches === "object" ? o15V2Data.matches : {}));
      const o15V21Index = new Map(Object.entries(o15V21Data?.matches && typeof o15V21Data.matches === "object" ? o15V21Data.matches : {}));
      const o15V22Index = new Map(Object.entries(o15V22Data?.matches && typeof o15V22Data.matches === "object" ? o15V22Data.matches : {}));
      const o15V33Index = new Map(Object.entries(o15V33Data?.matches && typeof o15V33Data.matches === "object" ? o15V33Data.matches : {}));
      const o25V2Index = new Map(Object.entries(o25V2Data?.matches && typeof o25V2Data.matches === "object" ? o25V2Data.matches : {}));
      const o25V21Index = new Map(Object.entries(o25V21Data?.matches && typeof o25V21Data.matches === "object" ? o25V21Data.matches : {}));
       const o25V22Index = new Map(Object.entries(o25V22Data?.matches && typeof o25V22Data.matches === "object" ? o25V22Data.matches : {}));
       const o25V23Index = new Map(Object.entries(o25V23Data?.matches && typeof o25V23Data.matches === "object" ? o25V23Data.matches : {}));
      const o15V1Index = new Map(Object.entries(o15V1Data?.matches && typeof o15V1Data.matches === "object" ? o15V1Data.matches : {}));
      const o25V1Index = new Map(Object.entries(o25V1Data?.matches && typeof o25V1Data.matches === "object" ? o25V1Data.matches : {}));
      const bttsV1Index = new Map(Object.entries(bttsV1Data?.matches && typeof bttsV1Data.matches === "object" ? bttsV1Data.matches : {}));
      const bttsV2Index = new Map(Object.entries(bttsV2Data?.matches && typeof bttsV2Data.matches === "object" ? bttsV2Data.matches : {}));
      const bttsV21Index = new Map(Object.entries(bttsV21Data?.matches && typeof bttsV21Data.matches === "object" ? bttsV21Data.matches : {}));
       const bttsV22Index = new Map(Object.entries(bttsV22Data?.matches && typeof bttsV22Data.matches === "object" ? bttsV22Data.matches : {}));
       const bttsV23Index = new Map(Object.entries(bttsV23Data?.matches && typeof bttsV23Data.matches === "object" ? bttsV23Data.matches : {}));
      const engineResultsIndex = new Map((Array.isArray(unifiedResults?.matches) ? unifiedResults.matches : [])
        .map(record => [String(record.match_id || ""), record]));
      const v1_1EngineResultsIndex = new Map((Array.isArray(v1_1Results?.matches) ? v1_1Results.matches : [])
        .map(record => [String(record.match_id || ""), record]));
      const teamDiagnosticsIndex = new Map(Object.entries(
        teamDiagnosticsPayload?.matches && typeof teamDiagnosticsPayload.matches === "object"
          ? teamDiagnosticsPayload.matches : {}
      ));
      const predictionHistoryIndex = new Map((Array.isArray(predictionHistory?.records) ? predictionHistory.records : [])
        .map(record => [String(record.match_id || ""), record]));
      const getPrecomputedV1Market = (marketKey) => {
        const matchId = String(selectedDetailMatch?.match_id || selectedDetailMatch?.provider_match_id || selectedDetailMatch?.id || "");
        return engineResultsIndex.get(matchId)?.engines?.v1?.prediction?.[marketKey] || null;
      };
      const getPrecomputedV1_1Market = (marketKey) => {
        const matchId = String(selectedDetailMatch?.match_id || selectedDetailMatch?.provider_match_id || selectedDetailMatch?.id || "");
        return v1_1EngineResultsIndex.get(matchId)?.engines?.v1_1?.prediction?.[marketKey] || null;
      };
      const renderV1_1Panel = (marketKey, engineName, marketLabel) => {
        const market = getPrecomputedV1_1Market(marketKey);
        const home = market?.home_frequency || {};
        const away = market?.away_frequency || {};
        const homeMatches = Number(home.matches || 0);
        const awayMatches = Number(away.matches || 0);
        const homePct = Number(home.percentage);
        const awayPct = Number(away.percentage);
        const enough = homeMatches >= 2 && awayMatches >= 2
          && Number.isFinite(homePct) && Number.isFinite(awayPct);
        const v11Rules = {
          over_1_5: { threshold: 73, exception: 85, floor: 65, inclusive: true },
          over_2_5: { threshold: 70, exception: 80, floor: 65, inclusive: true },
          btts: { threshold: 70, exception: 80, floor: 60, inclusive: false }
        };
        const rule = v11Rules[marketKey];
        const homeTrigger = rule && (rule.inclusive ? homePct >= rule.exception : homePct > rule.exception);
        const awayTrigger = rule && (rule.inclusive ? awayPct >= rule.exception : awayPct > rule.exception);
        const yes = Boolean(rule && enough && (
          (homePct >= rule.threshold && awayPct >= rule.threshold)
          || (homeTrigger && awayPct >= rule.floor)
          || (awayTrigger && homePct >= rule.floor)
        ));
        const no = Boolean(rule && enough
          && homePct <= 100 - rule.threshold
          && awayPct <= 100 - rule.threshold);
        // Recompute from the two displayed frequencies; ignore potentially stale JSON verdicts.
        const status = !enough ? "unavailable" : yes ? "yes" : no ? "no" : "neutral";
        const verdict = status === "yes" ? "OUI" : status === "no" ? "NON" : status === "neutral" ? "NEUTRE" : "INDISPONIBLE";
        const color = status === "yes" ? "#15803d" : status === "no" ? "#b91c1c" : "#64748b";
        const fmt = value => Number(value).toFixed(2).replace(".", ",") + " %";
        const section = document.createElement("section");
        section.className = "over15-v2-design fixed-historical-engine-panel over15-v1-1-panel";
        section.innerHTML =
          '<header class="over15-v2-design-head"><strong>'+engineName+' · <span style="color:'+color+'">'+verdict+'</span></strong><span>'+marketLabel+' · fréquence historique</span></header>'
          + (enough
            ? '<div class="over15-v2-design-probs fixed-team-columns"><div class="team-home"><strong>'+escapeHtml(selectedDetailMatch.home_team || "Équipe domicile")+'</strong><b>'+fmt(homePct)+'</b><span class="fixed-team-progress" role="img" aria-label="Fréquence '+fmt(homePct)+'"><i style="width:'+Math.max(0,Math.min(100,homePct))+'%"></i></span><small class="over15-historical-samples">'+Number(home.count || 0)+' / '+homeMatches+' matchs à domicile</small></div><div class="team-away"><strong>'+escapeHtml(selectedDetailMatch.away_team || "Équipe extérieure")+'</strong><b>'+fmt(awayPct)+'</b><span class="fixed-team-progress" role="img" aria-label="Fréquence '+fmt(awayPct)+'"><i style="width:'+Math.max(0,Math.min(100,awayPct))+'%"></i></span><small class="over15-historical-samples">'+Number(away.count || 0)+' / '+awayMatches+' matchs à l’extérieur</small></div></div>'
            : '<p class="match-detail-empty">Fréquences historiques par équipe indisponibles : minimum 2 matchs par équipe ou données manquantes.</p>')
          + '<details class="engine-description"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style:disclosure-closed">Comprendre le moteur</summary><ul class="o15-v1-rules-note">'

          + (marketKey === "btts"
            ? '<li>Équipe à domicile : marque au moins 1 but dans ses matchs à domicile.</li>'
              + '<li>Équipe à l’extérieur : marque au moins 1 but dans ses matchs à l’extérieur.</li>'
              + '<li>Le but de l’adversaire n’est pas nécessaire.</li>'
              + '<li>Seuil normal : au moins 70 % pour chacune des deux équipes.</li>'
              + '<li>Exception OUI stricte : une équipe dépasse 80 % et l’autre atteint au moins 60 %.</li>'
              + '<li>NON sans exception : les deux fréquences sont au plus à 30 % ; sinon NEUTRE si le OUI n’est pas validé.</li>'
              + '<li>Minimum : 2 matchs par équipe.</li>'
              + '<li>Maximum : 10 matchs par équipe (les 10 plus récents).</li>'
              + '<li>Historique de la même compétition et de la même saison, avant le coup d’envoi.</li>'
              + '<li>Il s’agit d’une fréquence historique, pas d’une probabilité prédictive.</li>'
            : marketKey === "over_1_5"
              ? '<li>Seuil normal : au moins 73 % pour chacune des deux équipes.</li>'
                + '<li>Exception OUI : une équipe à 85 % minimum et l’autre à 65 % minimum.</li>'
                + '<li>NON sans exception : les deux fréquences sont au plus à 27 % ; sinon NEUTRE si le OUI n’est pas validé.</li>'
                + '<li>Minimum : 2 matchs par équipe.</li>'
                + '<li>Maximum : 10 matchs par équipe (les 10 plus récents).</li>'
                + '<li>Historique de la même compétition et de la même saison, avant le coup d’envoi.</li>'
                + '<li>Il s’agit d’une fréquence historique, pas d’une probabilité prédictive.</li>'
              : '<li>Seuil normal de 70 % sur les deux équipes.</li>'
                + '<li>Exception OUI inclusive : une équipe à 80 % minimum et l’autre à 65 % minimum.</li>'
                + '<li>NON sans exception : les deux fréquences sont au plus à 30 % ; sinon NEUTRE si le OUI n’est pas validé.</li>'
                + '<li>Minimum : 2 matchs par équipe.</li>'
              + '<li>Maximum : 10 matchs par équipe (les 10 plus récents).</li>'
              + '<li>Historique de la même compétition et de la même saison, avant le coup d’envoi.</li>'
              + '<li>Il s’agit d’une fréquence historique, pas d’une probabilité prédictive.</li>')
          + '</ul></details>';
        return section.outerHTML;
      };
      const matchAnalyticsIndex = new Map();
      (Array.isArray(matchAnalytics?.competitions) ? matchAnalytics.competitions : []).forEach((competition) => {
        const matchesById = new Map((Array.isArray(competition.matches) ? competition.matches : [])
          .map((item) => [String(item.match_id), item]));
        const teams = new Map((Array.isArray(competition.teams) ? competition.teams : [])
          .map((team) => [String(team.team_id), team]));
        matchAnalyticsIndex.set(String(competition.id), { matchesById, teams, generatedAt: matchAnalytics.generated_at_utc });
      });

      const normalizePlayerNameForMatch = value => String(value || "")
        .normalize("NFD").replace(/[\u0300-\u036f]/g,"")
        .toLocaleLowerCase("fr").replace(/[^a-z0-9]+/g," ").trim();
      const getUnavailableGoalScorers = targetMatch => {
        const matchId = String(targetMatch?.match_id || targetMatch?.provider_match_id || targetMatch?.id || "");
        const availability = (chatgptAvailabilityRecords || []).find(item => String(item.match_id || "") === matchId);
        if (!availability) return { points:0, unavailable:[], scorers:[], coverage:"unavailable" };
        const analytics = matchAnalyticsIndex.get(String(targetMatch?.competition_slug || ""));
        if (!analytics) return { points:0, unavailable:[], scorers:[], coverage:"unavailable" };
        const kickoff = Date.parse(targetMatch.kickoff_utc || "");
        const sides = [
          { side:"home", teamId:String(targetMatch.home_team_id || ""), name:targetMatch.home_team || "Domicile" },
          { side:"away", teamId:String(targetMatch.away_team_id || ""), name:targetMatch.away_team || "Extérieur" }
        ];
        const facts = [
          ...(Array.isArray(availability.previous_observations) ? availability.previous_observations.flatMap(previous =>
            (Array.isArray(previous?.facts) ? previous.facts : []).map(fact => ({
              ...fact, fact_checked_at_utc:fact.fact_checked_at_utc || previous.checked_at_utc
            }))) : []),
          ...(Array.isArray(availability.facts) ? availability.facts : [])
        ];
        const latestFacts = new Map();
        facts.forEach(fact => {
          if (!fact?.player_name || !fact?.team_side) return;
          const key = fact.team_side+"|"+normalizePlayerNameForMatch(fact.player_name);
          const previous = latestFacts.get(key);
          if (!previous || Date.parse(fact.fact_checked_at_utc || availability.checked_at_utc || 0)
            >= Date.parse(previous.fact_checked_at_utc || availability.checked_at_utc || 0)) latestFacts.set(key,fact);
        });
        const unavailable = [];
        const scorers = [];
        let anyGoalData = false;
        sides.forEach(team => {
          if (!team.teamId) return;
          const teamAnalytics = analytics.teams.get(team.teamId);
          const ids = Array.isArray(teamAnalytics?.recent_match_ids) ? teamAnalytics.recent_match_ids : [];
          const previousMatches = ids.map(id => analytics.matchesById.get(String(id))).filter(item =>
            item && Number.isFinite(kickoff) && Date.parse(item.kickoff_utc || "") < kickoff
          ).sort((a,b) => Date.parse(b.kickoff_utc || 0)-Date.parse(a.kickoff_utc || 0)).slice(0,10);
          const teamScorers = new Map();
          previousMatches.forEach(previous => {
            if (previous.shots_status !== "available" || !Array.isArray(previous.shots?.periods)) return;
            anyGoalData = true;
            previous.shots.periods.flatMap(period => Array.isArray(period?.shots) ? period.shots : []).forEach(shot => {
              if (String(shot?.event_type || "").toLowerCase() !== "goal"
                || String(shot?.team_id || "") !== team.teamId || !shot?.player?.name) return;
              const key = normalizePlayerNameForMatch(shot.player.name);
              if (key) teamScorers.set(key,{name:shot.player.name,id:shot.player.id || null,team:team.name});
            });
          });
          teamScorers.forEach((player,key) => {
            scorers.push(player);
            const fact = latestFacts.get(team.side+"|"+key);
            if (fact?.status === "unavailable") unavailable.push({...player,side:team.side,details:fact.details || ""});
          });
        });
        return { points:-5*unavailable.length, unavailable, scorers, coverage:anyGoalData ? "available" : "unavailable" };
      };
      const now = NOW;
      let upcoming = matchRecords
        .filter((match) => match && match.match_category === "future" && match.status !== "cancelled")
        .filter((match) => match.home_team && match.away_team)
        .map((match) => ({ match, kickoff: Date.parse(match.kickoff_utc) }))
        .filter((entry) => Number.isFinite(entry.kickoff) && entry.kickoff > now)
        .sort((a, b) => a.kickoff - b.kickoff);

      const dateButtons = Array.from(document.querySelectorAll("[data-date-filter]"));
      const teamSearch = document.getElementById("matchTeamSearch");
      const competitionFilter = document.getElementById("competitionFilter");
      const countNode = document.getElementById("matchPeriodCount");
      let activeDateFilter = "today-tomorrow";
      let activeCompetition = "";
      if (competitionFilter) {
        const competitions = new Map();
        upcoming.forEach(({ match }) => {
          const slug = String(match.competition_slug || "");
          const name = String(match.competition || slug);
          if (slug) competitions.set(slug, name);
        });
        [...competitions.entries()]
          .sort((a, b) => a[1].localeCompare(b[1], "fr"))
          .forEach(([slug, name]) => {
            const option = document.createElement("option");
            option.value = slug;
            option.textContent = name;
            competitionFilter.appendChild(option);
          });
      }
      const dateFilterRanges = {
        "today-tomorrow": [0, 1],
        "days-2-3": [2, 3],
        "days-4-6": [4, 6],
        "days-7-13": [7, 13]
      };

      const parisDateKey = (timestamp) => {
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit"
        }).formatToParts(new Date(timestamp));
        const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
        return values.year + "-" + values.month + "-" + values.day;
      };
      const shiftDateKey = (key, days) => {
        const [year, month, day] = key.split("-").map(Number);
        const date = new Date(Date.UTC(year, month - 1, day + days));
        return date.toISOString().slice(0, 10);
      };
      const weekdayFormatter = new Intl.DateTimeFormat("fr-FR", {
        weekday: "long", timeZone: "Europe/Paris"
      });
      const shortWeekdayFormatter = new Intl.DateTimeFormat("fr-FR", {
        weekday: "short", timeZone: "Europe/Paris"
      });
      const shortDateFormatter = new Intl.DateTimeFormat("fr-FR", {
        day: "numeric", month: "short", timeZone: "Europe/Paris"
      });
      const updateFilterLabels = () => {
        const today = parisDateKey(NOW);
        Object.entries(dateFilterRanges).forEach(([key, [startOffset, endOffset]]) => {
          const first = shiftDateKey(today, startOffset);
          const last = shiftDateKey(today, endOffset);
          const firstDate = new Date(first + "T12:00:00Z");
          const lastDate = new Date(last + "T12:00:00Z");
          const title = document.querySelector('[data-filter-title="' + key + '"]');
          const dates = document.querySelector('[data-filter-dates="' + key + '"]');
          if (title) {
            const firstDay = weekdayFormatter.format(firstDate);
            const lastDay = weekdayFormatter.format(lastDate);
            title.textContent = key === "days-7-13"
              ? "+1 semaine"
              : key === "days-4-6"
              ? Array.from({ length: endOffset - startOffset + 1 }, (_, index) => {
                  const dayKey = shiftDateKey(today, startOffset + index);
                  const dayDate = new Date(dayKey + "T12:00:00Z");
                  const abbreviation = shortWeekdayFormatter.format(dayDate);
                  return abbreviation.charAt(0).toLocaleUpperCase("fr") + abbreviation.slice(1);
                }).join(" · ")
              : firstDay.charAt(0).toLocaleUpperCase("fr") + firstDay.slice(1)
                + (startOffset === endOffset ? "" : " & " + lastDay);
          }
          if (dates) {
            dates.textContent = startOffset === 0
              ? shortDateFormatter.format(firstDate) + " & " + shortDateFormatter.format(lastDate)
              : shortDateFormatter.format(firstDate) + " – " + shortDateFormatter.format(lastDate);
          }
        });
      };
      updateFilterLabels();

      const detailPanel = document.getElementById("matchDetailPanel");
      const detailTabs = [
        { id:"overview", label:"Vue d'ensemble", icon:"<svg viewBox='0 0 24 24' aria-hidden='true'><rect x='3.5' y='3.5' width='7' height='7' rx='1.5'/><rect x='13.5' y='3.5' width='7' height='7' rx='1.5'/><rect x='3.5' y='13.5' width='7' height='7' rx='1.5'/><rect x='13.5' y='13.5' width='7' height='7' rx='1.5'/></svg>" },
        { id:"odds", label:"Cotes", icon:"<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M3.5 6.5h17v13h-17z'/><path d='M3.5 10h17M7 3.5v3M17 3.5v3M7.5 14h3M13.5 14h3M7.5 17h3'/></svg>" }
      ];
      let selectedDetailMatch = null;
      let compositionRecords = null;
      let compositionGeneratedAt = null;
      const compositionDataPromise = fetch("./data/compositions.json?v=" + Date.now(), { cache:"no-store" })
        .then(response => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
        .then(payload => {
          compositionGeneratedAt = payload?.generated_at_utc || null;
          return Array.isArray(payload.records) ? payload.records : [];
        })
        .catch(error => { console.warn("Données de composition indisponibles :", error); return null; })
        .then(records => {
          compositionRecords = records;
          if (selectedDetailMatch) renderMatchCompositions(selectedDetailMatch);
          return records;
        });
      let chatgptAvailabilityRecords = null;
      const chatgptAvailabilityPromise = Promise.all([
        fetch("./data/player-availability.json?v=" + Date.now(), { cache:"no-store" })
          .then(response => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
          .then(payload => Array.isArray(payload.records) ? payload.records : [])
          .catch(error => { console.warn("Données agrégées de disponibilité ChatGPT indisponibles :", error); return null; }),
        fetch("./data/player-availability/completed.json?v=" + Date.now(), { cache:"no-store" })
          .then(response => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
          .then(payload => Array.isArray(payload.matches) ? payload.matches : [])
          .catch(error => { console.warn("completed.json ChatGPT indisponible :", error); return []; })
      ])
        .then(([baseRecords, completedMatches]) => {
          if (baseRecords === null) {
            chatgptAvailabilityRecords = completedMatches;
          } else {
            const merged = new Map(baseRecords.map(record => [String(record.match_id || ""), record]));
            completedMatches.forEach(record => {
              const id = String(record.match_id || "");
              if (!id) return;
              merged.set(id, { ...(merged.get(id) || {}), ...record });
            });
            chatgptAvailabilityRecords = Array.from(merged.values());
          }
          if (selectedDetailMatch) renderMatchCompositions(selectedDetailMatch);
          return chatgptAvailabilityRecords;
        });
      let oddsEvents = null;
      const oddsDataPromise = fetch("./data/odds_latest.json?v=" + Date.now(), { cache:"no-store" })
        .then(response => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
        .then(payload => { oddsEvents = Array.isArray(payload?.events) ? payload.events : []; return oddsEvents; })
        .catch(error => { console.warn("Cotes OddsAPI indisponibles :", error); oddsEvents = []; return oddsEvents; });
      const weatherDataPromise = fetch("./data/weather.json?v=" + Date.now(), { cache:"no-store" })
        .then(response => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
        .then(payload => payload?.matches && typeof payload.matches === "object" ? payload.matches : {})
        .catch(error => {
          console.warn("Prévisions météo indisponibles :", error);
          return {};
        });
      let historyDataPromise = null;
      const loadHistoryData = () => {
        if (!historyDataPromise) {
          historyDataPromise = Promise.all([
            fetch("./data/recent-form.json?v=" + Date.now(), { cache:"no-store" })
              .then(response => { if (!response.ok) throw new Error("recent-form HTTP " + response.status); return response.json(); }),
            fetch("./data/head-to-head.json?v=" + Date.now(), { cache:"no-store" })
              .then(response => { if (!response.ok) throw new Error("head-to-head HTTP " + response.status); return response.json(); })
          ]).then(([recentForm, headToHead]) => ({ recentForm, headToHead }))
            .catch(error => {
              console.warn("Historique des équipes indisponible :", error);
              return { recentForm:{ teams:{} }, headToHead:{ pairs:{} } };
            });
        }
        return historyDataPromise;
      };
      const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
      const renderWeather = (body, match) => {
        body.innerHTML = "<p class=\"match-detail-empty\">Chargement de la prévision météo…</p>";
        weatherDataPromise.then(records => {
          if (selectedDetailMatch !== match || !body.isConnected) return;
          const matchId = String(match.id || match.match_id || "");
          const weather = records[matchId];
          if (!weather || typeof weather !== "object") {
            body.innerHTML = "<p class=\"match-detail-empty\">Aucune prévision météo disponible pour cette rencontre. Elle apparaîtra après une collecte réussie à J-7 ou J-2.</p>";
            return;
          }
          const hour = weather.forecast_hour || {};
          const number = (value, suffix = "", decimals = 0) => value === null || value === undefined || value === "" || !Number.isFinite(Number(value))
            ? "Indisponible" : Number(value).toFixed(decimals) + suffix;
          const weatherCode = Number(hour.weather_code);
          const weatherLabels = {0:"Ciel dégagé",1:"Principalement dégagé",2:"Partiellement nuageux",3:"Couvert",45:"Brouillard",48:"Brouillard givrant",51:"Bruine légère",53:"Bruine modérée",55:"Bruine dense",56:"Bruine verglaçante",57:"Bruine verglaçante dense",61:"Pluie faible",63:"Pluie modérée",65:"Pluie forte",66:"Pluie verglaçante faible",67:"Pluie verglaçante forte",71:"Neige faible",73:"Neige modérée",75:"Neige forte",77:"Grains de neige",80:"Averses faibles",81:"Averses modérées",82:"Averses violentes",85:"Averses de neige faibles",86:"Averses de neige fortes",95:"Orage",96:"Orage avec grêle faible",99:"Orage avec forte grêle"};
          const condition = weatherLabels[weatherCode] || "Conditions non renseignées";
          const collected = weather.retrieved_at_utc ? new Date(weather.retrieved_at_utc) : null;
          const collectedLabel = collected && Number.isFinite(collected.getTime())
            ? new Intl.DateTimeFormat("fr-FR", {dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"}).format(collected)
            : "Date de collecte inconnue";
          const location = [weather.stadium?.stadium_name, weather.stadium?.city].filter(Boolean).join(" · ") || "Lieu non précisé";
          const stage = weather.collection_stage ? "Prévision " + weather.collection_stage : "Prévision";
          const tiles = [
            ["Température", number(hour.temperature_2m, " °C", 1)],
            ["Ressenti", number(hour.apparent_temperature, " °C", 1)],
            ["Probabilité de pluie", number(hour.precipitation_probability, " %")],
            ["Précipitations", number(hour.precipitation ?? hour.rain, " mm", 1)],
            ["Vent moyen", number(hour.wind_speed_10m, " km/h", 1)],
            ["Rafales", number(hour.wind_gusts_10m, " km/h", 1)],
            ["Humidité", number(hour.relative_humidity_2m, " %")],
            ["Nébulosité", number(hour.cloud_cover, " %")]
          ];
          const localKickoff = hour.time_local ? new Date(hour.time_local) : null;
          const kickoffLabel = localKickoff && Number.isFinite(localKickoff.getTime())
            ? new Intl.DateTimeFormat("fr-FR", {dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"}).format(localKickoff)
            : "Horaire local indisponible";
          const weatherUpdated = weather.updated_at_utc || weather.retrieved_at_utc || null;
          const weatherUpdatedDate = weatherUpdated ? new Date(weatherUpdated) : null;
          const weatherUpdatedLabel = weatherUpdatedDate && Number.isFinite(weatherUpdatedDate.getTime())
            ? new Intl.DateTimeFormat("fr-FR", {dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"}).format(weatherUpdatedDate) + " (Paris)"
            : "Date de mise à jour inconnue";
          body.innerHTML = "<div class=\"match-weather-card\">" +
            "<div class=\"match-weather-heading\"><strong>" + escapeHtml(condition) + "</strong><span>" + escapeHtml(stage) + "</span></div>" +
            "<p class=\"match-weather-location\">" + escapeHtml(location) + "</p>" +
            "<div class=\"match-weather-grid\">" + tiles.map(([label,value]) => "<div class=\"match-weather-tile\"><small>" + escapeHtml(label) + "</small><strong>" + escapeHtml(value) + "</strong></div>").join("") + "</div>" +
            "<div class=\"match-weather-meta\"><span>Coup d’envoi : " + escapeHtml(kickoffLabel) + "</span><span>Collectée le " + escapeHtml(collectedLabel) + "</span></div>" +
            "<small class=\"match-weather-source\" title=\"Mise à jour : " + escapeHtml(weatherUpdatedLabel) + "\">Source : Open-Meteo · prévision indicative, susceptible d’évoluer</small>" +
            "</div>";
        });
      };
      const renderOdds = (body, match) => {
        body.innerHTML = '<p>Chargement des cotes Odds-API.io…</p>';
        oddsDataPromise.then(events => {
          if (selectedDetailMatch !== match || !body.isConnected) return;
          const event = events.find(item => String(item.pitchapi_match_id) === String(match.id || match.match_id));
          if (!event || !Array.isArray(event.markets) || !event.markets.length) {
            body.innerHTML = '<p><strong>Cotes indisponibles pour ce match.</strong><br>La collecte OddsAPI ne l’a pas encore associé à une rencontre PitchAPI.</p>';
            return;
          }
          const rows = event.markets.map(market => {
            const lines = (Array.isArray(market.odds) ? market.odds : []).map(line => {
              const parts = Object.entries(line || {}).filter(([,value]) => value !== null && value !== "");
              if (!parts.length) return "";
              return '<div class="match-odds-line">' + parts.map(([key,value]) => '<span><small>'+escapeHtml(key)+'</small> <strong>'+escapeHtml(value)+'</strong></span>').join("") + '</div>';
            }).filter(Boolean).join("");
            return '<section class="match-odds-market"><h4>'+escapeHtml(market.name)+'</h4>'+ (lines || '<p>Marché sans cote exploitable.</p>') +'</section>';
          }).join("");
          const updated = event.markets.map(market=>market.updatedAt).filter(Boolean).sort().pop();
          const updatedLabel = updated ? new Date(updated).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"}) : "Non précisée";
          body.innerHTML = '<div class="match-odds-meta"><strong>'+escapeHtml(event.bookmaker || "Bookmaker")+'</strong><span>Odds-API.io</span><small>Mise à jour : '+escapeHtml(updatedLabel)+'</small></div>'+rows;
        });
      };
      const normalizeHistoryTeam = (value) => String(value || "")
        .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("fr").replace(/[^a-z0-9]+/g, " ").trim();
      let formChartInstance = null;
      let h2hChartInstance = null;
      const renderFormChart = (rows) => {
        const canvas = document.getElementById("historyFormChart");
        if (!canvas) return;
        const draw = (ChartConstructor) => {
          if (!canvas.isConnected) return;
          if (!ChartConstructor) {
            const wrapper=canvas.parentElement;
            if(wrapper) wrapper.innerHTML='<p class="history-form-chart-fallback">Graphique indisponible — les résultats détaillés restent consultables ci-dessus.</p>';
            return;
          }
          if (formChartInstance) formChartInstance.destroy();
          formChartInstance = new ChartConstructor(canvas, {
            type:"bar",
            data:{
              labels:rows.map(row=>row.name),
              datasets:[
                {label:"Victoires",data:rows.map(row=>row.V),backgroundColor:"#16A34A",borderRadius:3},
                {label:"Nuls",data:rows.map(row=>row.N),backgroundColor:"#EAB308",borderRadius:3},
                {label:"Défaites",data:rows.map(row=>row.D),backgroundColor:"#DC2626",borderRadius:3}
              ]
            },
            options:{
              indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,
              plugins:{legend:{position:"bottom",labels:{usePointStyle:true,pointStyle:"circle",boxWidth:13,boxHeight:9,font:{size:9},padding:14}}},
              scales:{
                x:{stacked:true,beginAtZero:true,ticks:{precision:0,font:{size:9}},grid:{display:false}},
                y:{stacked:true,ticks:{font:{size:10}},grid:{display:false}}
              }
            }
          });
        };
        if (window.chartJsReady && typeof window.chartJsReady.then==="function") window.chartJsReady.then(draw);
        else draw(window.Chart);
      };
      const renderHistoryOverview = (body, match) => {
        body.innerHTML = '<p class="history-loading">Chargement de la forme récente et des confrontations…</p>';
        loadHistoryData().then(({ recentForm, headToHead }) => {
          if (selectedDetailMatch !== match || !body.isConnected || !detailPanel.querySelector('[data-detail-panel="overview"]')) return;
          const teams = recentForm?.teams || {};
          const pairs = headToHead?.pairs || {};
          const findTeam = (name) => {
            const key = normalizeHistoryTeam(name);
            if (teams[key]) return teams[key];
            return Object.values(teams).find(item => normalizeHistoryTeam(item?.name) === key) || null;
          };
          const targetCompetition = String(match.competition_slug || match.competition_id || match.provider_competition_id || "").trim().toLowerCase();
          const compactHistoryDate = (value) => {
            if (!value) return "Date inconnue";
            const date = new Date(value);
            return Number.isNaN(date.getTime()) ? String(value).slice(0, 10) :
              new Intl.DateTimeFormat("fr-FR", {day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}).format(date);
          };
          const competitionLabel = (value) => String(value || "Compétition inconnue")
            .replace(/-/g, " ").replace(/\b\w/g, char => char.toUpperCase());
          const shortCompetition = (value) => getCompetitionDisplayCode(value)
            || competitionLabel(value).split(/\s+/).filter(Boolean).map(word => word[0]).join("").toUpperCase().slice(0,5);
          const getFormMatches = (team) => {
            const all = Array.isArray(team?.matches) ? team.matches.slice() : [];
            all.sort((a,b) => String(a.date || "").localeCompare(String(b.date || "")));
            if (!targetCompetition) {
              const recent = all.slice(-5);
              return { matches:recent, statsMatches:recent, note:"5 derniers matchs · compétition non identifiée" };
            }
            const league = all.filter(item => String(item?.competition_id || "").trim().toLowerCase() === targetCompetition).slice(-5);
            const firstLeagueMatchDate = league[0]?.date ? String(league[0].date) : "";
            const others = firstLeagueMatchDate
              ? all.filter(item => {
                  const competition = String(item?.competition_id || "").trim().toLowerCase();
                  const date = String(item?.date || "");
                  return competition && competition !== targetCompetition && date && date >= firstLeagueMatchDate;
                })
              : [];
            return {
              matches:league.concat(others).sort((a,b) => String(a.date || "").localeCompare(String(b.date || ""))),
              statsMatches:league,
              note:"5 derniers matchs du championnat en cours ; autres compétitions depuis le premier de ces matchs"
            };
          };
          const formChartStats = [];
      const formRow = (name) => {
            const team = findTeam(name);
            const selection = getFormMatches(team);
            const results = selection.matches;
            const statsMatches = Array.isArray(selection.statsMatches) ? selection.statsMatches : results;
            const stats = {V:0,N:0,D:0,gf:0,ga:0};
            statsMatches.forEach(item => {
              const result=String(item?.result || "").toUpperCase();
              if (Object.prototype.hasOwnProperty.call(stats,result)) stats[result]++;
              const score=String(item?.score || "").match(/^(\d+)\s*[-–:]\s*(\d+)$/);
              if(score){stats.gf+=Number(score[1]);stats.ga+=Number(score[2]);}
            });
            formChartStats.push({name,V:stats.V,N:stats.N,D:stats.D});
            const foreignCount = results.filter(item => {
              const competition=String(item?.competition_id || "").trim().toLowerCase();
              return Boolean(targetCompetition && competition && competition!==targetCompetition);
            }).length;
            const chips = results.map(item => {
              const result=String(item?.result || "").toUpperCase();
              const cls=result==="V"?"is-win":result==="N"?"is-draw":result==="D"?"is-loss":"is-unknown";
              const matchCompetition=String(item?.competition_id || "").trim().toLowerCase();
              const otherCompetition=Boolean(targetCompetition && matchCompetition && targetCompetition!==matchCompetition);
              const compLabel=competitionLabel(item?.competition_id);
              const orderedScore=item?.home_team && item?.away_team && Number.isFinite(Number(item?.home_score)) && Number.isFinite(Number(item?.away_score)) ? item.home_team+" "+item.home_score+"-"+item.away_score+" "+item.away_team : name+" "+String(item?.score || "Score indisponible")+" "+String(item?.opponent || "Adversaire inconnu");
              const tooltip=compactHistoryDate(item?.date)+" · "+compLabel+"\n"+orderedScore;
              return '<span class="history-form-item"><span class="history-form-chip '+cls+(otherCompetition?" is-other-competition":"")+'" data-tooltip="'+escapeHtml(tooltip)+'" tabindex="0" aria-label="'+escapeHtml((result||"Résultat inconnu")+" — "+tooltip)+'">'+escapeHtml(result||"—")+'</span>'+(otherCompetition?'<span class="history-form-other-icon" aria-hidden="true"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5"/><path d="M1.8 8h12.4M8 1.5c1.8 1.8 2.5 4 2.5 6.5S9.8 12.7 8 14.5C6.2 12.7 5.5 10.5 5.5 8S6.2 3.3 8 1.5z"/></svg></span>':'')+'</span>';
            }).join("");
            const validDates=results.map(item=>new Date(item?.date)).filter(date=>!Number.isNaN(date.getTime())).sort((a,b)=>a-b);
            const dateLabel=(date)=>new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}).format(date);
            const periodLabel=validDates.length ? "Du "+dateLabel(validDates[0]) : "Période indisponible";
            return '<section class="history-team-form"><div class="history-team-heading"><strong>'+escapeHtml(name)+'</strong><span class="history-form-count">'+escapeHtml(periodLabel)+'</span></div>'+
              '<div class="history-form-results">'+(chips||'<span class="history-empty-inline">Aucun résultat terminé disponible.</span>')+'</div>'+
              '<div class="history-form-stats"><span><small>Buts marqués</small><b>'+stats.gf+'</b></span><span><small>Buts encaissés</small><b>'+stats.ga+'</b></span></div>'+
              '<small class="history-form-stats-note">Buts calculés uniquement sur les 5 derniers matchs du championnat en cours.</small>'+
              '</section>';
          };
          const homeKey=normalizeHistoryTeam(match.home_team);
          const awayKey=normalizeHistoryTeam(match.away_team);
          const pair=Object.values(pairs).find(item=>{
            const a=normalizeHistoryTeam(item?.team_a),b=normalizeHistoryTeam(item?.team_b);
            return (a===homeKey&&b===awayKey)||(a===awayKey&&b===homeKey);
          });
          const h2hMatches=Array.isArray(pair?.matches)?pair.matches.slice().sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))):[];
          const h2hStats={home:0,draw:0,away:0};
          h2hMatches.forEach(item=>{
            const hs=Number(item.score_home),as=Number(item.score_away);
            if(!Number.isFinite(hs)||!Number.isFinite(as))return;
            if(hs===as)h2hStats.draw++;
            else if((hs>as&&normalizeHistoryTeam(item.home)===homeKey)||(as>hs&&normalizeHistoryTeam(item.away)===homeKey))h2hStats.home++;
            else h2hStats.away++;
          });
          const total=h2hMatches.length;
          const homePct=total?h2hStats.home/total*100:0;
          const drawPct=total?h2hStats.draw/total*100:0;
          const awayPct=total?h2hStats.away/total*100:0;
          const h2hRows=h2hMatches.map(item=>{
            const scoreHome=item.score_home??"—",scoreAway=item.score_away??"—";
            const hs=Number(item.score_home),as=Number(item.score_away);
            const valid=Number.isFinite(hs)&&Number.isFinite(as);
            const homeWon=valid&&hs!==as&&((hs>as&&normalizeHistoryTeam(item.home)===homeKey)||(as>hs&&normalizeHistoryTeam(item.away)===homeKey));
            const awayWon=valid&&hs!==as&&!homeWon;
            const outcomeClass=!valid?"unknown":hs===as?"draw":homeWon?"win":"loss";
            return '<div class="history-h2h-row"><span class="history-h2h-date">'+escapeHtml(compactHistoryDate(item.date))+'</span><span class="history-h2h-competition">'+escapeHtml(getCompetitionDisplayCode(item.competition_id, item.competition_name) || item.competition_name || competitionLabel(item.competition_id))+'</span>'+
              '<span class="history-h2h-home">'+escapeHtml(item.home||"—")+'</span><strong class="history-h2h-score '+outcomeClass+'">'+escapeHtml(scoreHome)+' – '+escapeHtml(scoreAway)+'</strong><span class="history-h2h-away">'+escapeHtml(item.away||"—")+'</span></div>';
          }).join("");
          body.innerHTML='<div class="history-overview-grid">'+
            '<section class="history-card history-form-card"><div class="history-card-heading"><span class="history-heading-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 19V5M4 19h17"/><path d="m7 15 4-4 3 2 6-7"/><path d="M16 6h4v4"/></svg></span><div><h3>Forme récente</h3><p>Résultats récents des deux équipes</p></div></div>'+
            '<div class="history-form-teams">'+formRow(match.home_team)+formRow(match.away_team)+'</div></section>'+
            '<section class="history-card history-h2h-card"><div class="history-card-heading"><span class="history-heading-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><path d="M2.5 19c.5-3 2-4.5 4.5-4.5s4 1.5 4.5 4.5M12.5 19c.5-3 2-4.5 4.5-4.5s4 1.5 4.5 4.5"/><path d="M10 10h4"/></svg></span><div><h3>Confrontations directes (H2H)</h3><p>Toutes compétitions · '+total+' matchs archivés</p></div></div>'+
            (total?'<div class="history-h2h-layout"><div class="history-h2h-bars" role="img" aria-label="Répartition des résultats des confrontations directes">'+
              '<div class="history-h2h-bar-row"><div class="history-h2h-bar-label"><span class="history-h2h-dot home"></span><b>'+escapeHtml(match.home_team)+' · Victoires</b><strong>'+h2hStats.home+'</strong><small>'+Math.round(homePct)+' %</small></div><div class="history-h2h-track"><span class="home" style="width:'+homePct+'%"></span></div></div>'+
              '<div class="history-h2h-bar-row"><div class="history-h2h-bar-label"><span class="history-h2h-dot draw"></span><b>Nuls</b><strong>'+h2hStats.draw+'</strong><small>'+Math.round(drawPct)+' %</small></div><div class="history-h2h-track"><span class="draw" style="width:'+drawPct+'%"></span></div></div>'+
              '<div class="history-h2h-bar-row"><div class="history-h2h-bar-label"><span class="history-h2h-dot away"></span><b>'+escapeHtml(match.away_team)+' · Victoires</b><strong>'+h2hStats.away+'</strong><small>'+Math.round(awayPct)+' %</small></div><div class="history-h2h-track"><span class="away" style="width:'+awayPct+'%"></span></div></div>'+
              '</div><div class="history-h2h-list">'+h2hRows+'</div></div>':'<p class="history-empty">Aucune confrontation directe terminée trouvée dans les archives disponibles.</p>')+
            '</section></div>';
          renderFormChart(formChartStats);
        });
      };
      const renderMatchCompositions = (match) => {
        if (!detailPanel || !match) return;
        const target = detailPanel.querySelector('[data-detail-panel="compositions"]');
        if (!target) return;
        target.replaceChildren();

        const el = (tag, className, value) => {
          const node = document.createElement(tag);
          if (className) node.className = className;
          if (value != null) node.textContent = String(value);
          return node;
        };
        const formatDate = value => {
          if (!value) return "Date inconnue";
          const date = new Date(value);
          return Number.isFinite(date.getTime())
            ? new Intl.DateTimeFormat("fr-FR", {dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"}).format(date) + " (Paris)"
            : "Date inconnue";
        };
        const matchId = String(match.match_id || match.provider_match_id || match.id || "");
        const teams = [
          {side:"home",name:match.home_team || "Équipe domicile"},
          {side:"away",name:match.away_team || "Équipe extérieure"}
        ];
        const records = compositionRecords === null ? [] : compositionRecords
          .filter(record => String(record.match_id || "") === matchId && record.provider === "PitchAPI")
          .sort((a,b) => {
            const priority = {"J-7":1,"J-2":2,"J-1":3,"J0":4};
            return (priority[b.snapshot]||0) - (priority[a.snapshot]||0)
              || Date.parse(b.collected_at_utc||0) - Date.parse(a.collected_at_utc||0);
          });
        const observation = chatgptAvailabilityRecords === null ? null
          : chatgptAvailabilityRecords.find(record => String(record.match_id || "") === matchId) || null;
        const lineupsOf = record => record?.lineups && typeof record.lineups === "object" ? record.lineups : {};
        const hasPlayers = record => ["home","away"].some(side => {
          const data=lineupsOf(record)[side] || {};
          return ["starters","subs"].some(key => Array.isArray(data[key]) && data[key].length);
        });
        const latest = records.find(hasPlayers) || records[0] || null;
        const latestLineups = lineupsOf(latest);
        const normalizePlayerName = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("fr").replace(/[^a-z0-9]+/g," ").trim();
        const coverage = observation?.coverage || {};
        const currentFacts = Array.isArray(observation?.facts) ? observation.facts : [];
        const historicalFacts = (Array.isArray(observation?.previous_observations) ? observation.previous_observations : [])
          .flatMap(previous => (Array.isArray(previous?.facts) ? previous.facts : []).map(fact => ({
            ...fact,
            fact_checked_at_utc: fact.fact_checked_at_utc || previous.checked_at_utc
          })));
        const factMap = new Map();
        [...historicalFacts, ...currentFacts].forEach(fact => {
          const key = [fact.team_side, normalizePlayerName(fact.player_name)].join("|");
          if (!fact.player_name || !fact.team_side) return;
          const previous = factMap.get(key);
          const currentDate = Date.parse(fact.fact_checked_at_utc || observation?.checked_at_utc || 0);
          const previousDate = Date.parse(previous?.fact_checked_at_utc || observation?.checked_at_utc || 0);
          if (!previous || currentDate >= previousDate) factMap.set(key, fact);
        });
        const facts = [...factMap.values()];
        const factCount = facts.length;
        const factsCoverage = coverage;
        const hasBothStarters = latest && teams.every(t => {
          const data=latestLineups[t.side] || {};
          return Array.isArray(data.starters) && data.starters.length;
        });
        const isHistoricalXI = latest && teams.every(t => {
          const data=latestLineups[t.side] || {};
          return data.lineup_type==="lastStarting11" && data.confirmed!==true;
        });
        const compositionState = latest
          ? (isHistoricalXI ? "Derniers onze connus" : latest.status === "provided" && hasBothStarters
              ? "Compositions reçues" : hasPlayers(latest) ? "Compositions partielles" : "Aucun joueur communiqué")
          : compositionRecords === null ? "Données indisponibles" : "Aucun instantané";
        const updatedAt = latest?.collected_at_utc || compositionGeneratedAt;
        const summary = el("div","composition-overview");
        const state = el("div","composition-summary-item");
        state.append(el("span","composition-summary-label","Compositions"),el("strong","composition-pill "+(hasPlayers(latest)?"is-partial":"is-muted"),compositionState));
        const availability = el("div","composition-summary-item");
        availability.append(el("span","composition-summary-label","Disponibilités"),el("strong","composition-pill "+(factCount?"is-info":"is-muted"),factCount
          ? factCount+" information"+(factCount>1?"s":"")+" documentée"+(factCount>1?"s":"")
          : observation ? "Aucune information documentée" : "Non recherchées"));
        const updated = el("div","composition-summary-item");
        updated.append(el("span","composition-summary-label","Dernière actualisation"),el("strong","composition-summary-value",formatDate(updatedAt)));
        summary.append(state,availability,updated);
        target.append(summary);

        const tabs=el("div","composition-tabs");
        const compositionTab=el("button","composition-tab is-active","Compositions");
        const availabilityTab=el("button","composition-tab","Disponibilités");
        compositionTab.type=availabilityTab.type="button";
        compositionTab.setAttribute("aria-pressed","true");
        availabilityTab.setAttribute("aria-pressed","false");
        tabs.append(compositionTab,availabilityTab);
        const compositionsPanel=el("div","composition-tab-panel");
        compositionsPanel.dataset.compositionView="lineups";
        const availabilityPanel=el("div","composition-tab-panel");
        availabilityPanel.dataset.compositionView="availability";
        availabilityPanel.hidden=true;
        const setTab = active => {
          const showLineups=active==="lineups";
          compositionsPanel.hidden=!showLineups;
          availabilityPanel.hidden=showLineups;
          compositionTab.classList.toggle("is-active",showLineups);
          availabilityTab.classList.toggle("is-active",!showLineups);
          compositionTab.setAttribute("aria-pressed",String(showLineups));
          availabilityTab.setAttribute("aria-pressed",String(!showLineups));
        };
        compositionTab.addEventListener("click",()=>setTab("lineups"));
        availabilityTab.addEventListener("click",()=>setTab("availability"));
        target.append(tabs,compositionsPanel,availabilityPanel);

        const unavailableBySide = new Map(teams.map(team => [team.side,new Set(facts
          .filter(fact => fact.team_side===team.side && fact.status==="unavailable")
          .map(fact => normalizePlayerName(fact.player_name))
          .filter(Boolean))]));
        const playerList = (parent,title,players,side,lineupType) => {
          const details=el("details","composition-player-group");
          details.open=title==="Titulaires" || title==="Dernier onze connu";
          const displayTitle = title==="Titulaires" && lineupType==="lastStarting11" ? "Dernier onze connu" : title;
          const summaryNode=el("summary","composition-player-group-heading",displayTitle+" ("+(Array.isArray(players)?players.length:0)+")");
          details.append(summaryNode);
          if (!Array.isArray(players) || !players.length) {
            details.append(el("p","composition-empty","Aucun joueur communiqué par PitchAPI."));
          } else {
            const list=el("ul","composition-player-list");
            players.forEach(player=>{
              const person=player?.player && typeof player.player==="object" ? player.player : (player||{});
              const name=person.name || person.player_name || "Joueur sans nom";
              const meta=[person.number?"#"+person.number:"",person.position||"",person.role||person.type||""].filter(Boolean).join(" · ");
              const item=el("li","composition-player");
              const identity=el("span","composition-player-identity");
              identity.append(el("strong","",name));
              if(unavailableBySide.get(side)?.has(normalizePlayerName(name))) {
                const availabilityFact=facts.find(fact=>fact.team_side===side&&fact.status==="unavailable"&&normalizePlayerName(fact.player_name)===normalizePlayerName(name));
                const availabilityDate=availabilityFact?.published_at_utc ? " · source du "+availabilityFact.published_at_utc : "";
                const availabilityReason=availabilityFact?.details ? " : "+availabilityFact.details : "";
                const availabilityBadge=el("span","composition-player-unavailable","Indisponible · ChatGPT");
                availabilityBadge.title="Signalé indisponible par ChatGPT"+availabilityDate+availabilityReason+". PitchAPI peut encore afficher ce joueur dans un ancien onze.";
                identity.append(availabilityBadge);
                item.classList.add("has-availability-conflict");
              }
              item.append(identity);
              if(meta)item.append(el("span","composition-player-meta",meta));
              list.append(item);
            });
            details.append(list);
          }
          parent.append(details);
        };
        if (compositionRecords===null) compositionsPanel.append(el("p","composition-empty","Les données PitchAPI sont temporairement indisponibles."));
        else if (!latest) compositionsPanel.append(el("p","composition-empty","Aucun instantané PitchAPI pour ce match. L'absence de données ne signifie pas qu'un joueur est absent."));
        else {
          const cards=el("div","composition-team-grid");
          teams.forEach(team=>{
            const data=latestLineups[team.side] || {};
            const card=el("section","composition-team-card");
            const header=el("header","composition-team-heading");
            const isLastKnown = data.lineup_type==="lastStarting11" && data.confirmed!==true;
            const hasStarters = Array.isArray(data.starters)&&data.starters.length;
            header.append(el("h4","",team.name),el("span","composition-pill "+(hasStarters?(isLastKnown?"is-muted":"is-partial"):"is-muted"),hasStarters?(isLastKnown?"Indicatif":"Partielle"):"En attente"));
            const formation=el("p","composition-formation","Formation : "+(data.formation||"Non communiquée"));
            card.append(header,formation);
            if(isLastKnown) card.append(el("p","composition-source-note","PitchAPI fournit le dernier onze connu, pas une composition officielle confirmée."));
            playerList(card,"Titulaires",data.starters,team.side,data.lineup_type);
            playerList(card,"Remplaçants",data.subs,team.side,data.lineup_type);
            card.append(el("p","composition-source-note","Source : PitchAPI · instantané "+(latest.snapshot||"inconnu")+" · "+formatDate(latest.collected_at_utc||compositionGeneratedAt)));
            cards.append(card);
          });
          compositionsPanel.append(cards);
          if(records.length>1){
            const history=el("details","composition-history");
            history.append(el("summary","","Chronologie des instantanés ("+records.length+")"));
            records.forEach(record=>{
              const row=el("div","composition-history-row");
              const status=record.status==="provided"?"Joueurs reçus":record.status==="metadata_only"?"Métadonnées uniquement":record.status==="collection_error"?"Erreur de collecte":"Non communiqué";
              row.append(el("strong","",record.snapshot||"Instantané"),el("span","",status),el("small","",formatDate(record.collected_at_utc||compositionGeneratedAt)));
              history.append(row);
            });
            compositionsPanel.append(history);
          }
        }

        const coverageLabel = value => ({
          checked_no_issue:"Recherche effectuée — aucun problème signalé",
          issues_found:"Informations trouvées",
          partial:"Recherche partielle",
          not_checked:"Non vérifié"
        })[value] || "Non vérifié";
        const categoryLabel = value => ({injury:"Blessure",suspension:"Suspension",coach_decision:"Décision de l'entraîneur",doubtful:"Incertain",return:"Retour",other:"Autre"})[value] || value || "Information";
        const statusLabel = value => ({unavailable:"Indisponible",doubtful:"Incertain",available:"Disponible",unknown:"Statut inconnu"})[value] || value || "Statut inconnu";
        const confidenceLabel = value => ({confirmed:"Confirmé",probable:"Probable",uncertain:"Incertain"})[value] || value || "";
        if(chatgptAvailabilityRecords===null) availabilityPanel.append(el("p","composition-empty","Données ChatGPT temporairement indisponibles."));
        else if(!observation) availabilityPanel.append(el("p","composition-empty","Aucune recherche ChatGPT importée pour ce match. Les informations ne sont pas considérées comme vérifiées."));
        else {
          availabilityPanel.append(el("h3","composition-availability-heading","Informations documentées"));
          const grid=el("div","composition-team-grid");
          teams.forEach(team=>{
            const card=el("section","composition-team-card");
            card.append(el("h4","composition-team-heading-title",team.name));
            const coverageStatus=factsCoverage[team.side];
            card.append(el("p","composition-coverage",coverageLabel(coverageStatus)));
            const teamFacts=facts.filter(fact=>fact.team_side===team.side);
            if(!teamFacts.length) card.append(el("p","composition-empty","Aucun joueur signalé dans les informations importées. Cela ne prouve pas l'absence d'indisponibilité."));
            else {
              const list=el("ul","composition-availability-list");
              teamFacts.forEach(fact=>{
                const item=el("li","composition-availability-item");
                const top=el("div","composition-availability-top");
                top.append(el("strong","",fact.player_name||"Joueur non identifié"),el("span","composition-status-chip status-"+(fact.confidence||fact.status||"unknown"),statusLabel(fact.status)));
                item.append(top,el("p","composition-availability-meta",categoryLabel(fact.category)+" · "+confidenceLabel(fact.confidence)+(fact.fact_checked_at_utc || fact.published_at_utc || observation.checked_at_utc ? " · signalé le "+formatDate(fact.fact_checked_at_utc || fact.published_at_utc || observation.checked_at_utc) : "")));
                if(fact.details)item.append(el("p","composition-availability-details",fact.details));
                if(typeof fact.source_url==="string" && /^https?:\/\//i.test(fact.source_url)){
                  const link=el("a","composition-source-link",fact.source_title||"Consulter la source");
                  link.href=fact.source_url;link.target="_blank";link.rel="noopener noreferrer";item.append(link);
                }
                list.append(item);
              });
              card.append(list);
            }
            grid.append(card);
          });
          availabilityPanel.append(grid);
          (Array.isArray(observation.sources)?observation.sources:[]).forEach(source=>{
            if(typeof source?.url!=="string" || !/^https?:\/\//i.test(source.url))return;
            const link=el("a","composition-source-link",source.title||"Consulter la source");
            link.href=source.url;link.target="_blank";link.rel="noopener noreferrer";availabilityPanel.append(link);
          });
        }
      };

      const renderDetailAccordions = () => {
        if (!detailPanel || !selectedDetailMatch) return;
        const matchSnapshot = selectedDetailMatch;
        const overview = detailPanel.querySelector('[data-detail-panel="overview"]');
        const experiment = detailPanel.querySelector('[data-detail-panel="experimentation"]');
        const pronostics = detailPanel.querySelector('[data-detail-panel="pronostics"]');
        const pronosticsOver25 = detailPanel.querySelector('[data-detail-panel="pronostics-over25"]');
        const pronosticsBtts = detailPanel.querySelector('[data-detail-panel="pronostics-btts"]');
        const experimentOver25 = detailPanel.querySelector('[data-detail-panel="experimentation-over25"]');
        const experimentBtts = detailPanel.querySelector('[data-detail-panel="experimentation-btts"]');
        const odds = detailPanel.querySelector('[data-detail-panel="odds"]');
        const weather = detailPanel.querySelector('[data-detail-panel="weather"]');
        const teamStats = detailPanel.querySelector('[data-detail-panel="team-stats"]');
        const shots = detailPanel.querySelector('[data-detail-panel="shots"]');
        renderMatchCompositions(selectedDetailMatch);
        if (overview) renderHistoryOverview(overview, selectedDetailMatch);
        if (experiment) experiment.replaceChildren();
        if (pronostics) pronostics.replaceChildren();
        if (pronosticsOver25) pronosticsOver25.replaceChildren();
        if (pronosticsBtts) pronosticsBtts.replaceChildren();
        if (experimentOver25) experimentOver25.replaceChildren();
        if (experimentBtts) experimentBtts.replaceChildren();
        if (odds) renderOdds(odds, selectedDetailMatch);
        if (weather) renderWeather(weather, selectedDetailMatch);
        const analytics = matchAnalyticsIndex.get(String(selectedDetailMatch.competition_slug || ""));
        const renderOver15Experiment = () => {
          if (!experiment) return;
          const sides = [
            {id:String(selectedDetailMatch.home_team_id||""),name:selectedDetailMatch.home_team,side:"home"},
            {id:String(selectedDetailMatch.away_team_id||""),name:selectedDetailMatch.away_team,side:"away"}
          ];
          const o15V1Record = o15V1Index.get(String(selectedDetailMatch.match_id || selectedDetailMatch.provider_match_id || selectedDetailMatch.id || ""));
          const o15V1Frequency = o15V1Record?.historical_frequency || {};
          const teamStats = sides.map((team,index) => {
            const frequency = index===0 ? o15V1Frequency.home_team_home : o15V1Frequency.away_team_away;
            const count = Number(frequency?.matches_count || 0);
            const hits = Number(frequency?.over_count || 0);
            const pct = typeof frequency?.frequency_pct === "number" && Number.isFinite(frequency.frequency_pct) ? frequency.frequency_pct : null;
            return {name:team.name,over:hits,scoredAtLeastOne:hits,validCount:count,requestedCount:count,pct};
          });
          const cards = teamStats.map((team,index) =>
            '<section class="over15-team-card">'
              +'<div class="over15-team-heading"><strong>'+escapeHtml(team.name)+'</strong><span>'+(team.pct===null?'—':team.pct+' %')+'</span></div>'
              +'<div class="over15-progress" role="img" aria-label="'+escapeHtml(team.name)+': '+(team.pct===null?'données insuffisantes':team.pct+' %')+'"><span style="width:'+(team.pct===null?0:team.pct)+'%"></span></div>'
              +'<p>'+(team.validCount?team.over+' / '+team.validCount+' matchs avec au moins 2 buts':'Aucun score exploitable')
              +'</p></section>'
          );
          const v1Html = (() => {
            const homePct = teamStats[0]?.pct ?? null;
            const awayPct = teamStats[1]?.pct ?? null;
            const enough = teamStats.every(team=>team.validCount>=2 && team.pct!==null);
            const normal = enough && homePct>=80 && awayPct>=80;
            const exception = enough && ((homePct>=90 && awayPct>=65) || (awayPct>=90 && homePct>=65));
            const selected = normal || exception;
            const v1Teams = teamStats.map((team,index) => ({
              ...team,
              sideLabel: index===0 ? "Équipe domicile" : "Équipe extérieure",
              accepted: selected
            }));
            const teamCards = v1Teams.map(team =>
              '<section class="over15-v1-team '+(team.accepted?'is-yes':'is-no')+'">'
                +'<div class="over15-v1-team-label">'+team.sideLabel+'</div>'
                +'<div class="over15-v1-team-result"><span class="over15-v1-chip">'+(team.pct===null?'INDISPONIBLE':team.accepted?'OUI':'NON')+'</span></div>'
                +'<small>'+(team.pct===null?'Critère indisponible':team.accepted?'Sélection O15 validée':'Sélection O15 non retenue')+'</small>'
              +'</section>'
            ).join("");
            const v1Label = !enough ? "INDISPONIBLE" : selected ? "OUI" : "NON";
            return '<section class="over15-v1-panel"><header><strong style="color:#111827">Moteur V1 · <span style="color:'+(v1Label==='OUI'?'#15803d':v1Label==='NON'?'#b91c1c':'#64748b')+'">'+v1Label+'</span></strong><span>Seuil : 80 % par équipe · exception ≥90 % / ≥65 %</span></header><div class="over15-v1-team-grid">'+teamCards+'</div></section>';
          })();
          
          const sampleCounts = [...new Set(teamStats.map(team=>team.validCount))];
          const sampleDescription = sampleCounts.length===1
            ? (sampleCounts[0]
              ? "Part des matchs terminés avec au moins 2 buts parmi les "+sampleCounts[0]+" derniers matchs disponibles, dans la même compétition et la même saison."
              : "Aucun match terminé avec un score exploitable n’est disponible dans la même compétition et la même saison.")
            : "Part des matchs terminés avec au moins 2 buts parmi les derniers matchs disponibles, dans la même compétition et la même saison ("+teamStats.map(team=>team.validCount+" pour "+team.name).join(", ")+").";
          experiment.innerHTML = '<section class="over15-experiment"><div class="over15-experiment-intro"><div><h4>Fréquence historique du +1,5 buts</h4><p class="over15-experiment-note">'+escapeHtml(sampleDescription)+'</p></div><span class="over15-sample-tag">10 matchs max.</span></div><div class="over15-team-grid">'+cards.join("")+'</div><div class="over15-engine-container">'+v1Html+renderV1_1Panel("over_1_5","+1,5 buts")+'</div></section>';
        };
        renderOver15Experiment();
        const renderOver25Experiment = () => {
          if (!experimentOver25) return;
          const sides = [
            {id:String(selectedDetailMatch.home_team_id||""),name:selectedDetailMatch.home_team,side:"home"},
            {id:String(selectedDetailMatch.away_team_id||""),name:selectedDetailMatch.away_team,side:"away"}
          ];
          const precomputedMarket = getPrecomputedV1Market("over_2_5");
          const teamStats = sides.map((team,index) => {
            const frequency = index===0 ? precomputedMarket?.home_frequency : precomputedMarket?.away_frequency;
            const count = Number(frequency?.matches || 0);
            const hits = Number(frequency?.count || 0);
            const pct = Number.isFinite(Number(frequency?.percentage)) ? Number(frequency.percentage) : null;
            return {name:team.name,over:hits,scoredAtLeastOne:hits,validCount:count,requestedCount:count,pct};
          });
          const cards = teamStats.map(team =>
            '<section class="over15-team-card">'
              +'<div class="over15-team-heading"><strong>'+escapeHtml(team.name)+'</strong><span>'+(team.pct===null?'—':team.pct+' %')+'</span></div>'
              +'<div class="over15-progress" role="img" aria-label="'+escapeHtml(team.name)+': '+(team.pct===null?'données insuffisantes':team.pct+' %')+'"><span style="width:'+(team.pct===null?0:team.pct)+'%"></span></div>'
              +'<p>'+(team.validCount?team.over+' / '+team.validCount+' matchs avec au moins 3 buts':'Aucun score exploitable')
              +'</p></section>'
          );
          const sufficient = teamStats.every(team=>team.validCount>=2 && team.pct!==null);
          const v1Html = (() => {
            const homePct = teamStats[0]?.pct ?? null;
            const awayPct = teamStats[1]?.pct ?? null;
            const selected = sufficient && ((homePct>=65&&awayPct>=65)||(homePct>=75&&awayPct>=60)||(awayPct>=75&&homePct>=60));
            const v1Teams = teamStats.map((team,index) => ({
              ...team,
              sideLabel: index===0 ? "Équipe domicile" : "Équipe extérieure",
              accepted: selected
            }));
            const teamCards = v1Teams.map(team =>
              '<section class="over15-v1-team '+(team.accepted?'is-yes':'is-no')+'">'
                +'<div class="over15-v1-team-label">'+team.sideLabel+'</div>'
                +'<div class="over15-v1-team-result"><span class="over15-v1-chip">'+(team.pct===null?'INDISPONIBLE':team.accepted?'OUI':'NON')+'</span></div>'
                +'<small>'+(team.pct===null?'Critère indisponible':team.accepted?'Seuil atteint':'Seuil non atteint')+'</small>'
              +'</section>'
            ).join("");
            const v1Label = !sufficient ? "INDISPONIBLE" : selected ? "OUI" : "NON";
            return '<section class="over15-v1-panel"><header><strong style="color:#111827">Moteur V1 · <span style="color:'+(v1Label==='OUI'?'#15803d':v1Label==='NON'?'#b91c1c':'#64748b')+'">'+v1Label+'</span></strong><span>Fréquence +2,5 : 65 % par équipe · exception ≥75 % / ≥60 %</span></header></section>';
          })();
          
          const sampleCounts = [...new Set(teamStats.map(team=>team.validCount))];
          const sampleDescription = sampleCounts.length===1
            ? (sampleCounts[0]
              ? "Part des matchs terminés avec au moins 3 buts parmi les "+sampleCounts[0]+" derniers matchs disponibles, dans la même compétition et la même saison."
              : "Aucun match terminé avec un score exploitable n’est disponible dans la même compétition et la même saison.")
            : "Part des matchs terminés avec au moins 3 buts parmi les derniers matchs disponibles, dans la même compétition et la même saison ("+teamStats.map(team=>team.validCount+" pour "+team.name).join(", ")+").";
          experimentOver25.innerHTML = '<section class="over15-experiment"><div class="over15-experiment-intro"><div><h4>Fréquence historique du +2,5 buts</h4><p class="over15-experiment-note">'+escapeHtml(sampleDescription)+'</p></div><span class="over15-sample-tag">10 matchs max.</span></div><div class="over15-team-grid">'+cards.join("")+'</div><div class="over15-engine-container">'+v1Html+renderV1_1Panel("over_2_5","+2,5 buts")+'</div></section>';
        };
        renderOver25Experiment();
        const renderFixedHistoricalEngine = (target, index, matchId, engineLabel, marketLabel, threshold, countField, infoText = "", exceptionOptions = {}) => {
          if (!target) return;
          const record = index.get(matchId);
          const frequency = record?.historical_frequency || {};
          const home = frequency.home_team_home || {};
          const away = frequency.away_team_away || {};
          const homePct = typeof home.frequency_pct === "number" && Number.isFinite(home.frequency_pct) ? home.frequency_pct : null;
          const awayPct = typeof away.frequency_pct === "number" && Number.isFinite(away.frequency_pct) ? away.frequency_pct : null;
          const combined = typeof frequency.combined_mean_pct === "number" && Number.isFinite(frequency.combined_mean_pct) ? frequency.combined_mean_pct : null;
          const minimum = Number(record?.minimum_matches_per_side || 5);
          const enough = Number(home.matches_count || 0) >= minimum && Number(away.matches_count || 0) >= minimum && homePct !== null && awayPct !== null && combined !== null;
          const isO15V1 = engineLabel === "O15 V1";
          const isO25V1 = engineLabel === "O25 V1";
          const isBttsV1 = engineLabel === "BTTS V1";
          const fixedThreshold = Number(record?.selection_threshold_pct ?? (isO15V1 ? 80 : isO25V1 ? 65 : isBttsV1 ? 70 : threshold));
          const exceptionThreshold = Number(exceptionOptions.threshold ?? (isO25V1 ? 75 : 90));
          const exceptionFloor = Number(exceptionOptions.floor ?? (isO15V1 ? 65 : 60));
          const exceptionInclusive = exceptionOptions.inclusive ?? (isO15V1 || isO25V1);
          const exceptionHome = homePct !== null && (exceptionInclusive ? homePct >= exceptionThreshold : homePct > exceptionThreshold);
          const exceptionAway = awayPct !== null && (exceptionInclusive ? awayPct >= exceptionThreshold : awayPct > exceptionThreshold);
          const normalSelected = homePct !== null && awayPct !== null && homePct >= fixedThreshold && awayPct >= fixedThreshold;
          const exceptionSelected = homePct !== null && awayPct !== null
            && ((exceptionHome && awayPct >= exceptionFloor) || (exceptionAway && homePct >= exceptionFloor));
          const hybridSelected = normalSelected || exceptionSelected;
          const selected = (isO15V1 || isO25V1 || isBttsV1)
            ? hybridSelected
            : record?.selection_status
              ? record.selection_status === "candidate"
              : hybridSelected;
          const complementNo = homePct !== null && awayPct !== null
            && homePct <= 100 - fixedThreshold && awayPct <= 100 - fixedThreshold;
          const selectionVerdict = record?.selection_verdict
            || (selected ? "yes" : complementNo ? "no" : "neutral");
          const status = !record ? "INDISPONIBLE" : !enough ? "HISTORIQUE INSUFFISANT"
            : selectionVerdict === "yes" ? "OUI" : selectionVerdict === "no" ? "NON" : "NEUTRE";
          const selectionRule = status === "NEUTRE"
            ? "Zone intermédiaire : les conditions OUI et NON ne sont pas réunies"
            : (isO25V1 || isBttsV1)
            ? normalSelected ? "Règle normale : les deux côtés atteignent le seuil"
              : exceptionSelected ? "Exception OUI conservée"
              : "Règle NON sans exception : les deux côtés sous le complément du seuil"
            : record?.selection_rule === "one_side_at_least_80_other_at_least_60"
              ? "Exception : un côté ≥ 80 % et l’autre ≥ 60 %"
              : record?.selection_rule === "one_side_at_least_90_other_at_least_65"
                ? "Exception : un côté ≥ 90 % et l’autre ≥ 65 %"
                : record?.selection_rule === "one_side_over_90_other_at_least_60"
                  ? "Exception : un côté > 90 % et l’autre ≥ 60 %"
                  : record?.selection_rule === "both_sides_at_threshold"
                    ? "Règle normale : les deux côtés atteignent le seuil"
                    : selected ? "Règle hybride validée" : "Règle hybride non satisfaite";
          const color = status === "OUI" ? "#15803d" : status === "NON" ? "#b91c1c" : "#64748b";
          const fmt = value => value === null ? "—" : value.toFixed(2).replace(".", ",") + " %";
          const card = document.createElement("section");
          card.className = "over15-v2-design fixed-historical-engine-panel";
          const homeMatches = Number(home.matches_count || 0);
          const awayMatches = Number(away.matches_count || 0);
          const homeHits = Number(home[countField] || 0);
          const awayHits = Number(away[countField] || 0);
          card.innerHTML =
            '<header class="over15-v2-design-head"><strong>'+engineLabel+' · <span style="color:'+color+'">'+status+'</span></strong><span>'+marketLabel+' · fréquence historique</span></header>'
            + (enough
              ? '<div class="over15-v2-design-probs fixed-team-columns"><div class="team-home"><strong>'+escapeHtml(selectedDetailMatch.home_team || "Équipe domicile")+'</strong><b>'+fmt(homePct)+'</b><span class="fixed-team-progress" role="img" aria-label="Progression '+fmt(homePct)+'"><i style="width:'+Math.max(0,Math.min(100,homePct))+'%"></i></span><small class="over15-historical-samples">'+homeHits+' / '+homeMatches+' matchs à domicile</small></div><div class="team-away"><strong>'+escapeHtml(selectedDetailMatch.away_team || "Équipe extérieure")+'</strong><b>'+fmt(awayPct)+'</b><span class="fixed-team-progress" role="img" aria-label="Progression '+fmt(awayPct)+'"><i style="width:'+Math.max(0,Math.min(100,awayPct))+'%"></i></span><small class="over15-historical-samples">'+awayHits+' / '+awayMatches+' matchs à l’extérieur</small></div></div>'
              : '<p class="match-detail-empty">Fréquences historiques par équipe indisponibles : échantillon insuffisant ou données manquantes.</p>')
            + (Array.isArray(infoText) && infoText.length
              ? '<details class="engine-description"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style: disclosure-closed">Comprendre le moteur</summary><ul class="o15-v1-rules-note">'+infoText.map(item => '<li>'+escapeHtml(item)+'</li>').join('')+'</ul></details>'
              : '<footer class="over15-v2-design-foot fixed-team-foot"><span>Seuil : <b>'+fixedThreshold.toFixed(2).replace(".",",")+' %</b></span><span>'+escapeHtml(selectionRule)+' · minimum '+minimum+' matchs par équipe</span></footer>');
          target.appendChild(card);
        };
        const frequencyRuleHtml = (record, fmt) => {
          const history = record?.historical_frequencies || {};
          const home = history.home || {}, away = history.away || {};
          const pct = value => value == null || !Number.isFinite(Number(value)) ? "indisponible" : fmt(value) + " %";
          const sample = value => Number.isFinite(Number(value)) ? " (" + Number(value) + " matchs)" : "";
          return '<li>NON sans exception : les deux fréquences doivent être inférieures ou égales au seuil NON applicable (' + pct(record?.no_threshold_pct) + ') ; sinon NEUTRE si le OUI n’est pas validé.</li>'
            + '<li>Fréquence recevant à domicile : ' + pct(home.frequency_pct) + sample(home.sample_size) + ' ; fréquence visiteur à l’extérieur : ' + pct(away.frequency_pct) + sample(away.sample_size) + '.</li>';
        };
        const renderO15V2Poisson = (target, index, matchId) => {
          if (!target) return;
          const record = index.get(matchId);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          const expected = record?.expected_goals || {};
          const samples = expected.samples || {};
          const available = record?.status === "available"
            && Number.isFinite(Number(record.probability_yes))
            && Number.isFinite(Number(record.probability_no));
          if (!available) {
            const reason = record?.reason || expected.reason || "prediction_unavailable";
            section.innerHTML = '<header class="over15-v2-design-head"><strong>O15 V2 · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Poisson · +1,5 buts</span></header>'
              + '<p class="match-detail-empty">Probabilité non calculable : ' + escapeHtml(reason.replaceAll("_", " ")) + '.</p>'
              + '<footer class="over15-v2-design-foot"><span>Seuil : <b>' + 65 + ' %</b></span><span>Modèle Poisson indépendant · non calibré</span></footer>';
            target.appendChild(section);
            return;
          }
          const yes = Number(record.probability_yes);
          const no = Number(record.probability_no);
          const threshold = 65;
          const decision = record.selection || "INDISPONIBLE";
          const isYes = decision === "OUI";
          const color = decision === "OUI" ? "#15803d" : decision === "NON" ? "#b91c1c" : "#64748b";
          const fmt = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const fmtPct = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const lambdaHome = Number(expected.lambda_home);
          const lambdaAway = Number(expected.lambda_away);
          section.innerHTML = '<header class="over15-v2-design-head"><strong>O15 V2 · <span style="color:' + color + '">' + decision + '</span></strong><span>Poisson · +1,5 buts</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>' + fmt(yes) + ' %</b></div><div class="no"><strong>NON</strong><b>' + fmt(no) + ' %</b></div></div>'
            + '<div class="over15-v2-design-bar" role="img" aria-label="OUI ' + fmt(yes) + ' %, NON ' + fmt(no) + ' %"><span class="yes" style="width:' + Math.max(0, Math.min(100, yes)) + '%"></span><span class="no" style="width:' + Math.max(0, Math.min(100, no)) + '%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Seuil : <b>' + fmt(threshold) + ' %</b> · ' + Number(samples.home_venue || 0) + '/' + Number(samples.away_venue || 0) + ' matchs équipe</span>'
            + '<span>λ dom. : ' + fmt(lambdaHome) + ' · λ ext. : ' + fmt(lambdaAway) + ' · Poisson indépendant · non calibré</span></footer>'
            + '<details class="engine-description"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style:disclosure-closed">Comprendre le calcul et les critères</summary><div class="over15-poisson-explanation">'
            + '<div class="over15-poisson-title">FORMULE DÉTAILLÉE — O15 V2</div>'
            + '<div class="over15-poisson-formula">P(T ≥ 2) = 1 − e<sup>−λtotal</sup> × (1 + λtotal)</div>'
            + '<div class="over15-poisson-caption">λtotal = λ domicile + λ extérieur = ' + fmt(lambdaHome) + ' + ' + fmt(lambdaAway) + ' = ' + fmt(lambdaHome + lambdaAway) + '</div>'
            + '<div class="over15-poisson-substitution">P(T ≥ 2) = 1 − e<sup>−' + fmt(lambdaHome + lambdaAway) + '</sup> × (1 + ' + fmt(lambdaHome + lambdaAway) + ')</div>'
            + '<div class="over15-poisson-result">Probabilité calculée : <b>' + fmt(yes) + ' %</b></div>'
            + '<div class="over15-poisson-title" style="margin-top:10px">CALCUL DES BUTS ATTENDUS (λ)</div>'
            + '<ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
            + '<li>λ domicile = moyenne de buts à domicile de la compétition × force offensive lissée du recevant × faiblesse défensive lissée du visiteur.</li>'
            + '<li>λ extérieur = moyenne de buts à l’extérieur de la compétition × force offensive lissée du visiteur × faiblesse défensive lissée du recevant.</li>'
            + '<li>Les taux offensifs et défensifs sont lissés vers la moyenne correspondante de la compétition avec un a priori de 5 matchs.</li>'
            + '</ul>'
            + '<div class="over15-poisson-title" style="margin-top:10px">CRITÈRES ET CONDITIONS</div>'
            + '<ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
            + '<li>Historique de la même compétition et de la même saison, strictement avant le coup d’envoi.</li>'
            + '<li>Recevant : statistiques à domicile ; visiteur : statistiques à l’extérieur. Aucun repli sur les statistiques générales.</li>'
            + '<li>Minimum 2 matchs à domicile pour le recevant et 2 matchs à l’extérieur pour le visiteur.</li>'
            + '<li>Maximum 10 matchs par équipe : les 10 plus récents dans le contexte domicile/extérieur correspondant.</li>'
            + '<li>Moyennes de compétition calculées sur tous les matchs admissibles disponibles ; aucun minimum de 5 matchs imposé.</li>'
            + '<li>Modèle de Poisson indépendant ; Dixon-Coles n’est pas appliqué.</li>'
            + '<li>Seuil OUI : ' + fmt(threshold) + ' % ; OUI si la probabilité atteint ce seuil.</li>'
             + frequencyRuleHtml(record, fmt)
            + '<li>Modèle non calibré : probabilité estimée, pas encore validée comme fréquence prédictive.</li>'
            + '</ul></div></details>';
          target.appendChild(section);
        };
        const renderO25V2Poisson = (target, index, matchId) => {
          if (!target) return;
          const record = index.get(matchId);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          const expected = record?.expected_goals || {};
          const samples = expected.samples || {};
          const available = record?.status === "available"
            && Number.isFinite(Number(record.probability_yes))
            && Number.isFinite(Number(record.probability_no));
          if (!available) {
            const reason = record?.reason || expected.reason || "prediction_unavailable";
            section.innerHTML = '<header class="over15-v2-design-head"><strong>O25 V2 · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Poisson · +2,5 buts</span></header>'
              + '<p class="match-detail-empty">Probabilité non calculable : ' + escapeHtml(reason.replaceAll("_", " ")) + '.</p>'
              + '<footer class="over15-v2-design-foot"><span>Seuil : <b>' + 70 + ' %</b></span><span>Modèle Poisson indépendant · non calibré</span></footer>';
            target.appendChild(section);
            return;
          }
          const yes = Number(record.probability_yes);
          const no = Number(record.probability_no);
          const threshold = 70;
          const decision = record.selection || "INDISPONIBLE";
          const isYes = decision === "OUI";
          const color = decision === "OUI" ? "#15803d" : decision === "NON" ? "#b91c1c" : "#64748b";
          const fmt = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const lambdaHome = Number(expected.lambda_home);
          const lambdaAway = Number(expected.lambda_away);
          section.innerHTML = '<header class="over15-v2-design-head"><strong>O25 V2 · <span style="color:' + color + '">' + decision + '</span></strong><span>Poisson · +2,5 buts</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>' + fmt(yes) + ' %</b></div><div class="no"><strong>NON</strong><b>' + fmt(no) + ' %</b></div></div>'
            + '<div class="over15-v2-design-bar" role="img" aria-label="OUI ' + fmt(yes) + ' %, NON ' + fmt(no) + ' %"><span class="yes" style="width:' + Math.max(0, Math.min(100, yes)) + '%"></span><span class="no" style="width:' + Math.max(0, Math.min(100, no)) + '%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Seuil : <b>' + fmt(threshold) + ' %</b> · ' + Number(samples.home_venue || 0) + '/' + Number(samples.away_venue || 0) + ' matchs équipe</span>'
            + '<span>λ dom. : ' + fmt(lambdaHome) + ' · λ ext. : ' + fmt(lambdaAway) + ' · Poisson indépendant · non calibré</span></footer>'
            + '<details class="engine-description"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style:disclosure-closed">Comprendre le calcul et les critères</summary><div class="over15-poisson-explanation">'
            + '<div class="over15-poisson-title">FORMULE DÉTAILLÉE — O25 V2</div>'
            + '<div class="over15-poisson-formula">P(T ≥ 3) = 1 − e<sup>−λtotal</sup> × (1 + λtotal + λtotal² / 2)</div>'
            + '<div class="over15-poisson-caption">λtotal = λ domicile + λ extérieur = ' + fmt(lambdaHome) + ' + ' + fmt(lambdaAway) + ' = ' + fmt(lambdaHome + lambdaAway) + '</div>'
            + '<div class="over15-poisson-substitution">P(T ≥ 3) = 1 − e<sup>−' + fmt(lambdaHome + lambdaAway) + '</sup> × (1 + ' + fmt(lambdaHome + lambdaAway) + ' + (' + fmt(lambdaHome + lambdaAway) + '² / 2))</div>'
            + '<div class="over15-poisson-result">Probabilité calculée : <b>' + fmt(yes) + ' %</b></div>'
            + '<div class="over15-poisson-title" style="margin-top:10px">CALCUL DES BUTS ATTENDUS (λ)</div>'
            + '<ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
            + '<li>λ domicile = moyenne de buts à domicile de la compétition × force offensive lissée du recevant × faiblesse défensive lissée du visiteur.</li>'
            + '<li>λ extérieur = moyenne de buts à l’extérieur de la compétition × force offensive lissée du visiteur × faiblesse défensive lissée du recevant.</li>'
            + '<li>Les taux offensifs et défensifs sont lissés vers la moyenne correspondante de la compétition avec un a priori de 5 matchs.</li>'
            + '</ul>'
            + '<div class="over15-poisson-title" style="margin-top:10px">CRITÈRES ET CONDITIONS</div>'
            + '<ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
            + '<li>Historique de la même compétition et de la même saison, strictement avant le coup d’envoi.</li>'
            + '<li>Recevant : statistiques à domicile ; visiteur : statistiques à l’extérieur. Aucun repli sur les statistiques générales.</li>'
            + '<li>Minimum 2 matchs à domicile pour le recevant et 2 matchs à l’extérieur pour le visiteur.</li>'
            + '<li>Maximum 10 matchs par équipe : les 10 plus récents dans le contexte domicile/extérieur correspondant.</li>'
            + '<li>Moyennes de compétition calculées sur tous les matchs admissibles disponibles ; aucun minimum de 5 matchs imposé.</li>'
            + '<li>Modèle de Poisson indépendant ; Dixon-Coles n’est pas appliqué.</li>'
            + '<li>Seuil OUI : ' + fmt(threshold) + ' % ; OUI si la probabilité atteint ou dépasse ce seuil.</li>'
             + frequencyRuleHtml(record, fmt)
            + '<li>Modèle non calibré : probabilité estimée, pas encore validée comme fréquence prédictive.</li>'
            + '</ul></div></details>';
          target.appendChild(section);
        };
        const renderO25V21 = (target, index, matchId) => {
          if (!target) return;
          const record = index.get(matchId);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          if (!record || record.status !== "available"
            || !Number.isFinite(Number(record.probability_yes))
            || !Number.isFinite(Number(record.probability_no))) {
            const reason = record?.reason || "prediction_unavailable";
            section.innerHTML = '<header class="over15-v2-design-head"><strong>O25 V2.1 · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Repos et fatigue · +2,5 buts</span></header>'
              + '<p class="match-detail-empty">Données O25 V2.1 indisponibles pour ce match : ' + escapeHtml(String(reason).replaceAll("_", " ")) + '.</p>';
            target.appendChild(section);
            return;
          }
          const fmt = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const fmtPct = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const yes = Number(record.probability_yes);
          const no = Number(record.probability_no);
          const home = record.fatigue?.home || {};
          const away = record.fatigue?.away || {};
          const threshold = 70;
          const decision = record.selection || "INDISPONIBLE";
          const teamRow = (name, data) => '<tr><td>'+escapeHtml(name || "Équipe inconnue")+'</td><td>'+escapeHtml(data.category || "indisponible")+'</td><td>'+(data.rest_days == null ? "—" : fmt(data.rest_days)+" j")+'</td><td>'+fmt(data.points || 0)+' pt</td></tr>';
          section.innerHTML = '<header class="over15-v2-design-head"><strong>O25 V2.1 · <span style="color:'+(decision==="OUI"?"#15803d":decision==="NON"?"#b91c1c":"#64748b")+'">'+escapeHtml(decision)+'</span></strong><span>Repos et fatigue · +2,5 buts</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmtPct(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmtPct(no)+' %</b></div></div>'
            + '<div class="over15-v2-design-bar" role="img" aria-label="OUI '+fmtPct(yes)+' %, NON '+fmtPct(no)+' %"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Base O25 V2 : <b>'+fmtPct(record.base_probability_yes)+' %</b> · Ajustement fatigue : <b>'+fmt(record.fatigue_adjustment_points)+' pt</b></span><span>Seuil : <b>'+fmt(threshold)+' %</b> · non calibré</span></footer>'
            + '<details class="engine-description"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style:disclosure-closed">Comprendre le calcul et les critères</summary><div class="over15-poisson-explanation">'
            + '<div class="over15-poisson-title">FORMULE O25 V2.1</div><div class="over15-poisson-formula">P(O25 V2.1) = P(O25 V2) + ajustement repos/fatigue</div>'
            + '<div class="over15-poisson-substitution">'+fmtPct(record.base_probability_yes)+' % '+(Number(record.fatigue_adjustment_points)>=0?"+":"−")+' '+fmt(Math.abs(Number(record.fatigue_adjustment_points)))+' pt = '+fmtPct(yes)+' %</div>'
            + '<div class="over15-poisson-result">Probabilité calculée : <b>'+fmtPct(yes)+' %</b></div>'
            + '<div class="over15-poisson-title">REPOS ET CHARGE PAR ÉQUIPE</div>'
            + '<div style="overflow-x:auto"><table style="width:100%;font-size:10px;border-collapse:collapse"><thead><tr><th>Équipe</th><th>Fatigue</th><th>Repos</th><th>Ajust.</th></tr></thead><tbody>'+teamRow(record.home_team,home)+teamRow(record.away_team,away)+'</tbody></table></div>'
            + '<div class="over15-poisson-title">CRITÈRES ET CONDITIONS</div><ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
            + '<li>Base : probabilité O25 V2 inchangée, calculée par le modèle de Poisson.</li>'
            + '<li>Repos ≤ 24 h : fatigue très élevée, −4 points par équipe.</li><li>Repos > 24 h à 48 h : fatigue élevée, −3 points.</li>'
            + '<li>Repos > 48 h à 72 h : fatigue modérée, −2 points.</li><li>Repos > 72 h à 96 h : fatigue faible, −1 point.</li>'
            + '<li>Repos > 96 h : fatigue très faible, 0 point.</li><li>Les pénalités des deux équipes s’additionnent (jusqu’à −8 points). Données indisponibles : 0 point et signalement.</li>'
            + '<li>Seuil OUI : '+fmt(threshold)+' % ; OUI si la probabilité atteint ou dépasse ce seuil.</li>'+frequencyRuleHtml(record,fmt)
            + '<li>Historique partiel : 5 matchs récents maximum par compétition ; la charge réelle peut être sous-estimée.</li>'
            + '<li>Modèle exploratoire non calibré.</li></ul></div></details>';
          target.appendChild(section);
        };
        const renderBttsV21 = (target, index, matchId) => {
          if (!target) return;
          const record = index.get(matchId);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          if (!record || record.status !== "available"
            || !Number.isFinite(Number(record.probability_yes))
            || !Number.isFinite(Number(record.probability_no))) {
            const reason = record?.reason || "prediction_unavailable";
            section.innerHTML = '<header class="over15-v2-design-head"><strong>BTTS V2.1 · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Repos et fatigue · les deux équipes marquent</span></header>'
              + '<p class="match-detail-empty">Données BTTS V2.1 indisponibles pour ce match : ' + escapeHtml(String(reason).replaceAll("_", " ")) + '.</p>';
            target.appendChild(section);
            return;
          }
          const fmt = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const fmtPct = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const yes = Number(record.probability_yes), no = Number(record.probability_no);
          const threshold = 70;
          const decision = record.selection || "INDISPONIBLE";
          const home = record.fatigue?.home || {}, away = record.fatigue?.away || {};
          const teamRow = (name, data) => '<tr><td>'+escapeHtml(name || "Équipe inconnue")+'</td><td>'+escapeHtml(data.category || "indisponible")+'</td><td>'+(data.rest_days == null ? "—" : fmt(data.rest_days)+" j")+'</td><td>'+fmt(data.points || 0)+' pt</td></tr>';
          section.innerHTML = '<header class="over15-v2-design-head"><strong>BTTS V2.1 · <span style="color:'+(decision==="OUI"?"#15803d":decision==="NON"?"#b91c1c":"#64748b")+'">'+escapeHtml(decision)+'</span></strong><span>Repos et fatigue · les deux équipes marquent</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmtPct(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmtPct(no)+' %</b></div></div>'
            + '<div class="over15-v2-design-bar" role="img" aria-label="BTTS OUI '+fmtPct(yes)+' %, NON '+fmtPct(no)+' %"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Base BTTS V2 : <b>'+fmtPct(record.base_probability_yes)+' %</b> · Ajustement fatigue : <b>'+fmt(record.fatigue_adjustment_points)+' pt</b></span><span>Seuil : <b>'+fmt(threshold)+' %</b> · non calibré</span></footer>'
            + '<details class="engine-description"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style:disclosure-closed">Comprendre le calcul et les critères</summary><div class="over15-poisson-explanation">'
            + '<div class="over15-poisson-title">FORMULE BTTS V2.1</div><div class="over15-poisson-formula">P(BTTS V2.1) = P(BTTS V2) + ajustement repos/fatigue</div>'
            + '<div class="over15-poisson-substitution">'+fmtPct(record.base_probability_yes)+' % '+(Number(record.fatigue_adjustment_points)>=0?"+":"−")+' '+fmt(Math.abs(Number(record.fatigue_adjustment_points)))+' pt = '+fmtPct(yes)+' %</div>'
            + '<div class="over15-poisson-result">Probabilité calculée : <b>'+fmtPct(yes)+' %</b></div>'
            + '<div class="over15-poisson-title">REPOS ET CHARGE PAR ÉQUIPE</div>'
            + '<div style="overflow-x:auto"><table style="width:100%;font-size:10px;border-collapse:collapse"><thead><tr><th>Équipe</th><th>Fatigue</th><th>Repos</th><th>Ajust.</th></tr></thead><tbody>'+teamRow(record.home_team,home)+teamRow(record.away_team,away)+'</tbody></table></div>'
            + '<div class="over15-poisson-title">CRITÈRES ET CONDITIONS</div><ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
            + '<li>Base : probabilité BTTS V2 inchangée, issue du modèle de Poisson indépendant.</li>'
            + '<li>Repos ≤ 24 h : fatigue très élevée, −4 points par équipe.</li><li>Repos > 24 h à 48 h : fatigue élevée, −3 points.</li>'
            + '<li>Repos > 48 h à 72 h : fatigue modérée, −2 points.</li><li>Repos > 72 h à 96 h : fatigue faible, −1 point.</li>'
            + '<li>Repos > 96 h : fatigue très faible, 0 point.</li><li>Les pénalités des deux équipes s’additionnent (jusqu’à −8 points). Données indisponibles : 0 point et signalement.</li>'
            + '<li>Seuil OUI : '+fmt(threshold)+' % ; OUI si la probabilité atteint ou dépasse ce seuil.</li>'+frequencyRuleHtml(record,fmt)
            + '<li>Historique partiel : 5 matchs récents maximum par compétition ; la charge réelle peut être sous-estimée.</li>'
            + '<li>Modèle exploratoire non calibré.</li></ul></div></details>';
          target.appendChild(section);
        };
        const renderBttsV2Poisson = (target, index, matchId) => {
          if (!target) return;
          const record = index.get(matchId);
          const expected = record?.expected_goals || {};
          const samples = expected.samples || {};
          const yes = Number(record?.probability_yes), no = Number(record?.probability_no);
          const available = record?.status === "available" && Number.isFinite(yes) && Number.isFinite(no);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          if (!available) {
            const reason = record?.reason || expected.reason || "prediction_unavailable";
            section.innerHTML = '<header class="over15-v2-design-head"><strong>BTTS V2 · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Poisson · les deux équipes marquent</span></header>'
              + '<p class="match-detail-empty">Probabilité non calculable : ' + escapeHtml(String(reason).replaceAll("_", " ")) + '.</p>'
              + '<footer class="over15-v2-design-foot"><span>Seuil : <b>70 %</b></span><span>Modèle indépendant · non calibré</span></footer>';
            target.appendChild(section); return;
          }
          const threshold = 70;
          const decision = record.selection || "INDISPONIBLE";
          const color = decision === "OUI" ? "#15803d" : decision === "NON" ? "#b91c1c" : "#64748b";
          const fmt = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const lh = Number(expected.lambda_home), la = Number(expected.lambda_away);
          section.innerHTML = '<header class="over15-v2-design-head"><strong>BTTS V2 · <span style="color:' + color + '">' + decision + '</span></strong><span>Poisson · les deux équipes marquent</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>' + fmt(yes) + ' %</b></div><div class="no"><strong>NON</strong><b>' + fmt(no) + ' %</b></div></div>'
            + '<div class="over15-v2-design-bar" role="img" aria-label="BTTS OUI ' + fmt(yes) + ' %, NON ' + fmt(no) + ' %"><span class="yes" style="width:' + Math.max(0, Math.min(100, yes)) + '%"></span><span class="no" style="width:' + Math.max(0, Math.min(100, no)) + '%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Seuil : <b>' + fmt(threshold) + ' %</b> · ' + Number(samples.home_venue || 0) + '/' + Number(samples.away_venue || 0) + ' matchs équipe</span><span>λ dom. : ' + fmt(lh) + ' · λ ext. : ' + fmt(la) + ' · Poisson indépendant · non calibré</span></footer>'
            + '<details class="engine-description"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style:disclosure-closed">Comprendre le calcul et les critères</summary><div class="over15-poisson-explanation">'
            + '<div class="over15-poisson-title">FORMULE DÉTAILLÉE — BTTS V2</div>'
            + '<div class="over15-poisson-formula">P(BTTS) = (1 − e<sup>−λdom</sup>) × (1 − e<sup>−λext</sup>)</div>'
            + '<div class="over15-poisson-caption">λ domicile = ' + fmt(lh) + ' · λ extérieur = ' + fmt(la) + '</div>'
            + '<div class="over15-poisson-substitution">P(BTTS) = (1 − e<sup>−' + fmt(lh) + '</sup>) × (1 − e<sup>−' + fmt(la) + '</sup>)</div>'
            + '<div class="over15-poisson-result">Probabilité calculée : <b>' + fmt(yes) + ' %</b></div>'
            + '<div class="over15-poisson-title" style="margin-top:10px">CALCUL DES BUTS ATTENDUS (λ)</div>'
            + '<ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
            + '<li>λ domicile = moyenne de buts à domicile de la compétition × force offensive lissée du recevant × faiblesse défensive lissée du visiteur.</li>'
            + '<li>λ extérieur = moyenne de buts à l’extérieur de la compétition × force offensive lissée du visiteur × faiblesse défensive lissée du recevant.</li>'
            + '<li>Les taux offensifs et défensifs sont lissés vers la moyenne correspondante de la compétition avec un a priori de 5 matchs.</li>'
            + '</ul>'
            + '<div class="over15-poisson-title" style="margin-top:10px">CRITÈRES ET CONDITIONS</div>'
            + '<ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
            + '<li>Historique de la même compétition et de la même saison, strictement avant le coup d’envoi.</li>'
            + '<li>Recevant : statistiques à domicile ; visiteur : statistiques à l’extérieur. Aucun repli sur les statistiques générales.</li>'
            + '<li>Minimum 2 matchs à domicile pour le recevant et 2 matchs à l’extérieur pour le visiteur.</li>'
            + '<li>Maximum 10 matchs par équipe : les 10 plus récents dans le contexte domicile/extérieur correspondant.</li>'
            + '<li>Moyennes de compétition calculées sur tous les matchs admissibles disponibles ; aucun minimum de 5 matchs imposé.</li>'
            + '<li>BTTS = les deux équipes marquent au moins un but ; calcul par Poisson indépendant.</li>'
            + '<li>Seuil OUI : ' + fmt(threshold) + ' % ; OUI si la probabilité atteint ou dépasse ce seuil.</li>'
             + frequencyRuleHtml(record, fmt)
            + '<li>Modèle non calibré : probabilité estimée, pas encore validée comme fréquence prédictive.</li>'
            + '</ul></div></details>';
          target.appendChild(section);
        };

        const selectedPredictionKey = String(selectedDetailMatch.match_id || selectedDetailMatch.provider_match_id || selectedDetailMatch.id || "");
        renderFixedHistoricalEngine(pronostics, o15V1Index, selectedPredictionKey, "O15 V1", "+1,5 buts", 80, "over_1_5_count", [
          "Seuil normal de 80 % sur les deux équipes.",
          "Exception OUI : une équipe à 90 % minimum et l’autre à 65 % minimum.",
          "NON sans exception : les deux fréquences sont au plus à 20 % ; sinon NEUTRE si le OUI n’est pas validé.",
          "Minimum : 2 matchs par équipe.",
          "Maximum : 10 matchs par équipe (les 10 plus récents).",
          "Historique de la même compétition et de la même saison, avant le coup d’envoi.",
          "Il s’agit d’une fréquence historique, pas d’une probabilité prédictive."
        ]);
        pronostics?.insertAdjacentHTML("beforeend", renderV1_1Panel("over_1_5", "O15 V1.1", "+1,5 buts"));
        renderO15V2Poisson(pronostics, o15V2Index, selectedPredictionKey);
        const renderO15AdjustedEngine = (index, engineLabel, includeDynamics) => {
          const record = index.get(selectedPredictionKey);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          if (!record || record.status !== "available") {
            section.innerHTML = '<header class="over15-v2-design-head"><strong>'+engineLabel+' · <span style="color:#64748b">INDISPONIBLE</span></strong><span>'+(includeDynamics?'Dynamique des équipes':'Repos et fatigue')+' · +1,5 buts</span></header><p class="match-detail-empty">Données '+engineLabel+' indisponibles pour ce match.</p>';
            pronostics.appendChild(section);
            return;
          }
          const fmt = n => Number(n).toFixed(2).replace(".", ",");
          const signed = n => (n>0?"+":n<0?"−":"")+fmt(Math.abs(n));
          const yes = Number(record.probability_yes), no = Number(record.probability_no);
          const threshold = Number(record.threshold_pct || 65);
          const decision = record.selection || "INDISPONIBLE";
          const home = record.fatigue?.home || {}, away = record.fatigue?.away || {};
          const fatiguePoints = Number(record.fatigue_adjustment_points || 0);
          const fatigueRow = (name,data) => '<tr><td>'+escapeHtml(name)+'</td><td>'+escapeHtml(data.category||"indisponible")+'</td><td>'+(data.rest_days==null?"—":fmt(data.rest_days)+" j")+'</td><td>'+fmt(data.points||0)+' pt</td></tr>';
          let details = includeDynamics ? '' : '<div class="over15-poisson-title">REPOS ET CHARGE PAR ÉQUIPE</div><div style="overflow-x:auto"><table style="width:100%;font-size:10px;border-collapse:collapse"><thead><tr><th>Équipe</th><th>Fatigue</th><th>Repos</th><th>Ajust.</th></tr></thead><tbody>'+fatigueRow(record.home_team,home)+fatigueRow(record.away_team,away)+'</tbody></table></div>';
          let footer = 'Base O15 V2 : <b>'+fmt(record.base_probability_yes)+' %</b>' + (includeDynamics ? '' : ' · Fatigue : <b>'+signed(fatiguePoints)+' pt</b>');
          let formula = includeDynamics ? 'P('+engineLabel+') = P(O15 V2) + dynamique des équipes' : 'P('+engineLabel+') = P(O15 V2) + ajustement repos/fatigue';
          if (includeDynamics) {
            const dynamics = record.team_dynamics || {};
            const teams = dynamics.teams || {};
            const homeD = teams.home || {}, awayD = teams.away || {};
            const signal = value => !value || value.applied!==true ? '<span style="color:#94a3b8">indisponible</span>' : escapeHtml(value.diagnostic||"neutre")+' · '+signed(Number(value.points||0))+' pt';
            const row = (name,data) => '<tr><td>'+escapeHtml(name)+'</td><td>'+signal(data.offense)+'</td><td>'+signal(data.defense)+'</td></tr>';
            const dp = Number(record.team_dynamics_adjustment_points ?? dynamics.points ?? 0);
            footer += ' · Dynamique : <b>'+signed(dp)+' pt</b>';
            formula = 'P('+engineLabel+') = P(O15 V2) + dynamique des équipes';
            details += '<div class="over15-poisson-title">DYNAMIQUE DES ÉQUIPES</div><div style="overflow-x:auto"><table style="width:100%;font-size:10px;border-collapse:collapse"><thead><tr><th>Équipe</th><th>Offensif</th><th>Défensif</th></tr></thead><tbody>'+row(record.home_team,homeD)+row(record.away_team,awayD)+'</tbody></table></div><p style="margin:5px 0;color:#718096;font-size:10px">Ajustement dynamique total : <b>'+signed(dp)+' pt</b>. Favorable +2 ; neutre 0 ; défavorable −2 par signal.</p>';
          }
          details += '<div class="over15-poisson-title">CRITÈRES ET CONDITIONS</div><ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55"><li>Base : probabilité O15 V2 inchangée.</li>'+(includeDynamics?'':'<li>Repos ≤ 24 h : −4 points ; 24–48 h : −3 ; 48–72 h : −2 ; 72–96 h : −1 ; plus de 96 h : 0 point par équipe.</li><li>Les pénalités de repos des deux équipes s’additionnent.</li>')+''+(includeDynamics?'<li>Dynamique : diagnostic offensif et défensif ; favorable +2 points, neutre 0, défavorable −2 points par signal. Les diagnostics partagés comparent les 5 derniers matchs aux 5 précédents dans la même compétition et saison.</li><li>Signal dynamique indisponible : 0 point pour le signal concerné.</li>':'')+'<li>Seuil OUI : '+fmt(threshold)+' % ; modèle non calibré.</li>'+frequencyRuleHtml(record,fmt)+(includeDynamics?'':'<li>Historique de repos partiel : 5 matchs récents maximum par compétition.</li>')+'</ul>';
          section.innerHTML = '<header class="over15-v2-design-head"><strong>'+engineLabel+' · <span style="color:'+(decision==="OUI"?"#15803d":decision==="NON"?"#b91c1c":"#64748b")+'">'+decision+'</span></strong><span>'+(includeDynamics?'Dynamique des équipes':'Repos et fatigue')+' · +1,5 buts</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmt(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmt(no)+' %</b></div></div>'
            + '<div class="over15-v2-design-bar"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>'+footer+'</span><span>Seuil : '+fmt(threshold)+' % · non calibré</span></footer>'
            + '<details class="engine-description"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600">Comprendre le calcul et les critères</summary><div class="over15-poisson-explanation"><div class="over15-poisson-title">FORMULE '+engineLabel.toUpperCase()+'</div><div class="over15-poisson-formula">'+formula+'</div><div class="over15-poisson-result">Probabilité calculée : <b>'+fmt(yes)+' %</b></div>'+details+'</div></details>';
          pronostics.appendChild(section);
        };
        renderO15AdjustedEngine(o15V21Index, "O15 V2.1", false);
        renderO15AdjustedEngine(o15V22Index, "O15 V2.2", true);
        const renderO15V33Weather = () => {
          const record = o15V33Index.get(selectedPredictionKey);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          const wx = record?.weather || {};
          const signals = wx.signals || {};
          const fmt = value => value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(1).replace(".", ",");
          const fmtPct = value => Number(value).toFixed(2).replace(".", ",");
          const weatherStatus = wx.status === "available" ? "ÉVALUÉE" : wx.status === "partial" ? "PARTIELLE" : "NON ÉVALUÉE";
          const adverse = Array.isArray(wx.adverse_signals) ? wx.adverse_signals : [];
          const labels = [
            ["temperature_2m","Température"," °C"],
            ["precipitation_probability","Probabilité de pluie"," %"],
            ["precipitation","Précipitations"," mm"],
            ["snowfall","Neige"," cm"],
            ["wind_speed_10m","Vent"," km/h"],
            ["wind_gusts_10m","Rafales"," km/h"],
            ["weather_code","Code météo WMO",""]
          ];
          const weatherRows = labels.map(([key,label,unit]) => '<tr><td>'+label+'</td><td><b>'+fmt(signals[key])+unit+'</b></td></tr>').join("");
          if (!record || record.status !== "available") {
            section.innerHTML = '<header class="over15-v2-design-head"><strong>O15 V2.3 · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Météo uniquement · +1,5 buts</span></header><p class="match-detail-empty">Données O15 V2.3 indisponibles pour ce match.</p>';
            pronostics.appendChild(section);
            return;
          }
          const yes = Number(record.probability_yes);
          const no = Number(record.probability_no);
          const threshold = Number(record.threshold_pct || 65);
          const decision = record.selection || "INDISPONIBLE";
          const adverseHtml = adverse.length
            ? '<ul style="margin:6px 0;padding-left:20px">'+adverse.map(item => '<li>'+escapeHtml(item)+'</li>').join("")+'</ul>'
            : '<p style="margin:6px 0">Aucun signal météo sévère détecté.</p>';
          const detail = '<div class="over15-poisson-title">CRITÈRE MÉTÉO · '+weatherStatus+'</div>'
            + '<div style="overflow-x:auto"><table style="width:100%;font-size:11px;border-collapse:collapse"><tbody>'+weatherRows+'</tbody></table></div>'
            + adverseHtml
            + '<p style="margin:6px 0;color:#718096;font-size:10px">Prévision horaire : '+escapeHtml(wx.forecast_time_utc || "indisponible")+' · Collecte : '+escapeHtml(wx.retrieved_at_utc || "indisponible")+' · Horizon : '+escapeHtml(wx.forecast_horizon || "indisponible")+'</p>'
            + '<ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55"><li>O15 V2.3 reprend la probabilité de base O15 V2 sans modification.</li><li>La météo est un contrôle qualitatif ; aucun point n&#39;est ajouté ni retiré.</li><li>Seuil OUI : '+fmt(threshold)+' % ; modèle non calibré.</li>'+frequencyRuleHtml(record,fmt)+'<li>Les seuils météo sont exploratoires et ne constituent pas une relation prédictive validée.</li></ul>';
          section.innerHTML = '<header class="over15-v2-design-head"><strong>O15 V2.3 · <span style="color:'+(decision==="OUI"?"#15803d":decision==="NON"?"#b91c1c":"#64748b")+'">'+decision+'</span></strong><span>Météo uniquement · +1,5 buts</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmtPct(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmtPct(no)+' %</b></div></div>'
            + '<div class="over15-v2-design-bar"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Base O15 V2 : <b>'+fmtPct(record.base_probability_yes)+' %</b> · Météo : <b>'+weatherStatus+'</b></span><span>Seuil : '+fmt(threshold)+' % · non calibré</span></footer>'
            + '<details class="engine-description"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600">Comprendre le calcul et le critère météo</summary><div class="over15-poisson-explanation"><div class="over15-poisson-title">FORMULE O15 V2.3</div><div class="over15-poisson-formula">P(O15 V2.3) = P(O15 V2) + Météo</div><div class="over15-poisson-result">Probabilité conservée : <b>'+fmtPct(yes)+' %</b></div>'+detail+'</div></details>';
          pronostics.appendChild(section);
        };
        renderO15V33Weather();
        renderFixedHistoricalEngine(pronosticsOver25, o25V1Index, selectedPredictionKey, "O25 V1", "+2,5 buts", 65, "over_2_5_count", [
          "Seuil normal de 65 % sur les deux équipes.",
          "Exception OUI inclusive : une équipe à 75 % minimum et l’autre à 60 % minimum.",
          "NON sans exception : les deux fréquences sont au plus à 35 % ; sinon NEUTRE si le OUI n’est pas validé.",
          "Minimum : 2 matchs par équipe.",
          "Maximum : 10 matchs par équipe (les 10 plus récents).",
          "Historique de la même compétition et de la même saison, avant le coup d’envoi.",
          "Il s’agit d’une fréquence historique, pas d’une probabilité prédictive."
        ], {threshold:75,floor:60,inclusive:true});
        pronosticsOver25?.insertAdjacentHTML("beforeend", renderV1_1Panel("over_2_5", "O25 V1.1", "+2,5 buts"));
        renderO25V2Poisson(pronosticsOver25, o25V2Index, selectedPredictionKey);
        renderO25V21(pronosticsOver25, o25V21Index, selectedPredictionKey);
        const renderO25Variant = (index, engineLabel, includeDynamics) => {
          const record = index.get(selectedPredictionKey);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          const criterionLabel = includeDynamics ? "Dynamique des équipes" : "Météo uniquement";
          if (!record || record.status !== "available") {
            section.innerHTML = '<header class="over15-v2-design-head"><strong>'+engineLabel+' · <span style="color:#64748b">INDISPONIBLE</span></strong><span>'+criterionLabel+' · +2,5 buts</span></header><p class="match-detail-empty">Données '+engineLabel+' indisponibles pour ce match.</p>';
            pronosticsOver25.appendChild(section); return;
          }
          const fmt = value => value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(2).replace(".", ",");
          const fmtWeather = value => value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(1).replace(".", ",");
          const yes = Number(record.probability_yes), no = Number(record.probability_no);
          const threshold = Number(record.threshold_pct || 70), decision = record.selection || "INDISPONIBLE";
          let details = "", footer = 'Base O25 V2 : <b>'+fmt(record.base_probability_yes)+' %</b>', formula = "";
          if (includeDynamics) {
            const dynamics = record.team_dynamics || {}, teams = dynamics.teams || {};
            const homeD = teams.home || {}, awayD = teams.away || {};
            const signed = n => (Number(n)>0?"+":Number(n)<0?"−":"")+fmt(Math.abs(Number(n)||0));
            const signal = value => !value || value.applied !== true ? '<span style="color:#94a3b8">indisponible</span>' : escapeHtml(value.diagnostic || "neutre")+' · '+signed(value.points)+' pt';
            const row = (name,data) => '<tr><td>'+escapeHtml(name || "Équipe inconnue")+'</td><td>'+signal(data.offense)+'</td><td>'+signal(data.defense)+'</td></tr>';
            const dp = Number(record.team_dynamics_adjustment_points ?? dynamics.points ?? 0);
            footer += ' · Dynamique : <b>'+signed(dp)+' pt</b>';
            formula = 'P(O25 V2.2) = P(O25 V2) + dynamique des équipes';
            details += '<div class="over15-poisson-title">DYNAMIQUE DES ÉQUIPES</div><div style="overflow-x:auto"><table style="width:100%;font-size:10px;border-collapse:collapse"><thead><tr><th>Équipe</th><th>Offensif</th><th>Défensif</th></tr></thead><tbody>'+row(record.home_team,homeD)+row(record.away_team,awayD)+'</tbody></table></div><p style="margin:5px 0;color:#718096;font-size:10px">Ajustement dynamique total : <b>'+signed(dp)+' pt</b>. Favorable +2 ; neutre 0 ; défavorable −2 par signal.</p>';
            details += '<div class="over15-poisson-title">CRITÈRES ET CONDITIONS</div><ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55"><li>Base : probabilité O25 V2 inchangée.</li><li>Dynamique : diagnostic offensif et défensif ; favorable +2 points, neutre 0, défavorable −2 points par signal. Les diagnostics partagés comparent les 5 derniers matchs aux 5 précédents dans la même compétition et saison.</li><li>Signal dynamique indisponible : 0 point pour le signal concerné.</li><li>Seuil OUI : '+fmt(threshold)+' % ; OUI si la probabilité atteint ou dépasse ce seuil.</li>'+frequencyRuleHtml(record,fmt)+'<li>Modèle exploratoire non calibré.</li></ul>';
          } else {
            const wx = record.weather || {}, signals = wx.signals || {};
            const weatherStatus = wx.status === "available" ? "ÉVALUÉE" : wx.status === "partial" ? "PARTIELLE" : "NON ÉVALUÉE";
            const adverse = Array.isArray(wx.adverse_signals) ? wx.adverse_signals : [];
            const labels = [["temperature_2m","Température"," °C"],["precipitation_probability","Probabilité de pluie"," %"],["precipitation","Précipitations"," mm"],["snowfall","Neige"," cm"],["wind_speed_10m","Vent"," km/h"],["wind_gusts_10m","Rafales"," km/h"],["weather_code","Code météo WMO",""]];
            const weatherRows = labels.map(([key,label,unit]) => '<tr><td>'+label+'</td><td><b>'+fmtWeather(signals[key])+unit+'</b></td></tr>').join("");
            const adverseHtml = adverse.length ? '<ul style="margin:6px 0;padding-left:20px">'+adverse.map(item=>'<li>'+escapeHtml(item)+'</li>').join("")+'</ul>' : '<p style="margin:6px 0">Aucun signal météo sévère détecté.</p>';
            footer += ' · Météo : <b>'+weatherStatus+'</b>';
            formula = 'P(O25 V2.3) = P(O25 V2) + Météo';
            details += '<div class="over15-poisson-title">CRITÈRE MÉTÉO · '+weatherStatus+'</div><div style="overflow-x:auto"><table style="width:100%;font-size:11px;border-collapse:collapse"><tbody>'+weatherRows+'</tbody></table></div>'+adverseHtml;
            details += '<p style="margin:6px 0;color:#718096;font-size:10px">Prévision horaire : '+escapeHtml(wx.forecast_time_utc || "indisponible")+' · Collecte : '+escapeHtml(wx.retrieved_at_utc || "indisponible")+' · Horizon : '+escapeHtml(wx.forecast_horizon || "indisponible")+'</p>';
            details += '<div class="over15-poisson-title">CRITÈRES ET CONDITIONS</div><ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55"><li>Base : probabilité O25 V2 inchangée.</li><li>La météo est un contrôle qualitatif ; aucun point n’est ajouté ni retiré.</li><li>Créneau météo à 90 minutes maximum du coup d’envoi ; données absentes ou partielles signalées.</li><li>Seuil OUI : '+fmt(threshold)+' % ; modèle non calibré.</li>'+frequencyRuleHtml(record,fmt)+'<li>Les seuils météo sont exploratoires et ne constituent pas une relation prédictive validée.</li></ul>';
          }
          section.innerHTML = '<header class="over15-v2-design-head"><strong>'+engineLabel+' · <span style="color:'+(decision==="OUI"?"#15803d":"#b91c1c")+'">'+decision+'</span></strong><span>'+criterionLabel+' · +2,5 buts</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmt(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmt(no)+' %</b></div></div>'
            + '<div class="over15-v2-design-bar"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>'+footer+'</span><span>Seuil : '+fmt(threshold)+' % · non calibré</span></footer>'
            + '<details class="engine-description"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600">Comprendre le calcul et les critères</summary><div class="over15-poisson-explanation"><div class="over15-poisson-title">FORMULE '+engineLabel.toUpperCase()+'</div><div class="over15-poisson-formula">'+formula+'</div><div class="over15-poisson-result">'+(includeDynamics?'Probabilité calculée':'Probabilité conservée')+' : <b>'+fmt(yes)+' %</b></div>'+details+'</div></details>';
          pronosticsOver25.appendChild(section);
        };
        renderO25Variant(o25V22Index,"O25 V2.2",true);
        renderO25Variant(o25V23Index,"O25 V2.3",false);
        const renderBttsVariant = (target, index, engineLabel, includeDynamics) => {
          const record = index.get(selectedPredictionKey);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          const criterionLabel = includeDynamics ? "Dynamique des équipes" : "Météo uniquement";
          if (!record || record.status !== "available") {
            section.innerHTML = '<header class="over15-v2-design-head"><strong>'+engineLabel+' · <span style="color:#64748b">INDISPONIBLE</span></strong><span>'+criterionLabel+' · les deux équipes marquent</span></header><p class="match-detail-empty">Données '+engineLabel+' indisponibles pour ce match.</p>';
            target.appendChild(section); return;
          }
          const fmt = value => value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(2).replace(".", ",");
          const fmtWeather = value => value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(1).replace(".", ",");
          const yes = Number(record.probability_yes), no = Number(record.probability_no);
          const threshold = Number(record.threshold_pct || 70), decision = record.selection || "INDISPONIBLE";
          let details = "", footer = 'Base BTTS V2 : <b>'+fmt(record.base_probability_yes)+' %</b>', formula = "";
          if (includeDynamics) {
            const dynamics = record.team_dynamics || {}, teams = dynamics.teams || {};
            const homeD = teams.home || {}, awayD = teams.away || {};
            const signed = n => (Number(n)>0?"+":Number(n)<0?"−":"")+fmt(Math.abs(Number(n)||0));
            const signal = value => !value || value.applied !== true ? '<span style="color:#94a3b8">indisponible</span>' : escapeHtml(value.diagnostic || "neutre")+' · '+signed(value.points)+' pt';
            const row = (name,data) => '<tr><td>'+escapeHtml(name || "Équipe inconnue")+'</td><td>'+signal(data.offense)+'</td><td>'+signal(data.defense)+'</td></tr>';
            const dp = Number(record.team_dynamics_adjustment_points ?? dynamics.points ?? 0);
            footer += ' · Dynamique : <b>'+signed(dp)+' pt</b>';
            formula = 'P(BTTS V2.2) = P(BTTS V2) + dynamique des équipes';
            details += '<div class="over15-poisson-title">DYNAMIQUE DES ÉQUIPES</div><div style="overflow-x:auto"><table style="width:100%;font-size:10px;border-collapse:collapse"><thead><tr><th>Équipe</th><th>Offensif</th><th>Défensif</th></tr></thead><tbody>'+row(record.home_team,homeD)+row(record.away_team,awayD)+'</tbody></table></div><p style="margin:5px 0;color:#718096;font-size:10px">Ajustement dynamique total : <b>'+signed(dp)+' pt</b>. Favorable +2 ; neutre 0 ; défavorable −2 par signal.</p>';
            details += '<div class="over15-poisson-title">CRITÈRES ET CONDITIONS</div><ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55"><li>Base : probabilité BTTS V2 inchangée.</li><li>Dynamique : diagnostic offensif et défensif ; favorable +2 points, neutre 0, défavorable −2 points par signal. Les diagnostics partagés comparent les 5 derniers matchs aux 5 précédents dans la même compétition et saison.</li><li>Signal dynamique indisponible : 0 point pour le signal concerné.</li><li>Seuil OUI : '+fmt(threshold)+' % ; OUI si la probabilité atteint ou dépasse ce seuil.</li>'+frequencyRuleHtml(record,fmt)+'<li>Modèle exploratoire non calibré.</li></ul>';
          } else {
            const wx = record.weather || {}, signals = wx.signals || {};
            const weatherStatus = wx.status === "available" ? "ÉVALUÉE" : wx.status === "partial" ? "PARTIELLE" : "NON ÉVALUÉE";
            const adverse = Array.isArray(wx.adverse_signals) ? wx.adverse_signals : [];
            const labels = [["temperature_2m","Température"," °C"],["precipitation_probability","Probabilité de pluie"," %"],["precipitation","Précipitations"," mm"],["snowfall","Neige"," cm"],["wind_speed_10m","Vent"," km/h"],["wind_gusts_10m","Rafales"," km/h"],["weather_code","Code météo WMO",""]];
            const weatherRows = labels.map(([key,label,unit]) => '<tr><td>'+label+'</td><td><b>'+fmtWeather(signals[key])+unit+'</b></td></tr>').join("");
            const adverseHtml = adverse.length ? '<ul style="margin:6px 0;padding-left:20px">'+adverse.map(item=>'<li>'+escapeHtml(item)+'</li>').join("")+'</ul>' : '<p style="margin:6px 0">Aucun signal météo sévère détecté.</p>';
            footer += ' · Météo : <b>'+weatherStatus+'</b>';
            formula = 'P(BTTS V2.3) = P(BTTS V2) + Météo';
            details += '<div class="over15-poisson-title">CRITÈRE MÉTÉO · '+weatherStatus+'</div><div style="overflow-x:auto"><table style="width:100%;font-size:11px;border-collapse:collapse"><tbody>'+weatherRows+'</tbody></table></div>'+adverseHtml;
            details += '<p style="margin:6px 0;color:#718096;font-size:10px">Prévision horaire : '+escapeHtml(wx.forecast_time_utc || "indisponible")+' · Collecte : '+escapeHtml(wx.retrieved_at_utc || "indisponible")+' · Horizon : '+escapeHtml(wx.forecast_horizon || "indisponible")+'</p>';
            details += '<div class="over15-poisson-title">CRITÈRES ET CONDITIONS</div><ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55"><li>Base : probabilité BTTS V2 inchangée.</li><li>La météo est un contrôle qualitatif ; aucun point n’est ajouté ni retiré.</li><li>Créneau météo à 90 minutes maximum du coup d’envoi ; données absentes ou partielles signalées.</li><li>Seuil OUI : '+fmt(threshold)+' % ; modèle non calibré.</li>'+frequencyRuleHtml(record,fmt)+'<li>Les seuils météo sont exploratoires et ne constituent pas une relation prédictive validée.</li></ul>';
          }
          section.innerHTML = '<header class="over15-v2-design-head"><strong>'+engineLabel+' · <span style="color:'+(decision==="OUI"?"#15803d":"#b91c1c")+'">'+decision+'</span></strong><span>'+criterionLabel+' · les deux équipes marquent</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmt(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmt(no)+' %</b></div></div>'
            + '<div class="over15-v2-design-bar"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>'+footer+'</span><span>Seuil : '+fmt(threshold)+' % · non calibré</span></footer>'
            + '<details class="engine-description"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600">Comprendre le calcul et les critères</summary><div class="over15-poisson-explanation"><div class="over15-poisson-title">FORMULE '+engineLabel.toUpperCase()+'</div><div class="over15-poisson-formula">'+formula+'</div><div class="over15-poisson-result">'+(includeDynamics?'Probabilité calculée':'Probabilité conservée')+' : <b>'+fmt(yes)+' %</b></div>'+details+'</div></details>';
          target.appendChild(section);
        };
        renderFixedHistoricalEngine(pronosticsBtts, bttsV1Index, selectedPredictionKey, "BTTS V1 · équipe marque", "Équipe marque 1+ but", 70, "team_scored_count", [
          "Équipe à domicile : marque au moins 1 but dans ses matchs à domicile.",
          "Équipe à l’extérieur : marque au moins 1 but dans ses matchs à l’extérieur.",
          "Le but de l’adversaire n’est pas nécessaire.",
          "Seuil normal de 70 % sur les deux équipes.",
          "Exception OUI stricte : une équipe dépasse 90 % et l’autre atteint au moins 60 %.",
          "NON sans exception : les deux fréquences sont au plus à 30 % ; sinon NEUTRE si le OUI n’est pas validé.",
          "Minimum : 2 matchs par équipe.",
          "Maximum : 10 matchs par équipe (les 10 plus récents).",
          "Historique de la même compétition et de la même saison, avant le coup d’envoi.",
          "Il s’agit d’une fréquence historique, pas d’une probabilité prédictive."
        ], {threshold:90,floor:60,inclusive:false});
        pronosticsBtts?.insertAdjacentHTML("beforeend", renderV1_1Panel("btts", "BTTS V1.1", "BTTS"));
        renderBttsV2Poisson(pronosticsBtts, bttsV2Index, selectedPredictionKey);
        renderBttsV21(pronosticsBtts, bttsV21Index, selectedPredictionKey);
        renderBttsVariant(pronosticsBtts,bttsV22Index,"BTTS V2.2",true);
        renderBttsVariant(pronosticsBtts,bttsV23Index,"BTTS V2.3",false);
        const renderOverUnderV2 = (panel, marketKey, label) => {
          if (!panel) return;
          const predictionKey = String(selectedDetailMatch.match_id || selectedDetailMatch.provider_match_id || selectedDetailMatch.id || "");
          const unifiedMatch = engineResultsIndex.get(predictionKey);
          const engine = unifiedMatch?.engines?.v2;
          const candidateMarket = engine?.prediction?.[marketKey];
          const market = candidateMarket
            && Number.isFinite(Number(candidateMarket.probability_yes))
            && Number.isFinite(Number(candidateMarket.probability_no))
            ? candidateMarket
            : null;
          const lambdaHome = engine?.lambda_home == null ? NaN : Number(engine.lambda_home);
          const lambdaAway = engine?.lambda_away == null ? NaN : Number(engine.lambda_away);
          const lambdaFooter = Number.isFinite(lambdaHome) && Number.isFinite(lambdaAway)
            ? "λ domicile : "+lambdaHome.toFixed(2)+" · λ extérieur : "+lambdaAway.toFixed(2)+" · Poisson indépendant · non calibré"
            : "λ domicile : indisponible · λ extérieur : indisponible · Poisson indépendant · non calibré";
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          if (!market) {
            section.innerHTML = '<header class="over15-v2-design-head"><strong style="color:#111827">Moteur V2 · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Poisson · '+label+'</span></header><p class="match-detail-empty">Pronostic V2 indisponible pour ce match.</p>';
          } else {
            const yes = Number(market.probability_yes), no = Number(market.probability_no);
            const threshold = Number(market.threshold ?? engine.thresholds?.[marketKey] ?? engine.threshold ?? 70);
            const decision = market.prediction || (yes >= threshold ? "OUI" : yes <= 100 - threshold ? "NON" : "NEUTRE");
            const isYes = decision === "OUI";
            const decisionColor = decision === "OUI" ? "#15803d" : decision === "NON" ? "#b91c1c" : "#64748b";
            const decisionBg = decision === "OUI" ? "#eaf8ef" : decision === "NON" ? "#fff0e4" : "#f1f5f9";
            const probabilityYes = yes.toFixed(2).replace(".",",");
            const probabilityNo = no.toFixed(2).replace(".",",");
            section.innerHTML = '<header class="over15-v2-design-head"><strong style="color:#111827">Moteur V2 · <span style="color:'+decisionColor+'">'+decision+'</span></strong><span>Poisson · <b>'+label+'</b></span></header>'
              +'<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+probabilityYes+' %</b></div><div class="no"><strong>NON</strong><b>'+probabilityNo+' %</b></div></div>'
              +'<div class="over15-v2-design-bar" role="img" aria-label="OUI '+probabilityYes+' %, NON '+probabilityNo+' %"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
              +'<footer class="over15-v2-design-foot"><span>Seuil de décision : <b>'+threshold+' %</b></span><span>'+lambdaFooter+'</span></footer>'
              +(marketKey === "over_1_5" ? (() => {
                const lambdaTotal = Number.isFinite(lambdaHome) && Number.isFinite(lambdaAway) ? lambdaHome + lambdaAway : null;
                const calculated = lambdaTotal === null ? null : (1 - Math.exp(-lambdaTotal) * (1 + lambdaTotal)) * 100;
                const fmtLambda = value => value.toFixed(2).replace(".",",");
                const formulaResult = calculated === null ? '<div class="over15-poisson-result is-unavailable">Recalcul numérique indisponible : paramètres λ manquants</div>' : '<div class="over15-poisson-substitution">P(T ≥ 2) = 1 − e<sup>−'+fmtLambda(lambdaTotal)+'</sup> × (1 + '+fmtLambda(lambdaTotal)+')</div><div class="over15-poisson-result">Résultat du calcul : <b>'+calculated.toFixed(2).replace(".",",")+' %</b></div>';
                return '<div class="over15-poisson-explanation"><div class="over15-poisson-title">FORMULE DE POISSON UTILISÉE</div><div class="over15-poisson-lambdas"><div><span>λ domicile</span><b>'+(Number.isFinite(lambdaHome)?fmtLambda(lambdaHome):"Indisponible")+'</b></div><div><span>λ extérieur</span><b>'+(Number.isFinite(lambdaAway)?fmtLambda(lambdaAway):"Indisponible")+'</b></div><div><span>λ total</span><b>'+(lambdaTotal===null?"Indisponible":fmtLambda(lambdaTotal))+'</b></div></div><div class="over15-poisson-formula">P(T ≥ 2) = 1 − e<sup>−λtotal</sup> × (1 + λtotal)</div><div class="over15-poisson-caption">λtotal = λ domicile + λ extérieur</div>'+formulaResult+'<div class="over15-poisson-stored">Probabilité affichée par le moteur : <b>'+probabilityYes+' %</b></div></div>';
              })() : marketKey === "over_2_5" ? '<div class="over15-poisson-explanation" style="margin:8px 12px 10px;padding:11px 12px;border:1px solid #dbe7f3;border-radius:9px;background:#f8fbff;color:#425b76;text-align:center"><div style="font-size:10px;font-weight:800;color:#315d86;margin-bottom:6px">FORMULE DE POISSON UTILISÉE</div><div style="font-size:14px;font-weight:750;color:#173f70;line-height:1.6">P(T ≥ 3) = 1 − e<sup>−λtotal</sup> × (1 + λtotal + λtotal² / 2)</div><div style="font-size:10px;color:#64748b;margin-top:5px">λtotal = λ domicile + λ extérieur</div></div>' : '');
          }
          panel.appendChild(section);
        };

        const renderOverUnderV3 = (panel, marketKey, marketLabel) => {
          if (!panel) return;
          const predictionKey = String(selectedDetailMatch.match_id || selectedDetailMatch.provider_match_id || selectedDetailMatch.id || "");
          const engine = engineResultsIndex.get(predictionKey)?.engines?.v3;
          const candidateMarket = engine?.prediction?.[marketKey];
          const market = candidateMarket
            && Number.isFinite(Number(candidateMarket.probability_yes))
            && Number.isFinite(Number(candidateMarket.probability_no))
            ? candidateMarket
            : null;
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          if (!market) {
            section.innerHTML = '<header class="over15-v2-design-head"><strong>Moteur V3 · INDISPONIBLE</strong><span>Contextuel · '+escapeHtml(marketLabel)+'</span></header><p class="match-detail-empty">Résultat V3 pré-calculé indisponible pour ce match.</p>';
            panel.appendChild(section);
            return;
          }
          const breakdown = engine.context_adjustments?.[marketKey] || {};
          const scorerAbsence = getUnavailableGoalScorers(selectedDetailMatch);
          const scorerPenalty = scorerAbsence.points;
          const yes = Math.max(1,Math.min(99,Number(market.probability_yes)+scorerPenalty));
          const no = Math.round((100-yes)*100)/100;
          const threshold = Number(market.threshold || engine.threshold || 70);
          const decision = yes >= threshold ? "OUI" : yes <= 100 - threshold ? "NON" : "NEUTRE";
          const color = decision === "OUI" ? "#15803d" : decision === "NON" ? "#b91c1c" : "#64748b";
          const dynamic = Number(breakdown.dynamic_adjustment || 0);
          const fatigue = Number(breakdown.fatigue_adjustment || 0);
          const weather = Number(breakdown.weather_adjustment || 0);
          const total = Number(breakdown.total_adjustment || 0);
          const base = Number.isFinite(Number(breakdown.base_probability_yes)) ? Number(breakdown.base_probability_yes) : null;
          const fmt = value => Number(value).toFixed(2).replace(".", ",");
          const fmtPct = value => Number(value).toFixed(2).replace(".", ",");
          const signed = value => (value > 0 ? "+" : "") + fmt(value);
          const homeName = escapeHtml(selectedDetailMatch.home_team || "Équipe domicile");
          const awayName = escapeHtml(selectedDetailMatch.away_team || "Équipe extérieur");
          const diagnostics = Array.isArray(breakdown.team_diagnostics) ? breakdown.team_diagnostics : [];
          const fatigueRows = Array.isArray(breakdown.fatigue) ? breakdown.fatigue : [];
          const diagnosticLabel = value => value === "favorable" ? "Favorable" : value === "défavorable" ? "Défavorable" : value ? String(value) : "Non disponible";
          const diagnosticRows = diagnostics.length
            ? diagnostics.map((item, index) => '<tr><td>'+ (index === 0 ? homeName : awayName) +'</td><td>'+diagnosticLabel(item.offense)+'</td><td>'+diagnosticLabel(item.defense)+'</td></tr>').join("")
            : '<tr><td colspan="3">Diagnostics des équipes non disponibles</td></tr>';
          const fatigueNames = [homeName, awayName];
          const fatigueDetails = fatigueRows.length
            ? fatigueRows.map((item, index) => '<tr><td>'+fatigueNames[index]+'</td><td>'+escapeHtml(item.category || "Non disponible")+'</td><td>'+(Number.isFinite(Number(item.rest_days)) ? escapeHtml(String(item.rest_days))+" j" : "—")+'</td><td>'+(Number.isFinite(Number(item.matches_7d)) ? escapeHtml(String(item.matches_7d)) : "—")+'</td><td>'+(Number.isFinite(Number(item.points)) ? signed(Number(item.points))+" pts" : "—")+'</td></tr>').join("")
            : '<tr><td colspan="5">Données de repos/fatigue non disponibles</td></tr>';
          const weatherData = breakdown.weather || {};
          const forecast = weatherData.forecast_hour || {};
          const weatherMetric = (label, value, suffix) => value === null || value === undefined || value === "" ? "" : '<span><b>'+label+'</b> '+escapeHtml(String(value))+suffix+'</span>';
          const weatherDetails = weatherData.valid === true
            ? '<div style="display:flex;flex-wrap:wrap;gap:8px 14px;font-size:12px;color:#334155">'
              + weatherMetric("Température", forecast.temperature_2m, " °C")
              + weatherMetric("Ressenti", forecast.apparent_temperature, " °C")
              + weatherMetric("Pluie probable", forecast.precipitation_probability, " %")
              + weatherMetric("Précipitations", forecast.precipitation, " mm")
              + weatherMetric("Vent", forecast.wind_speed_10m, " km/h")
              + weatherMetric("Rafales", forecast.wind_gusts_10m, " km/h")
              + '</div><p style="margin:7px 0 0;color:#64748b;font-size:11px">Prévision disponible. Impact appliqué par le moteur : '+signed(weather)+' point(s).</p>'
            : '<p style="margin:0;color:#64748b;font-size:12px">Prévision météo non disponible ou non validée pour ce match ; aucun ajustement météo n’est appliqué.</p>';
          const marketDefenseLabel = value => (marketKey === "over_1_5" || marketKey === "over_2_5")
            ? diagnosticLabel(value)
            : diagnosticLabel(value);
          const dynamicExplanation = diagnostics.length
            ? 'Diagnostic offensif : '+escapeHtml(diagnosticLabel(diagnostics[0]?.offense))+' pour '+homeName+' et '+escapeHtml(diagnosticLabel(diagnostics[1]?.offense))+' pour '+awayName+'.'
              + '<br>Signal défensif pour le marché : '+escapeHtml(marketDefenseLabel(diagnostics[0]?.defense))+' pour '+homeName+' et '+escapeHtml(marketDefenseLabel(diagnostics[1]?.defense))+' pour '+awayName+'.'
            : 'Les diagnostics dynamiques détaillés ne sont pas disponibles.';
          const declineExplanation = breakdown.both_offense_decline === true
            ? 'Le moteur signale également une baisse offensive simultanée des deux équipes.'
            : breakdown.both_offense_decline === false
              ? 'Le moteur ne signale pas de baisse offensive simultanée des deux équipes.'
              : '';
          const equation = base === null
            ? 'Probabilité de départ non disponible.'
            : fmt(base)+' % '+signed(total)+' points '+signed(scorerPenalty)+' points (absences de buteurs) = '+fmtPct(yes)+' % (écart éventuel lié aux arrondis).';
          const scorerExplanation = scorerAbsence.unavailable.length
            ? 'Buteurs indisponibles identifiés : '+scorerAbsence.unavailable.map(player=>escapeHtml(player.name)+' ('+escapeHtml(player.team)+')').join(', ')+'. Pénalité appliquée : '+signed(scorerPenalty)+' points sur ce marché.'
            : scorerAbsence.coverage==="unavailable"
              ? 'Croisement buteurs/absences indisponible : aucune pénalité appliquée.'
              : 'Aucun buteur connu des 10 derniers matchs n’est signalé indisponible : aucune pénalité.';
          const sourceNote = engine.calibration_status === "not_calibrated"
            ? 'Modèle exploratoire non calibré : ces probabilités ne constituent pas des fréquences garanties.'
            : 'Probabilités et ajustements pré-calculés par le moteur Python.';
          section.innerHTML = '<header class="over15-v2-design-head"><strong>Moteur V3 · <span style="color:'+color+'">'+escapeHtml(decision)+'</span></strong><span>Poisson · '+escapeHtml(marketLabel)+' · Repos · Tendance · Météo · Absences buteurs</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmtPct(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmtPct(no)+' %</b></div></div>'
            + '<div class="over15-v2-design-bar"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Ajustement total : <b>'+signed(total+scorerPenalty)+' points</b></span><span>Dynamique '+signed(dynamic)+' · Repos/fatigue '+signed(fatigue)+' · Météo '+signed(weather)+' · Absences buteurs '+signed(scorerPenalty)+' · Seuil '+fmt(threshold)+' %</span></footer>'
            + '<details class="v3-explanation" style="margin:10px 12px 12px;padding:10px 12px;border:1px solid #dce6f1;border-radius:9px;background:#f8fafc">'
            + '<summary style="cursor:pointer;font-weight:750;color:#23415f">Comprendre la décision V3</summary>'
            + '<div style="display:grid;gap:12px;margin-top:12px">'
            + '<div><strong style="font-size:12px;color:#23415f">1. Probabilité de départ et résultat</strong><p style="margin:5px 0;font-size:12px;color:#334155">'+equation+'</p><p style="margin:6px 0;font-size:12px;color:#9a3412">'+scorerExplanation+'</p><p style="margin:0;font-size:12px;color:#334155">Seuil de décision : '+fmt(threshold)+' %. Verdict : '+escapeHtml(decision)+'.</p></div>'
            + '<div><strong style="font-size:12px;color:#23415f">2. Dynamique des équipes · '+signed(dynamic)+' points</strong><p style="margin:5px 0;font-size:12px;line-height:1.6;color:#334155">'+dynamicExplanation+'</p>'+(declineExplanation?'<p style="margin:6px 0 0;font-size:12px;line-height:1.5;color:#334155">'+escapeHtml(declineExplanation)+'</p>':'')+'</div>'
            + '<div><strong style="font-size:12px;color:#23415f">3. Repos et fatigue · '+signed(fatigue)+' points</strong><div style="overflow-x:auto;margin-top:6px"><table style="width:100%;border-collapse:collapse;font-size:11px;text-align:left"><thead><tr><th>Équipe</th><th>Fatigue</th><th>Repos</th><th>Matchs / 7 j</th><th>Impact</th></tr></thead><tbody>'+fatigueDetails+'</tbody></table></div></div>'
            + '<div><strong style="font-size:12px;color:#23415f">4. Météo et température · '+signed(weather)+' points</strong><div style="margin-top:6px">'+weatherDetails+'</div></div>'
            + '<p style="margin:0;padding-top:8px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b">'+sourceNote+' Les facteurs indisponibles sont indiqués comme tels et ne sont pas interprétés comme des signaux favorables.</p>'
            + '</div></details>';
          panel.appendChild(section);
        };

        const renderBttsExperiment = () => {
          if (!experimentBtts) return;
          const sides = [
            {id:String(selectedDetailMatch.home_team_id||""),name:selectedDetailMatch.home_team},
            {id:String(selectedDetailMatch.away_team_id||""),name:selectedDetailMatch.away_team}
          ];
          const precomputedMarket = getPrecomputedV1Market("btts");
          const teamStats = sides.map((team,index) => {
            const frequency = index===0 ? precomputedMarket?.home_frequency : precomputedMarket?.away_frequency;
            const count = Number(frequency?.matches || 0);
            const hits = Number(frequency?.count || 0);
            const pct = Number.isFinite(Number(frequency?.percentage)) ? Number(frequency.percentage) : null;
            return {name:team.name,over:hits,scoredAtLeastOne:hits,validCount:count,requestedCount:count,pct};
          });
          const cards = teamStats.map(team =>
            '<section class="over15-team-card">'
              +'<div class="over15-team-heading"><strong>'+escapeHtml(team.name)+'</strong><span>'+(team.pct===null?'—':team.pct+' %')+'</span></div>'
              +'<div class="over15-progress" role="img" aria-label="'+escapeHtml(team.name)+': '+(team.pct===null?'données insuffisantes':team.pct+' %')+'"><span style="width:'+(team.pct===null?0:team.pct)+'%"></span></div>'
              +'<p>'+(team.validCount?team.scoredAtLeastOne+' / '+team.validCount+' matchs où l’équipe a marqué au moins 1 but':'Aucun score exploitable')
              +'</p></section>'
          );
          const sufficient = teamStats.every(team=>team.validCount>=2 && team.pct!==null);
          const v1Html = (() => {
            const v1Teams = teamStats.map((team,index) => ({
              ...team,
              sideLabel: index===0 ? "Équipe domicile" : "Équipe extérieure",
              accepted: team.status==="yes"
            }));
            const teamCards = v1Teams.map(team =>
              '<section class="over15-v1-team '+(team.accepted?'is-yes':'is-no')+'">'
                +'<div class="over15-v1-team-label">'+team.sideLabel+'</div>'
                +'<div class="over15-v1-team-result"><span class="over15-v1-chip">'+(team.pct===null?'INDISPONIBLE':team.accepted?'OUI':'NON')+'</span></div>'
                +'<small>'+(team.pct===null?'Critère indisponible':team.accepted?'Seuil atteint':'Seuil non atteint')+'</small>'
              +'</section>'
            ).join("");
            const labelV1 = precomputedMarket?.status==="yes" ? "OUI" : precomputedMarket?.status==="no" ? "NON" : "INDISPONIBLE";
            return '<section class="over15-v1-panel"><header><strong style="color:#111827">Moteur V1 · <span style="color:'+(labelV1==='OUI'?'#15803d':labelV1==='NON'?'#b91c1c':'#64748b')+'">'+labelV1+'</span></strong><span>Équipe marque ≥ 70 %</span></header></section>';
          })();
          
          const sampleCounts = [...new Set(teamStats.map(team=>team.validCount))];
          const sampleDescription = sampleCounts.length===1
            ? (sampleCounts[0]
              ? "Part des matchs où l’équipe a marqué au moins 1 but parmi les "+sampleCounts[0]+" derniers matchs disponibles, dans la même compétition et la même saison."
              : "Aucun match terminé avec un score exploitable n’est disponible dans la même compétition et la même saison.")
            : "Part des matchs où chaque équipe a marqué au moins 1 but parmi les derniers matchs disponibles, dans la même compétition et la même saison ("+teamStats.map(team=>team.validCount+" pour "+team.name).join(", ")+").";
          const poissonV2Html = (() => {
            const matchId = String(selectedDetailMatch.match_id || selectedDetailMatch.id || "");
            const engine = engineResultsIndex.get(matchId)?.engines?.v2;
            const market = engine?.calculation_status === "available" ? engine.prediction?.btts : null;
            if (!market || !Number.isFinite(Number(market.probability_yes)) || !Number.isFinite(Number(market.probability_no))) {
              return '<section class="over15-v2-design over15-v2-btts"><header class="over15-v2-design-head"><strong style="color:#111827">Moteur V2 BTTS · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Poisson · BTTS</span></header><p class="match-detail-empty">Résultat V2 pré-calculé indisponible.</p></section>';
            }
            const yes = Number(market.probability_yes), no = Number(market.probability_no);
            const verdict = String(market.prediction || "INDISPONIBLE");
            const color = verdict === "OUI" ? "#15803d" : "#b91c1c";
            const fmt = value => value.toFixed(2).replace(".",",");
            const fmtPct = value => value.toFixed(2).replace(".",",");
            const lh = Number(engine.lambda_home), la = Number(engine.lambda_away);
            const lambdaText = Number.isFinite(lh) && Number.isFinite(la) ? "λ domicile : "+lh.toFixed(2)+" · λ extérieur : "+la.toFixed(2) : "Paramètres λ indisponibles";
            return '<section class="over15-v2-design over15-v2-btts">'
              + '<header class="over15-v2-design-head"><strong style="color:#111827">Moteur V2 BTTS · <span style="color:'+color+'">'+verdict+'</span></strong><span>Poisson · BTTS</span></header>'
              + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmtPct(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmtPct(no)+' %</b></div></div>'
              + '<div class="over15-v2-design-bar"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
              + '<footer class="over15-v2-design-foot"><span>Seuil : <b>'+(market.threshold || engine.threshold || 70)+' %</b></span><span>'+lambdaText+' · non calibré</span></footer></section>';
          })();
          experimentBtts.innerHTML = '<section class="over15-experiment"><div class="over15-experiment-intro"><div><h4>Fréquence historique de buts marqués</h4><p class="over15-experiment-note">'+escapeHtml(sampleDescription)+'</p></div><span class="over15-sample-tag">10 matchs max.</span></div><div class="over15-team-grid">'+cards.join("")+'</div><div class="over15-engine-container">'+v1Html+renderV1_1Panel("btts","BTTS")+poissonV2Html+'</div><div class="over15-v3-btts-container"></div></section>';
        };
        renderBttsExperiment();
        const renderRecentTeamStats = () => {
          if (!analytics) {
            if (teamStats) teamStats.innerHTML = '<p class="match-detail-empty">Aucune collecte de statistiques détaillées disponible pour cette compétition.</p>';
            return "";
          }
          const sides = [
            { id: String(selectedDetailMatch.home_team_id || ""), name: selectedDetailMatch.home_team, side: "home" },
            { id: String(selectedDetailMatch.away_team_id || ""), name: selectedDetailMatch.away_team, side: "away" }
          ];
          const chartPayloads = [];
          const quickSummaries = [];
          const comparisonPeriods = [];
          const centralTeamDiagnostics = teamDiagnosticsIndex.get(String(selectedDetailMatch.match_id || ""))?.teams || null;
          const cards = sides.map((team, teamIndex) => {
            const entry = analytics.teams.get(team.id);
            const recent = (entry?.recent_match_ids || []).map((id) => analytics.matchesById.get(String(id))).filter(Boolean)
              .filter(item => String(item.season || "") === String(selectedDetailMatch.season || ""))
              .filter(item => Date.parse(item.kickoff_utc || "") < Date.parse(selectedDetailMatch.kickoff_utc || ""))
              .sort((a,b) => String(a.kickoff_utc || "").localeCompare(String(b.kickoff_utc || ""))).slice(-10);
            if (!recent.length) return '<section class="match-analytics-team"><h4>'+escapeHtml(team.name)+'</h4><p>Aucun match récent exploitable dans cette compétition et cette saison.</p></section>';
            const rows = [];
            const labels = [], xgValues = [], xgaValues = [];
            const metricByMatch = [];
            const goalForByMatch = [], goalAgainstByMatch = [];
            recent.forEach((item, index) => {
              const side = String(item.home_team_id) === team.id ? "home" : "away";
              const opponentSide = side === "home" ? "away" : "home";
              const all = (item.team_stats?.periods || []).find((period) => period.period === "All") || item.team_stats?.periods?.[0];
              const metrics = (all?.groups || []).flatMap((group) => (group.items || []).map((stat) => ({
                label: stat.title || stat.key || group.group_name, key: stat.key || "", value: stat[side]
              }))).filter((stat) => stat.value !== undefined && stat.value !== null && stat.value !== "");
              const currentMetrics = new Map();
              metrics.forEach((stat) => {
                const key = String(stat.key+" "+stat.label).toLowerCase();
                if (/expected goals|\bxg\b/.test(key)) {
                  const value = Number(stat.value);
                  if (Number.isFinite(value)) xgValues[index] = value;
                }
                const normalized = key.replace(/[^a-z]/g,"");
                const aliases = [
                  ["shotsontarget", "Tirs cadrés"], ["totalshots", "Tirs"],
                  ["shots", "Tirs"], ["corners", "Corners"], ["possession", "Possession (%)"]
                ];
                const match = aliases.find(([needle]) => normalized.includes(needle));
                if (match && Number.isFinite(Number(stat.value))) currentMetrics.set(match[1], Number(stat.value));
              });
              metricByMatch.push(currentMetrics);
              const shots = (item.shots?.periods || []).flatMap((period) => period.shots || []);
              const ownShots = shots.filter((shot) => String(shot.team_id || "") === team.id);
              const opponentShots = shots.filter((shot) => String(shot.team_id || "") !== team.id);
              const opponentKnown = opponentShots.filter((shot) => shot.expected_goals != null && Number.isFinite(Number(shot.expected_goals)));
              if (opponentShots.length && opponentKnown.length) {
                xgaValues[index] = opponentKnown.reduce((sum, shot) => sum + Number(shot.expected_goals), 0);
              }
              const gf = item[side+"_score"], ga = item[opponentSide+"_score"];
              goalForByMatch.push(gf != null && Number.isFinite(Number(gf)) ? Number(gf) : null);
              goalAgainstByMatch.push(ga != null && Number.isFinite(Number(ga)) ? Number(ga) : null);
              const score = gf == null || ga == null ? "—" : gf+" – "+ga;
              const selected = metrics.filter((stat) => /expected goals|\bxg\b/i.test(stat.label)).slice(0,1).map((stat) => ({...stat,label:"xG"}));
              if (opponentShots.length && opponentKnown.length) selected.push({label: opponentKnown.length < opponentShots.length ? "xG Adverse (partiel)" : "xG Adverse", value: opponentKnown.reduce((sum,shot)=>sum+Number(shot.expected_goals),0).toFixed(2)});
              const result = gf == null || ga == null ? "" : Number(gf)>Number(ga) ? "V" : Number(gf)===Number(ga) ? "N" : "D";
              const homePosition = Number.isInteger(Number(item.home_position_before)) && Number(item.home_position_before)>0 ? Number(item.home_position_before) : null;
              const awayPosition = Number.isInteger(Number(item.away_position_before)) && Number(item.away_position_before)>0 ? Number(item.away_position_before) : null;
              const teamPosition = side === "home" ? homePosition : awayPosition;
              const opponentPosition = side === "home" ? awayPosition : homePosition;
              const positionLabel = 'Classement avant match : <b>'+escapeHtml(team.name)+' #'+(teamPosition || "—")+'</b> · <b>'+escapeHtml(item.home_team_id === team.id ? item.away_team : item.home_team)+' #'+(opponentPosition || "—")+'</b>';
              const matchDate = item.kickoff_utc ? new Date(item.kickoff_utc).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"Europe/Paris"}) : "Date indisponible";
              labels.push("M"+(index+1));
              rows.unshift('<article class="match-analytics-recent"><div class="match-analytics-recent-topline"><small>'+escapeHtml(matchDate)+'</small><strong>'+escapeHtml(item.home_team)+' '+escapeHtml(score)+' '+escapeHtml(item.away_team)+(result ? '<span class="match-analytics-result '+(result==="V"?"is-win":result==="N"?"is-draw":"is-loss")+'">'+result+'</span>' : '')+'</strong></div><div class="match-analytics-position">'+positionLabel+'</div><div class="match-analytics-metrics">'+(selected.length ? selected.map((stat) => '<span><small>'+escapeHtml(stat.label)+'</small><b>'+escapeHtml(stat.value)+'</b></span>').join("") : '<small>Indicateurs xG indisponibles.</small>')+'</div></article>');
            });
            const average = (values, limit) => {
              const selected = values.slice(-limit).filter(value => value !== null && value !== undefined && Number.isFinite(Number(value)));
              return { value: selected.length ? selected.reduce((sum,value)=>sum+Number(value),0)/selected.length : null, count:selected.length };
            };
            const formatAverage = (result, digits=2, suffix="") => result.value === null ? "—" : result.value.toLocaleString("fr-FR",{minimumFractionDigits:digits,maximumFractionDigits:digits})+suffix;
            const metricDefinitions = [
              ["Tirs / match", metricByMatch.map(item=>item.get("Tirs") ?? null), "stats"],
              ["Tirs cadrés / match", metricByMatch.map(item=>item.get("Tirs cadrés") ?? null), "stats"],
              ["Possession (%)", metricByMatch.map(item=>item.get("Possession (%)") ?? null), "possession"],
              ["Corners / match", metricByMatch.map(item=>item.get("Corners") ?? null), "stats"]
            ];
            const periodCell = (values, limit, kind) => {
              const result = average(values,limit);
              const actualMatches = Math.min(limit,recent.length);
              const suffix = kind === "possession" ? " %" : "";
              return '<td><strong>'+formatAverage(result,kind==="possession"?1:2,suffix)+'</strong><small>'+result.count+'/'+actualMatches+' dispo.</small></td>';
            };
            const firstPeriodCount = Math.min(10,recent.length);
            const secondPeriodCount = Math.min(5,recent.length);
            const periodRows = metricDefinitions.map(([label,values,kind]) =>
              '<tr><th scope="row">'+label+'</th>'+periodCell(values,10,kind)+periodCell(values,5,kind)+'</tr>'
            ).join("");
            const periodTable = '<section class="match-analytics-extra"><h5>Statistiques complémentaires · '+firstPeriodCount+' derniers matchs</h5><div class="match-analytics-period-wrap"><table class="match-analytics-period-table"><thead><tr><th>Indicateur</th><th>'+firstPeriodCount+' matchs</th><th>'+secondPeriodCount+' matchs</th></tr></thead><tbody>'+periodRows+'</tbody></table></div></section>';
            // Diagnostic comparatif : 5 derniers matchs contre les 5 précédents.
            // Le JSON ne contient que les 10 derniers matchs détaillés, pas toute la saison.
            const previousFive = recent.slice(0, Math.max(0, recent.length - 5));
            const latestFive = recent.slice(-5);
            comparisonPeriods.push({name:team.name,previous:previousFive.length,latest:latestFive.length});
            const meanOf = (values) => {
              const valid = values.filter(value => value !== null && value !== undefined && Number.isFinite(Number(value))).map(Number);
              return valid.length ? {value:valid.reduce((sum,value)=>sum+value,0)/valid.length,count:valid.length} : {value:null,count:0};
            };
            const pointsFor = (match) => {
              const side = String(match.home_team_id) === team.id ? "home" : "away";
              const gf = match[side+"_score"], ga = match[(side==="home"?"away":"home")+"_score"];
              if (gf == null || ga == null || !Number.isFinite(Number(gf)) || !Number.isFinite(Number(ga))) return null;
              return Number(gf)>Number(ga) ? 3 : Number(gf)===Number(ga) ? 1 : 0;
            };
            const periodMetrics = (period) => {
              const indexes = period.map(match => recent.indexOf(match));
              const take = (values) => meanOf(indexes.map(index => values[index] ?? null));
              return {
                goals:take(goalForByMatch), conceded:take(goalAgainstByMatch),
                points:meanOf(period.map(pointsFor)),
                xg:take(xgValues), xga:take(xgaValues),
                shots:take(metricByMatch.map(item=>item.get("Tirs") ?? null))
              };
            };
            const before = periodMetrics(previousFive);
            const latest = periodMetrics(latestFive);
            const fmt = (value,digits=2) => value == null ? "—" : value.toLocaleString("fr-FR",{minimumFractionDigits:digits,maximumFractionDigits:digits});
            const delta = (current,reference) => current.value == null || reference.value == null ? null : current.value-reference.value;
            const resultDelta = delta(latest.points,before.points);
            const goalDelta = delta(latest.goals,before.goals);
            const concededDelta = delta(latest.conceded,before.conceded);
            const xgDelta = delta(latest.xg,before.xg);
            const xgaDelta = delta(latest.xga,before.xga);
            const centralDiagnostic = Array.isArray(centralTeamDiagnostics) ? centralTeamDiagnostics[teamIndex] : null;
            const diagnosticsAvailable = centralDiagnostic?.status === "ok";
            const offenseDiagnostic = diagnosticsAvailable ? centralDiagnostic.offense : "données indisponibles";
            const defenseDiagnostic = diagnosticsAvailable ? centralDiagnostic.defense : "données indisponibles";
            const enoughMatches = previousFive.length >= 3 && latestFive.length >= 3 && latest.points.count >= 3 && before.points.count >= 3;
            const resultsBetter = resultDelta !== null && resultDelta >= 0.45 && (goalDelta === null || goalDelta >= 0.25) && (concededDelta === null || concededDelta <= 0.15);
            const resultsWorse = resultDelta !== null && resultDelta <= -0.45 && (goalDelta === null || goalDelta <= -0.25 || concededDelta >= 0.25);
            const underlyingAvailable = latest.xg.count >= 3 && before.xg.count >= 3;
            const underlyingBetter = underlyingAvailable && xgDelta !== null && xgDelta >= 0.2 && (xgaDelta === null || xgaDelta <= 0.15);
            const underlyingWorse = underlyingAvailable && xgDelta !== null && xgDelta <= -0.2;
            let formLabel = "Performance proche de la référence";
            let formTone = "neutral";
            let formExplanation = "Les écarts entre les deux périodes ne sont pas assez nets pour signaler une anomalie.";
            if (!enoughMatches) {
              formLabel = "Données insuffisantes";
              formTone = "neutral";
              formExplanation = "Il faut au moins 3 matchs exploitables dans chacune des deux périodes pour établir une comparaison.";
            } else if (resultsBetter && underlyingAvailable && !underlyingBetter) {
              formLabel = "Surperformance possiblement fragile";
              formTone = "warning";
              formExplanation = "Les résultats progressent davantage que les xG disponibles. Une efficacité exceptionnelle peut contribuer à la série.";
            } else if (resultsBetter && (!underlyingAvailable || underlyingBetter)) {
              formLabel = "Surperformance";
              formTone = "positive";
              formExplanation = underlyingBetter ? "Les résultats progressent et les occasions (xG) vont dans le même sens." : "Les résultats progressent. Les xG sont trop incomplets pour confirmer la qualité de cette hausse.";
            } else if (resultsWorse && underlyingBetter) {
              formLabel = "Sous-performance potentiellement passagère";
              formTone = "info";
              formExplanation = "Les résultats reculent alors que les xG restent mieux orientés. Un retour vers le niveau antérieur est possible, sans être garanti.";
            } else if (resultsWorse && underlyingWorse) {
              formLabel = "Sous-performance confirmée";
              formTone = "negative";
              formExplanation = "Les résultats et les indicateurs xG disponibles se dégradent ensemble.";
            } else if (resultsWorse) {
              formLabel = "Sous-performance";
              formTone = "negative";
              formExplanation = "Les résultats sont en retrait. Les données sous-jacentes ne permettent pas encore d'en identifier clairement la cause.";
            } else if (underlyingWorse && goalDelta !== null && goalDelta <= -0.25) {
              formLabel = "Baisse des performances";
              formTone = "negative";
              formExplanation = "Les buts marqués et les xG reculent nettement, même si les points par match restent stables. La baisse offensive est à surveiller.";
            }

            const comparisonRows = [
              ["🏆","Points / match",before.points,latest.points,false],
              ["⚽","Buts marqués / match",before.goals,latest.goals,false],
              ["🛡","Buts encaissés / match",before.conceded,latest.conceded,true],
              ["◎","xG / match",before.xg,latest.xg,false]
            ];
            const compareTone = (oldMetric,newMetric,inverse=false) => {
              if(oldMetric.value==null || newMetric.value==null) return "neutral";
              const diff=(newMetric.value-oldMetric.value)*(inverse?-1:1);
              return Math.abs(diff)<0.001?"neutral":diff>0?"good":"bad";
            };
            const comparePct = (oldMetric,newMetric,inverse=false) => {
              if(oldMetric.value==null || newMetric.value==null || Math.abs(oldMetric.value)<0.001) return "—";
              const pct=(newMetric.value-oldMetric.value)/Math.abs(oldMetric.value)*100*(inverse?-1:1);
              return (pct>0?"+":"")+Math.round(pct)+" %";
            };
            const hasPreviousPeriod = previousFive.length > 0 && latestFive.length > 0;
            const tableRows = comparisonRows.map(([icon,label,oldMetric,newMetric,inverse]) => {
              if (!hasPreviousPeriod) {
                return '<tr><th><span class="match-form-row-icon">'+icon+'</span>'+label+'</th><td>'+fmt(newMetric.value)+'</td></tr>';
              }
              const tone=compareTone(oldMetric,newMetric,inverse);
              return '<tr><th><span class="match-form-row-icon">'+icon+'</span>'+label+'</th><td>'+fmt(oldMetric.value)+'</td><td>'+fmt(newMetric.value)+'</td><td><span class="match-form-change is-'+tone+'">'+comparePct(oldMetric,newMetric,inverse)+'</span></td></tr>';
            }).join("");
            const sparkline = (values,inverse=false) => {
              const nums=values.map(v=>v==null?null:Number(v));
              const valid=nums.filter(v=>v!==null&&Number.isFinite(v));
              if(valid.length<2) return '<span class="match-form-spark-empty">Données limitées</span>';
              const min=Math.min(...valid), max=Math.max(...valid), range=max-min||1;
              const pts=nums.map((v,i)=>v===null?null:(i/(Math.max(1,nums.length-1))*120).toFixed(1)+','+(27-(v-min)/range*22).toFixed(1)).filter(Boolean).join(' ');
              const oldAvg=meanOf(nums.slice(0,Math.max(0,nums.length-5)));
              const newAvg=meanOf(nums.slice(-5));
              const tone=compareTone(oldAvg,newAvg,inverse);
              return '<svg viewBox="0 0 120 32" aria-hidden="true"><polyline class="is-'+tone+'" points="'+pts+'" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
            };
            const miniCards = [
              ["xG",xgValues,false],["Buts encaissés",goalAgainstByMatch,false],
              ["Tirs",metricByMatch.map(m=>m.get("Tirs") ?? null),false],
              ["Buts marqués",goalForByMatch,false]
            ].map(([label,values,inverse]) => {
              const oldAvg=meanOf(values.slice(0,Math.max(0,values.length-5)));
              const newAvg=meanOf(values.slice(-5));
              return '<div class="match-form-mini-card"><small>'+label+'</small><b>'+fmt(oldAvg.value)+' <i>→</i> '+fmt(newAvg.value)+'</b>'+sparkline(values,inverse)+'</div>';
            }).join("");
            const mainTone = formTone==="positive"?"positive":formTone==="negative"?"negative":(formTone==="warning"||formTone==="info")?"warning":"neutral";
            const mainDelta = before.points.value==null||latest.points.value==null||Math.abs(before.points.value)<0.001 ? "—" : ((latest.points.value-before.points.value)/Math.abs(before.points.value)*100);
            const mainDeltaText = mainDelta==="—"?"—":(mainDelta>0?"+":"")+Math.round(mainDelta)+" %";
            const quickStatus = diagnosticsAvailable ? "Attaque "+escapeHtml(offenseDiagnostic)+"<br>Défense "+escapeHtml(defenseDiagnostic) : "Diagnostics V3 indisponibles";
            const quickMetrics = [
              ["Points",before.points,latest.points,false],
              ["xG",before.xg,latest.xg,false],
              ["Buts marqués",before.goals,latest.goals,false],
              ["Buts encaissés",before.conceded,latest.conceded,false]
            ];
            const quickMetricHtml = quickMetrics.map(([label,oldMetric,newMetric,inverse]) => {
              const tone=compareTone(oldMetric,newMetric,inverse);
              const pct=comparePct(oldMetric,newMetric,inverse);
              const arrow=pct==="—"?"→":pct.startsWith("-")?"↘":pct.startsWith("+")?"↗":"→";
              return '<span class="match-form-quick-metric is-'+tone+'"><b>'+arrow+' '+pct+'</b><small>'+label+'</small></span>';
            }).join("");
            if (hasPreviousPeriod) quickSummaries.push('<article class="match-form-quick-team"><div class="match-form-quick-team-identity"><strong>'+escapeHtml(team.name)+'</strong><span class="match-form-quick-status is-'+mainTone+'">'+quickStatus+'</span></div><div class="match-form-quick-metrics">'+quickMetricHtml+'</div></article>');
            const trendHeader = hasPreviousPeriod
              ? '<div class="match-form-hero"><div><h5>Attaque '+escapeHtml(offenseDiagnostic)+' · Défense (potentiel buts) '+escapeHtml(defenseDiagnostic)+'</h5><p>'+escapeHtml(diagnosticsAvailable ? formExplanation : "Les diagnostics centralisés du moteur V3 ne sont pas disponibles pour ce match.")+'</p></div><div class="match-form-main-delta"><strong>'+(mainDeltaText==="—"?"→":mainDeltaText.startsWith("-")?"↘":"↗")+' '+mainDeltaText+'</strong><small>(pts/match)</small></div></div>'
              : '';
            const trendTableHead = hasPreviousPeriod
              ? '<tr><th>Indicateur</th><th>Période précédente<br>('+previousFive.length+' matchs)</th><th>'+latestFive.length+' derniers matchs</th><th>Écart</th></tr>'
              : '<tr><th>Indicateur</th><th>'+latestFive.length+' derniers matchs</th></tr>';
            const trendMiniCards = hasPreviousPeriod ? '<div class="match-form-mini-grid">'+miniCards+'</div>' : '';
            const trendNote = hasPreviousPeriod
              ? 'Comparaison calculée sur '+previousFive.length+' match(s) précédents et '+latestFive.length+' match(s) récents réellement disponibles. Chaque moyenne utilise uniquement les matchs de sa période ; les indicateurs manquants restent exclus.'
              : 'Aucune période précédente disponible. Les valeurs affichées portent sur '+latestFive.length+' match(s) récent(s) réellement disponibles.';
            const trendCard = '<section class="match-form-diagnostic is-'+mainTone+'"><div class="match-form-table-wrap"><table class="match-form-table"><thead>'+trendTableHead+'</thead><tbody>'+tableRows+'</tbody></table></div>'+trendMiniCards+'<p class="match-form-caveat">'+trendNote+'</p></section>';
            const chartId = "match-team-chart-"+teamIndex;
            chartPayloads.push({id:chartId,labels,xg:xgValues,xga:xgaValues});
            const statsAvailable = recent.filter(item=>item.stats_status==="available").length;
            const shotsAvailable = recent.filter(item=>item.shots_status==="available").length;
            const coverageDenominator = Math.min(10, Math.max(recent.length, Number(entry?.season_matches_count) || 0));
            return '<section class="match-analytics-team"><header class="match-analytics-team-heading"><div class="match-analytics-team-header-main"><h4>'+escapeHtml(team.name)+'</h4><span>'+recent.length+(recent.length===10?' / 10':'')+' matchs</span></div>'+trendHeader+'</header>'+trendCard+'<div class="match-analytics-chart-title">Évolution xG / xG Adverse · 10 derniers matchs</div><div class="match-analytics-chart"><canvas id="'+chartId+'" aria-label="Évolution xG et xG Adverse de '+escapeHtml(team.name)+' sur les '+recent.length+' matchs disponibles (maximum 10)"></canvas></div><details class="match-analytics-recent-accordion"><summary class="match-analytics-recent-list-title">10 derniers matchs ('+recent.length+' disponibles)</summary><div class="match-analytics-recent-list">'+rows.join("")+'</div></details><p class="match-analytics-team-coverage">Stats disponibles : '+statsAvailable+'/'+coverageDenominator+' · tirs/xG adverse disponibles : '+shotsAvailable+'/'+coverageDenominator+'</p></section>';
          });
          const periodDescription = comparisonPeriods.map(period=>escapeHtml(period.name)+' : '+period.previous+' précédent(s) / '+period.latest+' récent(s)').join(' ; ');
          const html = '<aside class="match-form-quick-read"><div>'+quickSummaries.join("")+'</div></aside><div class="match-analytics-grid">'+cards.join("")+'</div><p class="match-analytics-note">Matchs terminés de la saison en cours et de la même compétition, antérieurs au coup d’envoi. Périodes comparées — '+periodDescription+'. Chaque moyenne utilise uniquement les matchs disponibles. xG adverse peut être partiel.</p>';
          if (teamStats) {
            teamStats.innerHTML = html;
            const drawCharts = (ChartConstructor) => {
              if (!ChartConstructor || !teamStats.isConnected) return;
              chartPayloads.forEach(payload => {
                const canvas = teamStats.querySelector("#"+payload.id);
                if (!canvas) return;
                const existing = ChartConstructor.getChart?.(canvas);
                if (existing) existing.destroy();
                new ChartConstructor(canvas,{
                  type:"line",
                  data:{labels:payload.labels,datasets:[
                    {label:"xG",data:payload.xg,borderColor:"#F97316",backgroundColor:"#F97316",borderWidth:2.4,tension:.3,spanGaps:false,pointRadius:3},
                    {label:"xG Adverse",data:payload.xga,borderColor:"#7C3AED",backgroundColor:"#7C3AED",borderWidth:2.4,tension:.3,spanGaps:false,pointRadius:3}
                  ]},
                  options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
                    plugins:{legend:{position:"bottom",labels:{usePointStyle:true,boxWidth:7,font:{size:9}}}},
                    scales:{y:{beginAtZero:true,ticks:{font:{size:8}},grid:{color:"#edf2f7"}},x:{ticks:{font:{size:8}},grid:{display:false}}}}
                });
              });
            };
            if (window.chartJsReady && typeof window.chartJsReady.then==="function") window.chartJsReady.then(drawCharts);
            else drawCharts(window.Chart);
          }
          return html;
        };
        const renderRecentShots = () => {
          if (!analytics) return '<p class="match-detail-empty">Aucune collecte de tirs détaillés disponible pour cette compétition.</p>';
          const sides = [
            { id: String(selectedDetailMatch.home_team_id || ""), name: selectedDetailMatch.home_team },
            { id: String(selectedDetailMatch.away_team_id || ""), name: selectedDetailMatch.away_team }
          ];
          const teamSections = sides.map((team) => {
            const entry = analytics.teams.get(team.id);
            const recent = (entry?.recent_match_ids || []).map((id) => analytics.matchesById.get(String(id))).filter(Boolean)
              .sort((a,b) => String(b.kickoff_utc || "").localeCompare(String(a.kickoff_utc || "")));
            if (!recent.length) return '<section class="match-analytics-team"><h4>'+escapeHtml(team.name)+'</h4><p>Aucun ancien match exploitable dans cette compétition et cette saison.</p></section>';
            const recentFive = recent.slice(0, 5);
            const goalTimeLabels = ["0–15", "16–30", "31–45", "45+ arrêts", "46–60", "61–75", "76–90", "90+ arrêts"];
            const goalTimeCounts = Array(goalTimeLabels.length).fill(0);
            let matchesWithGoalEvents = 0;
            const matchesHtml = recentFive.map((match) => {
              const allShots = (match.shots?.periods || []).flatMap((period) => period.shots || []);
              if (match.shots_status === "available") matchesWithGoalEvents++;
              const goals = allShots
                .filter((shot) => String(shot.team_id || "") === team.id && shot.event_type === "Goal")
                .sort((a,b) => Number(a.minute || 0)-Number(b.minute || 0) || Number(a.minute_added || 0)-Number(b.minute_added || 0));
              goals.forEach((shot) => {
                const minute = Number(shot.minute || 0);
                const added = Number(shot.minute_added || 0);
                const bucket = minute <= 15 ? 0 : minute <= 30 ? 1 : minute <= 45 ? (added > 0 ? 3 : 2) : minute <= 60 ? 4 : minute <= 75 ? 5 : minute < 90 ? 6 : (added > 0 ? 7 : 6);
                if (Number.isFinite(minute) && minute > 0) goalTimeCounts[bucket]++;
              });
              const score = match.home_score == null || match.away_score == null ? "—" : match.home_score+" – "+match.away_score;
              const summary = '<strong>'+escapeHtml(match.home_team)+' '+escapeHtml(score)+' '+escapeHtml(match.away_team)+'</strong>';
              if (match.shots_status !== "available") {
                return '<div class="match-analytics-recent">'+summary+'<p>Données de buts détaillés indisponibles pour cette rencontre.</p></div>';
              }
              const allStats = (match.team_stats?.periods || []).find((period) => period.period === "All") || match.team_stats?.periods?.[0];
              const side = String(match.home_team_id) === team.id ? "home" : "away";
              const shotMetrics = (allStats?.groups || []).flatMap((group) => (group.items || []).map((stat) => ({
                label: stat.title || stat.key || group.group_name, value: stat[side]
              }))).filter((stat) => stat.value !== undefined && stat.value !== null && stat.value !== "");
              const wantedShots = shotMetrics.filter((stat) => /total shots|shots on target|shots inside box|shots outside box/i.test(stat.label));
              const metricLabels = {
                "total shots":"Tirs totaux", "shots on target":"Tirs cadrés*",
                "shots inside box":"Tirs dans la surface", "shots outside box":"Tirs hors surface"
              };
              const summaryMetrics = wantedShots.map((stat) => {
                const key = stat.label.toLowerCase().replace(/[^a-z ]/g, "").trim();
                return '<span><small>'+escapeHtml(metricLabels[key] || stat.label)+'</small><b>'+escapeHtml(stat.value)+'</b></span>';
              }).join("");
              const goalsHtml = goals.length
                ? '<ul class="match-goals-list">'+goals.map((shot) => {
                    const minute = shot.minute_added ? shot.minute+'+'+shot.minute_added : (shot.minute ?? "—");
                    return '<li><span class="match-goal-minute">'+escapeHtml(minute)+'\'</span><strong>'+escapeHtml(shot.player?.name || "Buteur non identifié")+'</strong></li>';
                  }).join("")+'</ul>'
                : '<p>Aucun but enregistré pour cette équipe dans cette rencontre.</p>';
              return '<article class="match-analytics-recent match-shots-match">'+summary+
                '<div class="match-analytics-metrics">'+(summaryMetrics || '<small>Statistiques de tirs indisponibles.</small>')+'</div>'+
                '<div class="match-goals"><h5>Buteurs</h5>'+goalsHtml+'</div></article>';
            }).join("");
            const chartId = "match-shots-goal-time-"+(team.id || "team");
            const chartHtml = '<div class="match-shots-goal-time"><h5>Buts marqués selon le temps de jeu</h5><div class="match-shots-goal-time-chart"><canvas id="'+chartId+'" aria-label="Répartition des buts de '+escapeHtml(team.name)+' selon la minute"></canvas></div><small>'+matchesWithGoalEvents+' matchs avec événements de buts disponibles · maximum 5 derniers matchs</small></div>';
            const drawGoalTimeChart = (ChartConstructor) => {
              const canvas = shots?.querySelector("#"+chartId);
              if (!ChartConstructor || !canvas || !canvas.isConnected) return;
              const existing = ChartConstructor.getChart?.(canvas);
              if (existing) existing.destroy();
              new ChartConstructor(canvas, {
                type:"bar",
                data:{labels:goalTimeLabels,datasets:[{label:"Buts marqués",data:goalTimeCounts,backgroundColor:"#2585ed",borderRadius:5,maxBarThickness:34}]},
                options:{responsive:true,maintainAspectRatio:false,animation:false,
                  plugins:{legend:{display:false},tooltip:{callbacks:{label:(context)=>" "+context.raw+" but(s)"}}},
                  scales:{y:{beginAtZero:true,ticks:{precision:0,stepSize:1},grid:{color:"#edf2f7"}},x:{grid:{display:false},ticks:{font:{size:10}}}}},
                plugins:[{id:"match-time-markers",
                  beforeDatasetsDraw(chart){
                    const x=chart.scales.x, area=chart.chartArea, ctx=chart.ctx;
                    if(!x || !area) return;
                    const step=Math.abs(x.getPixelForValue(1)-x.getPixelForValue(0));
                    if(!step) return;
                    const bands=[3,7];
                    ctx.save();
                    bands.forEach((index)=>{
                      const center=x.getPixelForValue(index);
                      const left=center-step/2;
                      ctx.fillStyle="rgba(217,119,6,.13)";
                      ctx.fillRect(left,area.top,step,area.bottom-area.top);
                      ctx.strokeStyle="rgba(180,83,9,.55)";
                      ctx.lineWidth=1;
                      ctx.setLineDash([3,3]);
                      ctx.strokeRect(left,area.top,step,area.bottom-area.top);
                    });
                    ctx.restore();
                  },
                  afterDraw(chart){
                    const x=chart.scales.x, area=chart.chartArea, ctx=chart.ctx;
                    if(!x || !area) return;
                    const marker=(x.getPixelForValue(3)+x.getPixelForValue(4))/2;
                    ctx.save();ctx.strokeStyle="#d97706";ctx.lineWidth=1.5;ctx.setLineDash([4,4]);
                    ctx.beginPath();ctx.moveTo(marker,area.top);ctx.lineTo(marker,area.bottom);ctx.stroke();
                    ctx.setLineDash([]);ctx.fillStyle="#b45309";ctx.font="bold 9px sans-serif";
                    ctx.textAlign="center";ctx.fillText("MI-TEMPS",marker,area.top+10);ctx.restore();
                  }
                }]
              });
            };
            if (window.chartJsReady && typeof window.chartJsReady.then==="function") window.chartJsReady.then(drawGoalTimeChart);
            else Promise.resolve().then(() => drawGoalTimeChart(window.Chart));
            return '<section class="match-analytics-team match-shots-team"><header class="match-analytics-team-heading match-analytics-team-heading-clean"><h4>'+escapeHtml(team.name)+'</h4><span>'+recentFive.length+' matchs analysés</span></header>'+chartHtml+matchesHtml+'</section>';
          }).join("");
          return '<div class="match-analytics-grid">'+teamSections+'</div><p class="match-analytics-note">Buteurs et minutes issus des événements de buts disponibles. Les tentatives de tirs individuelles ne sont plus affichées. *PitchAPI peut classer comme cadré un tir finalement bloqué ; ce compteur suit sa définition.</p>';
        };
                if (teamStats) {
          renderRecentTeamStats();
        }



        if (shots) shots.innerHTML = renderRecentShots();
      };
      const selectMatch = (card, match) => {
        selectedMatchKey = card.dataset.matchKey || "";
        selectedDetailMatch = match;
        list.querySelectorAll(".upcoming-match-card").forEach((item) => {
          const active = item === card;
          item.classList.toggle("is-selected", active);
          item.setAttribute("aria-pressed", String(active));
        });
        if (!detailPanel) return;
        const mobileLayout = window.matchMedia("(max-width: 760px)").matches;
        if (mobileLayout) {
          // La fiche est un élément frère immédiat de la carte sélectionnée,
          // dans la liste : elle ne peut donc pas se retrouver après tous les matchs.
          list.insertBefore(detailPanel, card.nextSibling);
          detailPanel.classList.add("match-detail-inline-mobile");
        } else {
          detailPanel.classList.remove("match-detail-inline-mobile");
          const workspace = detailPanel.closest(".workspace");
          const matchesSection = document.querySelector(".matches-list-section");
          if (workspace && matchesSection) workspace.insertBefore(detailPanel, matchesSection.nextSibling);
        }
        const kickoff = new Date(match.kickoff_utc);
        const dateLabel = Number.isFinite(kickoff.getTime())
          ? new Intl.DateTimeFormat("fr-FR",{weekday:"short",day:"2-digit",month:"short",year:"numeric",timeZone:"Europe/Paris"}).format(kickoff)
            + " · " + new Intl.DateTimeFormat("fr-FR",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Paris"}).format(kickoff)
          : "Date indisponible";
        const phase = getEstimatedPhase(match, standingsIndex) || match.round || "";
        const competition = match.competition || "Compétition inconnue";
        const competitionDisplayName = ({
          "uefa-champions-league":"Ligue des champions",
          "uefa-europa-league":"Ligue Europa"
        })[String(match.competition_slug || "").trim().toLowerCase()] || competition;
        const competitionCode = getCompetitionDisplayCode(match.competition_slug, competition) || competition;
        const countryFlag = getCompetitionCountryFlag(match);
        const standings = standingsIndex.get(String(match.competition_slug || ""));
        const seasonMatches = !standings?.season || !match.season || standings.season === match.season;
        const homePosition = seasonMatches ? standings?.teams.get(String(match.home_team_id || ""))?.position : null;
        const awayPosition = seasonMatches ? standings?.teams.get(String(match.away_team_id || ""))?.position : null;
        const homeLogo = safeLogoUrl(match.provider_record?.home_team?.image_url);
        const awayLogo = safeLogoUrl(match.provider_record?.away_team?.image_url);
        const escape = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
        const predictionKey = String(match.match_id || match.provider_match_id || match.id || "");
        const o15V2Record = o15V2Index.get(predictionKey);
        const expectedGoals = o15V2Record?.expected_goals;
        const hasExpectedGoals = expectedGoals?.status === "estimated"
          && Number.isFinite(Number(expectedGoals.lambda_home))
          && Number.isFinite(Number(expectedGoals.lambda_away));
        const formatLambda = (value) => Number(value).toFixed(2);
        const xgHome = hasExpectedGoals ? formatLambda(expectedGoals.lambda_home) : "Indisponible";
        const xgAway = hasExpectedGoals ? formatLambda(expectedGoals.lambda_away) : "Indisponible";
        const xgTotal = hasExpectedGoals ? formatLambda(expectedGoals.lambda_total) : "Indisponible";
        const xgSamples = expectedGoals?.samples || {};
        const xgHomeAttackRate = "taux offensif lissé";
        const xgAwayDefenceRate = "taux défensif lissé";
        const xgAwayAttackRate = "taux offensif lissé";
        const xgHomeDefenceRate = "taux défensif lissé";
        const xgSourceHome = "O15 V2 — 10 derniers matchs à domicile";
        const xgSourceAway = "O15 V2 — 10 derniers matchs à l’extérieur";
        detailPanel.innerHTML = `
          <div class="match-detail-content">
            <div class="match-detail-top">
              <div class="match-detail-competition">${countryFlagHtml(countryFlag, "competition-country-flag")}<span title="${escape(competition)}">${escape(competitionDisplayName)}</span>${phase ? '<span class="match-detail-phase">'+escape(phase)+'</span>':""}</div>
              <div class="match-detail-date"><span>${escape(dateLabel)}</span><span class="match-detail-clock" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><circle cx="12" cy="12" r="8.5"></circle><path d="M12 7v5l3.5 2"></path></svg></span></div>
            </div>
            <div class="match-detail-teams">
              <div class="match-detail-team">${homeLogo ? '<img src="'+escape(homeLogo)+'" alt="Logo '+escape(match.home_team)+'">':""}<strong>${escape(match.home_team)}</strong><small class="match-team-position">${homePosition ? "# "+homePosition:"Classement indisponible"}</small></div>
              <div class="match-detail-vs">VS</div>
              <div class="match-detail-team">${awayLogo ? '<img src="'+escape(awayLogo)+'" alt="Logo '+escape(match.away_team)+'">':""}<strong>${escape(match.away_team)}</strong><small class="match-team-position">${awayPosition ? "# "+awayPosition:"Classement indisponible"}</small></div>
            </div>
            <div class="match-detail-xg" style="display:block;width:100%;clear:both;margin-top:14px;padding:12px 0">
              <div style="display:block;text-align:center;margin-bottom:12px;font-size:.9rem;font-weight:700;letter-spacing:.02em;color:var(--text-primary,#172b4d)">Buts attendus</div>
              ${hasExpectedGoals ? `
                <div style="display:grid;width:100%;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;text-align:center">
                  <div style="min-width:0"><div style="font-size:.75rem;color:var(--text-secondary,#64748b);margin-bottom:3px">Domicile</div><div style="font-size:1.35rem;font-weight:700;line-height:1.2;white-space:nowrap">λ ${xgHome}</div></div>
                  <div style="min-width:0"><div style="font-size:.75rem;color:var(--text-secondary,#64748b);margin-bottom:3px">Extérieur</div><div style="font-size:1.35rem;font-weight:700;line-height:1.2;white-space:nowrap">λ ${xgAway}</div></div>
                  <div style="min-width:0"><div style="font-size:.75rem;color:var(--text-secondary,#64748b);margin-bottom:3px">Total</div><div style="font-size:1.35rem;font-weight:700;line-height:1.2;color:var(--accent-color,#2563eb);white-space:nowrap">λ ${xgTotal}</div></div>
                </div>
                <div style="display:block;width:100%;margin-top:9px;text-align:center;font-size:.72rem;line-height:1.4;color:var(--text-secondary,#64748b)">Échantillon : ${Number(xgSamples.home_venue || 0)} matchs domicile · ${Number(xgSamples.away_venue || 0)} matchs extérieur</div>
                <details style="margin:12px 10px 0;padding:10px 12px;border:1px solid #dbe7f3;border-radius:9px;background:#f8fbff;color:#425b76">
                  <summary style="cursor:pointer;font-size:.78rem;font-weight:700;color:#315d86">Détail des calculs des λ équipes</summary>
                  <div style="font-size:.76rem;line-height:1.65;margin-top:8px">
                    <div><b>λ domicile</b> = moyenne de buts domicile compétition × force offensive lissée du recevant × faiblesse défensive lissée du visiteur = <b>${xgHome}</b></div>
                    <div><b>λ extérieur</b> = moyenne de buts extérieur compétition × force offensive lissée du visiteur × faiblesse défensive lissée du recevant = <b>${xgAway}</b></div>
                    <div><b>λ total</b> = λ domicile + λ extérieur = <b>${xgTotal}</b></div>
                    <div style="margin-top:5px;color:#64748b">Sources des taux : ${escape(xgSourceHome)} · ${escape(xgSourceAway)}. Statistiques pré-match de la même compétition et saison, matchs antérieurs uniquement. Modèle expérimental, non calibré.</div>
                  </div>
                </details>
              ` : `
                <div style="font-size:.9rem;color:var(--text-secondary,#64748b)">Estimation indisponible — historique pré-match insuffisant.</div>
              `}
            </div>            <div class="match-detail-accordions" aria-label="Données détaillées du match">
              <details class="match-detail-accordion" name="match-detail">
                <summary><span class="match-detail-accordion-icon">${detailTabs[0].icon}</span><span>Vue d'ensemble</span><span class="match-detail-accordion-chevron" aria-hidden="true">⌄</span></summary>
                <div class="match-detail-accordion-body" data-detail-panel="overview">Chargement des données…</div>
              </details>
              <details class="match-detail-accordion" name="match-detail">
                <summary><span class="match-detail-accordion-icon">🎯</span><span>Pronostics +1.5 Buts</span><span class="match-detail-accordion-chevron" aria-hidden="true">⌄</span></summary>
                <div class="match-detail-accordion-body" data-detail-panel="pronostics"></div>
              </details>
              <details class="match-detail-accordion" name="match-detail">
                <summary><span class="match-detail-accordion-icon">🎯</span><span>Pronostics +2.5 Buts</span><span class="match-detail-accordion-chevron" aria-hidden="true">⌄</span></summary>
                <div class="match-detail-accordion-body" data-detail-panel="pronostics-over25"></div>
              </details>
              <details class="match-detail-accordion" name="match-detail">
                <summary><span class="match-detail-accordion-icon">🎯</span><span>Pronostics BTTS</span><span class="match-detail-accordion-chevron" aria-hidden="true">⌄</span></summary>
                <div class="match-detail-accordion-body" data-detail-panel="pronostics-btts"></div>
              </details>
              
              
              
              <details class="match-detail-accordion" name="match-detail">
                <summary><span class="match-detail-accordion-icon">📊</span><span>Statistiques équipes</span><span class="match-detail-accordion-chevron" aria-hidden="true">⌄</span></summary>
                <div class="match-detail-accordion-body" data-detail-panel="team-stats">Chargement des statistiques…</div>
              </details>
              <details class="match-detail-accordion" name="match-detail">
                <summary class="match-detail-accordion-summary-shots"><span class="match-detail-accordion-icon">🎯</span><span>Tirs</span><span class="match-detail-accordion-chevron" aria-hidden="true">⌄</span></summary>
                <div class="match-detail-accordion-body" data-detail-panel="shots">Chargement des tirs…</div>
              </details>
              <details class="match-detail-accordion" name="match-detail">
                <summary><span class="match-detail-accordion-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><circle cx="8" cy="8" r="3"/><path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M13.5 17.5h6a3 3 0 0 0 .2-6 4.5 4.5 0 0 0-8.6-1.1"/></svg></span><span>Météo</span><span class="match-detail-accordion-chevron" aria-hidden="true">⌄</span></summary>
                <div class="match-detail-accordion-body" data-detail-panel="weather">Chargement de la météo…</div>
              </details>
              <details class="match-detail-accordion" name="match-detail">
                <summary><span class="match-detail-accordion-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M12 3v18M3 12h18M12 9a3 3 0 0 0 0 6 3 3 0 0 0 0-6Z"/><circle cx="6.5" cy="7" r=".8"/><circle cx="17.5" cy="17" r=".8"/></svg></span><span>Composition d'équipe</span><span class="match-detail-accordion-chevron" aria-hidden="true">⌄</span></summary>
                <div class="match-detail-accordion-body" data-detail-panel="compositions">Chargement des données de composition…</div>
              </details>
              <details class="match-detail-accordion" name="match-detail">
                <summary><span class="match-detail-accordion-icon">${detailTabs[1].icon}</span><span>Cotes</span><span class="match-detail-accordion-chevron" aria-hidden="true">⌄</span></summary>
                <div class="match-detail-accordion-body" data-detail-panel="odds">Chargement des données…</div>
              </details>
            </div>
          </div>`;
        const detailAccordions = detailPanel.querySelectorAll(".match-detail-accordion");
        detailAccordions.forEach((accordion) => {
          accordion.addEventListener("toggle", () => {
            if (!accordion.open) return;
            detailAccordions.forEach((otherAccordion) => {
              if (otherAccordion !== accordion) otherAccordion.open = false;
            });
          });
        });
        renderDetailAccordions();
      };
      const renderFilteredMatches = () => {
        const today = parisDateKey(NOW);
        const [startOffset, endOffset] = dateFilterRanges[activeDateFilter] || [0, 1];
        const firstDate = shiftDateKey(today, startOffset);
        const lastDate = shiftDateKey(today, endOffset);
        const query = (teamSearch?.value || "").trim().toLocaleLowerCase("fr");
        const filtered = upcoming.filter(({ match, kickoff }) => {
          const matchDate = parisDateKey(kickoff);
          const dateMatches = activeDateFilter === "all-upcoming" || (matchDate >= firstDate && matchDate <= lastDate);
          const teamMatches = !query || [match.home_team, match.away_team]
            .some((team) => String(team).toLocaleLowerCase("fr").includes(query));
          const competitionMatches = !activeCompetition || String(match.competition_slug || "") === activeCompetition;
          return dateMatches && teamMatches && competitionMatches;
        });

        if (detailPanel && detailPanel.parentElement === list) {
          detailPanel.classList.remove("match-detail-inline-mobile");
          const workspace = detailPanel.closest(".workspace");
          const matchesSection = document.querySelector(".matches-list-section");
          if (workspace && matchesSection) workspace.insertBefore(detailPanel, matchesSection.nextSibling);
        }
        list.replaceChildren();
        if (countNode) countNode.textContent = filtered.length + (filtered.length === 1 ? " match" : " matchs");
        filtered.forEach(({ match }) => {
          const card = renderMatch(match, standingsIndex);
          if (card) {
            const article = card.querySelector(".upcoming-match-card");
            article.addEventListener("click", () => selectMatch(article, match));
            article.addEventListener("keydown", (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                selectMatch(article, match);
              }
            });
            list.appendChild(card);
            if (article.dataset.matchKey === selectedMatchKey) selectMatch(article, match);
          }
        });
        const dayHeading = document.getElementById("matchDayHeading");
        if (dayHeading) dayHeading.querySelector(".match-day-count span").textContent = list.childElementCount + " matchs";
        if (!list.children.length) {
          const empty = document.createElement("p");
          empty.className = "match-filter-count";
          empty.textContent = upcoming.length
            ? "Aucun match ne correspond à ces filtres."
            : "Aucun match futur disponible dans les données publiées.";
          list.appendChild(empty);
        }
      };

      dateButtons.forEach((button) => {
        button.addEventListener("click", () => {
          activeDateFilter = button.dataset.dateFilter;
          dateButtons.forEach((item) => {
            const active = item === button;
            item.classList.toggle("is-active", active);
            item.setAttribute("aria-pressed", String(active));
          });
          renderFilteredMatches();
        });
      });
      teamSearch?.addEventListener("input", renderFilteredMatches);
      competitionFilter?.addEventListener("change", () => {
        activeCompetition = competitionFilter.value;
        renderFilteredMatches();
      });
      renderFilteredMatches();
    })
    .catch((error) => {
      console.error("Chargement des matchs futurs impossible :", error);
      list.textContent = "Les matchs futurs sont temporairement indisponibles.";
    });
})();
