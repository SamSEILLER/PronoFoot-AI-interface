/* Classement des paris du jour : +1,5 but, +2,5 buts et BTTS oui, un pari par match.
   V4 Lissé décide, corrigé par V5 quand les absences du match ont été recherchées.
   Ce moteur doit dire OUI, et ni V2 ni V3 ne doit dire NON. Les petites cotes sont gardées.
   Probabilité retenue = moyenne entre ce moteur et la cote Unibet sans sa marge.
   Valeur = probabilité retenue × cote − 1 : elle classe les matchs, du plus au moins intéressant. */
(() => {
  "use strict";
  const STAKES = [20, 50, 100];
  const VISIBLE = 5;
  // Mêmes seuils OUI que les cartes V4 et V5 de matches.js.
  const YES_THRESHOLDS = { o15: 70, o25: 70, btts: 65 };
  // Marge moyenne d'Unibet mesurée sur les 30 vraies cotes +1,5 but relevées.
  const O15_MARGIN = 1.075;
  const box = document.getElementById("bestBets");
  if (!box) return;

  const load = (name) => fetch("./data/" + name + ".json?v=" + Date.now(), { cache: "no-store" })
    .then((response) => { if (!response.ok) throw new Error(name + " HTTP " + response.status); return response.json(); });
  const parisDay = (date) => date.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const number = (value, digits) => value.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const signed = (value, digits) => (value >= 0 ? "+" : "−") + number(Math.abs(value), digits);

  const price = (yes, no) => {
    const a = Number(yes), b = Number(no);
    return a > 1 && b > 1 ? { odds: a, market: (1 / a) / (1 / a + 1 / b), estimated: false } : null;
  };
  const oddsOf = (event, name) => (event.markets || []).find((market) => market.name === name)?.odds || [];
  const totals = (event, line) => {
    const row = oddsOf(event, "Totals").find((item) => Number(item.hdp) === line);
    return row ? price(row.over, row.under) : null;
  };
  // Probabilité (Poisson) de dépasser une ligne en ,5 pour un total de buts attendu.
  const overLine = (lambda, line) => {
    let term = 1, sum = 1;
    for (let goals = 1; goals < line; goals++) { term *= lambda / goals; sum += term; }
    return 1 - Math.exp(-lambda) * sum;
  };
  // Odds-API transmet rarement la ligne 1,5 : on la déduit de la ligne 2,5 (sinon 3,5 ou 4,5).
  const estimatedO15 = (event) => {
    for (const line of [2.5, 3.5, 4.5]) {
      const known = totals(event, line);
      if (!known) continue;
      let low = 0.2, high = 9;
      for (let step = 0; step < 50; step++) {
        const middle = (low + high) / 2;
        if (overLine(middle, line) < known.market) low = middle; else high = middle;
      }
      const market = overLine(low, 1.5);
      return { odds: Math.max(1.01, Math.round(100 / (market * O15_MARGIN)) / 100), market, estimated: true };
    }
    return null;
  };

  const bestBet = (event, markets, refused) => {
    const btts = oddsOf(event, "Both Teams To Score")[0];
    return [
      ["o15", "+1,5 but", totals(event, 1.5) || estimatedO15(event)],
      ["o25", "+2,5 buts", totals(event, 2.5)],
      ["btts", "BTTS oui", btts ? price(btts.yes, btts.no) : null],
    ].flatMap(([key, label, known]) => {
      const engine = Number(markets?.[key]?.probability_yes);
      if (!(engine >= YES_THRESHOLDS[key]) || refused(key)) return [];
      const value = known ? (engine / 100 + known.market) / 2 * known.odds - 1 : null;
      return [{ event, label, engine, known, value }];
    }).sort(byInterest)[0];
  };
  // Sans cote, la valeur est inconnue : ces paris passent en dernier, du plus au moins probable.
  const byInterest = (a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || b.engine - a.engine;

  const element = (tag, css, text) => {
    const node = document.createElement(tag);
    if (css) node.className = css;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const row = (bet) => {
    const item = element("li", "best-bets-row");
    const time = new Date(bet.event.kickoff_utc).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
    const match = element("span", "best-bets-match");
    match.append(element("b", "", bet.event.home_team + " – " + bet.event.away_team), element("small", "", time));
    const pick = element("span", "best-bets-pick");
    pick.append(element("b", "", bet.label), element("small", "", bet.source + " : " + number(bet.engine, 0) + " %"));
    const odds = element("span", "best-bets-odds");
    const gains = element("span", "best-bets-gains");
    if (bet.known) {
      odds.append(element("b", "", (bet.known.estimated ? "≈ " : "") + number(bet.known.odds, 2)), element("small", "", bet.known.estimated ? "cote estimée" : "cote Unibet"));
      STAKES.forEach((stake) => gains.append(element("small", "", stake + " € → +" + number(stake * (bet.known.odds - 1), 2) + " €")));
    } else {
      odds.append(element("b", "", "?"), element("small", "", "cote inconnue"));
    }
    const value = element("span", "best-bets-value" + (bet.value >= 0 && bet.value !== null ? " is-good" : ""));
    value.append(element("b", "", bet.value === null ? "—" : signed(bet.value * 100, 1) + " %"), element("small", "", "valeur"));
    item.append(match, pick, odds, value, gains);
    return item;
  };

  const render = (bets, message) => {
    const head = element("div", "best-bets-head");
    head.append(element("strong", "", "🎯 Paris du jour, du plus au moins intéressant"));
    const nodes = [head];
    if (!bets.length) {
      head.append(element("span", "best-bets-empty", message));
    } else {
      const good = bets.filter((bet) => bet.value !== null && bet.value >= 0).length;
      head.append(element("span", "best-bets-empty", bets.length + (bets.length > 1 ? " matchs valides · " : " match valide · ")
        + (good ? good + (good > 1 ? " cotes paient" : " cote paie") + " assez" : "aucune cote ne paie assez aujourd'hui")));
      const list = element("ol", "best-bets-list");
      const rows = bets.map(row);
      rows.slice(VISIBLE).forEach((item) => { item.hidden = true; });
      list.append(...rows);
      nodes.push(list);
      if (rows.length > VISIBLE) {
        const more = element("button", "best-bets-more", "Voir les " + rows.length + " matchs");
        more.type = "button";
        more.setAttribute("aria-expanded", "false");
        more.addEventListener("click", () => {
          const open = more.getAttribute("aria-expanded") !== "true";
          rows.slice(VISIBLE).forEach((item) => { item.hidden = !open; });
          more.setAttribute("aria-expanded", String(open));
          more.textContent = open ? "Voir moins" : "Voir les " + rows.length + " matchs";
        });
        nodes.push(more);
      }
    }
    nodes.push(element("small", "best-bets-note", "Valeur négative = la cote ne paie pas assez. ≈ = cote estimée, à vérifier sur Unibet. Montants = bénéfice si gagné ; sinon toute la mise est perdue. En test, gain non garanti."));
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
      const bets = events.map((event) => {
        const id = event.pitchapi_match_id;
        const v5Match = v5?.matches?.[id];
        const useV5 = absencesKnown(v5Match) && Boolean(v5Match.markets?.o25);
        const refused = (key) => v2[key].matches?.[id]?.selection === "NON" || v3.matches?.[id]?.markets?.[key]?.selection === "NON";
        const bet = bestBet(event, useV5 ? v5Match.markets : v4.matches?.[id]?.markets, refused);
        return bet && { ...bet, source: useV5 ? "V5" : "V4" };
      }).filter(Boolean).sort(byInterest);
      render(bets, events.length ? "Aucun pari valide aujourd'hui" : "Aucun match à venir avec cotes aujourd'hui");
    })
    .catch((error) => {
      console.warn("Paris du jour indisponibles :", error);
      render([], "Cotes ou pronostics indisponibles");
    });
})();
