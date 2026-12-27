# PronoFoot AI — interface

Interface web publique du projet Football Prediction Lab. Elle présente les matchs à venir, les détails d'une rencontre et les classements.

## Pages

- `index.html` — matchs à venir et fiche détaillée.
- `classements.html` — classements.
- `composition.html` — historique des instantanés de compositions PitchAPI J-7/J-2/J-1.\n- `history.html` — historique des pronostics archivés et mesure de leur résultat.
- `history.html#analysis-erreurs` — accordéon Analyse des erreurs : synthèse FP/FN, comparaison des versions, critères, calibration et qualité des données.

## Données consommées

Les fichiers JSON sont publiés dans `data/` par le moteur V2 ou synchronisés depuis celui-ci :

- `matches_future.json` — calendrier futur.
- `standings.json` — classements.
- `season-goals.json` — statistiques descriptives par équipe, compétition et saison.
- `goal-predictions.json` — estimations pré-match des buts attendus (λ).
- `recent-form.json`, `head-to-head.json` — forme et confrontations historiques.
- `odds_latest.json` — dernier relevé des cotes Unibet ; peut légitimement contenir zéro événement.
- `site-status.json` — fraîcheur, couverture et état des collectes.
- `prediction-engine-v1-1.json` — variante indépendante du V1, avec seuils normaux de 73 % (O15), 70 % (O25) et 70 % (BTTS), exceptions OUI conservées et verdict NON uniquement si les deux fréquences sont sous le complément du seuil normal ; les cas intermédiaires sont NEUTRES.
- `o15-v2-1-predictions.json` — O15 V2.1 : base O15 V2 + repos/fatigue, sans dynamique des équipes.
- `o15-v2-2-predictions.json` — O15 V2.2 : base O15 V2 + DYNAMIQUE DES ÉQUIPES uniquement, sans repos ni fatigue.
- `o15-v2-3-predictions.json` — O15 V2.3 : base O15 V2 + critère MÉTÉO uniquement ; diagnostic qualitatif sans ajustement de probabilité.
- `specialized-engine-history.json` — archives par marché et moteur V1, V2 et V3 Hist (λ corrigés), avec probabilités, seuils V3 Hist O1.5 70 % / O2.5 70 % / BTTS 65 %, diagnostics et scores finaux lorsqu'ils sont connus. V3.1 O2.5 est retiré.
- `error-analysis-results.json` et `error-analysis-history.json` — synthèse et détail des analyses rétrospectives des erreurs, publiés par le workflow du dépôt moteur.
- `o25-v2-2-predictions.json` — O25 V2.2 : base O25 V2 + DYNAMIQUE DES ÉQUIPES uniquement ; seuil O25 conservé à 70 %.
- `o25-v2-3-predictions.json` — O25 V2.3 : base O25 V2 + critère MÉTÉO uniquement ; diagnostic qualitatif sans ajustement, seuil O25 conservé à 70 %.
- `btts-v2-2-predictions.json` — BTTS V2.2 : base BTTS V2 + DYNAMIQUE DES ÉQUIPES uniquement ; seuil BTTS conservé à 70 %.
- `btts-v2-3-predictions.json` — BTTS V2.3 : base BTTS V2 + critère MÉTÉO uniquement ; diagnostic qualitatif sans ajustement, seuil BTTS conservé à 70 %.
- `compositions.json` — instantanés PitchAPI, listes de titulaires/remplaçants lorsqu'elles sont fournies et statuts explicites des données indisponibles.

## Fiche match

La fiche est rendue par `scripts/display/matches.js`. Elle présente les buts attendus disponibles et des panneaux repliables, dont Composition d'équipe avec les instantanés PitchAPI J-7/J-2/J-1 associés au match. Les statistiques de saison sont descriptives et ne doivent pas être présentées comme des probabilités prédictives. Les cotes ne sont affichées que lorsqu'elles sont réellement présentes dans le JSON.

## État des sources

L'indicateur de statut résume l'état technique et la fraîcheur des collectes. Un statut global « OK » ne garantit ni la présence de cotes pour chaque match ni l'exhaustivité des données. Consulter le détail du statut pour distinguer collecte réussie, absence de fixtures et couverture partielle.

## Développement

- Les changements de l'interface sont publiés sur `main`.
- Les données sont générées par le dépôt moteur privé `SamSEILLER/PronoFoot-AI-V2`.
- Le workflow central du moteur publie les JSON nécessaires à l'interface (calendrier, classements, forme, confrontations, analyses, cotes, météo, compositions et statut) vers ce dépôt.
- Les tests du moteur ne remplacent pas un contrôle navigateur de l'interface.


## Disponibilités joueurs — parcours ChatGPT

- `player-availability.html` — page manuelle pour charger `pending.json`, copier le paquet de recherche, coller directement la réponse JSON de ChatGPT dans une zone de texte, la contrôler, puis copier le JSON validé dans `data/player-availability/completed.json` du dépôt public.
- `scripts/display/player-availability.js` — validation navigateur du JSON collé.
- La page ne stocke aucun jeton GitHub et ne pousse pas directement vers un dépôt. Après validation, le JSON est collé manuellement dans `data/player-availability/completed.json` du dépôt public. Après le commit, lancer le workflow `Disponibilités joueurs — export et import ChatGPT` dans les Actions du dépôt moteur privé : il récupère ce fichier public, le valide, l'importe et historise les observations. Le même import public est aussi tenté lors de l'exécution quotidienne à 06:15 UTC.
\n\n## Historique des pronostics\n\n- `history.html` affiche les snapshots spécialisés O15/O25/BTTS, les résultats finaux et les taux de réussite, avec filtres marché, moteur, statut et saison. Les moteurs V2.2 et les variantes météo sont archivés et consultables ; les anciennes entrées génériques V2/V3 ont été retirées de l'index des versions.
- `history.html` intègre aussi le laboratoire comparatif : performances appariées par marché, ventilation par compétition/saison/mois, fiabilité des probabilités V2/V3 par bande et historique des versions moteur/archives.
- Les rapports sont publiés dans `data/backtest/` : `backtest-report.json`, `backtest-matches.json`, `backtest-predictions-by-market.json`, `archive-quality-audit.json` et `backtest-version-history.json`.\n- `data/prediction-history.json` initialise le schéma public de l'archive. Il est volontairement vide tant que le moteur n'enregistre pas de snapshots pré-match immuables.\n- Un pronostic ne doit être évalué que si sa prévision horodatée avant le coup d'envoi et le score final sont tous deux disponibles. Les anciennes prévisions ne seront pas reconstituées à partir des données actuelles.\n

Les moteurs de fréquences historiques V1 et V1.1 affichent désormais OUI / NEUTRE / NON. Les exceptions ne s'appliquent qu'au OUI ; le NON exige que les deux fréquences domicile/extérieur soient inférieures ou égales au complément du seuil normal. Les cas intermédiaires sont NEUTRES et les historiques insuffisants restent indisponibles.
