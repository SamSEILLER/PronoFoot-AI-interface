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

---

# Documentation de l'implémentation actuelle — ajustement des probabilités V3

> Cette section décrit le code actuellement déployé. Les règles ci-dessous diffèrent du plan initial : V3 ajuste désormais les probabilités, et non uniquement le verdict.

## Probabilité de base

V3 lit le marché `over_1_5` dans `data/over-under-v2-predictions.json`, vérifie la compétition et la saison du match, puis reprend la probabilité OUI, la probabilité NON et le verdict V2. Si ces données ne sont pas valides, V3 est affiché indisponible. V2 n'est pas modifié.

## Dynamique des équipes réutilisée depuis « Stats équipes »

La dynamique est déjà calculée dans l'accordéon Stats équipes : comparaison des cinq matchs les plus récents avec les cinq précédents, selon la couverture. V3 réutilise ce diagnostic.

**Signal offensif :**
- Buts marqués / match : variation ≤ −0,25 = défavorable; ≥ +0,25 = favorable.
- xG / match : variation ≤ −0,20 = défavorable; ≥ +0,20 = favorable.
- Sinon : neutre.

**Signal défensif en faveur du Over :**
- Buts encaissés et xGA en hausse = favorable au Over.
- Buts encaissés et xGA en baisse = défavorable au Over.
- Variation absolue inférieure à 0,15 pour une métrique = neutre.
- Si les métriques sont contradictoires, le code retient favorable si au moins une est favorable; sinon défavorable si au moins une est défavorable; sinon neutre.

**Signal global d'une équipe :**
- Favorable : offense ou défense favorable, sans signal défavorable opposé.
- Défavorable : offense ou défense défavorable, sans signal favorable opposé.
- Mixte : offense et défense de sens opposé.
- Neutre : aucun signal directionnel.
- Indisponible : diagnostic absent ou données insuffisantes.

Les signaux mixtes, neutres et indisponibles contribuent 0 point.

## Barème dynamique

| Signal global par équipe | Ajustement |
|---|---:|
| Favorable | +2,50 points de pourcentage |
| Défavorable | −2,50 points |
| Mixte / neutre / indisponible | 0 |

Le cumul des deux équipes est borné entre −5 et +5 points.

## Repos et charge

V3 utilise les dates de l'historique disponibles avant le coup d'envoi et calcule le repos en jours ainsi que les matchs sur 7 et 14 jours.

| Classification | Condition (au moins une) |
|---|---|
| Fatigue élevée | repos ≤ 2 jours, ou 3+ matchs sur 7 jours, ou 4+ sur 14 jours |
| Fatigue réduite | repos ≤ 4 jours, ou 2+ matchs sur 7 jours, ou 3+ sur 14 jours, sans critère élevé |
| Normal | autres cas avec données |
| Indisponible | historique ou date de coup d'envoi manquant |

| Fatigue par équipe | Ajustement |
|---|---:|
| Élevée | −1,50 point |
| Réduite | −0,75 point |
| Normal / indisponible | 0 |

Le cumul fatigue des deux équipes est borné entre −3 et 0 points. L'historique est partiel (limité à cinq matchs récents par compétition dans la source utilisée); il peut sous-estimer la charge.

## Ajustement final et formules

Tous les ajustements sont des **points de pourcentage** (addition directe), pas des multiplicateurs.

`A = clamp(ajustement dynamique + ajustement fatigue, −8, +8)`

`P_V3(OUI) = clamp(P_V2(OUI) + A, 1, 99)`

`P_V3(NON) = 100 − P_V3(OUI)`

La probabilité NON est le complément de OUI, pour garantir une somme de 100 %. L'ajustement final est limité à ±8 points.

## Exemple

V2 : OUI 74,52 %, NON 25,48 %.

- Domicile favorable : +2,50.
- Extérieur défavorable : −2,50.
- Fatigue domicile réduite : −0,75.
- Fatigue extérieur normale : 0.

Dynamique = 0; fatigue = −0,75; ajustement total = −0,75 point.

V3 OUI = 74,52 − 0,75 = **73,77 %**.
V3 NON = 100 − 73,77 = **26,23 %**.

## Verdicts V3

Seuil de décision : 70 %.

- Base V2 OUI : si les deux équipes ont une dynamique offensive défavorable et que V3 descend sous 70 %, le verdict devient **BOF**. Sinon, ajustement négatif = **OUI prudent**; positif = **OUI renforcé**; nul = **OUI conservé**.
- Base V2 NON : si V3 atteint 70 %, libellé **OUI (V3)**; ajustement négatif = **NON renforcé**; positif sans atteindre 70 % = **NON prudent**; nul = **NON conservé**.

Le verdict est descriptif et ne garantit aucun résultat. Le passage NON→OUI par ajustement heuristique est possible dans le code, mais doit être particulièrement contrôlé en validation historique.

## Statut scientifique et limites

Les coefficients ne sont pas entraînés ni calibrés. Ils sont des choix exploratoires. Les critères peuvent être corrélés et provoquer un double comptage (dynamique offensive/défensive et fatigue). L'historique de repos est partiel.

Avant de considérer V3 comme fiable, effectuer un backtest chronologique sans fuite de données, comparer V2 et V3 (Brier Score, Log Loss, calibration, résultats par tranche de probabilités et par compétition), estimer les coefficients sur le train seulement et les figer sur la période test. V2 doit rester la baseline.

**Conclusion : V3 modifie maintenant réellement la probabilité affichée; ces probabilités restent expérimentales et ne sont pas encore calibrées.**
