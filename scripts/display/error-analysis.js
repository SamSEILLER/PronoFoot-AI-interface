(() => {
  "use strict";
  const RESULTS_URL = "./data/error-analysis-results.json";
  const HISTORY_URL = "./data/error-analysis-history.json";
  const root = document.getElementById("error-analysis-content");
  const status = document.getElementById("error-analysis-status");
  if (!root || !status) return;

  const esc = (value) => String(value ?? "—").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const fmt = (value, suffix = "") => value == null || value === "" || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(2).replace(".", ",") + suffix;
  const pct = (value) => value == null ? "—" : fmt(value, " %");
  const date = (value) => {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? "—" : new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris"
    }).format(parsed);
  };
  const table = (headers, rows, empty = "Aucune donnée disponible.") => {
    if (!rows.length) return '<p class="ea-empty">' + esc(empty) + '</p>';
    return '<div class="ea-table-wrap"><table class="ea-table"><thead><tr>' +
      headers.map((h) => "<th>" + esc(h) + "</th>").join("") +
      '</tr></thead><tbody>' + rows.join("") + "</tbody></table></div>";
  };
  const tr = (cells) => "<tr>" + cells.map((cell) => "<td>" + cell + "</td>").join("") + "</tr>";
  const section = (title, id, body) => '<details class="ea-section" id="' + id + '"><summary>' + esc(title) + '</summary><div class="ea-section-body">' + body + "</div></details>";

  Promise.all([
    fetch(RESULTS_URL, { cache: "no-store" }).then((response) => {
      if (!response.ok) throw new Error("Fichier de synthèse introuvable (" + response.status + ")");
      return response.json();
    }),
    fetch(HISTORY_URL, { cache: "no-store" }).then((response) => {
      if (!response.ok) throw new Error("Historique des erreurs introuvable (" + response.status + ")");
      return response.json();
    })
  ]).then(([results, history]) => {
    const global = results.global || {};
    const quality = results.quality || {};
    const summary = results.summary_by_market_engine || {};
    const marketNames = { o15: "O1.5", o25: "O2.5", btts: "BTTS" };
    const engineNames = { v1: "V1", v2: "V2", v2_1: "V2.1", v2_2: "V2.2", v2_3: "V2.3", poisson_v2: "Poisson V2" };
    status.textContent = "Actualisé le " + date(results.generated_at_utc);
    const cards = [
      ["Snapshots", global.snapshots],
      ["Évaluations", global.evaluated],
      ["Faux positifs", global.false_positives],
      ["Faux négatifs", global.false_negatives],
      ["NEUTRE", global.neutral]
    ];
    let html = '<div class="ea-updated">Données calculées depuis les snapshots pré-match. Les NEUTRE ne sont pas comptés comme des erreurs.</div>';
    html += '<div class="ea-kpis">' + cards.map(([label, value]) =>
      '<article class="ea-kpi"><span>' + esc(label) + '</span><strong>' + esc(value ?? 0) + '</strong></article>'
    ).join("") + "</div>";

    const marketRows = [];
    for (const [market, engines] of Object.entries(summary)) {
      for (const [engine, stat] of Object.entries(engines || {})) {
        marketRows.push(tr([
          esc(marketNames[market] || market), esc(engineNames[engine] || engine),
          esc(stat.snapshots), esc(stat.evaluated), esc(stat.decided), esc(stat.neutral),
          esc(stat.correct), pct(stat.accuracy_pct), esc(stat.false_positives), esc(stat.false_negatives)
        ]));
      }
    }
    const marketTable = table(["Marché", "Moteur", "Snapshots", "Évalués", "Décisions", "Neutres", "Corrects", "Réussite", "FP", "FN"], marketRows);

    const errors = Array.isArray(history.errors) ? history.errors : [];
    const errorRows = errors.slice(0, 100).map((row) => tr([
      esc(marketNames[row.market] || row.market), esc(engineNames[row.engine] || row.engine),
      esc((row.home_team || "—") + " – " + (row.away_team || "—")),
      esc(date(row.kickoff_utc)), '<strong class="' + (row.error_type === "FALSE_POSITIVE" ? "ea-fp" : "ea-fn") + '">' + esc(row.error_type === "FALSE_POSITIVE" ? "Faux positif" : "Faux négatif") + "</strong>",
      esc(row.forecast?.toUpperCase()), esc(row.actual_yes == null ? "—" : row.actual_yes ? "OUI" : "NON"),
      pct(row.probability_yes)
    ]));
    const errorTable = table(["Marché", "Moteur", "Match", "Coup d'envoi", "Erreur", "Pronostic", "Résultat", "P(OUI)"], errorRows,
      "Aucun faux positif ou faux négatif évalué.");
    const errorNote = errors.length > 100 ? '<p class="ea-note">100 erreurs les plus récentes affichées sur ' + errors.length + '.</p>' : "";

    const comparisonRows = [];
    for (const [market, comparisons] of Object.entries(results.paired_version_comparisons || {})) {
      for (const [pair, item] of Object.entries(comparisons || {})) {
        const [first, second] = pair.split("_vs_");
        comparisonRows.push(tr([
          esc(marketNames[market] || market), esc(engineNames[first] || first) + " vs " + esc(engineNames[second] || second),
          esc(item.paired_matches), esc(item.verdicts_changed), esc(item.first_correct) + " / " + esc(item.second_correct),
          pct(item.accuracy_delta_points)
        ]));
      }
    }
    const comparisonTable = table(["Marché", "Comparaison", "Matchs appariés", "Verdicts modifiés", "Corrects A / B", "Écart réussite B−A"], comparisonRows);

    const criterionRows = [];
    for (const [market, engines] of Object.entries(results.criterion_diagnostics || {})) {
      for (const [engine, criteria] of Object.entries(engines || {})) {
        for (const [criterion, statuses] of Object.entries(criteria || {})) {
          for (const [criterionStatus, stat] of Object.entries(statuses || {})) {
            criterionRows.push(tr([
              esc(marketNames[market] || market), esc(engineNames[engine] || engine),
              esc(criterion), esc(criterionStatus), esc(stat.evaluated), esc(stat.decided), pct(stat.accuracy_pct)
            ]));
          }
        }
      }
    }
    const criteriaTable = table(["Marché", "Moteur", "Critère", "État enregistré", "Évalués", "Décisions", "Réussite"], criterionRows);

    const calibrationRows = [];
    for (const [market, engines] of Object.entries(summary)) {
      for (const [engine, stat] of Object.entries(engines || {})) {
        const cal = stat.calibration || {};
        if (!cal.sample_size) continue;
        calibrationRows.push(tr([
          esc(marketNames[market] || market), esc(engineNames[engine] || engine),
          esc(cal.sample_size), fmt(cal.brier_score), fmt(cal.log_loss), esc(stat.sample_assessment || "—")
        ]));
      }
    }
    const calibrationTable = table(["Marché", "Moteur", "Échantillon", "Brier (↓)", "Log-loss (↓)", "Lecture de l’effectif"], calibrationRows,
      "Aucune probabilité exploitable et évaluée pour le moment.");
    const bins = [];
    for (const [market, engines] of Object.entries(summary)) {
      for (const [engine, stat] of Object.entries(engines || {})) {
        for (const bin of stat.calibration?.bins || []) {
          bins.push(tr([
            esc(marketNames[market] || market), esc(engineNames[engine] || engine),
            esc(bin.range), esc(bin.count), pct(bin.mean_probability_yes), pct(bin.observed_yes_pct), fmt(bin.gap_points, " pts"), esc(bin.sample_assessment || "—")
          ]));
        }
      }
    }
    const binsTable = table(["Marché", "Moteur", "Tranche P(OUI)", "N", "P moyenne", "OUI observé", "Écart", "Effectif"], bins,
      "Aucune tranche de calibration n'a encore un échantillon.");

    const limitations = Array.isArray(quality.limitations) ? quality.limitations : [];
    const alertRows = (Array.isArray(results.alerts) ? results.alerts : []).map((alert) => tr([
      '<strong class="' + (alert.severity === "warning" ? "ea-alert-warning" : "ea-alert-info") + '">' + esc(alert.severity === "warning" ? "À examiner" : "Information") + "</strong>",
      esc(marketNames[alert.market] || alert.market || "Global"), esc(engineNames[alert.engine] || alert.engine || "—"),
      esc(alert.code), esc(alert.message)
    ]));
    const alertsTable = table(["Niveau", "Marché", "Moteur", "Signal", "Détail"], alertRows, "Aucune alerte selon les seuils descriptifs configurés.");
    const qualityRows = [
      tr(["Archive spécialisée", esc(date(quality.specialized_archive_generated_at_utc))]),
      tr(["Archive Poisson", esc(date(quality.poisson_archive_generated_at_utc))]),
      tr(["Snapshots valides avant coup d'envoi", esc(quality.valid_pre_kickoff_snapshots)]),
      tr(["Évaluations de snapshots", esc(quality.evaluated)]),
      tr(["Snapshots en attente / sans résultat", esc(quality.pending_or_without_result)]),
      tr(["Horodatages invalides ou absents", esc(quality.invalid_or_missing_snapshot_timestamp)]),
      tr(["Snapshots anciens sans critères détaillés", esc(quality.legacy_snapshots_without_criterion_payload)]),
      tr(["Seuil d’interprétation descriptive", esc(quality.minimum_sample_for_interpretation)]),
      tr(["Minimum par tranche de calibration", esc(quality.minimum_calibration_bin_sample)]),
      tr(["Archive Poisson incluse", esc(quality.poisson_archive_included)])
    ];
    const warning = (quality.evaluated || 0) < 30
      ? '<p class="ea-warning">Échantillon global inférieur à 30 évaluations : les résultats sont exploratoires et ne permettent pas de conclure à une supériorité stable.</p>'
      : '<p class="ea-note">Les effectifs par marché et moteur doivent également être vérifiés avant toute conclusion.</p>';
    const legacyWarning = (quality.legacy_snapshots_without_criterion_payload || 0) > 0
      ? '<p class="ea-warning">' + esc(quality.legacy_snapshots_without_criterion_payload) + ' snapshots historiques ne conservent pas les critères détaillés. Pour ces matchs, le module ne peut pas attribuer une erreur à la fatigue, à la dynamique ou à la météo.</p>'
      : "";
    const qualityBody = warning + legacyWarning + alertsTable + table(["Contrôle", "Valeur"], qualityRows) +
      '<ul class="ea-limitations">' + limitations.map((item) => "<li>" + esc(item) + "</li>").join("") + "</ul>";

    root.innerHTML = html +
      section("1. Tableau de bord", "ea-dashboard", '<p>Vue globale de l'ensemble des marchés et moteurs analysés.</p>') +
      section("2. Analyse par marché et moteur", "ea-markets", marketTable) +
      section("3. Faux positifs et faux négatifs", "ea-errors", errorTable + errorNote) +
      section("4. Comparaison entre versions", "ea-comparisons", comparisonTable) +
      section("5. Analyse des critères", "ea-criteria", '<p class="ea-note">Analyse descriptive de la présence et des statuts archivés. Une association statistique ne démontre pas une causalité.</p>' + criteriaTable) +
      section("6. Calibration des probabilités", "ea-calibration", calibrationTable + binsTable + '<p class="ea-note">Les fréquences historiques V1 ne sont pas traitées comme des probabilités.</p>') +
      section("7. Qualité, alertes et limites", "ea-quality", qualityBody);
  }).catch((error) => {
    status.textContent = "Données non publiées";
    root.innerHTML = '<p class="ea-warning">L’analyse n’est pas encore disponible : ' + esc(error.message) +
      '. Vérifie que le workflow « Analyse rétrospective des erreurs » a terminé et publié ses deux fichiers JSON.</p>';
  });
})();
