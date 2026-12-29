/**
 * Affiche tous les matchs futurs depuis le fichier public agrégé par le moteur V2.
 * Les dates sources sont UTC ; l'affichage est converti en heure de Paris.
 */
(() => {
  const DATA_URL = "./data/matches_future.json";
  const NOW = Date.now();
  const STANDINGS_URL = "./data/standings.json";
  const OPPONENT_STRENGTH_URL = "./data/opponent-strength-predictions.json";
  const V1_URL = "./data/v1-predictions.json";
  const O15_V2_URL = "./data/o15-v2-predictions.json";
  const O25_V2_URL = "./data/o25-v2-predictions.json";
  const BTTS_V2_URL = "./data/btts-v2-predictions.json";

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
      const loadChunkWithRetry = async (file) => {
        let lastError;
        for (let attempt = 1; attempt <= 4; attempt += 1) {
          try {
            const response = await fetch("./data/match-analytics/" + file.path + cacheBust, { cache: "no-store" });
            if (!response.ok) throw new Error("Chunk HTTP " + response.status + " : " + file.path);
            return await response.json();
          } catch (error) {
            lastError = error;
            if (attempt < 4) {
              const retryable = !error.message || /HTTP (429|500|502|503|504)/.test(error.message)
                || /Failed to fetch|NetworkError|Load failed/i.test(error.message);
              if (!retryable) throw error;
              await new Promise(resolve => setTimeout(resolve, 400 * (2 ** (attempt - 1))));
            }
          }
        }
        throw lastError || new Error("Échec du chargement du chunk : " + file.path);
      };
      const chunks = [];
      const chunkBatchSize = 6;
      for (let offset = 0; offset < chunkRefs.length; offset += chunkBatchSize) {
        const batch = chunkRefs.slice(offset, offset + chunkBatchSize);
        const loadedBatch = await Promise.all(batch.map(loadChunkWithRetry));
        chunks.push(...loadedBatch);
      }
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
    fetch(OPPONENT_STRENGTH_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Force des adversaires indépendante indisponible.", error); return null; }),
    fetch(O15_V2_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données O15 V2 Poisson indisponibles.", error); return null; }),
    fetch(O25_V2_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données O25 V2 Poisson indisponibles.", error); return null; }),
    fetch(V1_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Source unifiée V1 indisponible.", error); return null; }),
    fetch(BTTS_V2_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Données BTTS V2 indisponibles.", error); return null; }),
    fetch("./data/prediction-engine-results.json?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Résultats pré-calculés V1/V2 indisponibles.", error); return null; }),
    fetch("./data/team-diagnostics.json?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Diagnostics équipes indépendants indisponibles.", error); return null; }),
    loadMatchAnalytics(),
    fetch("./data/prediction-history.json?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Archive des pronostics expérimentaux indisponible.", error); return null; }),
    fetch("./data/historical-v2-predictions.json?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Historique V2 λ base indisponible.", error); return null; }),
    fetch("./data/historical-v3-predictions.json?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Historique V3 λ corrigés indisponible.", error); return null; }),
    fetch("./data/v3-predictions.json?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("V3 ajusté indisponible.", error); return null; }),
    fetch("./data/historical-v3-joueur-predictions.json?v=" + Date.now(), { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
      .catch((error) => { console.warn("Archive V3 Joueur indisponible.", error); return null; }),
  ])
     .then(([matches, standings, opponentStrengthData, o15V2Data, o25V2Data, v1Data, bttsV2Data, unifiedResults, teamDiagnosticsPayload, matchAnalytics, predictionHistory, historicalV2Data, historicalV3Data, v3AdjustedData, v3PlayerData]) => {
      const matchRecords = matches;
      if (!Array.isArray(matchRecords)) throw new Error("Format de données inattendu");

      const standingsIndex = buildStandingsIndex(standings);
      const opponentStrengthIndex = new Map(Object.entries(opponentStrengthData?.matches && typeof opponentStrengthData.matches === "object" ? opponentStrengthData.matches : {}));
      const o15V2Index = new Map(Object.entries(o15V2Data?.matches && typeof o15V2Data.matches === "object" ? o15V2Data.matches : {}));
      const o25V2Index = new Map(Object.entries(o25V2Data?.matches && typeof o25V2Data.matches === "object" ? o25V2Data.matches : {}));
      const o15V1Index = new Map(Object.entries(v1Data?.markets?.over_1_5?.matches && typeof v1Data.markets.over_1_5.matches === "object" ? v1Data.markets.over_1_5.matches : {}));
      const o25V1Index = new Map(Object.entries(v1Data?.markets?.over_2_5?.matches && typeof v1Data.markets.over_2_5.matches === "object" ? v1Data.markets.over_2_5.matches : {}));
      const bttsV1Index = new Map(Object.entries(v1Data?.markets?.btts?.matches && typeof v1Data.markets.btts.matches === "object" ? v1Data.markets.btts.matches : {}));
      const bttsV2Index = new Map(Object.entries(bttsV2Data?.matches && typeof bttsV2Data.matches === "object" ? bttsV2Data.matches : {}));
      const historicalV2Index = new Map(Object.entries(historicalV2Data?.matches && typeof historicalV2Data.matches === "object" ? historicalV2Data.matches : {}));
      const historicalV3Index = new Map(Object.entries(historicalV3Data?.matches && typeof historicalV3Data.matches === "object" ? historicalV3Data.matches : {}));
      const v3AdjustedIndex = new Map();
      const v3AdjustedRecords = v3AdjustedData?.matches && typeof v3AdjustedData.matches === "object" ? Object.values(v3AdjustedData.matches) : [];
      v3AdjustedRecords.forEach(record => {
        const id = String(record?.match_id || record?.id || "");
        if (id) v3AdjustedIndex.set(id, record);
        const providerId = String(record?.provider_match_id || "");
        if (providerId) v3AdjustedIndex.set(providerId, record);
      });
      const engineResultsIndex = new Map((Array.isArray(unifiedResults?.matches) ? unifiedResults.matches : [])
        .map(record => [String(record.match_id || ""), record]));
      const v1EngineResultsIndex = new Map((Array.isArray(v1Data?.matches) ? v1Data.matches : [])
        .map(record => [String(record.match_id || ""), record]));
      const teamDiagnosticsIndex = new Map(Object.entries(
        teamDiagnosticsPayload?.matches && typeof teamDiagnosticsPayload.matches === "object"
          ? teamDiagnosticsPayload.matches : {}
      ));
      const predictionHistoryIndex = new Map((Array.isArray(predictionHistory?.records) ? predictionHistory.records : [])
        .map(record => [String(record.match_id || ""), record]));
      const getPrecomputedV1Market = (marketKey) => {
        const matchId = String(selectedDetailMatch?.match_id || selectedDetailMatch?.provider_match_id || selectedDetailMatch?.id || "");
        return v1EngineResultsIndex.get(matchId)?.engines?.v1?.prediction?.[marketKey] || null;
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
              .then(response => { if (!response.ok) throw new Error("head-to-head HTTP " + response.status); return response.json(); }),
            fetch("./data/1x2-v1-predictions.json?v=" + Date.now(), { cache:"no-store" })
               .then(response => { if (!response.ok) throw new Error("1X2 V1 HTTP " + response.status); return response.json(); }).catch(error => { console.warn("Pronostics 1X2 V1 indisponibles :", error); return { matches:{} }; })
          ]).then(([recentForm, headToHead, oneXTwo]) => ({ recentForm, headToHead, oneXTwo }))
            .catch(error => {
              console.warn("Historique des équipes indisponible :", error);
              return { recentForm:{ teams:{} }, headToHead:{ pairs:{} }, oneXTwo:{ matches:{} } };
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
      const renderOneXTwoAccordion = (payload, match) => {
        const matchId = String(match.match_id || match.provider_match_id || match.id || "");
        const item = payload?.matches?.[matchId];
        const unavailable = !item || item.status !== "available";
        const count = Number(item?.sample_count || 0);
        const stabilityLabels = {stable:"Stable",unstable:"Instable",not_evaluable:"Non évaluable"};
        const stabilityLabel = stabilityLabels[item?.stability] || "Non renseignée";
        const stabilityReasons = {
          tie_in_full_sample:"Plusieurs résultats à égalité dans l'échantillon complet",
          tie_after_removing_oldest:"Plusieurs résultats à égalité après retrait du plus ancien match",
          dominant_outcome_changed:"Le résultat dominant change après retrait du plus ancien match",
          same_unique_dominant_outcome:"Même résultat dominant unique dans les deux calculs",
          fewer_than_three_matches:"Moins de trois matchs : contrôle impossible"
        };
        if (unavailable) {
          return '<section class="over15-v2-design fixed-historical-engine-panel history-1x2-reference">'+
            '<header class="over15-v2-design-head"><strong>1X2 V1 · <b style="color:#64748b">INDISPONIBLE</b></strong><span>1X2 · fréquence historique</span></header>'+
            '<p class="match-detail-empty">'+(count ? 'Historique insuffisant : '+count+' confrontation(s) valide(s), 2 minimum.' : 'Pronostic 1X2 indisponible pour cette rencontre.')+'</p>'+
          '</section>';
        }
        const probabilities = item.probabilities || {};
        const labels = {"1":match.home_team || "Équipe domicile","N":"Nul","2":match.away_team || "Équipe extérieure"};
        const cardClasses = {"1":"team-home","N":"team-draw","2":"team-away"};
        const values = ["1","N","2"].map(key => {
          const raw = Number(probabilities[key]);
          const value = Number.isFinite(raw) ? Math.max(0,Math.min(100,raw)) : null;
          const active = item.prediction === key;
          const pct = value === null ? "—" : value.toFixed(2).replace(".",",")+" %";
          return '<div class="'+cardClasses[key]+'">'+
            '<strong>'+escapeHtml(labels[key])+'</strong>'+
            '<b>'+pct+'</b>'+
            '<span class="fixed-team-progress" role="img" aria-label="Progression '+pct+'"><i style="width:'+(value===null?0:value)+'%"></i></span>'+
            (active?'<small class="history-1x2-selected">TENDANCE</small>':'<small class="history-1x2-selected-placeholder">&nbsp;</small>')+
          '</div>';
        }).join("");
        const selected = Array.isArray(item.selected_matches) ? item.selected_matches : [];
        const detailRows = selected.map(row => '<tr><td>'+escapeHtml(String(row.date || "").slice(0,10) || "—")+'</td><td>'+escapeHtml(row.home)+' – '+escapeHtml(row.away)+'</td><td>'+row.score_home+'–'+row.score_away+'</td><td>×'+row.weight+'</td></tr>').join("");
        const warning = item.warning ? '<p class="history-1x2-warning">'+escapeHtml(item.warning)+'</p>' : "";
        const stabilityDetail = stabilityReasons[item.stability_reason] || "";
        const headerStatus = item.prediction ? 'TENDANCE '+escapeHtml(item.prediction) : 'AUCUNE TENDANCE';
        const stabilityClass = item.stability === "stable" ? "is-stable" : item.stability === "unstable" ? "is-unstable" : "is-unknown";
        return '<section class="over15-v2-design fixed-historical-engine-panel history-1x2-reference">'+
          '<header class="over15-v2-design-head"><strong>1X2 V1 · <b>'+headerStatus+'</b></strong><span>1X2 · fréquence historique</span></header>'+
          '<div class="over15-v2-design-probs fixed-team-columns history-1x2-columns">'+values+'</div>'+
          '<div class="over15-v1-mean history-1x2-mean"><span>Échantillon · concentration · stabilité</span>'+
            '<strong>'+item.sample_count+'/5 matchs · '+Number(item.concentration_pct||0).toFixed(2).replace(".",",")+' %</strong>'+
            '<small class="'+stabilityClass+'">Stabilité : '+escapeHtml(stabilityLabel)+'</small>'+
            (stabilityDetail?'<small class="history-1x2-stability-detail">'+escapeHtml(stabilityDetail)+'</small>':'')+
          '</div>'+
          (warning?'<div class="history-1x2-warning-wrap">'+warning+'</div>':'')+
          '<details class="engine-description history-1x2-engine-details"><summary>Comprendre le moteur</summary>'+
            '<div class="o15-v1-rules-title">HISTORIQUE ET PONDÉRATION</div>'+
            '<table><thead><tr><th>Date</th><th>Rencontre</th><th>Score</th><th>Poids</th></tr></thead><tbody>'+detailRows+'</tbody></table>'+
            '<p class="history-1x2-method-note">Les cinq confrontations directes les plus récentes sont pondérées de 5 à 1 selon leur ancienneté. Les pourcentages expriment une tendance historique pondérée et ne sont pas des probabilités de match calibrées.</p>'+
          '</details></section>';
      };
      const renderHistoryOverview = (body, match) => {
        body.innerHTML = '<p class="history-loading">Chargement de la forme récente et des confrontations…</p>';
        loadHistoryData().then(({ recentForm, headToHead, oneXTwo }) => {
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
          const oneXTwoPanel = detailPanel.querySelector('[data-detail-panel="one-x-two"]');
          if (oneXTwoPanel) oneXTwoPanel.innerHTML = renderOneXTwoAccordion(oneXTwo, match);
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
        const oneXTwoPanel = detailPanel.querySelector('[data-detail-panel="one-x-two"]');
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
        if (oneXTwoPanel) oneXTwoPanel.innerHTML = '<p class="history-loading">Chargement du pronostic 1X2…</p>';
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
            const mean = enough ? (homePct + awayPct) / 2 : null;
            const verdict = !enough ? "unavailable" : mean >= 70 ? "yes" : mean < 50 ? "no" : "neutral";
            const selected = verdict === "yes";
            const v1Teams = teamStats.map((team,index) => ({
              ...team,
              sideLabel: index===0 ? "Équipe domicile" : "Équipe extérieure",
              accepted: selected,
              verdict
            }));
            const teamCards = v1Teams.map(team =>
              '<section class="over15-v1-team '+(team.verdict==='yes'?'is-yes':team.verdict==='no'?'is-no':'is-neutral')+'">'
                +'<div class="over15-v1-team-label">'+team.sideLabel+'</div>'
                +'<div class="over15-v1-team-result"><span class="over15-v1-chip">'+(team.pct===null?'INDISPONIBLE':team.verdict.toUpperCase())+'</span></div>'
                +'<small>'+(team.pct===null?'Critère indisponible':team.verdict==='yes'?'Moyenne ≥ 70 %':team.verdict==='no'?'Moyenne < 50 %':'Moyenne entre 50 % et moins de 70 % : NEUTRE')+'</small>'
              +'</section>'
            ).join("");
            const v1Label = verdict === "unavailable" ? "INDISPONIBLE" : verdict.toUpperCase();
            return '<section class="over15-v1-panel"><header><strong style="color:#111827">Moteur V1 · <span style="color:'+(v1Label==='OUI'?'#15803d':v1Label==='NON'?'#b91c1c':'#64748b')+'">'+v1Label+'</span></strong><span>Moyenne ≥ 70 % : OUI · moyenne < 50 % : NON · sinon NEUTRE</span></header><div class="over15-v1-team-grid">'+teamCards+'</div></section>';
          })();
          
          const sampleCounts = [...new Set(teamStats.map(team=>team.validCount))];
          const sampleDescription = sampleCounts.length===1
            ? (sampleCounts[0]
              ? "Part des matchs terminés avec au moins 2 buts parmi les "+sampleCounts[0]+" derniers matchs disponibles, dans la même compétition et la même saison."
              : "Aucun match terminé avec un score exploitable n’est disponible dans la même compétition et la même saison.")
            : "Part des matchs terminés avec au moins 2 buts parmi les derniers matchs disponibles, dans la même compétition et la même saison ("+teamStats.map(team=>team.validCount+" pour "+team.name).join(", ")+").";
          experiment.innerHTML = '<section class="over15-experiment"><div class="over15-experiment-intro"><div><h4>Fréquence historique du +1,5 buts</h4><p class="over15-experiment-note">'+escapeHtml(sampleDescription)+'</p></div><span class="over15-sample-tag">10 matchs max.</span></div><div class="over15-team-grid">'+cards.join("")+'</div><div class="over15-engine-container">'+v1Html+'</div></section>';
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
            const mean = sufficient ? (homePct + awayPct) / 2 : null;
            const verdict = !sufficient ? "unavailable" : mean >= 70 ? "yes" : mean < 50 ? "no" : "neutral";
            const selected = verdict === "yes";
            const v1Teams = teamStats.map((team,index) => ({
              ...team,
              sideLabel: index===0 ? "Équipe domicile" : "Équipe extérieure",
              accepted: selected,
              verdict
            }));
            const teamCards = v1Teams.map(team =>
              '<section class="over15-v1-team '+(team.verdict==='yes'?'is-yes':team.verdict==='no'?'is-no':'is-neutral')+'">'
                +'<div class="over15-v1-team-label">'+team.sideLabel+'</div>'
                +'<div class="over15-v1-team-result"><span class="over15-v1-chip">'+(team.pct===null?'INDISPONIBLE':team.verdict.toUpperCase())+'</span></div>'
                +'<small>'+(team.pct===null?'Critère indisponible':team.verdict==='yes'?'Moyenne ≥ 70 %':team.verdict==='no'?'Moyenne < 50 %':'Moyenne entre 50 % et moins de 70 % : NEUTRE')+'</small>'
              +'</section>'
            ).join("");
            const v1Label = verdict === "unavailable" ? "INDISPONIBLE" : verdict.toUpperCase();
            return '<section class="over15-v1-panel"><header><strong style="color:#111827">Moteur V1 · <span style="color:'+(v1Label==='OUI'?'#15803d':v1Label==='NON'?'#b91c1c':'#64748b')+'">'+v1Label+'</span></strong><span>OUI : moyenne ≥ 70 % · NON : moyenne < 50 % · sinon NEUTRE</span></header></section>';
          })();
          
          const sampleCounts = [...new Set(teamStats.map(team=>team.validCount))];
          const sampleDescription = sampleCounts.length===1
            ? (sampleCounts[0]
              ? "Part des matchs terminés avec au moins 3 buts parmi les "+sampleCounts[0]+" derniers matchs disponibles, dans la même compétition et la même saison."
              : "Aucun match terminé avec un score exploitable n’est disponible dans la même compétition et la même saison.")
            : "Part des matchs terminés avec au moins 3 buts parmi les derniers matchs disponibles, dans la même compétition et la même saison ("+teamStats.map(team=>team.validCount+" pour "+team.name).join(", ")+").";
          experimentOver25.innerHTML = '<section class="over15-experiment"><div class="over15-experiment-intro"><div><h4>Fréquence historique du +2,5 buts</h4><p class="over15-experiment-note">'+escapeHtml(sampleDescription)+'</p></div><span class="over15-sample-tag">10 matchs max.</span></div><div class="over15-team-grid">'+cards.join("")+'</div><div class="over15-engine-container">'+v1Html+'</div></section>';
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
          const minimum = Number(record?.minimum_matches_per_side || 2);
          const enough = Number(home.matches_count || 0) >= minimum && Number(away.matches_count || 0) >= minimum && homePct !== null && awayPct !== null && combined !== null;
          const isO15V1 = engineLabel === "O15 V1";
          const isO25V1 = engineLabel === "O25 V1";
          const isBttsV1 = engineLabel === "BTTS V1";
          const fixedThreshold = Number(threshold || 70);
          const noThreshold = 50;
          const normalSelected = combined !== null && combined >= fixedThreshold;
          const selected = (isO15V1 || isO25V1 || isBttsV1) ? normalSelected : record?.selection_status === "candidate";
          const selectionVerdict = (isO15V1 || isO25V1 || isBttsV1)
            ? (combined === null ? "neutral" : combined >= fixedThreshold ? "yes" : combined < noThreshold ? "no" : "neutral")
            : (record?.selection_verdict || (selected ? "yes" : "neutral"));
          const status = !record ? "INDISPONIBLE" : !enough ? "HISTORIQUE INSUFFISANT"
            : selectionVerdict === "yes" ? "OUI" : selectionVerdict === "no" ? "NON" : "NEUTRE";
          const selectionRule = (isO15V1 || isO25V1 || isBttsV1)
            ? selectionVerdict === "yes" ? "Moyenne des deux fréquences ≥ " + fixedThreshold + " %"
              : selectionVerdict === "no" ? "Moyenne des deux fréquences < 50 %"
              : "Moyenne entre 50 % et moins de " + fixedThreshold + " % : NEUTRE"
            : status === "NEUTRE" ? "OUI non validé : NEUTRE"
              : record?.selection_rule === "both_sides_at_threshold"
                ? "Règle normale : les deux côtés atteignent le seuil"
                : selected ? "Règle unique validée" : "Règle unique non satisfaite";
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
            + '<div class="over15-v1-mean" style="margin:10px 11px;padding:5px 15px;border-radius:10px;background:#f1f5f9;text-align:center"><span style="display:block;font-size:12px;color:#475569">Moyenne des deux fréquences historiques</span><strong style="display:block;font-size:22px;color:#0f172a">'+fmt(combined)+'</strong></div>'
            + (Array.isArray(infoText) && infoText.length
              ? '<details class="engine-description over15-v2-poisson-details"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style: disclosure-closed">Comprendre le moteur</summary><div class="o15-v1-rules-title">CRITÈRES ET CONDITIONS</div><ul class="o15-v1-rules-note">'+infoText.map(item => '<li>'+escapeHtml(item)+'</li>').join('')+'</ul></details>'
              : '<footer class="over15-v2-design-foot fixed-team-foot"><span>Seuil : <b>'+fixedThreshold.toFixed(2).replace(".",",")+' %</b></span><span>'+escapeHtml(selectionRule)+' · minimum '+minimum+' matchs par équipe</span></footer>');
          target.appendChild(card);
        };
        const renderRestAdjustmentDetails = (record) => {
          const rest = record?.rest_adjustment;
          if (!rest || rest.status !== "available") {
            return '<div class="rest-adjustment-unavailable">Détail repos/fatigue non disponible dans ce snapshot.</div>';
          }
          const teams = rest.teams || {};
          const fmtHours = value => Number.isFinite(Number(value)) ? Number(value).toFixed(1).replace(".", ",") : "—";
          const fmtPct = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const fmtAdjustment = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const signed = value => (Number(value) > 0 ? "+" : Number(value) < 0 ? "−" : "") + fmtAdjustment(Math.abs(Number(value) || 0));
          const teamRow = (label, data) => {
            const state = data?.status || "unavailable";
            const stateLabel = state === "available" ? "Disponible" : state === "partial" ? "Partiel" : "Indisponible";
            const hours = data?.rest_hours == null ? "—" : fmtHours(data.rest_hours) + " h";
            const adjustment = data?.adjustment_pct == null ? "—" : signed(data.adjustment_pct) + " %";
            return '<tr><th scope="row">' + escapeHtml(label) + '</th><td>' + hours + '</td><td>' + adjustment + '</td><td>' + stateLabel + '</td></tr>';
          };
          const before = Number(record.probability_yes_before_rest_adjustment);
          // Le panneau repos doit s'arrêter avant la météo : le moteur conserve cette valeur intermédiaire.
          const after = Number(record.probability_yes_before_weather_adjustment ?? record.probability_yes);
          const raw = Number(rest.raw_total_adjustment_pct);
          const applied = Number(rest.applied_adjustment_pct);
          const formula = Number.isFinite(before) && Number.isFinite(after)
            ? '<p class="rest-adjustment-formula">P ajustée = ' + fmtPct(before) + ' % × (1 + ' + signed(applied) + ' / 100) = <b>' + fmtPct(after) + ' %</b></p>' : '';
          return '<section class="rest-adjustment-detail"><div class="over15-poisson-title">REPOS ET AJUSTEMENT PAR ÉQUIPE</div>'
            + '<div class="rest-adjustment-table-wrap"><table class="rest-adjustment-table"><thead><tr><th>Équipe</th><th>Repos</th><th>Ajustement</th><th>État</th></tr></thead><tbody>'
            + teamRow(record.home_team, teams.home || {}) + teamRow(record.away_team, teams.away || {})
            + '</tbody></table></div>'
            + '<div class="rest-adjustment-totals"><span>Ajustement brut : <b>' + (Number.isFinite(raw) ? signed(raw) + ' %' : '—') + '</b></span><span>Ajustement appliqué : <b>' + (Number.isFinite(applied) ? signed(applied) + ' %' : '—') + '</b></span></div>'
            + formula
            + '<p class="rest-adjustment-result">Nouvelle probabilité calculée après ajustement : <b>' + fmtPct(after) + ' %</b></p>'
            + '<p class="rest-adjustment-method">Barème par équipe : &lt;24 h −8 % · 24 à &lt;48 h −5 % · 48 à &lt;72 h −2 % · 72 à &lt;96 h 0 % · 96 à &lt;120 h +1 % · 120 à 144 h +2 % · &gt;144 h +3 %. Cumul plafonné entre −12 % et +5 %.</p>'
            + '<p class="rest-adjustment-method">Repos mesuré entre les coups d’envoi précédents et le coup d’envoi cible (proxy, faute d’heure réelle de fin de match).</p></section>';
        };
        const renderWeatherAdjustmentDetails = (record, matchId, records) => {
          const weather = records?.[String(matchId)];
          const adjustment = record?.weather_adjustment || {};
          const hour = weather?.forecast_hour || {};
          const fmt = (value, suffix = "", decimals = 1) => value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(decimals).replace(".", ",") + suffix;
          const pct = value => fmt(value, " %", 2);
          const before = Number(record?.probability_yes_before_weather_adjustment);
          const after = Number(record?.probability_yes);
          const applied = Number(adjustment.applied_adjustment_pct || 0);
          const raw = Number(adjustment.raw_total_adjustment_pct || 0);
          const stage = weather?.collection_stage || adjustment.collection_stage || "Échéance inconnue";
          const retrievedValue = weather?.retrieved_at_utc || weather?.updated_at_utc || adjustment.retrieved_at_utc;
          const retrieved = retrievedValue ? new Date(retrievedValue).toLocaleString("fr-FR", {dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"}) : "Indisponible";
          const row = (label, value) => '<tr><th scope="row">' + label + '</th><td>' + value + '</td></tr>';
          const factors = Array.isArray(adjustment.factors) ? adjustment.factors : [];
          const factorLabels = {precipitation:"Pluie",wind:"Vent (signal le plus fort)",temperature:"Température extrême"};
          const factorRows = factors.length
            ? factors.map(item => row(factorLabels[item.criterion] || item.criterion, fmt(item.value, item.criterion === "temperature" ? " °C" : item.criterion === "precipitation" ? " mm/h" : " km/h", 1) + " · " + fmt(item.adjustment_pct, " %", 2))).join("")
            : row("Facteurs pénalisants", adjustment.status === "unevaluated" ? "Non évalués" : "Aucun seuil météo déclenché");
          const statusLabel = adjustment.status === "available" ? "Évalué" : adjustment.status === "partial" ? "Partiel" : "Non évalué";
          const beforeLabel = Number.isFinite(before) ? pct(before) : "—";
          const afterLabel = Number.isFinite(after) ? pct(after) : beforeLabel;
          const appliedLabel = Number.isFinite(applied) ? fmt(applied, " %", 2) : "0,00 %";
          const rawLabel = Number.isFinite(raw) ? fmt(raw, " %", 2) : "0,00 %";
          const unavailableNote = adjustment.status === "unevaluated"
            ? '<p class="rest-adjustment-unavailable">Aucun malus appliqué : prévision horaire ou localisation vérifiée indisponible.</p>' : "";
          return '<section class="weather-adjustment-detail"><div class="over15-poisson-title">MÉTÉO ET AJUSTEMENT EXPÉRIMENTAL</div>'
            + '<div class="weather-adjustment-meta">Prévision ' + escapeHtml(stage) + ' · relevée le ' + escapeHtml(retrieved) + ' · Open-Meteo · ' + statusLabel + '</div>'
            + '<div class="rest-adjustment-table-wrap"><table class="rest-adjustment-table"><tbody>'
            + row("Probabilité de précipitations", fmt(hour.precipitation_probability, " %", 2))
            + row("Précipitations prévues", fmt(hour.precipitation, " mm/h", 1))
            + row("Vent moyen", fmt(hour.wind_speed_10m, " km/h", 1))
            + row("Rafales", fmt(hour.wind_gusts_10m, " km/h", 1))
            + row("Température", fmt(hour.temperature_2m, " °C", 1))
            + factorRows
            + '</tbody></table></div>'
            + '<div class="weather-adjustment-totals"><span>Ajustement brut : <b>' + rawLabel + '</b></span><span>Ajustement appliqué : <b>' + appliedLabel + '</b></span></div>'
            + '<p class="rest-adjustment-result">Nouvelle probabilité calculée après repos et ajustement : <b>' + afterLabel + '</b></p>'
            + unavailableNote
            + '<p class="rest-adjustment-method">Barème expérimental : pluie ≥2 mm/h avec probabilité ≥60 % (−0,5 à −1 %) ; vent (vent moyen ou rafales, sans cumul) −0,5 à −1 % ; température &lt;0 °C ou &gt;32 °C (−0,5 %). Pénalité totale plafonnée à −2 %. Aucun bonus météo. Calibration à venir.</p></section>';
        };
        const renderHistoricalBaseV2 = (target, matchId, market) => {
          if (!target) return;
          const record = historicalV2Index.get(matchId), marketRecord = record?.markets?.[market];
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          const label = market === "o15" ? "O1.5" : market === "o25" ? "O2.5" : "BTTS";
          const fmt = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const engineLabel = market === "o15" ? "O15 V2 HIST." : market === "o25" ? "O25 V2 HIST." : "BTTS V2 HIST.";
          const threshold = market === "btts" ? 65 : 70;
          const header = decision => '<header class="over15-v2-design-head"><strong>' + engineLabel + ' · <span style="color:' + (decision === "OUI" ? "#15803d" : decision === "NON" ? "#b91c1c" : "#64748b") + '">' + decision + '</span> · <span style="color:#315f87">λ BASE</span></strong><span>Poisson pur · ' + (market === "o15" ? "+1,5 buts" : market === "o25" ? "+2,5 buts" : "BTTS") + '</span></header>';
          if (!record || record.status !== "available" || !marketRecord || !Number.isFinite(Number(marketRecord.probability_yes)) || !Number.isFinite(Number(marketRecord.probability_no))) {
            const reason = record?.reason || "historique_indisponible_pour_ce_match";
            section.innerHTML = header("INDISPONIBLE") + '<p class="match-detail-empty">Résultat historique V2 indisponible : ' + escapeHtml(String(reason).replaceAll("_", " ")) + '.</p><footer class="over15-v2-design-foot"><span>Source : historical-v2-predictions.json</span><span>Seuils : OUI ≥ ' + threshold + ' % · NON < 40 % · sinon NEUTRE · sans ajustement · non calibré</span></footer>';
            target.appendChild(section); return;
          }
          const yes = Number(marketRecord.probability_yes), no = Number(marketRecord.probability_no);
          const decision = yes >= threshold ? "OUI" : yes < 40 ? "NON" : "NEUTRE";
          const lambdaHome = Number(record.lambda_home), lambdaAway = Number(record.lambda_away);
          const lambdaTotal = Number(record.lambda_total);
          let formula = "", caption = "", substitution = "";
          if (market === "o15") {
            formula = "P(T ≥ 2) = 1 − e<sup>−λtotal</sup> × (1 + λtotal)";
            caption = "λtotal = λ domicile + λ extérieur = " + fmt(lambdaHome) + " + " + fmt(lambdaAway) + " = " + fmt(lambdaTotal);
            substitution = "P(T ≥ 2) = 1 − e<sup>−" + fmt(lambdaTotal) + "</sup> × (1 + " + fmt(lambdaTotal) + ")";
          } else if (market === "o25") {
            formula = "P(T ≥ 3) = 1 − e<sup>−λtotal</sup> × (1 + λtotal + λtotal² / 2)";
            caption = "λtotal = λ domicile + λ extérieur = " + fmt(lambdaHome) + " + " + fmt(lambdaAway) + " = " + fmt(lambdaTotal);
            substitution = "P(T ≥ 3) = 1 − e<sup>−" + fmt(lambdaTotal) + "</sup> × (1 + " + fmt(lambdaTotal) + " + (" + fmt(lambdaTotal) + "² / 2))";
          } else {
            formula = "P(BTTS) = (1 − e<sup>−λdom</sup>) × (1 − e<sup>−λext</sup>)";
            caption = "λ domicile = " + fmt(lambdaHome) + " · λ extérieur = " + fmt(lambdaAway);
            substitution = "P(BTTS) = (1 − e<sup>−" + fmt(lambdaHome) + "</sup>) × (1 − e<sup>−" + fmt(lambdaAway) + "</sup>)";
          }
          section.innerHTML = header(decision)
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>' + fmt(yes) + ' %</b></div><div class="no"><strong>NON</strong><b>' + fmt(no) + ' %</b></div></div>'
            + '<div class="over15-v2-design-bar" role="img" aria-label="OUI ' + fmt(yes) + ' %, NON ' + fmt(no) + ' %"><span class="yes" style="width:' + Math.max(0, Math.min(100, yes)) + '%"></span><span class="no" style="width:' + Math.max(0, Math.min(100, no)) + '%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Seuil : <b>' + fmt(threshold) + ' %</b> · λ dom. : ' + fmt(lambdaHome) + ' · λ ext. : ' + fmt(lambdaAway) + ' · Poisson indépendant · non calibré</span></footer>'
            + '<details class="engine-description over15-v2-poisson-details"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style:disclosure-closed">Comprendre le calcul</summary>'
            + '<div class="over15-poisson-title">FORMULE DÉTAILLÉE — ' + (market === "btts" ? "BTTS" : market.toUpperCase()) + ' V2 HISTORIQUE</div>'
            + '<div class="over15-poisson-formula">' + formula + '</div>'
            + '<div class="over15-poisson-caption">' + caption + '</div>'
            + '<div class="over15-poisson-substitution">' + substitution + '</div>'
            + '<div class="over15-poisson-result">Probabilité calculée sans ajustement : <b>' + fmt(yes) + ' %</b></div>'
            + '<div class="over15-poisson-lambda-note">Les λ domicile et extérieur proviennent du fichier indépendant historical-v2-predictions.json. Aucun ajustement repos ou météo n’est appliqué.</div>'
            + '<div class="over15-poisson-title" style="margin-top:10px">CRITÈRES ET CONDITIONS</div>'
            + '<ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
            + '<li>Modèle de Poisson indépendant ; Dixon-Coles n’est pas appliqué.</li>'
            + '<li>OUI si P(OUI) ≥ ' + threshold + ' % ; NON si P(OUI) < 40 % ; NEUTRE entre 40 % inclus et ' + threshold + ' % exclu.</li>'
            + '<li>Modèle non calibré : probabilité estimée, pas encore validée comme fréquence prédictive.</li>'
            + '</ul></details>';
          target.appendChild(section);
        };
        const renderHistoricalCorrectedV3 = (target, matchId, market) => {
          if (!target) return;
          const record = historicalV3Index.get(matchId), marketRecord = record?.markets?.[market];
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          const marketLabel = market === "o15" ? "+1,5 buts" : market === "o25" ? "+2,5 buts" : "BTTS";
          const engineLabel = market === "o15" ? "O15 V3 HIST." : market === "o25" ? "O25 V3 HIST." : "BTTS V3 HIST.";
          const threshold = market === "btts" ? 65 : 70;
          const fmt = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          if (!record || record.status !== "available" || !marketRecord || !Number.isFinite(Number(marketRecord.probability_yes)) || !Number.isFinite(Number(marketRecord.probability_no))) {
            const reason = record?.reason || "historique_v3_indisponible_pour_ce_match";
            section.innerHTML = '<header class="over15-v2-design-head"><strong>'+engineLabel+' · <span style="color:#64748b">INDISPONIBLE</span> · <span style="color:#315f87">λ CORRIGÉS</span></strong><span>Poisson · '+marketLabel+'</span></header><p class="match-detail-empty">Résultat historique V3 indisponible : '+escapeHtml(String(reason).replaceAll("_"," "))+'.</p><footer class="over15-v2-design-foot"><span>Source : historical-v3-predictions.json</span><span>Force des adversaires indisponible ou échantillon insuffisant.</span></footer>';
            target.appendChild(section); return;
          }
          const yes = Number(marketRecord.probability_yes), no = Number(marketRecord.probability_no);
          const decision = yes >= threshold ? "OUI" : yes < 40 ? "NON" : "NEUTRE";
          const lh = Number(record.lambda_home), la = Number(record.lambda_away);
          const corrected = record.corrected_team_rates || {};
          const rows = [["Domicile · buts marqués",corrected.home_scored_per_match],["Domicile · buts encaissés",corrected.home_conceded_per_match],["Extérieur · buts marqués",corrected.away_scored_per_match],["Extérieur · buts encaissés",corrected.away_conceded_per_match]]
            .map(([label,value]) => '<tr><th>'+label+'</th><td>'+fmt(Number(value))+'</td></tr>').join("");
          section.innerHTML = '<header class="over15-v2-design-head"><strong>'+engineLabel+' · <span style="color:'+(decision==="OUI"?"#15803d":decision==="NON"?"#b91c1c":"#64748b")+'">'+decision+'</span> · <span style="color:#315f87">λ CORRIGÉS</span></strong><span>Poisson · '+marketLabel+'</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmt(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmt(no)+' %</b></div></div>'
            + '<div class="over15-v2-design-bar"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Seuil : <b>'+fmt(threshold)+' %</b> · λ dom. : '+fmt(lh)+' · λ ext. : '+fmt(la)+' · Poisson indépendant · non calibré</span></footer>'
            + '<details class="engine-description over15-v2-poisson-details"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600">Comprendre le calcul</summary>'
            + '<div class="over15-poisson-title">CORRECTION PAR LA FORCE DES ADVERSAIRES</div>'
            + '<p class="over15-poisson-caption">Chaque moyenne de buts marqués et encaissés est corrigée match par match selon l’écart de points par match (PPM) entre l’équipe et son adversaire avant la rencontre. Coefficients : très faible 0,80/1,20 ; faible 0,90/1,10 ; moyenne 1,00/1,00 ; forte 1,10/0,90 ; très forte 1,20/0,80.</p>'
            + '<div class="over15-poisson-title">TAUX CORRIGÉS</div><div style="overflow-x:auto"><table style="width:100%;font-size:10px;border-collapse:collapse"><tbody>'+rows+'</tbody></table></div>'
            + '<div class="over15-poisson-title">FORMULE DE POISSON</div>'
            + (market==="o15" ? '<div class="over15-poisson-formula">P(T ≥ 2) = 1 − e<sup>−λtotal</sup> × (1 + λtotal)</div>' : market==="o25" ? '<div class="over15-poisson-formula">P(T ≥ 3) = 1 − e<sup>−λtotal</sup> × (1 + λtotal + λtotal² / 2)</div>' : '<div class="over15-poisson-formula">P(BTTS) = (1 − e<sup>−λdom</sup>) × (1 − e<sup>−λext</sup>)</div>')
            + '<div class="over15-poisson-result">Probabilité calculée : <b>'+fmt(yes)+' %</b></div>'
            + '<div class="over15-poisson-title">CRITÈRES ET CONDITIONS</div><ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55"><li>OUI si P(OUI) ≥ '+threshold+' % ; NON si P(OUI) < 40 % ; NEUTRE entre 40 % inclus et '+threshold+' % exclu.</li><li>Poisson indépendant ; Dixon-Coles non appliqué.</li><li>Modèle non calibré : probabilité estimée, non validée comme fréquence prédictive.</li><li>Snapshot pris avant le coup d’envoi ; aucun recalcul rétroactif.</li></ul></details>';
          target.appendChild(section);
        };
        const renderV3Player = (target, matchId, market) => {
          if (!target) return;
          const record = v3PlayerIndex.get(String(matchId));
          const result = record?.v3_joueur;
          const marketResult = result?.markets?.[market];
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          const marketLabel = market === "o15" ? "O1.5" : market === "o25" ? "O2.5" : "BTTS";
          const fmt = value => value === null || value === undefined || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(2).replace(".", ",");
          if (!result || !marketResult || !Number.isFinite(Number(marketResult.probability_yes)) || !Number.isFinite(Number(marketResult.probability_no))) {
            section.innerHTML = '<header class="over15-v2-design-head"><strong>V3 JOUEUR · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Poisson · '+marketLabel+'</span></header><p class="match-detail-empty">Aucune probabilité V3 Joueur exploitable n’est archivée pour ce match.</p>';
            target.appendChild(section); return;
          }
          const yes = Number(marketResult.probability_yes), no = Number(marketResult.probability_no);
          const decision = yes >= 70 ? "OUI" : yes < 40 ? "NON" : "NEUTRE";
          const applied = result.applied === true;
          const status = applied ? "AJUSTÉ" : "NON AJUSTÉ · V3 HIST CONSERVÉ";
          const lh = Number(result.lambda_home), la = Number(result.lambda_away);
          const reason = String(result.reason || "aucun ajustement appliqué").replaceAll("_", " ");
          section.innerHTML = '<header class="over15-v2-design-head"><strong>V3 JOUEUR · <span style="color:'+(decision==="OUI"?"#15803d":decision==="NON"?"#b91c1c":"#64748b")+'">'+decision+'</span></strong><span>'+marketLabel+' · '+status+'</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmt(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmt(no)+' %</b></div></div>'
            + '<div class="over15-v2-design-bar"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Seuil OUI : 70 % · NON : <40 % · λ dom. : '+fmt(lh)+' · λ ext. : '+fmt(la)+'</span></footer>'
            + '<p class="match-detail-empty">'+(applied ? 'Ajustement joueur appliqué depuis les faits J-1 sourcés.' : 'Aucun ajustement joueur : '+escapeHtml(reason)+'. Les probabilités V3 Hist sont conservées à l’identique.')+'</p>'
            + '<p class="match-detail-empty">Calcul : '+escapeHtml(String(result.calculated_at_utc || v3PlayerData.generated_at_utc || "non renseigné"))+'</p>';
          target.appendChild(section);
        };
        const renderV3Adjusted = (target, matchId, market) => {
          if (!target) return;
          const record = v3AdjustedIndex.get(matchId);
          const result = record?.markets?.[market];
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          const marketLabel = market === "o15" ? "O1.5" : market === "o25" ? "O2.5" : "BTTS";
          const threshold = market === "btts" ? 65 : 70;
          const fmt = value => value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(2).replace(".", ",");
          const signed = value => (Number(value) > 0 ? "+" : "") + fmt(value);
          const verdict = result?.selection || "INDISPONIBLE";
          const color = verdict === "OUI" ? "#15803d" : verdict === "NON" ? "#b91c1c" : "#64748b";
          if (record?.status !== "available" || result?.status !== "available" || !Number.isFinite(Number(result.probability_yes))) {
            section.innerHTML = '<header class="over15-v2-design-head"><strong>V3 AJUSTÉ · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Poisson · λ corrigés · repos · météo · '+marketLabel+'</span></header><p class="match-detail-empty">Calcul indisponible : aucune probabilité V3 ajustée publiée pour ce match.</p>';
            target.appendChild(section); return;
          }
          const yes = Number(result.probability_yes), no = Number(result.probability_no);
          const lh = Number(record.lambda_home), la = Number(record.lambda_away), lt = Number(record.lambda_total);
          const beforeRest = Number(result.probability_yes_before_rest_adjustment);
          const beforeWeather = Number(result.probability_yes_before_weather_adjustment);
          const rest = result.rest_adjustment || {}, teams = rest.teams || {};
          const weather = result.weather_adjustment || {}, signals = weather.signals || {};
          let formula = "", caption = "", substitution = "";
          if (market === "o15") {
            formula = "P(T ≥ 2) = 1 − e<sup>−λtotal</sup> × (1 + λtotal)";
            caption = "λtotal = λ domicile + λ extérieur = " + fmt(lh) + " + " + fmt(la) + " = " + fmt(lt);
            substitution = "P(T ≥ 2) = 1 − e<sup>−"+fmt(lt)+"</sup> × (1 + "+fmt(lt)+")";
          } else if (market === "o25") {
            formula = "P(T ≥ 3) = 1 − e<sup>−λtotal</sup> × (1 + λtotal + λtotal² / 2)";
            caption = "λtotal = λ domicile + λ extérieur = " + fmt(lh) + " + " + fmt(la) + " = " + fmt(lt);
            substitution = "P(T ≥ 3) = 1 − e<sup>−"+fmt(lt)+"</sup> × (1 + "+fmt(lt)+" + ("+fmt(lt)+"² / 2))";
          } else {
            formula = "P(BTTS) = (1 − e<sup>−λdom</sup>) × (1 − e<sup>−λext</sup>)";
            caption = "λ domicile = " + fmt(lh) + " · λ extérieur = " + fmt(la);
            substitution = "P(BTTS) = (1 − e<sup>−"+fmt(lh)+"</sup>) × (1 − e<sup>−"+fmt(la)+"</sup>)";
          }
          const teamRow = (label, data) => '<tr><th scope="row">'+label+'</th><td>'+fmt(data?.rest_hours)+' h</td><td>'+(data?.adjustment_pct == null ? "—" : signed(data.adjustment_pct)+" %")+'</td><td>'+ (data?.status === "available" ? "Disponible" : data?.status === "partial" ? "Partiel" : "Indisponible") +'</td></tr>';
          const restApplied = Number(rest.applied_adjustment_pct), restRaw = Number(rest.raw_total_adjustment_pct);
          const weatherApplied = Number(weather.applied_adjustment_pct), weatherRaw = Number(weather.raw_total_adjustment_pct);
          const weatherStatus = weather.status === "available" ? "Évalué" : weather.status === "partial" ? "Partiel" : "Non évalué";
          const retrieved = weather.retrieved_at_utc ? new Date(weather.retrieved_at_utc).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Paris"}) : "Indisponible";
          const factorLabels = {precipitation:"Pluie",wind:"Vent",temperature:"Température extrême"};
          const factors = Array.isArray(weather.factors) && weather.factors.length
            ? weather.factors.map(item=>'<tr><th scope="row">'+(factorLabels[item.criterion]||item.criterion)+'</th><td>'+fmt(item.value)+(item.criterion==="precipitation"?" mm/h":item.criterion==="temperature"?" °C":" km/h")+' · '+fmt(item.adjustment_pct)+' %</td></tr>').join("")
            : '<tr><th scope="row">Facteurs pénalisants</th><td>'+(weather.status==="unevaluated"?"Non évalués":"Aucun seuil météo déclenché")+'</td></tr>';
          const weatherNote = weather.status === "unevaluated" ? '<p class="rest-adjustment-unavailable">Aucun malus appliqué : prévision horaire ou localisation vérifiée indisponible.</p>' : "";
          section.innerHTML = '<header class="over15-v2-design-head"><strong>V3 AJUSTÉ · <span style="color:'+color+'">'+verdict+'</span> · <span style="color:#315f87">λ CORRIGÉS</span></strong><span>Poisson · repos · météo · '+marketLabel+'</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmt(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmt(no)+' %</b></div></div>'
            + '<div class="over15-v2-design-bar"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Seuil : <b>'+threshold+' %</b> · λ dom. : '+fmt(lh)+' · λ ext. : '+fmt(la)+' · non calibré</span></footer>'
            + '<details class="engine-description over15-v2-poisson-details"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style:disclosure-closed">Comprendre le calcul et les critères</summary>'
            + '<div class="over15-poisson-title">FORMULE DÉTAILLÉE — '+marketLabel+' V3 AJUSTÉ</div>'
            + '<div class="over15-poisson-formula">'+formula+'</div><div class="over15-poisson-caption">'+caption+'</div><div class="over15-poisson-substitution">'+substitution+'</div>'
            + '<div class="over15-poisson-result">Probabilité calculée avant ajustements : <b>'+fmt(beforeRest)+' %</b></div>'
            + '<div class="over15-poisson-lambda-note">Les λ domicile et extérieur proviennent de V3 Hist. (λ corrigés). Les ajustements sont ensuite appliqués dans l’ordre repos puis météo.</div>'
            + '<section class="rest-adjustment-detail"><div class="over15-poisson-title">REPOS ET AJUSTEMENT PAR ÉQUIPE</div><div class="rest-adjustment-table-wrap"><table class="rest-adjustment-table"><thead><tr><th>Équipe</th><th>Repos</th><th>Ajustement</th><th>État</th></tr></thead><tbody>'+teamRow(record.home_team,teams.home||{})+teamRow(record.away_team,teams.away||{})+'</tbody></table></div>'
            + '<div class="rest-adjustment-totals"><span>Ajustement brut : <b>'+fmt(restRaw)+' %</b></span><span>Ajustement appliqué : <b>'+fmt(restApplied)+' %</b></span></div>'
            + '<p class="rest-adjustment-formula">P ajustée = '+fmt(beforeRest)+' % × (1 + '+signed(restApplied)+' / 100) = <b>'+fmt(beforeWeather)+' %</b></p>'
            + '<p class="rest-adjustment-result">Nouvelle probabilité calculée après ajustement repos : <b>'+fmt(beforeWeather)+' %</b></p>'
            + '<p class="rest-adjustment-method">Barème par équipe : &lt;24 h −8 % · 24 à &lt;48 h −5 % · 48 à &lt;72 h −2 % · 72 à &lt;96 h 0 % · 96 à &lt;120 h +1 % · 120 à 144 h +2 % · &gt;144 h +3 %. Cumul plafonné entre −12 % et +5 %.</p>'
            + '<p class="rest-adjustment-method">Repos mesuré entre les coups d’envoi précédents et le coup d’envoi cible (proxy, faute d’heure réelle de fin de match).</p></section>'
            + '<section class="weather-adjustment-detail"><div class="over15-poisson-title">MÉTÉO ET AJUSTEMENT EXPÉRIMENTAL</div><div class="weather-adjustment-meta">Prévision '+(weather.collection_stage||"Échéance inconnue")+' · relevée le '+retrieved+' · '+(weather.provider||"Open-Meteo")+' · '+weatherStatus+'</div>'
            + '<div class="rest-adjustment-table-wrap"><table class="rest-adjustment-table"><tbody>'
            + '<tr><th>Probabilité de précipitations</th><td>'+fmt(signals.precipitation_probability_pct)+' %</td></tr><tr><th>Précipitations prévues</th><td>'+fmt(signals.precipitation_mm_h)+' mm/h</td></tr><tr><th>Vent moyen</th><td>'+fmt(signals.wind_speed_kmh)+' km/h</td></tr><tr><th>Rafales</th><td>'+fmt(signals.wind_gusts_kmh)+' km/h</td></tr><tr><th>Température</th><td>'+fmt(signals.temperature_c)+' °C</td></tr>'+factors+'</tbody></table></div>'
            + '<div class="weather-adjustment-totals"><span>Ajustement brut : <b>'+fmt(weatherRaw)+' %</b></span><span>Ajustement appliqué : <b>'+fmt(weatherApplied)+' %</b></span></div>'
            + '<p class="rest-adjustment-result">Nouvelle probabilité calculée après repos et météo : <b>'+fmt(yes)+' %</b></p>'+weatherNote
            + '<p class="rest-adjustment-method">Barème expérimental : pluie ≥2 mm/h avec probabilité ≥60 % (−0,5 à −1 %) ; vent (vent moyen ou rafales, sans cumul) −0,5 à −1 % ; température &lt;0 °C ou &gt;32 °C (−0,5 %). Pénalité totale plafonnée à −2 %. Aucun bonus météo. Calibration à venir.</p></section>'
            + '<div class="over15-poisson-title">CRITÈRES ET CONDITIONS</div><ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55"><li>Base : λ corrigés issus de V3 Hist.</li><li>Poisson indépendant ; Dixon-Coles non appliqué.</li><li>OUI si P(OUI) ≥ '+threshold+' % ; NON si P(OUI) &lt; 40 % ; NEUTRE entre 40 % inclus et '+threshold+' % exclu.</li><li>Ordre des ajustements : repos puis météo.</li><li>Modèle non calibré : probabilité estimée, pas encore validée comme fréquence prédictive.</li><li>Aucun recalcul dans le navigateur ; valeurs issues du fichier V3 publié.</li></ul></details>';
          target.appendChild(section);
        };
        const renderO15V2Poisson = (target, index, matchId) => {
          if (!target) return;
          const record = index.get(matchId);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          const expected = record?.expected_goals || {};
          const available = record?.status === "available"
            && Number.isFinite(Number(record.probability_yes))
            && Number.isFinite(Number(record.probability_no));
          if (!available) {
            const reason = record?.reason || expected.reason || "prediction_unavailable";
            section.innerHTML = '<header class="over15-v2-design-head"><strong>O15 V2 · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Poisson · repos · météo · +1,5 buts</span></header>'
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
          const fmtPct = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const lambdaHome = Number(expected.lambda_home);
          const lambdaAway = Number(expected.lambda_away);

          section.innerHTML = '<header class="over15-v2-design-head"><strong>O15 V2 · <span style="color:' + color + '">' + decision + '</span></strong><span>Poisson · repos · météo · +1,5 buts</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>' + fmt(yes) + ' %</b></div><div class="no"><strong>NON</strong><b>' + fmt(no) + ' %</b></div></div>'
            + '<div class="over15-v2-design-bar" role="img" aria-label="OUI ' + fmt(yes) + ' %, NON ' + fmt(no) + ' %"><span class="yes" style="width:' + Math.max(0, Math.min(100, yes)) + '%"></span><span class="no" style="width:' + Math.max(0, Math.min(100, no)) + '%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Seuil : <b>' + fmt(threshold) + ' %</b></span>'
            + '<span>λ dom. : ' + fmt(lambdaHome) + ' · λ ext. : ' + fmt(lambdaAway) + ' · Poisson indépendant · non calibré</span></footer>'
            + '<details class="engine-description over15-v2-poisson-details"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style:disclosure-closed">Comprendre le calcul et les critères</summary>'
            + '<div class="over15-poisson-title">FORMULE DÉTAILLÉE — O15 V2</div>'
            + '<div class="over15-poisson-formula">P(T ≥ 2) = 1 − e<sup>−λtotal</sup> × (1 + λtotal)</div>'
            + '<div class="over15-poisson-caption">λtotal = λ domicile + λ extérieur = ' + fmt(lambdaHome) + ' + ' + fmt(lambdaAway) + ' = ' + fmt(lambdaHome + lambdaAway) + '</div>'
            + '<div class="over15-poisson-substitution">P(T ≥ 2) = 1 − e<sup>−' + fmt(lambdaHome + lambdaAway) + '</sup> × (1 + ' + fmt(lambdaHome + lambdaAway) + ')</div>'
            + '<div class="over15-poisson-result">Probabilité calculée avant ajustement repos : <b>' + fmt(Number(record.probability_yes_before_rest_adjustment)) + ' %</b></div>'
            + '<div class="over15-poisson-lambda-note">Les λ domicile et extérieur sont repris du calcul de base de l’interface.</div>'
            + renderRestAdjustmentDetails(record)
            + '<div class="weather-adjustment-slot"><p class="match-detail-empty">Chargement des données météo…</p></div>'
            + '<div class="over15-poisson-title" style="margin-top:10px">CRITÈRES ET CONDITIONS</div>'
            + '<ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
                                                                        + '<li>Modèle de Poisson indépendant ; Dixon-Coles n’est pas appliqué.</li>'
            + '<li>OUI si P(OUI) ≥ 70 % ; NON si P(OUI) < 40 % ; NEUTRE entre 40 % inclus et 70 % exclu.</li>'
                         + '<li>Modèle non calibré : probabilité estimée, pas encore validée comme fréquence prédictive.</li>'
            + '</ul></details>';
          target.appendChild(section);
          const weatherSlot = section.querySelector(".weather-adjustment-slot");
          if (weatherSlot) {
            weatherDataPromise.then(records => {
              if (!weatherSlot.isConnected) return;
              weatherSlot.outerHTML = renderWeatherAdjustmentDetails(record, matchId, records);
            });
          }
        };
        const renderO25V2Poisson = (target, index, matchId) => {
          if (!target) return;
          const record = index.get(matchId);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          const expected = record?.expected_goals || {};
          const available = record?.status === "available"
            && Number.isFinite(Number(record.probability_yes))
            && Number.isFinite(Number(record.probability_no));
          if (!available) {
            const reason = record?.reason || expected.reason || "prediction_unavailable";
            section.innerHTML = '<header class="over15-v2-design-head"><strong>O25 V2 · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Poisson · repos · météo · +2,5 buts</span></header>'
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

          section.innerHTML = '<header class="over15-v2-design-head"><strong>O25 V2 · <span style="color:' + color + '">' + decision + '</span></strong><span>Poisson · repos · météo · +2,5 buts</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>' + fmt(yes) + ' %</b></div><div class="no"><strong>NON</strong><b>' + fmt(no) + ' %</b></div></div>'
            + '<div class="over15-v2-design-bar" role="img" aria-label="OUI ' + fmt(yes) + ' %, NON ' + fmt(no) + ' %"><span class="yes" style="width:' + Math.max(0, Math.min(100, yes)) + '%"></span><span class="no" style="width:' + Math.max(0, Math.min(100, no)) + '%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Seuil : <b>' + fmt(threshold) + ' %</b></span>'
            + '<span>λ dom. : ' + fmt(lambdaHome) + ' · λ ext. : ' + fmt(lambdaAway) + ' · Poisson indépendant · non calibré</span></footer>'
            + '<details class="engine-description over15-v2-poisson-details"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style:disclosure-closed">Comprendre le calcul et les critères</summary>'
            + '<div class="over15-poisson-title">FORMULE DÉTAILLÉE — O25 V2</div>'
            + '<div class="over15-poisson-formula">P(T ≥ 3) = 1 − e<sup>−λtotal</sup> × (1 + λtotal + λtotal² / 2)</div>'
            + '<div class="over15-poisson-caption">λtotal = λ domicile + λ extérieur = ' + fmt(lambdaHome) + ' + ' + fmt(lambdaAway) + ' = ' + fmt(lambdaHome + lambdaAway) + '</div>'
            + '<div class="over15-poisson-substitution">P(T ≥ 3) = 1 − e<sup>−' + fmt(lambdaHome + lambdaAway) + '</sup> × (1 + ' + fmt(lambdaHome + lambdaAway) + ' + (' + fmt(lambdaHome + lambdaAway) + '² / 2))</div>'
            + '<div class="over15-poisson-result">Probabilité calculée avant ajustement repos : <b>' + fmt(Number(record.probability_yes_before_rest_adjustment)) + ' %</b></div>'
            + '<div class="over15-poisson-lambda-note">Les λ domicile et extérieur sont repris du calcul de base de l’interface.</div>'
            + renderRestAdjustmentDetails(record)
            + '<div class="weather-adjustment-slot"><p class="match-detail-empty">Chargement des données météo…</p></div>'
            + '<div class="over15-poisson-title" style="margin-top:10px">CRITÈRES ET CONDITIONS</div>'
            + '<ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
                                                                        + '<li>Modèle de Poisson indépendant ; Dixon-Coles n’est pas appliqué.</li>'
            + '<li>OUI si P(OUI) ≥ 70 % ; NON si P(OUI) < 40 % ; NEUTRE entre 40 % inclus et 70 % exclu.</li>'
                         + '<li>Modèle non calibré : probabilité estimée, pas encore validée comme fréquence prédictive.</li>'
            + '</ul></details>';
          target.appendChild(section);
          const weatherSlot = section.querySelector(".weather-adjustment-slot");
          if (weatherSlot) {
            weatherDataPromise.then(records => {
              if (!weatherSlot.isConnected) return;
              weatherSlot.outerHTML = renderWeatherAdjustmentDetails(record, matchId, records);
            });
          }
        };
        const renderBttsV2Poisson = (target, index, matchId) => {
          if (!target) return;
          const record = index.get(matchId);
          const expected = record?.expected_goals || {};
          const yes = Number(record?.probability_yes), no = Number(record?.probability_no);
          const available = record?.status === "available" && Number.isFinite(yes) && Number.isFinite(no);
          const section = document.createElement("section");
          section.className = "over15-v2-design";
          if (!available) {
            const reason = record?.reason || expected.reason || "prediction_unavailable";
            section.innerHTML = '<header class="over15-v2-design-head"><strong>BTTS V2 · <span style="color:#64748b">INDISPONIBLE</span></strong><span>Poisson · repos · météo · les deux équipes marquent</span></header>'
              + '<p class="match-detail-empty">Probabilité non calculable : ' + escapeHtml(String(reason).replaceAll("_", " ")) + '.</p>'
              + '<footer class="over15-v2-design-foot"><span>Seuil : <b>70 %</b></span><span>Modèle indépendant · non calibré</span></footer>';
            target.appendChild(section); return;
          }
          const threshold = 65;
          const decision = record.selection || "INDISPONIBLE";
          const color = decision === "OUI" ? "#15803d" : decision === "NON" ? "#b91c1c" : "#64748b";
          const fmt = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
          const lh = Number(expected.lambda_home), la = Number(expected.lambda_away);

          section.innerHTML = '<header class="over15-v2-design-head"><strong>BTTS V2 · <span style="color:' + color + '">' + decision + '</span></strong><span>Poisson · repos · météo · les deux équipes marquent</span></header>'
            + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>' + fmt(yes) + ' %</b></div><div class="no"><strong>NON</strong><b>' + fmt(no) + ' %</b></div></div>'
            + '<div class="over15-v2-design-bar" role="img" aria-label="BTTS OUI ' + fmt(yes) + ' %, NON ' + fmt(no) + ' %"><span class="yes" style="width:' + Math.max(0, Math.min(100, yes)) + '%"></span><span class="no" style="width:' + Math.max(0, Math.min(100, no)) + '%"></span></div>'
            + '<footer class="over15-v2-design-foot"><span>Seuil : <b>' + fmt(threshold) + ' %</b></span><span>λ dom. : ' + fmt(lh) + ' · λ ext. : ' + fmt(la) + ' · Poisson indépendant · non calibré</span></footer>'
            + '<details class="engine-description over15-v2-poisson-details"><summary style="cursor:pointer;padding:11px 0;color:#334e68;font-size:13px;font-weight:600;list-style:disclosure-closed">Comprendre le calcul et les critères</summary>'
            + '<div class="over15-poisson-title">FORMULE DÉTAILLÉE — BTTS V2</div>'
            + '<div class="over15-poisson-formula">P(BTTS) = (1 − e<sup>−λdom</sup>) × (1 − e<sup>−λext</sup>)</div>'
            + '<div class="over15-poisson-caption">λ domicile = ' + fmt(lh) + ' · λ extérieur = ' + fmt(la) + '</div>'
            + '<div class="over15-poisson-substitution">P(BTTS) = (1 − e<sup>−' + fmt(lh) + '</sup>) × (1 − e<sup>−' + fmt(la) + '</sup>)</div>'
            + '<div class="over15-poisson-result">Probabilité calculée avant ajustement repos : <b>' + fmt(Number(record.probability_yes_before_rest_adjustment)) + ' %</b></div>'
            + '<div class="over15-poisson-lambda-note">Les λ domicile et extérieur sont repris du calcul de base de l’interface.</div>'
            + renderRestAdjustmentDetails(record)
            + '<div class="weather-adjustment-slot"><p class="match-detail-empty">Chargement des données météo…</p></div>'
            + '<div class="over15-poisson-title" style="margin-top:10px">CRITÈRES ET CONDITIONS</div>'
            + '<ul style="margin:7px 0 0;padding-left:22px;text-align:left;color:#52677f;font-size:10px;line-height:1.55">'
             + '<li>Modèle de Poisson indépendant ; Dixon-Coles n’est pas appliqué.</li>'
             + '<li>OUI si P(OUI) ≥ 65 % ; NON si P(OUI) < 40 % ; NEUTRE entre 40 % inclus et 65 % exclu.</li>'
             + '<li>Modèle non calibré : probabilité estimée, pas encore validée comme fréquence prédictive.</li>'
            + '</ul></details>';
          target.appendChild(section);
          const weatherSlot = section.querySelector(".weather-adjustment-slot");
          if (weatherSlot) {
            weatherDataPromise.then(records => {
              if (!weatherSlot.isConnected) return;
              weatherSlot.outerHTML = renderWeatherAdjustmentDetails(record, matchId, records);
            });
          }
        };

        const selectedPredictionKey = String(selectedDetailMatch.match_id || selectedDetailMatch.id || selectedDetailMatch.provider_match_id || "");
        renderFixedHistoricalEngine(pronostics, o15V1Index, selectedPredictionKey, "O15 V1", "+1,5 buts", 70, "over_1_5_count", [
          "OUI : moyenne arithmétique des deux fréquences de buts marqués ≥ 70 %.",
          "NON : moyenne arithmétique strictement < 50 %.",
          "NEUTRE : moyenne ≥ 50 % et < 70 % lorsque le OUI n’est pas validé.",
          "Minimum : 2 matchs par équipe.",
          "Maximum : 10 matchs par équipe (les 10 plus récents).",
          "Historique de la même compétition et de la même saison, avant le coup d’envoi.",
          "Il s’agit d’une fréquence historique, pas d’une probabilité prédictive."
        ]);
        renderHistoricalBaseV2(pronostics, selectedPredictionKey, "o15");
        renderO15V2Poisson(pronostics, o15V2Index, selectedPredictionKey);
        renderHistoricalCorrectedV3(pronostics, selectedPredictionKey, "o15");
        renderV3Adjusted(pronostics, selectedPredictionKey, "o15");
        renderV3Player(pronostics, selectedPredictionKey, "o15");
        renderFixedHistoricalEngine(pronosticsOver25, o25V1Index, selectedPredictionKey, "O25 V1", "+2,5 buts", 70, "over_2_5_count", [
          "OUI : moyenne arithmétique des deux fréquences de buts marqués ≥ 70 %.",
          "NON : moyenne arithmétique strictement < 50 %.",
          "NEUTRE : moyenne ≥ 50 % et < 70 % lorsque le OUI n’est pas validé.",
          "Minimum : 2 matchs par équipe.",
          "Maximum : 10 matchs par équipe (les 10 plus récents).",
          "Historique de la même compétition et de la même saison, avant le coup d’envoi.",
          "Il s’agit d’une fréquence historique, pas d’une probabilité prédictive."
        ]);
        renderHistoricalBaseV2(pronosticsOver25, selectedPredictionKey, "o25");
        renderO25V2Poisson(pronosticsOver25, o25V2Index, selectedPredictionKey);
        renderHistoricalCorrectedV3(pronosticsOver25, selectedPredictionKey, "o25");
        renderV3Adjusted(pronosticsOver25, selectedPredictionKey, "o25");
        renderV3Player(pronosticsOver25, selectedPredictionKey, "o25");
        renderFixedHistoricalEngine(pronosticsBtts, bttsV1Index, selectedPredictionKey, "BTTS V1 · équipe marque", "Équipe marque 1+ but", 65, "team_scored_count", [
          "Équipe à domicile : marque au moins 1 but dans ses matchs à domicile.",
          "Équipe à l’extérieur : marque au moins 1 but dans ses matchs à l’extérieur.",
          "Le but de l’adversaire n’est pas nécessaire.",
          "OUI : moyenne arithmétique des deux fréquences de buts marqués ≥ 65 %.",
          "NON : moyenne arithmétique strictement < 50 %.",
          "NEUTRE : moyenne ≥ 50 % et < 65 % lorsque le OUI n’est pas validé.",
          "Minimum : 2 matchs par équipe.",
          "Maximum : 10 matchs par équipe (les 10 plus récents).",
          "Historique de la même compétition et de la même saison, avant le coup d’envoi.",
          "Il s’agit d’une fréquence historique, pas d’une probabilité prédictive."
        ]);
        renderHistoricalBaseV2(pronosticsBtts, selectedPredictionKey, "btts");
        renderBttsV2Poisson(pronosticsBtts, bttsV2Index, selectedPredictionKey);
        renderHistoricalCorrectedV3(pronosticsBtts, selectedPredictionKey, "btts");
        renderV3Adjusted(pronosticsBtts, selectedPredictionKey, "btts");
        renderV3Player(pronosticsBtts, selectedPredictionKey, "btts");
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
            const decision = market.prediction || (yes >= threshold ? "OUI" : yes < 40 ? "NON" : "NEUTRE");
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
            const threshold = Number(market.threshold ?? engine.thresholds?.btts ?? engine.threshold ?? 65);
            const verdict = String(market.prediction || (yes >= threshold ? "OUI" : yes < 40 ? "NON" : "NEUTRE"));
            const color = verdict === "OUI" ? "#15803d" : verdict === "NON" ? "#b91c1c" : "#64748b";
            const fmt = value => value.toFixed(2).replace(".",",");
            const fmtPct = value => value.toFixed(2).replace(".",",");
            const lh = Number(engine.lambda_home), la = Number(engine.lambda_away);
            const lambdaText = Number.isFinite(lh) && Number.isFinite(la) ? "λ domicile : "+lh.toFixed(2)+" · λ extérieur : "+la.toFixed(2) : "Paramètres λ indisponibles";
            return '<section class="over15-v2-design over15-v2-btts">'
              + '<header class="over15-v2-design-head"><strong style="color:#111827">Moteur V2 BTTS · <span style="color:'+color+'">'+verdict+'</span></strong><span>Poisson · BTTS</span></header>'
              + '<div class="over15-v2-design-probs"><div class="yes"><strong>OUI</strong><b>'+fmtPct(yes)+' %</b></div><div class="no"><strong>NON</strong><b>'+fmtPct(no)+' %</b></div></div>'
              + '<div class="over15-v2-design-bar"><span class="yes" style="width:'+Math.max(0,Math.min(100,yes))+'%"></span><span class="no" style="width:'+Math.max(0,Math.min(100,no))+'%"></span></div>'
              + '<footer class="over15-v2-design-foot"><span>Seuil : <b>'+(market.threshold || engine.threshold || 65)+' %</b></span><span>'+lambdaText+' · non calibré</span></footer></section>';
          })();
          experimentBtts.innerHTML = '<section class="over15-experiment"><div class="over15-experiment-intro"><div><h4>Fréquence historique de buts marqués</h4><p class="over15-experiment-note">'+escapeHtml(sampleDescription)+'</p></div><span class="over15-sample-tag">10 matchs max.</span></div><div class="over15-team-grid">'+cards.join("")+'</div><div class="over15-engine-container">'+v1Html+poissonV2Html+'</div></section>';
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
            const boxShotMetricsByMatch = [];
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
              const shotPeriods = item.shots?.periods;
              const shotsAvailable = Array.isArray(shotPeriods);
              const shots = (shotPeriods || []).flatMap((period) => period.shots || []);
              const ownShots = shots.filter((shot) => String(shot.team_id || "") === team.id);
              const boxShots = ownShots.filter((shot) => shot.is_inside_box === true);
              const boxShotsOnTarget = boxShots.filter((shot) => shot.is_on_target === true);
              const boxXgValues = boxShots.map(shot => Number(shot.expected_goals)).filter(Number.isFinite);
              const boxXgotValues = boxShotsOnTarget.map(shot => Number(shot.expected_goals_on_target)).filter(Number.isFinite);
              boxShotMetricsByMatch.push({available:shotsAvailable,boxShots:shotsAvailable?boxShots.length:null,boxShotsOnTarget:shotsAvailable?boxShotsOnTarget.length:null,boxXgSum:boxXgValues.reduce((sum,value)=>sum+value,0),boxXgCount:boxXgValues.length,boxXgot:shotsAvailable?(boxShotsOnTarget.length?(boxXgotValues.length?boxXgotValues.reduce((sum,value)=>sum+value,0):null):0):null});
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
            const availableBoxRows = boxShotMetricsByMatch.filter(row=>row.available);
            const boxCountMean = key => { const values=availableBoxRows.map(row=>row[key]).filter(value=>value!==null&&Number.isFinite(value)); return {value:values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null,count:values.length}; };
            const boxXgCount=availableBoxRows.reduce((sum,row)=>sum+row.boxXgCount,0);
            const boxXgSum=availableBoxRows.reduce((sum,row)=>sum+row.boxXgSum,0);
            const boxXgotRows=availableBoxRows.map(row=>row.boxXgot).filter(value=>value!==null&&Number.isFinite(value));
            const boxIndicatorCards=[["Box Shots / match",boxCountMean("boxShots"),2],["Box Shots cadrés / match",boxCountMean("boxShotsOnTarget"),2],["Box xG / tir",{value:boxXgCount?boxXgSum/boxXgCount:null,count:boxXgCount},3],["Box xGOT / match",{value:boxXgotRows.length?boxXgotRows.reduce((sum,value)=>sum+value,0)/boxXgotRows.length:null,count:boxXgotRows.length},2]].map(([label,result,digits])=>'<div class="match-form-box-shot-card"><small>'+label+'</small><strong>'+(result.value===null?"—":result.value.toLocaleString("fr-FR",{minimumFractionDigits:digits,maximumFractionDigits:digits}))+'</strong><span>'+(label==="Box xG / tir"?result.count+" tirs avec xG":result.count+"/"+availableBoxRows.length+" matchs dispo.")+'</span></div>').join("");
            const boxShotSection='<section class="match-form-box-shot-section"><h5>Qualité des tirs dans la surface · 10 derniers matchs</h5><div class="match-form-box-shot-grid">'+boxIndicatorCards+'</div><p>Valeurs moyennes par match, sauf Box xG / tir (moyenne par tentative). Couverture tirs : '+availableBoxRows.length+'/'+recent.length+' matchs.</p></section>';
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
            const periodBoxMetrics = (period) => {
              const indexes=period.map(match=>recent.indexOf(match));
              const rows=indexes.map(index=>boxShotMetricsByMatch[index]).filter(row=>row && row.available);
              const mean=(values)=>values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
              const countValues=(key)=>rows.map(row=>row[key]).filter(value=>value!==null&&Number.isFinite(value));
              const xgCount=rows.reduce((sum,row)=>sum+row.boxXgCount,0);
              const xgSum=rows.reduce((sum,row)=>sum+row.boxXgSum,0);
              const xgotValues=rows.map(row=>row.boxXgot).filter(value=>value!==null&&Number.isFinite(value));
              return {
                boxShots:{value:mean(countValues("boxShots")),count:countValues("boxShots").length,coverage:rows.length},
                boxShotsOnTarget:{value:mean(countValues("boxShotsOnTarget")),count:countValues("boxShotsOnTarget").length,coverage:rows.length},
                boxXgPerShot:{value:xgCount?xgSum/xgCount:null,count:xgCount,coverage:rows.length},
                boxXgot:{value:mean(xgotValues),count:xgotValues.length,coverage:rows.length}
              };
            };
            const beforeBox=periodBoxMetrics(previousFive);
            const latestBox=periodBoxMetrics(latestFive);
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
              ["◎","xG / match",before.xg,latest.xg,false],
              ["◉","xGA / match",before.xga,latest.xga,false],
              ["📦","Box Shots / match",beforeBox.boxShots,latestBox.boxShots,false],
              ["🎯","Box Shots cadrés / match",beforeBox.boxShotsOnTarget,latestBox.boxShotsOnTarget,false],
              ["◎","Box xG / tir",beforeBox.boxXgPerShot,latestBox.boxXgPerShot,false],
              ["◉","Box xGOT / match",beforeBox.boxXgot,latestBox.boxXgot,false]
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
              ["xG",xgValues,false],["xGA",xgaValues,false],
              ["Buts encaissés",goalAgainstByMatch,false],
              ["Buts marqués",goalForByMatch,false]
            ].map(([label,values,inverse]) => {
              const oldAvg=meanOf(values.slice(0,Math.max(0,values.length-5)));
              const newAvg=meanOf(values.slice(-5));
              return '<div class="match-form-mini-card"><small>'+label+'</small><b>'+fmt(oldAvg.value)+' <i>→</i> '+fmt(newAvg.value)+'</b>'+sparkline(values,inverse)+'</div>';
            }).join("");
            const mainTone = formTone==="positive"?"positive":formTone==="negative"?"negative":(formTone==="warning"||formTone==="info")?"warning":"neutral";
            const mainDelta = before.points.value==null||latest.points.value==null||Math.abs(before.points.value)<0.001 ? "—" : ((latest.points.value-before.points.value)/Math.abs(before.points.value)*100);
            const mainDeltaText = mainDelta==="—"?"—":(mainDelta>0?"+":"")+Math.round(mainDelta)+" %";
            const globalStateLabel = value => value==="favorable" ? "en hausse" : value==="défavorable" ? "en baisse" : "neutre";
            const individualState = (oldMetric,newMetric,threshold) => {
              if(oldMetric.value==null || newMetric.value==null) return "indisponible";
              const diff=newMetric.value-oldMetric.value;
              if(diff>=threshold) return "hausse";
              if(diff<=-threshold) return "baisse";
              return "neutre";
            };
            const quickMetrics = [
              ["Points",before.points,latest.points,0.45,false],
              ["xG",before.xg,latest.xg,0.20,false],
              ["Buts marqués",before.goals,latest.goals,0.25,false],
              ["Buts encaissés",before.conceded,latest.conceded,0.15,true],
              ["xGA",before.xga,latest.xga,0.15,true]
            ];
            const quickMetricHtml = quickMetrics.map(([label,oldMetric,newMetric,threshold,inverse]) => {
              const state=individualState(oldMetric,newMetric,threshold);
              const pct=comparePct(oldMetric,newMetric,false);
              const arrow=state==="hausse"?"↗":state==="baisse"?"↘":"→";
              const tone=state==="neutre"||state==="indisponible"?"neutral":((state==="hausse")!==inverse?"good":"bad");
              return '<span class="match-form-quick-metric is-'+tone+'"><b>'+arrow+' '+pct+'</b><small>'+label+'</small></span>';
            }).join("");
            if (hasPreviousPeriod) quickSummaries.push('<article class="match-form-quick-team"><div class="match-form-quick-team-identity"><strong>'+escapeHtml(team.name)+'</strong></div><div class="match-form-quick-metrics">'+quickMetricHtml+'</div></article>');
            const trendHeader = hasPreviousPeriod
              ? '<div class="match-form-hero"><div><h5>Attaque '+globalStateLabel(offenseDiagnostic)+' · Défense '+globalStateLabel(defenseDiagnostic)+'</h5><p>'+escapeHtml(diagnosticsAvailable ? formExplanation : "Les diagnostics indépendants des équipes ne sont pas disponibles pour ce match.")+'</p></div><div class="match-form-main-delta"><strong>'+(mainDeltaText==="—"?"→":mainDeltaText.startsWith("-")?"↘":"↗")+' '+mainDeltaText+'</strong><small>(pts/match)</small></div></div>'
              : '';
            const trendTableHead = hasPreviousPeriod
              ? '<tr><th>Indicateur</th><th>Période précédente<br>('+previousFive.length+' matchs)<small class="match-form-coverage">Tirs : '+beforeBox.boxShots.coverage+'/'+previousFive.length+' matchs</small></th><th>'+latestFive.length+' derniers matchs<small class="match-form-coverage">Tirs : '+latestBox.boxShots.coverage+'/'+latestFive.length+' matchs</small></th><th>Écart</th></tr>'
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
        const formatLambda = (value) => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
        // Source unique : les lambdas et leurs échantillons proviennent du JSON O15 V2.
        // On évite un second calcul côté navigateur, potentiellement basé sur un historique différent.
        const baseExpectedGoals = o15V2Index.get(predictionKey)?.expected_goals || {};
        const baseSamples = baseExpectedGoals.samples || {};
        const homeVenueCount = Number(baseSamples.home_venue || 0);
        const awayVenueCount = Number(baseSamples.away_venue || 0);
        const xgSamples = baseSamples;
        const xgCompetitionMatches = Number(baseSamples.competition || 0);
        const competitionBaselines = baseExpectedGoals.competition_baselines || {};
        const strengths = baseExpectedGoals.team_rates || {};
        const leagueHomeAverage = Number(competitionBaselines.home_goals_per_match);
        const leagueAwayAverage = Number(competitionBaselines.away_goals_per_match);
        const homeAttack = Number(strengths.home_scored_per_match);
        const awayDefence = Number(strengths.away_conceded_per_match);
        const awayAttack = Number(strengths.away_scored_per_match);
        const homeDefence = Number(strengths.home_conceded_per_match);
        const hasStrengths = [homeAttack, awayDefence, awayAttack, homeDefence].every(Number.isFinite);
        const lambdaHome = Number(baseExpectedGoals.lambda_home);
        const lambdaAway = Number(baseExpectedGoals.lambda_away);
        const lambdaTotal = Number(baseExpectedGoals.lambda_total);
        const hasExpectedGoals = baseExpectedGoals.status === "estimated"
          && [lambdaHome, lambdaAway, lambdaTotal, leagueHomeAverage, leagueAwayAverage].every(Number.isFinite);
        const xgHome = hasExpectedGoals ? formatLambda(lambdaHome) : "Indisponible";
        const xgAway = hasExpectedGoals ? formatLambda(lambdaAway) : "Indisponible";
        const xgTotal = hasExpectedGoals ? formatLambda(lambdaTotal) : "Indisponible";
        const poissonTail = (lambda, minimumGoals) => {
          if (!Number.isFinite(lambda) || lambda < 0) return NaN;
          const base = Math.exp(-lambda);
          let cumulative = 0;
          let term = 1;
          for (let goals = 0; goals < minimumGoals; goals += 1) {
            if (goals > 0) term *= lambda / goals;
            cumulative += base * term;
          }
          return Math.max(0, Math.min(1, 1 - cumulative));
        };
        const basePoissonProbabilities = hasExpectedGoals ? {
          o15: poissonTail(lambdaTotal, 2),
          o25: poissonTail(lambdaTotal, 3),
          btts: (1 - Math.exp(-lambdaHome)) * (1 - Math.exp(-lambdaAway))
        } : null;
        const formatBasePoissonPct = value => Number.isFinite(value)
          ? (value * 100).toFixed(2).replace(".", ",") + " %"
          : "Indisponible";
        const opponentStrength = opponentStrengthIndex.get(predictionKey) || {};
        const correctedAverage = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2).replace(".", ",") : "—";
        const correctedHomeAttack = Number(opponentStrength.home?.goals_scored_corrected_per_match);
        const correctedAwayDefence = Number(opponentStrength.away?.goals_conceded_corrected_per_match);
        const correctedAwayAttack = Number(opponentStrength.away?.goals_scored_corrected_per_match);
        const correctedHomeDefence = Number(opponentStrength.home?.goals_conceded_corrected_per_match);
        const hasCorrectedRates = opponentStrength.status === "estimated"
          && [correctedHomeAttack, correctedAwayDefence, correctedAwayAttack, correctedHomeDefence, leagueHomeAverage, leagueAwayAverage].every(Number.isFinite)
          && leagueHomeAverage > 0 && leagueAwayAverage > 0;
        const correctedLambdaHome = hasCorrectedRates ? correctedHomeAttack * correctedAwayDefence / leagueHomeAverage : NaN;
        const correctedLambdaAway = hasCorrectedRates ? correctedAwayAttack * correctedHomeDefence / leagueAwayAverage : NaN;
        const correctedLambdaTotal = hasCorrectedRates ? correctedLambdaHome + correctedLambdaAway : NaN;
        const correctedXgHome = Number.isFinite(correctedLambdaHome) ? formatLambda(correctedLambdaHome) : "Indisponible";
        const correctedXgAway = Number.isFinite(correctedLambdaAway) ? formatLambda(correctedLambdaAway) : "Indisponible";
        const correctedXgTotal = Number.isFinite(correctedLambdaTotal) ? formatLambda(correctedLambdaTotal) : "Indisponible";
        const opponentWarnings = Array.isArray(opponentStrength.warnings) ? opponentStrength.warnings : [];
        const renderLowSampleOpponents = (teamData, teamName) => {
          const lowSample = Array.isArray(teamData?.low_sample_opponents) ? teamData.low_sample_opponents : [];
          if (!lowSample.length) return "";
          return '<div style="margin-top:8px;padding:9px 10px;border-radius:8px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;font-size:.69rem;line-height:1.5"><b style="display:block;margin-bottom:4px">Historique pré-match inférieur à 3 matchs :</b>' +
            lowSample.map(item => escape(item.team || teamName || "Équipe") + " : " + Number(item.team_matches_before_match || 0) + " match(s) · adversaire " + escape(item.opponent || "inconnu") + " : " + Number(item.opponent_matches_before_match || 0) + " match(s)").join(" · ") +
            '<br>Signalement uniquement : aucun changement de coefficient.</div>';
        };
        const opponentWarningHtml = [
          renderLowSampleOpponents(opponentStrength.home, match.home_team || "Domicile"),
          renderLowSampleOpponents(opponentStrength.away, match.away_team || "Extérieur"),
          opponentStrength.low_sample_warning
            ? '<div class="opponent-weighted-lambda-warning">' + opponentWarnings.map(item => escape(item.message || (item.team + " : moins de 3 matchs joués."))).join(" ") + '</div>'
            : ""
        ].filter(Boolean).join("");
        const opponentStrengthPanel = '<style>.opponent-strength-calculation-toggle::before{content:"+"}.opponent-strength-calculation[open] .opponent-strength-calculation-toggle::before{content:"−"}</style>' +
          '<details class="lambda-calculation-details opponent-strength-calculation" style="margin:12px 10px 0;padding:0;border:1px solid #d7e3ef;border-radius:11px;background:linear-gradient(180deg,#f8fbff 0%,#ffffff 100%);color:#334b63;overflow:hidden">' +
          '<summary style="display:flex;align-items:center;gap:8px;padding:12px 13px;cursor:pointer;list-style:none;font-size:.82rem;font-weight:750;color:#234e78">' +
          '<span aria-hidden="true" style="display:inline-flex;align-items:center;justify-content:center;width:25px;height:25px;border-radius:7px;background:#e5eff9;color:#285985;font-size:.9rem">ƒ</span>' +
          '<span style="flex:1">λ corrigés selon la force des adversaires</span>' +
          '<span style="font-size:.68rem;font-weight:650;padding:4px 7px;border-radius:20px;background:#e8f2fb;color:#315f87">Calcul indépendant</span>' +
          '<span class="opponent-strength-calculation-toggle" aria-hidden="true" style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;background:#e8f0f8;color:#315f87;font-size:1.15rem;font-weight:700;line-height:1"></span></summary>' +
          '<div style="padding:0 12px 13px;font-size:.76rem;line-height:1.5">' +
          (hasCorrectedRates ? '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:9px;margin-top:2px">' +
            '<div style="padding:11px;border:1px solid #dce8f3;border-radius:9px;background:#fff">' +
              '<div style="font-size:.7rem;font-weight:750;color:#315f87;margin-bottom:8px">⚽ λ DOMICILE</div>' +
              '<div style="display:grid;gap:6px">' +
                '<div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts marqués corrigée du recevant</span><div style="display:flex;align-items:center;gap:7px"><b style="font-size:1rem;color:#243f5b">' + formatLambda(correctedHomeAttack) + '</b><b style="font-size:.9rem;color:#9aabba">×</b></div></div>' +
                '<div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts encaissés corrigée du visiteur</span><div style="display:flex;align-items:center;gap:7px"><b style="font-size:1rem;color:#243f5b">' + formatLambda(correctedAwayDefence) + '</b><b style="font-size:.9rem;color:#9aabba">÷</b></div></div>' +
                '<div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts domicile compétition</span><b style="font-size:1rem;color:#243f5b">' + formatLambda(leagueHomeAverage) + '</b></div>' +
              '</div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding-top:8px;border-top:1px solid #e8eef5"><b style="color:#315f87">Résultat λ domicile</b><b style="font-size:1.15rem;color:#183f68">' + correctedXgHome + '</b></div>' +
            '</div>' +
            '<div style="padding:11px;border:1px solid #dce8f3;border-radius:9px;background:#fff">' +
              '<div style="font-size:.7rem;font-weight:750;color:#28715e;margin-bottom:8px">⚽ λ EXTÉRIEUR</div>' +
              '<div style="display:grid;gap:6px">' +
                '<div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts marqués corrigée du visiteur</span><div style="display:flex;align-items:center;gap:7px"><b style="font-size:1rem;color:#243f5b">' + formatLambda(correctedAwayAttack) + '</b><b style="font-size:.9rem;color:#9aabba">×</b></div></div>' +
                '<div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts encaissés corrigée du recevant</span><div style="display:flex;align-items:center;gap:7px"><b style="font-size:1rem;color:#243f5b">' + formatLambda(correctedHomeDefence) + '</b><b style="font-size:.9rem;color:#9aabba">÷</b></div></div>' +
                '<div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts extérieur compétition</span><b style="font-size:1rem;color:#243f5b">' + formatLambda(leagueAwayAverage) + '</b></div>' +
              '</div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding-top:8px;border-top:1px solid #e8eef5"><b style="color:#28715e">Résultat λ extérieur</b><b style="font-size:1.15rem;color:#1c6b56">' + correctedXgAway + '</b></div>' +
            '</div>' +
          '</div>' +
          '<div style="margin-top:10px;padding:10px 11px;border-radius:9px;background:#edf4fb;display:flex;justify-content:space-between;align-items:center;gap:10px"><span><b style="display:block;color:#315477">λ total corrigé</b><span style="font-size:.69rem;color:#6b8196">λ domicile + λ extérieur</span></span><b style="font-size:1.25rem;color:#245b91">' + correctedXgTotal + '</b></div>' : '<div style="margin-top:9px;padding:9px 10px;border-radius:8px;background:#f1f5f9;color:#60758a;font-size:.72rem">λ corrigés indisponibles : moyennes corrigées ou références de compétition manquantes.</div>') +
          opponentWarningHtml +
          '<div style="margin-top:12px">' +
            '<div style="font-size:.76rem;font-weight:750;color:#315477;margin:0 0 7px">Échantillons des équipes</div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:9px">' +
              '<div style="padding:10px;border:1px solid #dce5ed;border-radius:9px;background:#fff">' +
                '<div style="font-size:.65rem;color:#71849a">RECEVANT · À DOMICILE</div>' +
                '<b style="display:block;font-size:1.05rem;color:#294660">' + (Number.isFinite(Number(opponentStrength.home?.played)) ? Number(opponentStrength.home.played) : homeVenueCount) + ' / 5</b>' +
                '<div style="font-size:.67rem;color:#71849a">Matchs retenus, les plus récents</div>' +
              '</div>' +
              '<div style="padding:10px;border:1px solid #dce5ed;border-radius:9px;background:#fff">' +
                '<div style="font-size:.65rem;color:#71849a">VISITEUR · À L’EXTÉRIEUR</div>' +
                '<b style="display:block;font-size:1.05rem;color:#294660">' + (Number.isFinite(Number(opponentStrength.away?.played)) ? Number(opponentStrength.away.played) : awayVenueCount) + ' / 5</b>' +
                '<div style="font-size:.67rem;color:#71849a">Matchs retenus, les plus récents</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div style="margin-top:13px">' +
            '<div style="font-size:.76rem;font-weight:750;color:#315477;margin:0 0 7px">Référence de la compétition</div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">' +
              '<div style="padding:10px;border:1px solid #dce5ed;border-radius:9px;background:#fff">' +
                '<div style="font-size:.65rem;color:#71849a">MATCHS TERMINÉS RETENUS</div>' +
                '<b style="display:block;font-size:1.05rem;color:#294660">' + xgCompetitionMatches + '</b>' +
                '<div style="font-size:.67rem;color:#71849a">80 derniers matchs maximum · même saison</div>' +
                '<div style="font-size:.65rem;font-weight:700;color:#28715e;margin-top:5px">' + (xgCompetitionMatches >= 80 ? 'Référence complète · 80 matchs' : xgCompetitionMatches >= 50 ? 'Référence correcte · 50 à 79 matchs' : xgCompetitionMatches >= 30 ? 'Référence limitée · 30 à 49 matchs' : 'Historique disponible utilisé') + '</div>' +
              '</div>' +
              '<div style="padding:10px;border:1px solid #dce5ed;border-radius:9px;background:#fff">' +
                '<div style="font-size:.65rem;color:#71849a">MOYENNE DOMICILE</div>' +
                '<b style="display:block;font-size:1.05rem;color:#294660">' + formatLambda(leagueHomeAverage) + '</b>' +
                '<div style="font-size:.67rem;color:#71849a">Buts par match</div>' +
              '</div>' +
              '<div style="padding:10px;border:1px solid #dce5ed;border-radius:9px;background:#fff">' +
                '<div style="font-size:.65rem;color:#71849a">MOYENNE EXTÉRIEUR</div>' +
                '<b style="display:block;font-size:1.05rem;color:#294660">' + formatLambda(leagueAwayAverage) + '</b>' +
                '<div style="font-size:.67rem;color:#71849a">Buts par match</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div style="margin-top:9px;padding:9px 10px;border-radius:8px;background:#f1f5f9;color:#60758a;font-size:.69rem;line-height:1.55">' +
          '<b style="color:#48627b">Périmètre du calcul</b><br>' +
          '• Moteur Python V2 : minimum requis de 1 match par équipe et de 1 match de compétition.<br>' +
          '• Cibles conservées : jusqu’aux 5 derniers matchs par équipe (domicile pour le recevant, extérieur pour le visiteur) et aux 80 derniers matchs de compétition.<br>' +
          '• Matchs de la même compétition et de la même saison, terminés strictement avant le coup d’envoi du match analysé.<br>' +
          '• Pour chaque match historique, le PPM de l’équipe et celui de son adversaire sont calculés à cette date à partir de tous les matchs antérieurs de la saison.<br>' +
          '• Les buts marqués et encaissés sont corrigés selon l’écart de PPM, puis moyennés.<br>' +
          '• Sous 3 matchs antérieurs, un avertissement de fiabilité du PPM est affiché sans modifier les coefficients. Si l’équipe ou son adversaire n’a aucun match antérieur, les coefficients de ce match restent neutres (1,00).<br>' +
          '• Les références moyennes de la compétition restent celles du calcul λ de base.<br>' +
          '• Interface : fiabilité globale déterminée par le plus faible des trois échantillons (recevant à domicile, visiteur à l’extérieur, compétition).<br>' +
          '• Calcul indépendant ; résultats non utilisés par les moteurs O15, O25 et BTTS.<br>' +
          '• Modèle expérimental, non calibré.<br>' +
          '<b style="display:block;color:#48627b;margin-top:8px">Barème des corrections selon l’écart de PPM</b>' +
          '<span>Écart = PPM de l’adversaire − PPM de l’équipe étudiée.</span>' +
          '<div style="overflow-x:auto;margin-top:5px"><table style="width:100%;border-collapse:collapse;font-size:.66rem;text-align:center">' +
          '<thead><tr style="color:#48627b"><th style="padding:4px;text-align:left">Force adverse</th><th style="padding:4px">Écart de PPM</th><th style="padding:4px">Buts marqués</th><th style="padding:4px">Buts encaissés</th></tr></thead>' +
          '<tbody>' +
          '<tr><td style="padding:4px;text-align:left">Très faible</td><td>≤ −0,50</td><td>× 0,80</td><td>× 1,20</td></tr>' +
          '<tr><td style="padding:4px;text-align:left">Faible</td><td>−0,50 < Δ ≤ −0,20</td><td>× 0,90</td><td>× 1,10</td></tr>' +
          '<tr><td style="padding:4px;text-align:left">Moyenne</td><td>−0,20 < Δ < +0,20</td><td>× 1,00</td><td>× 1,00</td></tr>' +
          '<tr><td style="padding:4px;text-align:left">Forte</td><td>+0,20 ≤ Δ < +0,50</td><td>× 1,10</td><td>× 0,90</td></tr>' +
          '<tr><td style="padding:4px;text-align:left">Très forte</td><td>≥ +0,50</td><td>× 1,20</td><td>× 0,80</td></tr>' +
          '</tbody></table></div>' +
          '<b style="display:block;color:#48627b;margin-top:8px">Formules des moyennes corrigées</b>' +
          '<div style="padding:6px 8px;background:#fff;border:1px solid #dce5ed;border-radius:6px;margin-top:4px">' +
          'Buts marqués corrigés = Σ (buts marqués × coefficient marqué) ÷ nombre de matchs retenus.<br>' +
          'Buts encaissés corrigés = Σ (buts encaissés × coefficient encaissé) ÷ nombre de matchs retenus.</div>' +
          '<b style="display:block;color:#48627b;margin-top:8px">Formules des λ corrigés</b>' +
          '<div style="padding:6px 8px;background:#fff;border:1px solid #dce5ed;border-radius:6px;margin-top:4px">' +
          'λ domicile corrigé = (attaque corrigée du recevant × défense corrigée du visiteur) ÷ moyenne buts domicile de la compétition.<br>' +
          'λ extérieur corrigé = (attaque corrigée du visiteur × défense corrigée du recevant) ÷ moyenne buts extérieur de la compétition.<br>' +
          'λ total corrigé = λ domicile corrigé + λ extérieur corrigé.</div></div></div></details>';
        const teamQualityRank = count => count >= 5 ? 4 : count >= 3 ? 3 : count >= 2 ? 2 : count >= 1 ? 1 : 0;
        const competitionQualityRank = count => count >= 80 ? 4 : count >= 50 ? 3 : count >= 30 ? 2 : count >= 10 ? 1 : 0;
        const overallLambdaQualityRank = Math.min(
          teamQualityRank(homeVenueCount),
          teamQualityRank(awayVenueCount),
          competitionQualityRank(xgCompetitionMatches)
        );
        const lambdaQualityLabels = ["Très faible", "Faible", "Moyenne", "Bonne", "Référence complète"];
        const lambdaCompetitionQuality = "Fiabilité globale : " + lambdaQualityLabels[overallLambdaQualityRank];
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
                <div style="display:block;width:100%;margin-top:9px;text-align:center;font-size:.72rem;line-height:1.4;color:var(--text-secondary,#64748b)">Échantillon : ${Number(xgSamples.home_venue || 0)}/5 matchs domicile · ${Number(xgSamples.away_venue || 0)}/5 matchs extérieur · compétition : ${xgCompetitionMatches}/80</div>
                <style>.lambda-calculation-toggle{background:none!important}.lambda-calculation-details .lambda-calculation-toggle::before{content:"+"}.lambda-calculation-details[open] .lambda-calculation-toggle::before{content:"−"}</style>
                <details class="lambda-calculation-details" style="margin:12px 10px 0;padding:0;border:1px solid #d7e3ef;border-radius:11px;background:linear-gradient(180deg,#f8fbff 0%,#ffffff 100%);color:#334b63;overflow:hidden">
                  <summary style="display:flex;align-items:center;gap:8px;padding:12px 13px;cursor:pointer;list-style:none;font-size:.82rem;font-weight:750;color:#234e78">
                    <span aria-hidden="true" style="display:inline-flex;align-items:center;justify-content:center;width:25px;height:25px;border-radius:7px;background:#e5eff9;color:#285985;font-size:.9rem">ƒ</span>
                    <span style="flex:1">Comprendre le calcul des λ</span>
                    <span style="font-size:.68rem;font-weight:650;padding:4px 7px;border-radius:20px;background:#e8f2fb;color:#315f87">Calcul central de base</span>
                    <span class="lambda-calculation-toggle" aria-hidden="true" style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;background:#e8f0f8;color:#315f87;font-size:1.15rem;font-weight:700;line-height:1"></span>
                  </summary>
                  <div style="padding:0 12px 13px;font-size:.76rem;line-height:1.5">
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:9px;margin-top:2px">
                      <div style="padding:11px;border:1px solid #dce8f3;border-radius:9px;background:#fff">
                        <div style="font-size:.7rem;font-weight:750;color:#315f87;margin-bottom:8px">⚽ λ DOMICILE</div>
                        <div style="display:grid;gap:6px">
                          <div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts marqués du recevant</span><div style="display:flex;align-items:center;gap:7px"><b style="font-size:1rem;color:#243f5b">${formatLambda(homeAttack)}</b><b style="font-size:.9rem;color:#9aabba">×</b></div></div>
                          
                          <div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts encaissés du visiteur</span><div style="display:flex;align-items:center;gap:7px"><b style="font-size:1rem;color:#243f5b">${formatLambda(awayDefence)}</b><b style="font-size:.9rem;color:#9aabba">÷</b></div></div>
                          
                          <div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts domicile compétition</span><b style="font-size:1rem;color:#243f5b">${formatLambda(leagueHomeAverage)}</b></div>
                        </div>
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding-top:8px;border-top:1px solid #e8eef5"><b style="color:#315f87">Résultat λ domicile</b><b style="font-size:1.15rem;color:#183f68">${xgHome}</b></div>
                      </div>
                      <div style="padding:11px;border:1px solid #dce8f3;border-radius:9px;background:#fff">
                        <div style="font-size:.7rem;font-weight:750;color:#28715e;margin-bottom:8px">⚽ λ EXTÉRIEUR</div>
                        <div style="display:grid;gap:6px">
                          <div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts marqués du visiteur</span><div style="display:flex;align-items:center;gap:7px"><b style="font-size:1rem;color:#243f5b">${formatLambda(awayAttack)}</b><b style="font-size:.9rem;color:#9aabba">×</b></div></div>
                          <div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts encaissés du recevant</span><div style="display:flex;align-items:center;gap:7px"><b style="font-size:1rem;color:#243f5b">${formatLambda(homeDefence)}</b><b style="font-size:.9rem;color:#9aabba">÷</b></div></div>
                          <div><span style="display:block;color:#71849a;font-size:.67rem">Moyenne buts extérieur compétition</span><b style="font-size:1rem;color:#243f5b">${formatLambda(leagueAwayAverage)}</b></div>
                        </div>
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding-top:8px;border-top:1px solid #e8eef5"><b style="color:#28715e">Résultat λ extérieur</b><b style="font-size:1.15rem;color:#1c6b56">${xgAway}</b></div>
                      </div>
                    </div>
                    <div style="margin-top:10px;padding:10px 11px;border-radius:9px;background:#edf4fb;display:flex;justify-content:space-between;align-items:center;gap:10px">
                      <span><b style="display:block;color:#315477">λ total</b><span style="font-size:.69rem;color:#6b8196">λ domicile + λ extérieur</span></span>
                      <b style="font-size:1.25rem;color:#245b91">${xgTotal}</b>
                    </div>
                    <div style="margin-top:12px;font-weight:750;font-size:.75rem;color:#315477">Échantillons des équipes</div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:7px;margin-top:6px">
                      <div style="padding:9px 10px;border:1px solid #e1eaf2;border-radius:8px;background:#fff">
                        <span style="display:block;color:#71849a;font-size:.67rem">RECEVANT · À DOMICILE</span>
                        <b style="font-size:1.05rem;color:#294c6d">${homeVenueCount} / 5</b>
                        <span style="display:block;color:#71849a;font-size:.68rem">Matchs retenus, les plus récents</span>
                      </div>
                      <div style="padding:9px 10px;border:1px solid #e1eaf2;border-radius:8px;background:#fff">
                        <span style="display:block;color:#71849a;font-size:.67rem">VISITEUR · À L’EXTÉRIEUR</span>
                        <b style="font-size:1.05rem;color:#294c6d">${awayVenueCount} / 5</b>
                        <span style="display:block;color:#71849a;font-size:.68rem">Matchs retenus, les plus récents</span>
                      </div>
                    </div>
                    <div style="margin-top:12px;font-weight:750;font-size:.75rem;color:#315477">Référence de la compétition</div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:7px;margin-top:6px">
                      <div style="padding:9px 10px;border:1px solid #e1eaf2;border-radius:8px;background:#fff">
                        <span style="display:block;color:#71849a;font-size:.67rem">MATCHS TERMINÉS RETENUS</span>
                        <b style="font-size:1.05rem;color:#294c6d">${xgCompetitionMatches}</b>
                        <span style="display:block;color:#71849a;font-size:.68rem">80 derniers matchs maximum · même saison</span>
                        <span style="display:block;margin-top:4px;font-size:.68rem;font-weight:700;color:${overallLambdaQualityRank >= 3 ? "#28715e" : "#b7791f"}">${lambdaCompetitionQuality}</span>
                      </div>
                      <div style="padding:9px 10px;border:1px solid #e1eaf2;border-radius:8px;background:#fff">
                        <span style="display:block;color:#71849a;font-size:.67rem">MOYENNE DOMICILE</span>
                        <b style="font-size:1.05rem;color:#294c6d">${formatLambda(leagueHomeAverage)}</b>
                        <span style="display:block;color:#71849a;font-size:.68rem">Buts par match</span>
                      </div>
                      <div style="padding:9px 10px;border:1px solid #e1eaf2;border-radius:8px;background:#fff">
                        <span style="display:block;color:#71849a;font-size:.67rem">MOYENNE EXTÉRIEUR</span>
                        <b style="font-size:1.05rem;color:#294c6d">${formatLambda(leagueAwayAverage)}</b>
                        <span style="display:block;color:#71849a;font-size:.68rem">Buts par match</span>
                      </div>
                    </div>
                    <div style="margin-top:9px;padding:9px 10px;border-radius:8px;background:#f1f5f9;color:#60758a;font-size:.69rem;line-height:1.55">
                      <b style="color:#48627b">Périmètre du calcul</b><br>
                      • Matchs de la même compétition et de la même saison.<br>
                      • Matchs terminés strictement avant le coup d’envoi du match analysé.<br>
                      • Équipes : jusqu’aux 5 derniers matchs dans le lieu correspondant, recherchés sur toute la saison, indépendamment de la fenêtre des 80.<br>
                      • Compétition : jusqu’aux 80 derniers matchs terminés de la même saison.<br>
                      • Calcul autorisé dès 1 match disponible pour chaque équipe et 1 match pour la compétition.<br>
                      • Échantillons cibles : 5 matchs par équipe et 80 matchs de compétition.<br>
                      • Fiabilité globale déterminée par l'échantillon le plus faible (équipes ou compétition).<br>
                      • Calcul effectué par le moteur Python V2 à partir des scores historiques.<br>
                      • Modèle expérimental, non calibré.
                    </div>
                  </div>
                </details>
              ` : `
                <div style="font-size:.9rem;color:var(--text-secondary,#64748b)">Estimation indisponible — historique pré-match insuffisant.</div>
              `}
              ${opponentStrengthPanel}
            </div>
    </section>
            <div class="match-detail-accordions" aria-label="Données détaillées du match">
              <details class="match-detail-accordion" name="match-detail">
                <summary><span class="match-detail-accordion-icon">${detailTabs[0].icon}</span><span>Vue d'ensemble</span><span class="match-detail-accordion-chevron" aria-hidden="true">⌄</span></summary>
                <div class="match-detail-accordion-body" data-detail-panel="overview">Chargement des données…</div>
              </details>
              <details class="match-detail-accordion" name="match-detail">
                <summary><span class="match-detail-accordion-icon">⚖️</span><span>Pronostics 1X2</span><span class="match-detail-accordion-chevron" aria-hidden="true">⌄</span></summary>
                <div class="match-detail-accordion-body" data-detail-panel="one-x-two"><p class="history-loading">Chargement du pronostic 1X2…</p></div>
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
