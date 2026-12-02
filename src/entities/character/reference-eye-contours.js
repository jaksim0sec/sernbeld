// Calm control points redrawn over the original eye sheet. Values are in
// source pixels; x increases from the temple to the nose. The eye's size
// and placement use the crown-to-chin scale of the complete reference.
export const EYE_CONTOUR_KNOTS=[0,.08,.18,.32,.50,.68,.82,.92,1];
export const REFERENCE_EYE_CONTOURS=[
 {id:'basic',width:65,gap:50,fromCrown:156,upper:[13,7,3,1,0,1,4,8,13],lower:[13,23,35,40,41,41,39,29,13]},
 {id:'slit',width:66,gap:47,fromCrown:177,upper:[8,4,2,0,0,1,2,4,8],lower:[8,10,11,12,12,12,11,10,8]},
 {id:'half',width:68,gap:49,fromCrown:171,upper:[6,3,1,0,0,1,2,4,8],lower:[6,12,20,26,27,27,25,18,8]},
 {id:'round',width:62,gap:54,fromCrown:146,upper:[17,9,5,1,0,1,4,9,16],lower:[17,33,45,52,54,54,49,36,16]},
 {id:'droop',width:67,gap:51,fromCrown:164,upper:[16,10,6,3,0,0,0,2,6],lower:[16,22,30,35,36,36,34,24,6]},
 {id:'sharp',width:68,gap:48,fromCrown:159,upper:[6,2,0,0,1,3,6,10,15],lower:[6,17,30,37,40,41,36,27,15]},
 {id:'flat',width:67,gap:50,fromCrown:159,upper:[7,3,1,0,0,0,2,4,7],lower:[7,16,30,37,39,39,35,24,7]},
 {id:'smile',width:64,gap:50,fromCrown:173,upper:[18,8,3,1,0,1,4,8,17],lower:[18,16,13,10,9,10,13,16,17]}
];
