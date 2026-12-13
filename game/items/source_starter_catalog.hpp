#pragma once
#include <string>
#include <string_view>
namespace sb {
// Original common material definitions, with the six historical town item
// IDs and encounter bone ID retained. Source oracle checks every value and
// working-capital entry against the actual authored JavaScript catalogue.
inline constexpr const char* source_starter_names[]={"","roadside_mugwort","wave_cap_mushroom","starter_dried_mugwort","starter_grip_wrap","starter_dried_wave_cap","starter_mushroom_stew","serneld_bone","field_herb","mutton","river_pebble","round_clover","salt_star_herb","seashell","starter_clover_tea","starter_flower_dye","starter_flower_posy","starter_fodder_cake","starter_herb_bundle","starter_inlay_bowl","starter_packing_wool","starter_petal_preserve","starter_polishing_stone","starter_salt_sachet","starter_scent_cushion","starter_shell_buttons","starter_travel_blanket","starter_wheel_chock","starter_woven_cloth","sunpetal","wind_blossom","wool"};
inline constexpr unsigned source_starter_values[]={0,2,4,3,4,4,0,0,1,1,1,1,5,2,2,3,2,2,2,4,3,3,3,5,4,3,3,3,3,1,1,1};
inline constexpr unsigned source_starter_size=sizeof(source_starter_names)/sizeof(*source_starter_names);
inline unsigned source_starter_item(std::string_view name){for(unsigned i=1;i<source_starter_size;++i)if(i!=7&&name==source_starter_names[i])return i;return 0;}
inline unsigned source_starter_material_value(unsigned i){return i<source_starter_size?source_starter_values[i]:0;}
inline unsigned source_starter_seed_capital(std::string_view identity){
 if(identity=="starter-tailor-01")return 2;
 if(identity=="starter-alchemy-01")return 4;
 if(identity=="starter-worker-workshop-06")return 2;
 if(identity=="starter-worker-shop-01")return 2;
 if(identity=="starter-worker-shop-02")return 2;
 if(identity=="starter-worker-shop-03")return 4;
 if(identity=="starter-worker-shop-04")return 10;
 if(identity=="starter-worker-workshop-02")return 2;
 if(identity=="starter-worker-workshop-03")return 2;
 if(identity=="starter-worker-workshop-05")return 4;
 if(identity=="starter-worker-workshop-07")return 4;
 if(identity=="starter-worker-workshop-08")return 2;
 if(identity=="starter-worker-stall-01")return 2;
 if(identity=="starter-worker-stall-02")return 2;
 if(identity=="starter-worker-stall-03")return 2;
 if(identity=="starter-worker-stall-04")return 8;
 if(identity=="starter-worker-stall-05")return 2;
 if(identity=="starter-worker-stall-06")return 2;
 return 0;
}
}
