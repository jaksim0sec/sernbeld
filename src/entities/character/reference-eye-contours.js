// Source-pixel contours, measured in a crown-to-chin registration of the full
// reference faces. X runs from the temple toward the nose; Y runs downward.
export const EYE_CONTOUR_KNOTS=[0,.08,.18,.32,.50,.68,.82,.92,1];
export const REFERENCE_EYE_CONTOURS=[
 {id:'basic',width:66,gap:48,fromCrown:156,upper:[15,8,4,1.5,0,1.4,4,8,15],
  lower:[15,24,34,39,41,41,39,28,15],lash:[.66,1.20,1.18,1.04,1,.89,.94,.89,.55],ink:7.7,irisX:42.1,glintY:171},
 {id:'slit',width:66,gap:46,fromCrown:176,upper:[9,4,2,0,0,1,2,4,9],
  lower:[9,12,12.5,13,13.4,13.6,12.4,11,9],lash:[.60,.99,1.10,1.02,.99,.96,.91,.83,.50],ink:6.8,irisX:42.1,glintY:186,glintSize:2.2},
 {id:'half',width:67,gap:48,fromCrown:171,upper:[9,4,1.4,0,0,1,2.5,4.7,8.5],
  lower:[9,13,22,27,28.5,28.3,26,19,8.5],lash:[.65,1.12,1.03,.98,.98,.94,.95,.85,.52],ink:7.6,irisX:43.4,glintY:182.5},
 {id:'round',width:63,gap:55,fromCrown:145,upper:[20,10.4,5.6,1.6,0,1.1,4.5,10,19],
  lower:[21,32,44,51,54,54,50,38,19],lash:[.72,1.17,1.19,1.08,1,.88,.88,.90,.58],ink:7.4,irisX:41.7,glintY:167.5},
 {id:'droop',width:67,gap:49,fromCrown:164,upper:[16,10,6,3,1,0,.7,2.7,7],
  lower:[16,24,31,36,37.3,38,35.5,26,7],lash:[.68,1.13,1.11,1.02,.97,.94,.96,.89,.58],ink:7.9,irisX:44.4,glintY:176.2},
 {id:'sharp',width:68,gap:48,fromCrown:158.5,upper:[7,2.2,.5,0,1,3.3,6.5,10.5,16.5],
  lower:[7,16,30,38,41.3,42.7,39.6,29,16.5],lash:[.72,1.10,1.18,1.10,.96,.92,.87,.85,.58],ink:8.2,irisX:43.8,glintY:174},
 {id:'flat',width:67,gap:49,fromCrown:159,upper:[9,4,2,0,0,0,2,4.5,8],
  lower:[9,16,30,37,39,39,36.5,25,8],lash:[.71,1.13,1.07,1.01,1,.98,.97,.88,.56],ink:8.4,irisX:43,glintY:171},
 {id:'smile',width:63,gap:50,fromCrown:172,upper:[14.5,8.8,4.6,1.2,0,1.5,5.4,10,15],
  lash:[.61,1.09,1.08,1.01,1,.97,1.05,1.00,.56],ink:7.9}
];
