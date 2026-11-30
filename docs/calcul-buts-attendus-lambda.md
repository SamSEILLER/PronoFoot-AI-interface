# Calcul des buts attendus (λ) — Moteur V2

## Statut
Modèle expérimental, **non calibré**. Les formules décrivent les calculs effectivement utilisés dans le code.

## 1. Taux statistiques utilisés
Pour chaque équipe, les taux sont calculés dans la même compétition et la même saison, à partir des résultats terminés strictement antérieurs au match cible :
- **Attaque** : buts marqués par match dans le contexte domicile/extérieur correspondant.
- **Défense** : buts encaissés par match dans ce même contexte.

Sélection du contexte statistique :
1. statistiques dans le contexte de venue (domicile pour l'équipe qui joue à domicile, extérieur pour l'équipe qui joue à l'extérieur), si l'échantillon existe ;
2. sinon statistiques globales de l'équipe ;
3. sinon statistiques de la compétition dans ce contexte ;
4. sinon données indisponibles.

Les matchs ayant exactement la même heure de coup d'envoi sont snapshotés ensemble avant que leurs résultats ne soient intégrés : aucun match du même batch ni le match cible ne peut contaminer les statistiques pré-match.

## 2. Lambda de l'équipe à domicile
\[
\lambda_{dom} = \frac{Attaque_{dom, domicile}+Défense_{ext, extérieur}}{2}
\]
- Attaque domicile : moyenne de buts marqués par l'équipe à domicile sur ses matchs à domicile (ou fallback indiqué).
- Défense extérieure : moyenne de buts encaissés par l'équipe extérieure sur ses matchs à l'extérieur (ou fallback indiqué).

## 3. Lambda de l'équipe extérieure
\[
\lambda_{ext} = \frac{Attaque_{ext, extérieur}+Défense_{dom, domicile}}{2}
\]
- Attaque extérieure : moyenne de buts marqués par l'équipe extérieure à l'extérieur.
- Défense domicile : moyenne de buts encaissés par l'équipe à domicile à domicile.

Les deux moyennes attaque/défense sont arithmétiques, sans facteur de pondération ni calibration actuellement.

## 4. Lambda total
\[
\lambda_{total}=\lambda_{dom}+\lambda_{ext}
\]

Le λ total sert ensuite aux probabilités Over 1,5 et Over 2,5 sous l'hypothèse de Poisson indépendant. Le BTTS est calculé à partir des deux lambdas équipe.

## 5. Exemple de l'écran fourni
Valeurs affichées (arrondies à 2 décimales) :
- λ domicile = 2,08
- λ extérieur = 1,67
- λ total = 3,75
- échantillons : 6 matchs domicile et 6 matchs extérieur.

L'écran de détail affichera les quatre taux d'entrée et les formules intermédiaires, afin de rendre ces lambdas traçables. Les valeurs sont arrondies pour l'affichage ; le calcul moteur utilise les taux et lambdas à 4 décimales.

## 6. Limites
- Le modèle n'est pas calibré.
- Une moyenne attaque/défense simple peut être sensible aux petits échantillons.
- Ces lambdas ne sont pas des statistiques de xG issues des tirs : ce sont des estimations de buts attendus basées sur les buts historiques.
- Une probabilité mathématiquement correcte n'est pas, à elle seule, une prédiction validée.
