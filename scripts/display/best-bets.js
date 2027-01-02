/* Étiquette « Meilleurs paris du jour » : +1,5 but, +2,5 buts et BTTS oui.
   Probabilité retenue = moyenne entre V5 (sinon V4 Lissé) et la cote Unibet sans sa marge.
   V5 décide s'il a des données d'absences ; sinon il est ignoré et V4 Lissé décide seul.
   Ce moteur doit dire OUI, et ni V2 ni V3 ne doit dire NON. Les petites cotes sont gardées.
   Valeur = probabilité retenue × cote − 1, utilisée pour classer les paris. Un pari par match, trois au maximum. */
(() => {
  "use strict";
  const STAKES = [20, 50, 100];
  const MAX_BETS = 3;
  // Mêmes seuils OUI que les cartes V4 et V5 de matches.js.
  const YES_THRESHOLDS = { o15: 70, o25: 70, btts: 65 };
  const box = document.getElementById("bestBets");
  if (!box) return;

  const load = (name) => fetch("./data/" + name + ".json?v=" + Date.now(), { cache: "no-store" })
    .then((response) => { if (!response.ok) throw new Error(name + " HTTP " + response.status); return response.json(); });
  const parisDay = (date) => date.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const number = (value, digits) => value.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

  const prices = (event, name, line) => {
    const odds = (event.markets || []).find((market) => market.name === name)?.odds || [];
    const row = line === null ? odds[0] : odds.find((item) => Number(item.hdp) === line);
    const yes = Number(line === null ? row?.yes : row?.over);
    const no = Number(line === null ? row?.no : row?.under);
    return yes > 1 && no > 1 ? { yes, no } : null;
  };

  const bestBet = (event, markets, refused) => [
    ["o15", "+1,5 but", prices(event, "Totals", 1.5)],
    ["o25", "+2,5 buts", prices(event, "Totals", 2.5)],
    ["btts", "BTTS oui", prices(event, "Both Teams To Score", null)],
  ].flatMap(([key, label, price]) => {
    const enginePct = Number(markets?.[key]?.probability_yes);
    if (!price || !(enginePct >= YES_THRESHOLDS[key]) || refused(key)) return [];
    const engine = enginePct / 100;
    const market = (1 / price.yes) / (1 / price.yes + 1 / price.no);
    const probability = (engine + market) / 2;
    return [{ event, label, odds: price.yes, probability, value: probability * price.yes - 1 }];
  }).sort((a, b) => b.value - a.value)[0];

  const render = (bets, message) => {
    const title = document.createElement("strong");
    title.textContent = "🎯 Meilleurs paris du jour";
    const nodes = [title];
    if (!bets.length) {
      const empty = document.createElement("span");
      empty.className = "best-bets-empty";
      empty.textContent = message;
      nodes.push(empty);
    }
    bets.forEach((bet) => {
      const chip = document.createElement("span");
      chip.className = "best-bets-chip";
      const pick = document.createElement("b");
      pick.textContent = bet.label + " à " + number(bet.odds, 2);
      const time = new Date(bet.event.kickoff_utc).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
      chip.append(pick, " " + bet.event.home_team + " – " + bet.event.away_team + " · " + time);
      chip.title = "Probabilité retenue : " + number(bet.probability * 100, 1) + " % · Valeur : " + (bet.value >= 0 ? "+" : "") + number(bet.value * 100, 1) + " %";
      const gains = document.createElement("small");
      gains.className = "best-bets-gains";
      gains.textContent = "Bénéfice si gagné : " + STAKES.map((stake) => stake + " € → +" + number(stake * (bet.odds - 1), 2) + " €").join(" · ");
      chip.append(gains);
      nodes.push(chip);
    });
    const note = document.createElement("small");
    note.textContent = "En test, gain non garanti : si le pari est perdu, toute la mise est perdue";
    nodes.push(note);
    box.replaceChildren(...nodes);
    box.hidden = false;
  };

  Promise.all([load("odds_latest"), load("v4-smoothed-predictions"), load("v5-predictions").catch(() => null),
    load("v3-predictions"), load("o15-v2-predictions"), load("o25-v2-predictions"), load("btts-v2-predictions")])
    .then(([odds, v4, v5, v3, o15V2, o25V2, bttsV2]) => {
      const v2 = { o15: o15V2, o25: o25V2, btts: bttsV2 };
      const absencesKnown = (match) => ["home", "away"].some((side) => ["checked_no_issue", "issues_found"].includes(match?.coverage?.[side]));
      const now = new Date();
      const events = (odds.events || []).filter((event) => {
        const kickoff = new Date(event.kickoff_utc);
        return kickoff > now && parisDay(kickoff) === parisDay(now);
      });
      const bets = events
        .map((event) => {
          const id = event.pitchapi_match_id;
          const v5Match = v5?.matches?.[id];
          const markets = absencesKnown(v5Match) && v5Match.markets?.o25 ? v5Match.markets : v4.matches?.[id]?.markets;
          const refused = (key) => v2[key].matches?.[id]?.selection === "NON" || v3.matches?.[id]?.markets?.[key]?.selection === "NON";
          return bestBet(event, markets, refused);
        })
        .filter(Boolean)
        .sort((a, b) => b.value - a.value)
        .slice(0, MAX_BETS);
      render(bets, events.length ? "Aucun pari retenu aujourd'hui" : "Aucun match à venir avec cotes aujourd'hui");
    })
    .catch((error) => {
      console.warn("Meilleurs paris du jour indisponibles :", error);
      render([], "Cotes ou pronostics indisponibles");
    });
})();
