# Plan de modification — moteur V3 contextuel Over 1.5

## Objectif
V3 conserve la probabilité et le verdict JSON de V2 comme base, puis applique des règles contextuelles explicables pour produire un verdict prudent. V2 ne sera pas modifiée.

## Sources
- `data/over-under-v2-predictions.json` : probabilité OUI/NON et verdict V2 (source de base).
- `data/match-analytics.json` et diagnostic existant dans `scripts/display/matches.js` : dynamique équipe déjà calculée/affichée (points, buts, xG, xGA; comparaison 5 derniers vs 5 précédents).
- `data/recent-form.json` : matchs récents et dates par équipe/compétition, utilisé pour repos et charge. Couverture limitée à 5 matchs récents par compétition; les charges seront explicitement marquées comme couverture partielle.
- `matches_future.json` : match à analyser et coup d'envoi.

## Règles V3 initiales
1. Base : V2 OUI/NON et probabilités du JSON, seuil de décision 70 %.
2. Dynamique : réutiliser le diagnostic du panneau Stats équipes; ne pas recalculer une nouvelle dynamique V3. Les diagnostics sont orientés marché Over 1.5:
   - hausse offensive (buts/xG) = favorable;
   - baisse offensive = défavorable;
   - hausse buts encaissés/xGA = favorable au Over;
   - baisse buts encaissés/xGA = défavorable au Over;
   - signaux contradictoires = mixte; insuffisance = indisponible.
3. Repos/charge, seuils provisoires non validés :
   - 7+ jours repos: normal; 5–6: correct; 3–4: réduit; 0–2: très court.
   - matchs 7 jours: 0–1 faible, 2 modérée, 3+ élevée.
   - matchs 14 jours: 0–2 faible/modérée, 3 élevée, 4+ très élevée.
   - fatigue ne modifie pas directement la probabilité; elle est un facteur de prudence, car elle peut affecter attaque et défense dans des sens opposés.
4. Verdicts:
   - V2 NON: V3 conserve NON; aucun retournement automatique.
   - V2 OUI: conserve OUI sauf si les deux équipes ont une baisse offensive confirmée (diagnostic défavorable), auquel cas BOF.
   - OUI devient « OUI prudent » si contexte mixte ou repos réduit/très court.
   - « OUI renforcé » uniquement si dynamique globale favorable et repos normal; ce libellé est descriptif, ne hausse pas la probabilité.
   - contexte indisponible: verdict V2 conservé, afficher contexte incomplet.
5. Les règles sont heuristiques exploratoires, non calibrées ni validées par backtest. Aucun changement de probabilité ni retournement NON→OUI.

## Modifications prévues
- `scripts/display/matches.js`: V3 lit le marché Over 1.5 depuis le même index JSON que V2; expose les résultats du diagnostic équipe existant à V3; calcule repos/charge avec historique récent; affiche base V2, facteurs, limites de couverture, verdict V3.
- `index.html`: si nécessaire, ajustements CSS seulement après vérifier rendu; éviter de toucher styles existants si le panneau réutilise composants.
- Version du script dans `index.html`: incrémenter cache-busting après modification JS.

## Vérification
- Vérifier que V3 ne recalcule plus Poisson ni λ.
- Vérifier V2 inchangée.
- Contrôler absence de crash JS, correspondance match/équipes, données manquantes.
- Confirmer que repos/charge sont calculés avant le coup d'envoi et que la source de charge est signalée comme limitée.
- Test visuel manuel utilisateur après Ctrl+F5.
