#include "game/application/session.hpp"
#include "tests/shared-runtime/encounter_live_pose.hpp"
#include "game/persistence/source_profile_import.hpp"
#include "game/world/walker.hpp"
#include "game/world/surfaces.hpp"
#include "game/world/outer_source.hpp"
#include <chrono>
#include "game/world/world_collision.hpp"
#include "game/character/camera.hpp"
#include "game/character/limb_ik.hpp"
#include "game/combat/numbers.hpp"
#include "game/combat/contact.hpp"
#include <cmath>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <string>
#include <sstream>
#include <algorithm>
#define CHECK(x) do {if(!(x)){std::cerr<<"FAIL line "<<__LINE__<<": "<<#x<<"\n";return 1;}}while(false)
int main(int argc,char** argv) {
    using namespace sb;
    CHECK(argc==2);
    Scene scene;
    std::ifstream source(std::string(argv[1])+"/scene.txt");
    std::ifstream asset(std::string(argv[1])+"/blacksmith.glb",std::ios::binary);
    CHECK(read_scene(source,scene));CHECK(validate_glb(asset,scene.asset_bytes));
    if(std::ifstream(std::string(argv[1])+"/region/scene.txt").good()){
        Scene region;std::ifstream rs(std::string(argv[1])+"/region/scene.txt");
        CHECK(read_scene(rs,region)&&region.full_region&&region.terrain.nx==1025&&region.terrain.nz==1025&&region.terrain.heights.size()==1025u*1025u);
        region.spawn_x=1120000;region.spawn_z=0;
        Session full(region,42,91);CHECK(full.find(player_id)->x==1120000);
        for(unsigned i=0;i<90;++i)CHECK(full.step({player_id,full.tick(),1000,0,false})==Result::accepted);
        const auto save=full.save();CHECK(save.rfind("SBSAVE7 ",0)==0);
        Session restored(region,42,91);CHECK(restored.restore(save)&&restored.save()==save);
        auto bad=save;bad.replace(0,7,"SBSAVE6");CHECK(!restored.restore(bad)&&restored.save()==save);
        for(unsigned i=0;i<30;++i){CHECK(full.step({player_id,full.tick(),0,1000,false})==Result::accepted);CHECK(restored.step({player_id,restored.tick(),0,1000,false})==Result::accepted);}
        CHECK(full.save()==restored.save());
        if(!region.cylinders.empty()){
            const auto& c=region.cylinders.front();const double x=c.x/1000.,z=c.z/1000.,r=c.r/1000.,top=c.y1/1000.,y=top-2;
            const auto ids=cylinder_candidates(region,x-.35,z-.35,x+.35,z+.35);CHECK(std::find(ids.begin(),ids.end(),0)!=ids.end());
            auto support=collision::cylinder_support(region,x,z,top+.001,0);CHECK(support&&std::abs(*support-top)<1e-8);
            const auto hits=collision::contacts(region,x,z,y,.35,1.72);CHECK(std::any_of(hits.begin(),hits.end(),[](const auto& h){return h.collider.kind==collision::Kind::cylinder&&h.collider.index==0;}));
            const auto sweep=collision::static_sweep(region,x-r-1,z,y,1.,0,.35,1.72);
            CHECK(std::any_of(sweep.begin(),sweep.end(),[](const auto& h){return h.collider.kind==collision::Kind::cylinder;}));
            std::cout<<"PASS source cylinder native/WASM contacts, top and swept body\\n";
        }
        std::cout<<"PASS full-grid native/WASM position and save replay\\n";
    }
    if(std::ifstream(std::string(argv[1])+"/region/rock-scene.txt").good()){
        Scene region;std::ifstream rs(std::string(argv[1])+"/region/rock-scene.txt");std::string why;
        CHECK(read_scene(rs,region,&why));auto& mesh=region.mesh;
        CHECK(mesh.rocks.size()>3000&&mesh.rock_prototypes.size()==4&&mesh.face_count()>mesh.faces.size()&&mesh.cached_rock_count()==0);
        const auto instance=mesh.rocks.front();const auto k=mesh.base_sources;const auto bounds=mesh.sources[k].bounds;
        const auto first=instance.first;
        MeshCollision dense;for(auto fi:mesh.sources[k].faces)dense.faces.push_back(mesh.face(fi));
        CHECK(dense.build()&&mesh.cached_rock_count()==1&&mesh.source_at(k).closed==dense.sources[0].closed);
        CHECK(dense.faces.size()==instance.count);
        for(std::size_t i=0;i<dense.faces.size();++i){const auto& f=mesh.face(first+i);CHECK(f.points==dense.faces[i].points&&f.normal==dense.faces[i].normal&&mesh.rank(first+i)==dense.face_rank[i]);}
        MeshCollision compact;CHECK(compact.build()&&compact.register_rocks(mesh.rock_prototypes,{instance},1280));
        CHECK(compact.cached_rock_count()==0);CHECK(compact.query(bounds)==dense.query(bounds));CHECK(compact.cached_rock_count()==1);
        Scene a,b;a.mesh=std::move(dense);b.mesh=std::move(compact);
        const auto cx=(bounds[0]+bounds[3])*.5,cz=(bounds[2]+bounds[5])*.5,cy=(bounds[1]+bounds[4])*.5;
        for(int ix=-2;ix<=2;++ix)for(int iz=-2;iz<=2;++iz){
            const double x=cx+ix*.15,z=cz+iz*.15;const auto p=a.mesh.support(x,z,bounds[4]+.01),q=b.mesh.support(x,z,bounds[4]+.01);
            CHECK(bool(p)==bool(q));if(p)CHECK(p->y==q->y&&p->gx==q->gx&&p->gz==q->gz&&p->source==q->source);
            const auto c=collision::contacts(a,x,z,cy,.35,1.72),d=collision::contacts(b,x,z,cy,.35,1.72);CHECK(c.size()==d.size());
            for(std::size_t i=0;i<c.size();++i)CHECK(c[i].collider==d[i].collider&&c[i].nx==d[i].nx&&c[i].nz==d[i].nz&&c[i].depth==d[i].depth);
        }
        CHECK(camera_ray(a,{cx,bounds[4]+1,cz},{0,-1,0},3)==camera_ray(b,{cx,bounds[4]+1,cz},{0,-1,0},3));
        const auto remembered=b.mesh.face(0).points;b.mesh.prune_rocks(cx+200,cz+200);CHECK(b.mesh.cached_rock_count()==0);CHECK(b.mesh.face(0).points==remembered&&b.mesh.cached_rock_count()==1);
        // Actual registered region move and exact cross-session replay.
        Session player(region,42,91);for(int i=0;i<120;++i)CHECK(player.step({player_id,player.tick(),1000,0,false})==Result::accepted);
        const auto save=player.save();Session restored(region,42,91);CHECK(restored.restore(save)&&restored.save()==save);
        for(int i=0;i<120;++i){CHECK(player.step({player_id,player.tick(),0,1000,false})==Result::accepted);CHECK(restored.step({player_id,restored.tick(),0,1000,false})==Result::accepted);}
        CHECK(player.save()==restored.save());
        // Full locomotion/hold validation on the original motion-lab rock,
        // using exact source Float32 geometry on both sides. Dense oracle
        // and compact candidate share scene/feature identity for exact save
        // comparisons. This does not replace the source-rig gate.
        std::ifstream lab(std::string(argv[1])+"/region/rock-lab.txt");double lx,lz;RockInstance labInstance;
        CHECK(bool(lab>>lx>>lz>>labInstance.variant>>labInstance.count));labInstance.source=1000000;
        for(auto& v:labInstance.matrix)CHECK(bool(lab>>v));
        Scene compactLab;compactLab.content=std::string(64,'b');
        CHECK(compactLab.mesh.build()&&compactLab.mesh.register_rocks(mesh.rock_prototypes,{labInstance},1280));
        Scene denseLab=compactLab;denseLab.mesh={};
        for(std::size_t i=0;i<compactLab.mesh.face_count();++i)denseLab.mesh.faces.push_back(compactLab.mesh.face(i));
        CHECK(denseLab.mesh.build());
        unsigned climbingRoutes=0,restoredRoutes=0;
        for(int direction=0;direction<4;++direction){
            const double dx=direction==0?-1:direction==1?1:0,dz=direction==2?-1:direction==3?1:0;
            compactLab.spawn_x=denseLab.spawn_x=std::int32_t(std::llround((lx-dx*5)*1000));
            compactLab.spawn_z=denseLab.spawn_z=std::int32_t(std::llround((lz-dz*5)*1000));
            Session control(denseLab,42,91),test(compactLab,42,91);
            bool action=false,landed=false,replayed=false;
            for(unsigned tick=0;tick<550;++tick){
                Move move{player_id,test.tick(),int(dx*1000),int(dz*1000),false};
                CHECK(test.step(move)==Result::accepted&&control.step(move)==Result::accepted);
                CHECK(test.save()==control.save());
                if(test.movement().mesh_action){
                    action=true;
                    if(!replayed){
                        const auto snapshot=test.save();
                        Session resumed(compactLab,42,91);resumed.scene().mesh.prune_rocks(lx+200,lz+200);
                        CHECK(resumed.scene().mesh.cached_rock_count()==0);
                        CHECK(resumed.restore(snapshot)&&resumed.save()==snapshot);
                        Session uninterrupted=test;
                        for(int n=0;n<30;++n){
                            Move next{player_id,resumed.tick(),int(dx*1000),int(dz*1000),false};
                            CHECK(resumed.step(next)==Result::accepted&&uninterrupted.step(next)==Result::accepted);
                            CHECK(resumed.save()==uninterrupted.save());
                        }
                        replayed=true;
                    }
                }
                if(test.movement().ground&&test.movement().position_metres()[1]>=1.697){landed=true;break;}
            }
            if(action&&landed)++climbingRoutes;if(replayed&&landed)++restoredRoutes;
            if(direction==0)CHECK(action&&landed&&replayed);
        }
        CHECK(climbingRoutes>0&&restoredRoutes>0);
        std::cout<<"PASS original rock compact/expanded climbing and mid-action restore "<<climbingRoutes<<" routes "<<restoredRoutes<<" replayed\n";
        std::cout<<"PASS compact original rock native/WASM faces, support, contacts, camera and replay\n";
    }
    if(std::ifstream(std::string(argv[1])+"/region/outer-source.txt").good()){
        sb::outer_source::Source outer;std::ifstream input(std::string(argv[1])+"/region/outer-source.txt");
        CHECK(sb::outer_source::read(input,outer));
        std::ifstream ref(std::string(argv[1])+"/region/outer-source-reference.txt");
        double x,z,y,maxError=0,checksum=0,worstX=0,worstZ=0;std::size_t count=0;
        std::vector<std::array<double,3>> probes;while(ref>>x>>z>>y)probes.push_back({x,z,y});CHECK(ref.eof()&&probes.size()>12000);
        const auto started=std::chrono::steady_clock::now();
        for(const auto& p:probes){CHECK(std::max(std::abs(p[0]),std::abs(p[1]))>1280);const auto h=outer.height(p[0],p[1]);CHECK(std::isfinite(h));const auto e=std::abs(h-p[2]);if(e>maxError){maxError=e;worstX=p[0];worstZ=p[1];}checksum+=h;++count;}
        const auto us=std::chrono::duration<double,std::micro>(std::chrono::steady_clock::now()-started).count()/count;
        std::cout<<"OUTER_SOURCE_PARITY probes "<<count<<" maxErrorM "<<maxError<<" worst "<<worstX<<","<<worstZ<<" checksum "<<checksum<<"\n";
        std::cerr<<"OUTER_SOURCE_TIMING meanQueryUs "<<us<<"\n";
        CHECK(maxError<.0005);std::cout<<"PASS exact procedural outer source candidate native/WASM\\n";
    }
    if(std::ifstream(std::string(argv[1])+"/region/outer-scene.txt").good()){
        Scene candidate;std::ifstream input(std::string(argv[1])+"/region/outer-scene.txt");std::string why;
        CHECK(read_scene(input,candidate,&why)&&candidate.outer_region&&candidate.outer&&candidate.horizontal_limit_mm()==1500000);
        Scene previous;std::ifstream oldInput(std::string(argv[1])+"/region/roof-scene.txt");
        CHECK(read_scene(oldInput,previous)&&!previous.outer_region&&previous.horizontal_limit_mm()==1280000&&candidate.terrain.heights==previous.terrain.heights);
        std::ifstream ref(std::string(argv[1])+"/region/outer-source-reference.txt");double x,z,h;unsigned probes=0;
        while(ref>>x>>z>>h){CHECK(std::abs(terrain_height(candidate,x,z)-h)<.0005);auto w=water_at(candidate,x,z);CHECK(bool(w)==(h<0));if(w)CHECK(std::abs(w->bottom-h)<.0005);++probes;}
        CHECK(ref.eof()&&probes==18400);
        // Real shared simulation crosses the historical sampled-grid border
        // through a source deep-water corridor, then restores in the canonical
        // unmodified scene. The previous scene/save version must reject it.
        Scene relocated=candidate;bool found=false;
        for(int q=-1000;q<=1000;q+=20)if(terrain_height(candidate,1278,q)<-5&&terrain_height(candidate,1282,q)<-5&&terrain_height(candidate,1290,q)<-5){relocated.spawn_x=1278000;relocated.spawn_z=q*1000;found=true;break;}
        CHECK(found);Session live(relocated,42,91);
        for(unsigned i=0;i<180;++i)CHECK(live.step({player_id,live.tick(),0,0,false})==Result::accepted);
        CHECK(live.movement().swimming);
        for(unsigned i=0;i<240;++i)CHECK(live.step({player_id,live.tick(),1000,0,false})==Result::accepted);
        CHECK(live.movement().position_metres()[0]>1280&&live.movement().swimming);
        auto saved=live.save();CHECK(saved.rfind("SBSAVE8 ",0)==0);
        Session resumed(candidate,42,91),legacy(previous,42,91);
        CHECK(resumed.restore(saved)&&resumed.save()==saved&&!legacy.restore(saved)&&!resumed.restore(legacy.save()));
        for(unsigned i=0;i<30;++i){CHECK(live.step({player_id,live.tick(),1000,0,false})==Result::accepted);CHECK(resumed.step({player_id,resumed.tick(),1000,0,false})==Result::accepted);}
        CHECK(live.save()==resumed.save());
        relocated.spawn_x=1499500;relocated.spawn_z=0;CHECK(terrain_height(candidate,1499.5,0)<-5);
        Session bound(relocated,42,91);for(unsigned i=0;i<180;++i)CHECK(bound.step({player_id,bound.tick(),0,0,false})==Result::accepted);
        for(unsigned i=0;i<180;++i)CHECK(bound.step({player_id,bound.tick(),1000,0,false})==Result::accepted);
        CHECK(bound.movement().position_metres()[0]>1499.9&&bound.movement().position_metres()[0]<=1500&&bound.movement().swimming);
        CHECK(resumed.restore(bound.save())&&resumed.save()==bound.save());
        std::cout<<"PASS exact outer registered authority, sea seam crossing, boundary and SBSAVE8 replay\n";
    }
    if(std::ifstream(std::string(argv[1])+"/region/roof-scene.txt").good()){
        Scene candidate;std::ifstream src(std::string(argv[1])+"/region/roof-scene.txt");std::string why;
        CHECK(read_scene(src,candidate,&why));
        std::ifstream ref(std::string(argv[1])+"/region/roof-reference.txt");unsigned id,count,checked=0;double x,z,top,bottom;
        while(ref>>id>>count>>x>>z>>top>>bottom){
            const auto it=std::find_if(candidate.mesh.sources.begin(),candidate.mesh.sources.end(),[&](const auto& s){return s.id==id;});
            CHECK(it!=candidate.mesh.sources.end()&&it->faces.size()==count&&it->closed&&it->support&&it->traverse);
            Scene isolated;
            for(auto i:it->faces)isolated.mesh.faces.push_back(candidate.mesh.face(i));
            CHECK(isolated.mesh.build()&&isolated.mesh.sources.front().closed);
            auto support=isolated.mesh.support(x,z,top+.002);
            CHECK(support&&std::abs(support->y-top)<.002);
            const double y=bottom-2.5;
            const double ceiling=collision::ceiling(isolated,x,z,y,bottom,.2,1.72);
            CHECK(std::abs(ceiling-(bottom-1.72-.002))<.002);
            CHECK(std::abs(camera_ray(isolated,{x,bottom-1,z},{0,1,0},2)-1)<.002);
            ++checked;
        }
        CHECK(ref.eof()&&checked==2);std::cout<<"PASS original smithy closed roof source support, underside and camera "<<checked<<"\\n";
    }
    if(std::ifstream(std::string(argv[1])+"/region/highland-scene.txt").good()){
        Scene highland;std::ifstream src(std::string(argv[1])+"/region/highland-scene.txt");std::string why;
        if(!read_scene(src,highland,&why)){std::cerr<<why<<"\n";CHECK(false);}
        std::ifstream refs(std::string(argv[1])+"/region/highland-reference.txt");
        std::uint32_t id,count,checked=0;std::size_t total=0;
        while(refs>>id>>count){
            std::array<Point3,3> expected{};for(auto& point:expected)for(auto& v:point)CHECK(bool(refs>>v));
            const auto it=std::find_if(highland.mesh.sources.begin(),highland.mesh.sources.end(),[&](const auto& s){return s.id==id;});
            CHECK(it!=highland.mesh.sources.end()&&it->support&&it->traverse&&it->faces.size()==count);
            const auto face=highland.mesh.face(it->faces.front());CHECK(face.points==expected);
            const auto candidates=highland.mesh.query(face.bounds);CHECK(std::find(candidates.begin(),candidates.end(),it->faces.front())!=candidates.end());
            ++checked;total+=count;
        }
        CHECK(refs.eof()&&checked>0&&total>0&&!highland.mesh.rocks.empty());
        std::ifstream primitiveRefs(std::string(argv[1])+"/region/highland-primitive-reference.txt");
        double x,z,y,nx,nz,depth,top;unsigned hit,inside;std::size_t probes=0;
        while(primitiveRefs>>id>>x>>z>>y>>hit>>nx>>nz>>depth>>inside>>top){
            const auto it=std::find_if(highland.highland_primitives.begin(),highland.highland_primitives.end(),[&](const auto& o){return o.source==id;});
            CHECK(it!=highland.highland_primitives.end());Scene isolated;isolated.highland_primitives.push_back(*it);
            const auto contacts=collision::contacts(isolated,x,z,y,.35,1.72);
            CHECK(contacts.size()==hit);
            if(hit)CHECK(contacts[0].collider.kind==collision::Kind::highland&&contacts[0].instance==id&&std::abs(contacts[0].nx-nx)<1e-9&&std::abs(contacts[0].nz-nz)<1e-9&&std::abs(contacts[0].depth-depth)<1e-9);
            const auto support=highland_support(isolated,x,z,top+.001,0);CHECK(bool(support)==bool(inside));if(support)CHECK(*support==top);
            ++probes;
        }
        CHECK(primitiveRefs.eof()&&probes==highland.highland_primitives.size()*5&&probes>0);
        for(const auto& o:highland.highland_primitives){
            Scene isolated;isolated.highland_primitives.push_back(o);
            const double y=(o.bottom+o.top)/2,x=o.x+(o.hx+1)*o.c,z=o.z-(o.hx+1)*o.s;
            const auto hits=collision::static_sweep(isolated,x,z,y,-o.c*2,o.s*2,.35,1.72);
            CHECK(!hits.empty()&&hits[0].collider.kind==collision::Kind::highland&&std::abs(hits[0].toi-.326)<.00001);
            CHECK(std::abs(camera_ray(isolated,{x,y,z},{-o.c,0,o.s},2)-1)<1e-8);
        }
        // Isolated actual source primitives, retaining original dimensions,
        // yaw, analytic circular holds and feature identity. Translate only
        // the site into a flat lab, so terrain cannot mask the climb gate.
        for(bool cylinder:{false,true}){
            auto it=highland.highland_primitives.end();
            for(auto q=highland.highland_primitives.begin();q!=highland.highland_primitives.end();++q){
                if(q->cylinder!=cylinder||q->hx<.8||q->hz<.8)continue;
                if(!cylinder){if(q->top-q->bottom>2.0&&q->top-q->bottom<6.0){it=q;break;}}
                else if(it==highland.highland_primitives.end()||q->top-q->bottom>it->top-it->bottom)it=q;
            }
            CHECK(it!=highland.highland_primitives.end());auto o=*it;
            const auto sourceHeight=o.top-o.bottom;
            std::cout<<"Analytic traversal fixture source "<<o.source<<" radius/halfwidth "<<o.hx<<" height "<<sourceHeight<<" yaw "<<o.c<<","<<o.s<<"\n";
            // Actual cylinder authoring is mostly ring-floor foundations and
            // shallow trim. Keep the original radius; exercise the actual
            // source height separately and extend only the isolated test wall
            // if needed to require a genuine latch/climb instead of a mantle.
            const auto h=cylinder?std::max(2.8,sourceHeight):sourceHeight;
            o.x=0;o.z=0;o.bottom=0;o.top=h;
            Scene lab;lab.content=std::string(64,cylinder?'c':'d');lab.highland_primitives.push_back(o);
            lab.spawn_x=std::int32_t(std::llround((o.hx+2)*o.c*1000));lab.spawn_z=std::int32_t(std::llround(-(o.hx+2)*o.s*1000));
            Session climber(lab,42,91);bool climb=false,crest=false,replay=false,lateral=false;
            for(int tick=0;tick<1500;++tick){
                Move cmd{player_id,climber.tick(),int(std::lround(-o.c*1000)),int(std::lround(-o.s*1000)),false,tick==18};
                CHECK(climber.step(cmd)==Result::accepted);
                if(climber.movement().mesh_action){const auto& a=*climber.movement().mesh_action;
                    if(a.kind==2||a.kind==3){climb=true;CHECK(a.feature==box_traversal_flag+1);
                        if(!lateral&&a.kind==2){
                            Session side=climber;const auto start=a.to;const double nx=a.nx,nz=a.nz;
                            for(int n=0;n<150;++n){
                                Move lateralCmd{player_id,side.tick(),int(std::lround(nz*1000)),int(std::lround(nx*1000)),false};
                                CHECK(side.step(lateralCmd)==Result::accepted);
                                if(side.movement().mesh_action){const auto& q=*side.movement().mesh_action;
                                    if(q.kind==3&&std::hypot(q.to[0]-start[0],q.to[2]-start[2])>.20){
                                        CHECK(q.feature==a.feature);
                                        if(cylinder)CHECK(std::abs(std::hypot(q.x,q.z)-o.hx)<1e-8&&std::hypot(q.nx-nx,q.nz-nz)>1e-4);
                                        const auto saved=side.save();Session restored(lab,42,91);CHECK(restored.restore(saved)&&restored.save()==saved);
                                        lateralCmd.tick=side.tick();CHECK(side.step(lateralCmd)==Result::accepted&&restored.step(lateralCmd)==Result::accepted);CHECK(restored.save()==side.save());
                                        lateral=true;break;
                                    }
                                }
                            }
                        }
                        if(!replay&&a.kind==3){const auto saved=climber.save();Session restored(lab,42,91);CHECK(restored.restore(saved)&&restored.save()==saved);
                            Session control=climber;
                            for(int n=0;n<40;++n){cmd.tick=restored.tick();cmd.jump=false;CHECK(restored.step(cmd)==Result::accepted&&control.step(cmd)==Result::accepted);CHECK(restored.save()==control.save());}replay=true;}
                    }
                }
                if(climb&&climber.movement().ground&&std::abs(climber.movement().position_metres()[1]-h)<.002){crest=true;break;}
            }
            if(!(climb&&crest&&replay&&lateral))std::cerr<<"Analytic traversal outcomes cylinder="<<cylinder<<" climb="<<climb<<" crest="<<crest<<" replay="<<replay<<" lateral="<<lateral<<" final_y="<<climber.movement().position_metres()[1]<<"\n";
            CHECK(climb&&crest&&replay&&lateral);
            std::cout<<"PASS source analytic "<<(cylinder?"cylinder":"rotated box")<<" climb crest lateral and mid-action replay\n";
            // Same authored primitive radius and yaw, with a continuous
            // two-segment wall to exercise the original stacked handoff.
            // Do not claim this isolated stress layout is an authored site.
            if(cylinder){
                if(sourceHeight>1.722){
                    Scene actual=lab;actual.content=std::string(64,'f');actual.highland_primitives[0].top=sourceHeight;
                    // Begin within grab reach, standing below the original lip. An early
                    // airborne grab may instead admit a valid short mantle.
                    actual.spawn_x=std::int32_t(std::llround((o.hx+.55)*1000));actual.spawn_z=0;
                    Session original(actual,42,91);bool traversed=false,landed=false,replayed=false;unsigned actions=0;
                    for(int n=0;n<1200;++n){
                        Move cmd{player_id,original.tick(),-1000,0,false,n==0};
                        CHECK(original.step(cmd)==Result::accepted);
                        if(const auto& a=original.movement().mesh_action;a){
                            actions|=1u<<a->kind;
                            if(a->kind>=1&&a->kind<=3){
                                CHECK(a->feature==box_traversal_flag+1);traversed=true;
                                if(!replayed){
                                    const auto saved=original.save();Session restored(actual,42,91);CHECK(restored.restore(saved)&&restored.save()==saved);
                                    Session control=original;for(int q=0;q<40;++q){cmd.tick=restored.tick();cmd.jump=false;CHECK(restored.step(cmd)==Result::accepted&&control.step(cmd)==Result::accepted);CHECK(restored.save()==control.save());}
                                    replayed=true;
                                }
                            }
                        }
                        const auto pos=original.movement().position_metres();
                        if(traversed&&original.movement().ground&&std::abs(pos[1]-sourceHeight)<.002&&std::hypot(pos[0],pos[2])<o.hx-.1){landed=true;break;}
                    }
                    if(!(traversed&&landed&&replayed)){const auto p=original.movement().position_metres();std::cerr<<"Exact cylinder route: traversed="<<traversed<<" landed="<<landed<<" replay="<<replayed<<" action_mask="<<actions<<" position="<<p[0]<<","<<p[1]<<","<<p[2]<<" height="<<sourceHeight<<" ground="<<original.movement().ground<<"\n";}
                    CHECK(traversed&&landed&&replayed);std::cout<<"PASS exact authored cylinder height traversal and replay "<<sourceHeight<<" action_mask "<<actions<<"\n";
                }
                Scene stack=lab;stack.content=std::string(64,'e');stack.highland_primitives[0].top=2.05;
                auto upper=o;upper.source++;upper.bottom=2.05;upper.top=4.10;
                stack.highland_primitives.push_back(upper);Session walker(stack,42,91);
                bool handed=false,stackReplay=false,landed=false;
                for(int n=0;n<1800;++n){
                    Move cmd{player_id,walker.tick(),-1000,0,false,n==18};CHECK(walker.step(cmd)==Result::accepted);
                    if(const auto& a=walker.movement().mesh_action;a&&a->feature==box_traversal_flag+2){
                        if(!a->lower.empty())handed=true;
                        if(handed&&!stackReplay&&a->kind==3){
                            const auto saved=walker.save();Session restored(stack,42,91);CHECK(restored.restore(saved)&&restored.save()==saved);
                            Session control=walker;for(int k=0;k<40;++k){cmd.tick=restored.tick();cmd.jump=false;CHECK(restored.step(cmd)==Result::accepted&&control.step(cmd)==Result::accepted);CHECK(restored.save()==control.save());}stackReplay=true;
                        }
                    }
                    if(handed&&walker.movement().ground&&std::abs(walker.movement().position_metres()[1]-4.10)<.002){landed=true;break;}
                }
                if(!(handed&&stackReplay&&landed))std::cerr<<"Stacked cylinder outcomes "<<handed<<" "<<stackReplay<<" "<<landed<<" y="<<walker.movement().position_metres()[1]<<"\n";
                CHECK(handed&&stackReplay&&landed);
                std::cout<<"PASS source-radius stacked cylinder handoff crest and mid-action replay\n";
            }
        }
        std::cout<<"PASS original analytic highland contacts, support, sweep and ray "<<probes<<" probes\n";
        std::cout<<"PASS original highland indexed mesh native/WASM exact face and query "<<checked<<" sources "<<total<<" faces\n";
    }
    EconomyConfig eco;eco.vendor=10001;eco.worker=10002;eco.player_silver=2;eco.vendor_silver=100;eco.worker_silver=4;eco.value[1]=2;eco.value[2]=4;eco.product_price=6;eco.travel_ticks=60;eco.nodes={{20001,1,{0,0,0},3,3,36000}};eco.register_primary();
    Ledger ledger(eco);CHECK(ledger.gather(eco.nodes[0],0,91));CHECK(!ledger.gather(eco.nodes[0],0,91));auto lot=ledger.lots().begin()->second;CHECK(lot.quantity==3);CHECK(!ledger.trade(eco,eco.vendor,false,lot.id,1,99));CHECK(ledger.trade(eco,eco.vendor,false,lot.id,3,2));CHECK(ledger.balance(1)==8);CHECK(ledger.start_job(eco,1));ledger.acquire(eco,true);CHECK(ledger.balance(eco.worker)==0);ledger.finish(eco);auto product=std::find_if(ledger.lots().begin(),ledger.lots().end(),[&](const auto& r){return r.second.owner==eco.worker&&r.second.item==3;});CHECK(product!=ledger.lots().end()&&product->second.quality==lot.quality);CHECK(ledger.trade(eco,eco.worker,true,product->first,1,6));CHECK(ledger.balance(1)==2);std::ostringstream ls;ledger.write(ls);Ledger loaded;std::istringstream li(ls.str());CHECK(loaded.read(li,eco,121));std::ostringstream lr;loaded.write(lr);CHECK(ls.str()==lr.str());std::cout<<"PASS shared quality ledger gather/trade/production/replay\n"<<ls.str();
    // Exercise the exact live two-leg, quality-preserving herb policy on
    // both Native and WASM, including capacity and mid-trip restore.
    EconomyConfig logistics=eco;
    ProductionPlan gather;gather.actor=10003;gather.node=20001;gather.kind=1;gather.output=1;gather.travel_ticks=60;gather.work_ticks=60;
    ProductionPlan pickup;pickup.actor=10004;pickup.peer=10003;pickup.kind=4;pickup.input=pickup.output=1;pickup.travel_ticks=60;pickup.work_ticks=60;
    ProductionPlan drop=pickup;drop.peer=eco.vendor;drop.kind=5;
    logistics.plans.push_back(gather);logistics.plans.push_back(pickup);logistics.plans.push_back(drop);
    Ledger cargo(logistics);
    CHECK(cargo.start_job(logistics,1,1));cargo.acquire(logistics,true,61,91,10003);cargo.finish(logistics,10003);
    CHECK(cargo.quantity(10003,1)==3);CHECK(cargo.quantity(10004,1)==0);CHECK(cargo.gather_count(1)==0);
    CHECK(cargo.start_job(logistics,181,2));CHECK(!cargo.start_job(logistics,181,3));
    std::ostringstream cs;cargo.write(cs);Ledger resumed;std::istringstream cr(cs.str());CHECK(resumed.read(cr,logistics,181));
    for(auto* l:{&cargo,&resumed}){l->acquire(logistics,true,241,91,10004);l->finish(logistics,10004);}
    CHECK(cargo.quantity(10003,1)==1&&cargo.quantity(10004,1)==2);
    std::ostringstream ca,cb;cargo.write(ca);resumed.write(cb);CHECK(ca.str()==cb.str());
    CHECK(cargo.start_job(logistics,361,3));cargo.acquire(logistics,true,421,91,10004);cargo.finish(logistics,10004);
    CHECK(cargo.quantity(eco.vendor,1)==2&&cargo.quantity(10004,1)==0);
    CHECK(cargo.quote(logistics,10003,1,true)==4);CHECK(!cargo.start_job(logistics,541,2));
    for(const auto& [id,l]:cargo.lots())CHECK(l.quality==lot.quality);
    CHECK(cargo.balance(eco.vendor)==eco.vendor_silver&&cargo.balance(10004)==0);
    std::cout<<"PASS finite herb cargo / quality / capacity / deterministic restore\n";
    Ledger knowledge(logistics);std::ostringstream oldKnowledge;knowledge.write(oldKnowledge);
    Ledger oldLoaded;std::istringstream oldReader(oldKnowledge.str());CHECK(oldLoaded.read(oldReader,logistics,0));
    std::ostringstream oldRoundtrip;oldLoaded.write(oldRoundtrip);CHECK(oldKnowledge.str()==oldRoundtrip.str());
    CHECK(knowledge.gather(logistics.nodes[0],0,91));CHECK(knowledge.gather_count(1)==1);
    CHECK(!knowledge.gather(logistics.nodes[0],0,91));CHECK(knowledge.gather_count(1)==1);
    std::ostringstream known;knowledge.write(known);Ledger knownLoaded;std::istringstream knownReader(known.str());
    CHECK(knownLoaded.read(knownReader,logistics,0));CHECK(knownLoaded.gather_count(1)==1);
    std::ostringstream knownRoundtrip;knownLoaded.write(knownRoundtrip);CHECK(knownRoundtrip.str()==known.str());
    auto corruptKnowledge=known.str();corruptKnowledge.replace(corruptKnowledge.find("SBKNOW1 "),std::string("SBKNOW1 1\n1 1\n").size(),"SBKNOW1 1\n1 2\n");
    std::istringstream badKnowledge(corruptKnowledge);CHECK(!knownLoaded.read(badKnowledge,logistics,0));CHECK(knownLoaded.gather_count(1)==1);
    std::cout<<"PASS committed player resource identification / old save compatibility / invalid progress rejection\n";
    CHECK(mix(0)==UINT64_C(0xe220a8397b1dcdaf));
    // Source combat-numbers vectors: no mana, log2 mana factor, momentum,
    // invalid input, fatigue-dependent reaction thresholds and HP clamp.
    CHECK(attack_power(1200,0,10,0)==1200);
    CHECK(attack_power(1200,2400,10,0)==2400);
    CHECK(attack_power(1200,2400,10,12000)==3000);
    CHECK(attack_power(1200,1200,10,0)==1902);
    CHECK(!attack_power(1200,-1,10,0));
    CHECK(!attack_power(1200,0,10,12001));
    CHECK(damage_result(1799,12000,12000)->reaction==Reaction::hit);
    CHECK(damage_result(1800,12000,12000)->reaction==Reaction::heavy);
    CHECK(damage_result(4200,12000,12000)->reaction==Reaction::blast);
    CHECK(damage_result(1350,6000,12000)->reaction==Reaction::heavy);
    CHECK(damage_result(15000,12000,12000)->remaining==0);
    CHECK(damage_result(15000,12000,12000)->damage==12000);
    CHECK(damage_result(15000,12000,12000)->reaction==Reaction::fatal);
    CHECK(!damage_result(1,12001,12000));
    Session stats(scene,42,91),statsReplay(scene,0,0);
    const auto pristine=stats.save();
    CHECK(stats.vitals().health()==12000&&stats.vitals().mana()==12000&&stats.movement().stamina==12000);
    CHECK(statsReplay.restore(pristine)&&statsReplay.save()==pristine);
    CHECK(!stats.spend_skill(12001,1)&&stats.save()==pristine);
    CHECK(!stats.spend_skill(1,12001)&&stats.save()==pristine);
    CHECK(!stats.spend_skill(-1,1)&&stats.save()==pristine);
    CHECK(stats.spend_skill(1200,960));
    CHECK(stats.vitals().mana()==10800&&stats.movement().stamina==11040&&stats.movement().wait==48);
    CHECK(stats.apply_player_loss(2400)==2400);
    stats.gain_player_momentum(1200);
    const auto checkpoint=stats.save();CHECK(statsReplay.restore(checkpoint));CHECK(statsReplay.save()==checkpoint);
    for(unsigned t=0;t<72;++t){
        CHECK(stats.step({player_id,stats.tick(),0,0,false})==Result::accepted);
        CHECK(statsReplay.step({player_id,statsReplay.tick(),0,0,false})==Result::accepted);
    }
    CHECK(stats.vitals().mana()==10800&&stats.vitals().health()==9600&&stats.vitals().momentum()==1200);
    CHECK(stats.movement().stamina==12000);
    CHECK(stats.step({player_id,stats.tick(),0,0,false})==Result::accepted);
    CHECK(statsReplay.step({player_id,statsReplay.tick(),0,0,false})==Result::accepted);
    CHECK(stats.vitals().mana()==10810&&stats.save()==statsReplay.save());
    for(unsigned t=73;t<360;++t)CHECK(stats.step({player_id,stats.tick(),0,0,false})==Result::accepted);
    CHECK(stats.vitals().health()==9600);
    CHECK(stats.step({player_id,stats.tick(),0,0,false})==Result::accepted);
    CHECK(stats.vitals().health()==9608);
    const auto healthy=stats.save();
    auto corruptVitals=healthy;const auto at=corruptVitals.find("SBVITAL1 ");CHECK(at!=std::string::npos);
    corruptVitals.replace(at+9,4,"99999");
    CHECK(!stats.restore(corruptVitals)&&stats.save()==healthy);
    CHECK(stats.apply_player_loss(12000)==9608);
    const auto defeated=stats.save();CHECK(!stats.spend_skill(0,0)&&stats.save()==defeated);
    CHECK(statsReplay.restore(defeated)&&statsReplay.vitals().health()==0);
    std::cout<<"PASS original resource profile / shared locomotion SP / numeric rules / atomic spending / save replay\n";
    {
        // Matches pinned source-save-import-oracle.mjs; exercise real Session
        // state and the unchanged canonical save/restore path on both targets.
        const char* raw[]={
            R"json({"hp":42,"vitals":{"mana":15,"maxMana":30,"stamina":25}})json",
            R"json({"hp":42,"vitals":{"mana":15,"maxMana":30,"stamina":25},"stats":{"v":1,"attributes":{"intellect":20},"current":{"mana":15,"stamina":25},"maxOverrides":{"mana":30}}})json",
            R"json({"hp":42,"vitals":{"mana":18,"maxMana":60,"stamina":25}})json",
            R"json({"hp":42,"vitals":{"mana":0,"maxMana":30,"stamina":0}})json",
            R"json({"hp":90,"stats":{"v":1,"current":{"health":42,"mana":0,"stamina":0,"momentum":12},"wait":{"health":2,"mana":0.5,"stamina":0.8}},"mastery":{"physicalControl":2,"magicControl":1},"unrelated":["\uD83D\uDE00",{"x":true}]})json"
        };
        const int expected[][4]={{42,50,100,100},{42,75,25,150},{42,18,100,60},{42,0,100,100},{42,0,0,100}};
        for(unsigned i=0;i<5;++i){
            Session imported(scene,42,91),replayed(scene,0,0);
            CHECK(imported.import_source_profile_json(raw[i]));
            CHECK(imported.vitals().health()==expected[i][0]*resource_unit&&imported.vitals().mana()==expected[i][1]*resource_unit&&imported.movement().stamina==expected[i][2]*resource_unit&&imported.vitals().max_mana()==expected[i][3]*resource_unit);
            if(i==4)CHECK(imported.movement().wait==48&&imported.movement().exhausted&&imported.vitals().momentum()==12*resource_unit&&imported.vitals().profile().physical_control==2&&imported.vitals().profile().magic_control==1);
            const auto imported_save=imported.save();
            CHECK(replayed.restore(imported_save)&&replayed.save()==imported_save);
            CHECK(!imported.import_source_profile_json("{\"hp\":1,\"hp\":2}")&&imported.save()==imported_save);
            CHECK(!imported.import_source_profile_json("{\"hp\":1,}")&&imported.save()==imported_save);
            CHECK(!imported.import_source_profile_json("{\"stats\":{\"v\":1,\"attributes\":{\"intellect\":9999999999999}}}")&&imported.save()==imported_save);
            CHECK(imported.step({player_id,0,0,0,false})==Result::accepted&&replayed.step({player_id,0,0,0,false})==Result::accepted&&imported.save()==replayed.save());
            const auto after=imported.save();
            CHECK(!imported.import_source_profile_json(raw[i])&&imported.save()==after);
        }
        std::cout<<"PASS source JSON player profile import / canonical replay / atomic rejection\n";
    }
    if(std::ifstream(std::string(argv[1])+"/skill-plan-vectors.txt").good()){
        std::ifstream vectors(std::string(argv[1])+"/skill-plan-vectors.txt");
        unsigned n;CHECK(bool(vectors>>n)&&n>150&&n<1000);
        for(unsigned i=0;i<n;++i){
            SkillActor a;SkillConfig c;bool expected;
            CHECK(bool(vectors>>a.stamina>>a.mana>>a.max_mana>>a.physical_control>>c.mana>>c.last_only>>c.count>>expected));
            CHECK(c.count>=1&&c.count<=3);
            for(unsigned j=0;j<c.count;++j){auto& b=c.blocks[j];CHECK(bool(vectors>>b.fragment>>b.share>>b.repeat>>b.speed>>b.power>>b.slot>>b.nature));}
            auto p=compile_skill(c,a,encounter_skill_catalog());CHECK(bool(p)==expected);
            if(p){
                unsigned duration,stamina,mana,count;CHECK(bool(vectors>>duration>>stamina>>mana>>count));
                CHECK(p->duration==duration&&p->stamina==stamina&&p->mana==mana&&p->stages.size()==count);
                for(const auto& s:p->stages){SkillStage x;CHECK(bool(vectors>>x.at>>x.fragment>>x.power>>x.speed>>x.mana>>x.nature>>x.action_index));CHECK(s.at==x.at&&s.fragment==x.fragment&&s.power==x.power&&s.speed==x.speed&&s.mana==x.mana&&s.nature==x.nature&&s.action_index==x.action_index);}
            }
        }
        vectors>>std::ws;CHECK(vectors.eof());std::cout<<"PASS source skill compiler conformance "<<n<<"\n";
    }
    if(std::ifstream(std::string(argv[1])+"/contact-vectors.txt").good()){
        std::ifstream in(std::string(argv[1])+"/contact-vectors.txt");
        const auto point=[&](CombatPoint& p){return bool(in>>p[0]>>p[1]>>p[2]);};
        const auto body=[&](CombatBody& b){return bool(in>>b.id)&&point(b.feet)&&bool(in>>b.height>>b.radius);};
        const auto equal=[](double a,double b){return std::abs(a-b)<1e-8;};
        unsigned count;CHECK(bool(in>>count)&&count>200&&count<1000);
        for(unsigned i=0;i<count;++i){
            unsigned op;CHECK(bool(in>>op));
            if(op==1){
                CombatBody b;CombatPoint from,d;double padding,k;bool expected;
                CHECK(body(b)&&point(from)&&point(d)&&bool(in>>padding>>expected));
                auto actual=capsule_entry(from,d,b,padding);CHECK(bool(actual)==expected);
                if(expected){CHECK(bool(in>>k));CHECK(equal(*actual,k));}
            }else if(op==2){
                CombatBody b;CombatPoint origin,dir,p;double radius,vertical,min_dot;bool forward,expected;
                CHECK(body(b)&&point(origin)&&bool(in>>radius>>vertical>>forward)&&point(dir)&&bool(in>>min_dot>>expected));
                auto actual=area_contact(origin,radius,vertical,b,forward?std::optional<CombatPoint>(dir):std::nullopt,min_dot);
                CHECK(bool(actual)==expected);if(expected){CHECK(point(p));for(unsigned j=0;j<3;++j)CHECK(equal((*actual)[j],p[j]));}
            }else if(op==3){
                CombatPoint origin,intent,p;double range,angle,close,score,distance;Id preferred,id;unsigned n;
                CHECK(point(origin)&&point(intent)&&bool(in>>range>>angle>>close>>preferred>>n)&&n>0&&n<10);
                std::vector<CombatBody> candidates(n);for(auto& b:candidates)CHECK(body(b));
                CHECK(bool(in>>id));auto actual=select_combat_target(candidates,origin,intent,range,angle,close,preferred);
                CHECK((actual?actual->id:0)==id);
                if(id){CHECK(bool(in>>score>>distance)&&point(p));CHECK(equal(score,actual->score)&&equal(distance,actual->distance));for(unsigned j=0;j<3;++j)CHECK(equal(p[j],actual->point[j]));}
            }else if(op==4){
                CombatPoint origin;double radius,vertical,limit;unsigned n,expected;
                CHECK(point(origin)&&bool(in>>radius>>vertical>>limit>>n)&&n>0&&n<10);
                std::vector<CombatBody> bodies(n);for(auto& b:bodies)CHECK(body(b));
                CHECK(bool(in>>expected)&&expected<=n);
                const CombatRay ray=[limit](CombatPoint,CombatPoint,double length){return std::min(length,limit);};
                const auto hits=area_contacts(origin,radius,vertical,bodies,ray,{},-1,AreaContactMode::source_multiple);
                CHECK(hits.size()==expected);
                for(const auto& h:hits){Id id;CombatPoint p;CHECK(bool(in>>id)&&point(p)&&h.id==id);for(unsigned j=0;j<3;++j)CHECK(equal(h.point[j],p[j]));}
            }else CHECK(false);
        }
        in>>std::ws;CHECK(in.eof());
        std::ifstream sw(std::string(argv[1])+"/slash-window-vectors.txt");
        if(sw){
            unsigned duration,start,end,accepted;CHECK(bool(sw>>duration>>start>>end>>accepted));
            EncounterActorDefinition def;def.contact=start;def.duration=duration;def.health=100;
            CHECK(encounter_contact_end(def)==end&&accepted==start+2);
            unsigned committed=0;EncounterEnemyState state;state.health=100;state.enemy_start=1;
            for(unsigned i=1;i<=duration;++i){
                unsigned tick;bool expected;CHECK(bool(sw>>tick>>expected)&&tick==i);
                CHECK(encounter_contact_active(def,i)==expected);
                if(!state.enemy_resolved&&encounter_contact_active(def,i)&&i>=accepted){state.enemy_resolved=true;committed=i;}
                if(i<duration)CHECK(state.valid(def,i));
            }
            CHECK(committed==accepted);
            // Old resolved-at-open checkpoint remains admissible; a new
            // unresolved checkpoint at the same tick is also admissible.
            state.enemy_resolved=true;CHECK(state.valid(def,start));
            state.enemy_resolved=false;CHECK(state.valid(def,start)&&!state.valid(def,end));
            sw>>std::ws;CHECK(sw.eof());
            std::cout<<"PASS source slash active motion window and retry checkpoint\n";
        }
        // Nearest contact is independent of body insertion order; multiple
        // hurtboxes for one ID do not issue duplicate contact events.
        std::vector<CombatBody> bodies{{3,{3,0,0},1.72,.35},{2,{2,0,0},1.72,.35},{2,{1.7,0,0},1.72,.35}};
        const CombatRay clear=[](CombatPoint,CombatPoint,double n){return n;};
        const CombatRay blocked=[](CombatPoint,CombatPoint,double){return 1.;};
        const auto hits=segment_contacts({0,.85,0},{4,.85,0},.12,bodies,clear);
        CHECK(hits.size()==2&&hits[0].id==2&&hits[1].id==3);
        CHECK(segment_contacts({0,.85,0},{4,.85,0},.12,bodies,blocked).empty());
        const auto area=area_contacts({0,.85,0},4,1.1,bodies,clear,CombatPoint{1,0,0},.4);
        CHECK(area.size()==2&&area[0].id==2&&area[1].id==3);
        CHECK(area_contacts({0,.85,0},4,1.1,bodies,blocked,CombatPoint{1,0,0},.4).empty());
        std::cout<<"PASS source contact and targeting conformance "<<count<<"\n";
    }
    // Opt-in source mounted-rig trial, preserving historical scene gates.
    if(std::ifstream(std::string(argv[1])+"/encounter-pose/scene.txt").good()){
        Scene pose;std::ifstream fs(std::string(argv[1])+"/encounter-pose/scene.txt"),fg(std::string(argv[1])+"/encounter-pose/world.glb",std::ios::binary);
        CHECK(read_scene(fs,pose)&&validate_glb(fg,pose.asset_bytes)&&pose.encounter.pose_contact.size()==23);
        const auto& samples=pose.encounter.pose_contact;const auto& d=pose.encounter;
        std::ifstream oracle(std::string(argv[1])+"/encounter-pose/pose-oracle.txt");
        unsigned n;CHECK(bool(oracle>>n)&&n==7);
        for(unsigned k=0;k<n;++k){
            double x,z;unsigned expected,first=0;CHECK(bool(oracle>>x>>z>>expected));
            const std::vector<CombatBody> bodies{{player_id,{x,0,z},1.72,.35}};
            for(unsigned i=d.contact;i<=encounter_contact_end(d)&&!first;++i){
                const auto low=std::max(0.,9.-double(i-1)),high=std::min(1.,21.6-double(i-1));
                if(!sampled_pose_contacts(samples[i-1],samples[i],{0,0,0},{0,0,1},low,high,bodies,{}).empty())first=i;
            }
            CHECK(first==expected);
        }
        oracle>>std::ws;CHECK(oracle.eof());
        bool saw_difference=false,saw_contact=false;
        const CombatRay ray=[&](CombatPoint origin,CombatPoint direction,double length){return camera_ray(pose,origin,direction,length);};
        for(bool close_during_windup:{false,true}){
            Session live(pose,42,91),replay(pose,0,0);
            for(unsigned i=0;i<1200&&!live.encounter().enemy_start;++i){
                const auto* p=live.find(player_id);const auto* enemy=live.encounter_enemy();
                const double dx=enemy->x-p->x,dz=p->z-enemy->z,len=std::hypot(dx,dz);
                auto axis=[&](double v){return len>0?std::int32_t(std::lround(v/len*1000)):0;};
                CHECK(live.step({player_id,live.tick(),len>1100?axis(dx):0,len>1100?axis(dz):0,false})==Result::accepted);
            }
            CHECK(live.encounter().enemy_start);
            auto before=live.save();CHECK(replay.restore(before)&&replay.save()==before);
            CHECK(live.encounter().has_pose_heading()&&before.find("SBPOSEHEADING1 ")!=std::string::npos);
            const auto hx=live.encounter().pose_heading_x,hz=live.encounter().pose_heading_z;
            auto legacy=before;const auto at=legacy.find("SBPOSEHEADING1 ");legacy.erase(at,legacy.find('\n',at)-at+1);
            Session old(pose,0,0);CHECK(old.restore(legacy)&&old.save()==legacy&&!old.encounter().has_pose_heading());
            const auto started=live.encounter().enemy_start;bool touched=false;
            for(unsigned i=0;i<d.duration;++i){
                const auto hp=live.vitals().health();const bool pending=!live.encounter().enemy_resolved;
                const auto* p=live.find(player_id);const auto* e=live.encounter_enemy();
                const double dx=e->x-p->x,dz=p->z-e->z,len=std::hypot(dx,dz);
                const auto axis=[&](double v){return len>0?std::int32_t(std::lround(v/len*1000)):0;};
                const bool close=close_during_windup&&i<encounter_contact_end(d)&&len>350&&!touched;
                const int x=close?axis(dx):0,z=close?axis(dz):0;
                CHECK(live.step({player_id,live.tick(),x,z,false})==Result::accepted);
                CHECK(replay.step({player_id,replay.tick(),x,z,false})==Result::accepted);
                CHECK(live.save()==replay.save());
                const auto age=live.tick()-(started-1);
                if(age<d.duration)CHECK(live.encounter().pose_heading_x==hx&&live.encounter().pose_heading_z==hz);
                else CHECK(!live.encounter().has_pose_heading());
                bool expected=false;
                if(pending&&encounter_contact_active(d,age)){
                    p=live.find(player_id);e=live.encounter_enemy();
                    const CombatPoint actor{e->x/1000.,e->y/1000.,e->z/1000.};
                    const CombatPoint dir{double(hx),0,double(hz)};
                    const std::vector<CombatBody> target{{player_id,{p->x/1000.,p->y/1000.,p->z/1000.},1.72,.35}};
                    const auto low=std::max(0.,9.-double(age-1)),high=std::min(1.,21.6-double(age-1));
                    expected=!sampled_pose_contacts(samples[age-1],samples[age],actor,dir,low,high,target,ray).empty();
                    const bool coarse=!area_contacts({actor[0],actor[1]+.85,actor[2]},d.range/1000.,1.1,target,ray,dir,.4).empty();
                    saw_difference|=coarse!=expected;
                }
                CHECK((live.vitals().health()<hp)==expected);
                if(expected){CHECK(!touched);touched=true;saw_contact=true;}
                if(age==d.contact||age==d.contact+3){auto mid=live.save();CHECK(replay.restore(mid)&&replay.save()==mid);}
            }
            CHECK(!live.encounter().enemy_start);
        }
        // Do not let an unwired or always-miss Session pass the pose gate.
        CHECK(saw_difference&&saw_contact);
        std::cout<<"PASS source mounted rig pose coordinates / live Session checkpoint replay\n";
    }
    // Full-body source field clip: the independent JS oracle includes
    // source-requested world root movement, not a stationary shape.
    {
        const std::string path=std::string(argv[1])+"/encounter-pose-full/";
        Scene field;std::ifstream fs(path+"scene.txt"),fg(path+"world.glb",std::ios::binary);
        CHECK(read_scene(fs,field)&&validate_glb(fg,field.asset_bytes));
        const auto& d=field.encounter;CHECK(d.pose_contact.size()==23&&d.pose_root.size()==45&&d.pose_support.size()==45);
        CHECK(source_live_pose_test(path));
        std::ifstream gait_oracle(path+"gait-oracle.txt");unsigned histories;CHECK(bool(gait_oracle>>histories)&&histories==4);
        std::array<std::int64_t,4> final_phase{};
        for(unsigned k=0;k<histories;++k){
            unsigned rows;CHECK(bool(gait_oracle>>rows)&&rows==180);EncounterGait gait;
            for(unsigned i=0;i<rows;++i){
                double speed,heading;bool turning,guard;std::array<double,6> expected;
                CHECK(bool(gait_oracle>>speed>>heading>>turning>>guard));for(auto& v:expected)CHECK(bool(gait_oracle>>v));
                gait.advance(speed,heading,turning,guard);CHECK(gait.age==i+1&&gait.guard==guard&&gait.valid(i+1));
                const std::array<std::int64_t,6> actual{gait.visible,gait.moving,gait.phase,gait.look,gait.rib_look,gait.yaw};
                for(unsigned j=0;j<actual.size();++j){
                    auto error=EncounterGait::value(actual[j])-expected[j];
                    if(j==2||j==5)error=EncounterGait::wrap(error);
                    CHECK(std::abs(error)<2e-6);
                }
            }
            final_phase[k]=gait.phase;
        }
        gait_oracle>>std::ws;CHECK(gait_oracle.eof());std::sort(final_phase.begin(),final_phase.end());
        CHECK(std::adjacent_find(final_phase.begin(),final_phase.end())==final_phase.end());
        std::ifstream support_oracle(path+"support-oracle.txt");unsigned support_count;
        CHECK(bool(support_oracle>>support_count)&&support_count==220);
        bool changed=false;
        for(unsigned i=0;i<support_count;++i){
            PoseSupportSample sample;double left,right,expected;
            for(auto& v:sample)CHECK(bool(support_oracle>>v));
            CHECK(sample==d.pose_support[i/5+1]);
            CHECK(bool(support_oracle>>left>>right>>expected));
            CHECK(std::abs(pose_support_delta(sample,left,right)-expected)<3e-6);
            changed|=std::abs(expected)>1e-4;
        }
        support_oracle>>std::ws;CHECK(support_oracle.eof()&&changed);
        // A controlled slope verifies world-coordinate queries and rotation,
        // independently from the source rig's sole-response oracle.
        Scene slope;slope.encounter.pose_support=d.pose_support;
        slope.patches.push_back({-2000,-2000,2000,2000,600,1400,0});
        for(unsigned i=1;i<d.pose_support.size();++i){
            const auto& s=d.pose_support[i];
            CHECK(std::abs(encounter_pose_support(slope,{0,1,0},{0,0,1},i)-pose_support_delta(s,s[0]*.2e-6,s[3]*.2e-6))<1e-10);
            CHECK(std::abs(encounter_pose_support(slope,{0,1,0},{1,0,0},i)-pose_support_delta(s,s[1]*.2e-6,s[4]*.2e-6))<1e-10);
        }
        Scene old_field;std::ifstream old_stream(path+"scene-legacy.txt");
        CHECK(read_scene(old_stream,old_field)&&old_field.content==field.previous_content&&old_field.encounter.pose_support.empty());
        CHECK(old_field.encounter.pose_contact==d.pose_contact&&old_field.encounter.pose_root==d.pose_root);
        std::ifstream oracle(path+"pose-oracle.txt");unsigned n;CHECK(bool(oracle>>n)&&n==7);
        auto root=[&](unsigned i){return CombatPoint{std::round(d.pose_root[i][0]/1000.)/1000.,0,std::round(d.pose_root[i][1]/1000.)/1000.};};
        for(unsigned k=0;k<n;++k){
            double x,z;unsigned expected,first=0;CHECK(bool(oracle>>x>>z>>expected));
            const std::vector<CombatBody> body{{player_id,{x,0,z},1.72,.35}};
            for(unsigned i=d.contact;i<=encounter_contact_end(d)&&!first;++i){
                const auto low=std::max(0.,9.-double(i-1)),high=std::min(1.,21.6-double(i-1));
                if(!sampled_pose_contacts(d.pose_contact[i-1],d.pose_contact[i],root(i),{0,0,1},low,high,body,{},root(i-1)).empty())first=i;
            }
            CHECK(first==expected);
        }
        oracle>>std::ws;CHECK(oracle.eof());
        Session live(field,42,91),replay(field,0,0),legacy(old_field,42,91);
        std::optional<EncounterGait> prior_gait;
        for(unsigned i=0;i<1200&&!live.encounter().enemy_start;++i){
            prior_gait=live.encounter().gait;
            const auto* p=live.find(player_id);const auto* e=live.encounter_enemy();
            const double dx=e->x-p->x,dz=p->z-e->z,len=std::hypot(dx,dz);
            auto axis=[&](double v){return len>0?std::int32_t(std::lround(v/len*1000)):0;};
            const Move move{player_id,live.tick(),len>1100?axis(dx):0,len>1100?axis(dz):0,false};
            CHECK(live.step(move)==Result::accepted&&legacy.step(move)==Result::accepted);
        }
        CHECK(live.encounter().enemy_start&&live.encounter().has_pose_heading());
        CHECK(live.encounter().gait&&live.encounter().gait->age==live.tick()&&prior_gait&&live.encounter().gait_entry&&*live.encounter().gait_entry==*prior_gait);
        auto checkpoint=live.save();CHECK(replay.restore(checkpoint)&&replay.save()==checkpoint);
        CHECK(replay.encounter().gait_entry&&*replay.encounter().gait_entry==*prior_gait);
        const auto gait_tag=checkpoint.find("SBPOSEGAIT1 ");CHECK(gait_tag!=std::string::npos);
        auto old_checkpoint=checkpoint;old_checkpoint.erase(gait_tag,old_checkpoint.find('\n',gait_tag)-gait_tag+1);
        CHECK(replay.restore(old_checkpoint)&&replay.save()==old_checkpoint&&!replay.encounter().gait&&!replay.encounter().gait_entry);
        CHECK(replay.step({player_id,replay.tick(),0,0,false})==Result::accepted&&replay.encounter().gait&&!replay.encounter().gait_entry);
        CHECK(replay.restore(checkpoint)&&replay.save()==checkpoint);
        auto corrupt=checkpoint;const auto age_at=gait_tag+12;corrupt.replace(age_at,corrupt.find(' ',age_at)-age_at,std::to_string(live.tick()+1));
        CHECK(!replay.restore(corrupt)&&replay.save()==checkpoint);
        const auto migrated=[&](std::string save){save.replace(8,old_field.content.size(),field.content); return save;};
        CHECK(replay.restore(legacy.save())&&replay.save()==migrated(legacy.save())&&replay.save()==checkpoint);
        const auto start=live.encounter().enemy_start;
        bool moved=false;const auto hx=live.encounter().pose_heading_x,hz=live.encounter().pose_heading_z;
        const auto initial=*live.encounter_enemy();
        const CombatPoint heading{double(hx),0,double(hz)};
        const CombatRay ray=[&](CombatPoint origin,CombatPoint direction,double length){return camera_ray(field,origin,direction,length);};
        auto corrected=[&](const Entity& e,unsigned age){
            CombatPoint p{e.x/1000.,e.y/1000.,e.z/1000.};
            p[1]+=encounter_pose_support(field,p,heading,age);return p;
        };
        for(unsigned i=0;i<d.duration;++i){
            const auto prev=*live.encounter_enemy();
            const auto hp=live.vitals().health();const bool pending=!live.encounter().enemy_resolved;
            CHECK(live.step({player_id,live.tick(),0,0,false})==Result::accepted);
            CHECK(replay.step({player_id,replay.tick(),0,0,false})==Result::accepted&&live.save()==replay.save());
            CHECK(legacy.step({player_id,legacy.tick(),0,0,false})==Result::accepted);
            CHECK(live.encounter().gait&&live.encounter().gait->age==live.tick());
            if(live.encounter().enemy_start)CHECK(live.encounter().gait_entry&&*live.encounter().gait_entry==*prior_gait);
            else CHECK(!live.encounter().gait_entry);
            const auto cur=*live.encounter_enemy();const auto age=live.tick()-(start-1);
            CHECK(age>0&&age<d.pose_root.size());
            const double len=std::hypot(double(hx),double(hz));
            const auto rotated=[&](unsigned t){const auto& r=d.pose_root[t];return std::array<long,2>{std::lround((r[0]*double(hz)+r[1]*double(hx))/(len*1000)),std::lround((-r[0]*double(hx)+r[1]*double(hz))/(len*1000))};};
            const auto a=rotated(age-1),b=rotated(age);
            if(cur.x!=prev.x||cur.z!=prev.z){CHECK(cur.x-prev.x==b[0]-a[0]&&cur.z-prev.z==b[1]-a[1]);moved=true;}
            bool expected=false;
            if(pending&&encounter_contact_active(d,age)){
                const auto* p=live.find(player_id);
                const std::vector<CombatBody> target{{player_id,{p->x/1000.,p->y/1000.,p->z/1000.},1.72,.35}};
                const auto low=std::max(0.,9.-double(age-1)),high=std::min(1.,21.6-double(age-1));
                expected=!sampled_pose_contacts(d.pose_contact[age-1],d.pose_contact[age],corrected(cur,age),heading,low,high,target,ray,corrected(prev,age-1)).empty();
            }
            CHECK((live.vitals().health()<hp)==expected);
            if(age==d.contact||age==d.contact+3){
                checkpoint=live.save();CHECK(replay.restore(checkpoint)&&replay.save()==checkpoint);
                CHECK(replay.restore(legacy.save())&&replay.save()==migrated(legacy.save()));
                CHECK(replay.restore(checkpoint)&&replay.save()==checkpoint);
            }
        }
        CHECK(moved&&!live.encounter().enemy_start);
        CHECK(std::hypot(double(live.encounter_enemy()->x-initial.x),double(live.encounter_enemy()->z-initial.z))<=130.);
        std::cout<<"PASS source full-body pose root motion / actual Session checkpoint replay\n";
        std::cout<<"PASS source terrain sole correction / actual Session contact / predecessor save migration\n";
        std::cout<<"PASS source live gait clock / prior-frame admission inputs / canonical replay\n";
    }
    {
        const std::string path=std::string(argv[1])+"/encounter-pose-live/";
        Scene field;std::ifstream fs(path+"scene.txt"),fg(path+"world.glb",std::ios::binary);
        CHECK(read_scene(fs,field)&&validate_glb(fg,field.asset_bytes)&&field.encounter.live_pose_model&&field.encounter.live_pose_parts.size()>5);
        Session live(field,42,91),copy(field,0,0);CHECK(live.encounter_live_pose());
        auto approach=[](Session& s){
            for(unsigned i=0;i<1200&&!s.encounter().enemy_start;++i){
                const auto* p=s.find(player_id);const auto* e=s.encounter_enemy();const double dx=e->x-p->x,dz=p->z-e->z,len=std::hypot(dx,dz);
                auto axis=[&](double v){return len>0?std::int32_t(std::lround(v/len*1000)):0;};
                if(s.step({player_id,s.tick(),len>1100?axis(dx):0,len>1100?axis(dz):0,false})!=Result::accepted)return false;
            }
            return s.encounter().enemy_start!=0;
        };
        CHECK(approach(live));
        CHECK(live.encounter().enemy_start&&live.encounter().gait_entry&&live.encounter_live_pose());
        auto before=live.save();CHECK(copy.restore(before)&&copy.save()==before);
        auto first=live.encounter_live_pose();bool varied=false;
        for(unsigned i=0;i<44;++i){
            CHECK(live.step({player_id,live.tick(),0,0,false})==Result::accepted&&copy.step({player_id,copy.tick(),0,0,false})==Result::accepted&&copy.save()==live.save());
            const auto p=live.encounter_live_pose(),q=copy.encounter_live_pose();CHECK(bool(p)==bool(q));
            if(p){CHECK(p->rotations==q->rotations&&p->pelvis==q->pelvis&&p->attachment==q->attachment);varied|=p->attachment!=first->attachment;
                for(const auto& part:field.encounter.live_pose_parts){const auto m=encounter_part_matrix(*p,part);CHECK(m==encounter_part_matrix(*q,part));for(auto v:m)CHECK(std::isfinite(v));}}
            if(i==12){before=live.save();CHECK(copy.restore(before)&&copy.save()==before);}
        }
        CHECK(varied);std::cout<<"PASS live Session evaluated rigid pose / render matrices / canonical replay\n";
        // Real predecessor files and actual accepted movement, not just a
        // changed content hash on a modern checkpoint.
        for(const auto& item:std::array<std::pair<std::string,bool>,3>{{
            {path+"../encounter-pose-full/scene.txt",true},
            {path+"../encounter-pose-full/scene-legacy.txt",true},
            {path+"scene-live-v1.txt",false}}}){
            Scene old_scene;std::ifstream old_file(item.first);
            CHECK(read_scene(old_file,old_scene)&&old_scene.content!=field.content);
            Session old(old_scene,42,91),migrated(field,0,0),reload(field,0,0);
            CHECK(approach(old)&&old.encounter().enemy_start);
            CHECK(migrated.restore(old.save()));
            CHECK(migrated.tick()==old.tick()&&migrated.encounter().enemy_start==old.encounter().enemy_start);
            CHECK(bool(migrated.encounter_live_pose())==!item.second);
            CHECK(reload.restore(migrated.save())&&reload.save()==migrated.save());
            for(unsigned i=0;i<44;++i){
                CHECK(migrated.step({player_id,migrated.tick(),0,0,false})==Result::accepted);
                CHECK(reload.step({player_id,reload.tick(),0,0,false})==Result::accepted&&reload.save()==migrated.save());
                if(item.first==path+"../encounter-pose-full/scene.txt"){
                    CHECK(old.step({player_id,old.tick(),0,0,false})==Result::accepted);
                    CHECK(old.vitals().health()==migrated.vitals().health()&&old.encounter().enemy_start==migrated.encounter().enemy_start&&old.encounter().enemy_resolved==migrated.encounter().enemy_resolved);
                    const auto* a=old.encounter_enemy();const auto* b=migrated.encounter_enemy();
                    CHECK(a->x==b->x&&a->y==b->y&&a->z==b->z);
                }
            }
        }
        std::cout<<"PASS live pose predecessor scene migration / historical active action / canonical replay\n";
        Scene armed_field;const std::string armed_path=path+"../encounter-pose-live-equipped/";
        std::ifstream af(armed_path+"scene.txt"),ag(armed_path+"world.glb",std::ios::binary);
        CHECK(read_scene(af,armed_field)&&validate_glb(ag,armed_field.asset_bytes));
        CHECK(armed_field.content!=field.content&&armed_field.live_pose_fixture_weapon=="training_sword"&&armed_field.previous_content.empty()&&armed_field.live_pose_legacy.empty()&&armed_field.live_pose_previous.empty());
        {
            auto alternate=armed_field;
            alternate.live_pose_fixture_weapon="training_bow";
            Session trial(alternate,42,91);
            const auto* bow=trial.ledger().equipped_weapon(player_id,preferred_weapon_slot(alternate.live_pose_fixture_weapon));
            CHECK(bow&&bow->definition==alternate.live_pose_fixture_weapon);
        }
        Session armed(armed_field,42,91),armed_copy(armed_field,0,0);
        const auto* sword=armed.ledger().equipped_weapon(player_id,1);
        CHECK(sword&&sword->definition=="training_sword"&&sword->id);
        const auto record=sword->id;const auto weapon=armed.current_weapon();
        CHECK(weapon.bound&&weapon.record==record&&weapon.power==sword->power&&weapon.reach==sword->reach);
        const auto initial_armed=armed.save();CHECK(armed_copy.restore(initial_armed)&&armed_copy.save()==initial_armed);
        CHECK(!armed.restore(live.save())&&armed.save()==initial_armed);
        CHECK(!live.restore(initial_armed));
        bool admitted=false;
        for(unsigned i=0;i<1200&&!admitted;++i){
            admitted=armed.encounter_command(player_id,armed.tick(),encounter_actor,1);
            if(admitted)break;
            const auto* p=armed.find(player_id);const auto* e=armed.encounter_enemy();
            const double dx=e->x-p->x,dz=p->z-e->z,len=std::hypot(dx,dz);
            const auto axis=[&](double v){return len>0?std::int32_t(std::lround(v/len*1000)):0;};
            CHECK(armed.step({player_id,armed.tick(),len>1600?axis(dx):0,len>1600?axis(dz):0,false})==Result::accepted);
        }
        CHECK(admitted&&armed.encounter().player_start&&armed.encounter().weapon.record==record);
        CHECK(armed_copy.restore(armed.save())&&armed_copy.save()==armed.save());
        for(unsigned i=0;i<44;++i){
            CHECK(armed.step({player_id,armed.tick(),0,0,false})==Result::accepted);
            CHECK(armed_copy.step({player_id,armed_copy.tick(),0,0,false})==Result::accepted&&armed_copy.save()==armed.save());
        }
        CHECK(armed.ledger().equipped_weapon(player_id,1)&&armed.ledger().equipped_weapon(player_id,1)->id==record);
        std::cout<<"PASS equipped live pose actual ledger ownership / action admission / exact replay / separate scene identity\n";
    }
    // Source-world T5.2 end-to-end. Only movement and validated skill/
    // collection commands drive the encounter; no test teleport, raw damage,
    // currency grant or mock collision.
    if(std::ifstream(std::string(argv[1])+"/encounter/scene.txt").good()){
        Scene field;std::ifstream fs(std::string(argv[1])+"/encounter/scene.txt"),fg(std::string(argv[1])+"/encounter/world.glb",std::ios::binary);
        CHECK(read_scene(fs,field));CHECK(validate_glb(fg,field.asset_bytes));CHECK(field.encounter.enabled());
        Session live(field,42,91),resumed(field,0,0);
        const auto& e=field.encounter;auto initial=live.save();
        CHECK(live.encounter_enemy()&&live.encounter_enemy()->alive);
        CHECK(!live.encounter_command(2,0,encounter_actor,1)&&live.save()==initial);
        CHECK(!live.encounter_command(player_id,0,encounter_actor,2)&&live.save()==initial);
        CHECK(!live.encounter_command(player_id,0,encounter_actor,1)&&live.save()==initial);
        // Compare the actual inherited paid runner's MP clock against both
        // the resource component and the real Session cast path. Isolate
        // incoming enemy contacts only; use the original terrain and actor.
        if(std::ifstream mp(std::string(argv[1])+"/source-resource-cast-vectors.txt");mp.good()){
            unsigned cases;CHECK(bool(mp>>cases)&&cases==3);
            for(unsigned k=0;k<cases;++k){
                unsigned mana,pre,cancel,count;
                CHECK(bool(mp>>mana>>pre>>cancel>>count)&&count==160);
                PlayerVitals component;Locomotion component_move;
                if(pre)CHECK(component.spend(component_move,pre*resource_unit,0));
                CHECK(component.spend(component_move,mana*resource_unit,12*resource_unit));
                Scene calm=field;calm.encounter.opening=1000;
                Session clock(calm,42,91),replay(calm,0,0);
                SkillConfig cfg;cfg.count=2;cfg.mana=mana;cfg.blocks[0]={1,50,1,4,3,0,0};cfg.blocks[1]={1,50,1,3,5,1,0};
                if(!cancel){
                    if(pre)CHECK(clock.spend_skill(pre*resource_unit,0));
                    CHECK(clock.start_aimed_skill(player_id,clock.tick(),cfg,{1000000,0,0,false}));
                    const auto start=clock.save();CHECK(replay.restore(start)&&replay.save()==start);
                    CHECK(!clock.start_aimed_skill(player_id,clock.tick(),cfg,{1000000,0,0,false})&&clock.save()==start);
                }
                for(unsigned i=1;i<=count;++i){
                    unsigned tick,wait;bool hold,active;int expected;
                    CHECK(bool(mp>>tick>>hold>>active>>expected>>wait)&&tick==i);
                    component.tick(hold);
                    if(cancel==i)component.restore_mana(3*resource_unit);
                    if(component.mana()!=expected)std::cerr<<"source resource divergence case "<<k<<" tick "<<i<<" expected "<<expected<<" actual "<<component.mana()<<"\n";
                    CHECK(component.mana()==expected);
                    std::stringstream snapshot;component.write(snapshot);
                    if(!component.pristine()){
                        std::string tag;int hp,mp_value,momentum;unsigned hp_wait,mp_wait;
                        CHECK(bool(snapshot>>tag>>hp>>mp_value>>momentum>>hp_wait>>mp_wait)&&tag=="SBVITAL1"&&mp_value==expected&&mp_wait==wait);
                        std::stringstream payload;payload<<hp<<" "<<mp_value<<" "<<momentum<<" "<<hp_wait<<" "<<mp_wait;
                        PlayerVitals restored;CHECK(restored.read(payload));component=restored;
                    }else CHECK(wait==0);
                    if(!cancel){
                        CHECK(clock.step({player_id,clock.tick(),0,0,false})==Result::accepted);
                        CHECK(replay.step({player_id,replay.tick(),0,0,false})==Result::accepted);
                        CHECK(clock.save()==replay.save());
                        if(clock.vitals().mana()!=expected)std::cerr<<"live cast resource divergence case "<<k<<" tick "<<i<<" expected "<<expected<<" actual "<<clock.vitals().mana()<<"\n";
                        CHECK(clock.vitals().mana()==expected&&bool(clock.encounter().player_start)==active);
                        if(i==37||i==73||i==77||i==120){const auto save=clock.save();CHECK(replay.restore(save)&&replay.save()==save);}
                    }
                }
            }
            mp>>std::ws;CHECK(mp.eof());
            std::cout<<"PASS original paid/free/cancelled mana clock / 480 component and 320 live Session ticks / save replay\n";
        }
        // Test-only deep water at the original spawn exercises a real
        // movement transition before the first paid release.
        if(std::ifstream cancel(std::string(argv[1])+"/source-movement-cancel-vectors.txt");cancel.good()){
            Scene submerged=field;
            CHECK(!submerged.water.empty());
            submerged.water.front().surface=40000;
            submerged.encounter.opening=1000;
            Session wet(submerged,42,91),replay(submerged,0,0);
            SkillConfig cfg;cfg.count=2;cfg.mana=7;cfg.blocks[0]={1,50,1,4,3,0,0};cfg.blocks[1]={1,50,1,3,5,1,0};
            CHECK(!wet.movement().swimming&&wet.start_aimed_skill(player_id,wet.tick(),cfg,{1000000,0,0,false}));
            CHECK(wet.vitals().mana()==93*resource_unit);
            unsigned count;CHECK(bool(cancel>>count)&&count==160);
            for(unsigned i=1;i<=count;++i){
                unsigned tick,wait;bool active;int expected;
                CHECK(bool(cancel>>tick>>active>>expected>>wait)&&tick==i);
                CHECK(wet.step({player_id,wet.tick(),0,0,false})==Result::accepted);
                if(i==1){
                    CHECK(wet.movement().swimming);
                    const auto save=wet.save();CHECK(replay.restore(save)&&replay.save()==save);
                }else{
                    CHECK(replay.step({player_id,replay.tick(),0,0,false})==Result::accepted);
                    CHECK(wet.save()==replay.save());
                }
                if(wet.vitals().mana()!=expected||bool(wet.encounter().player_start)!=active)
                    std::cerr<<"movement cancellation divergence tick "<<i<<" mana "<<wet.vitals().mana()<<" expected "<<expected<<"\n";
                CHECK(wet.vitals().mana()==expected&&bool(wet.encounter().player_start)==active);
                std::stringstream ss;wet.vitals().write(ss);
                if(!wet.vitals().pristine()){
                    std::string tag;int hp,mp,momentum;unsigned hp_wait,mp_wait;
                    CHECK(bool(ss>>tag>>hp>>mp>>momentum>>hp_wait>>mp_wait)&&tag=="SBVITAL1"&&mp_wait==wait);
                }else CHECK(!wait);
            }
            cancel>>std::ws;CHECK(cancel.eof());
            std::cout<<"PASS source movement cancellation / actual swim transition / refund and save replay\n";
        }
        // Ordinary air must preserve source cast eligibility, jump input,
        // stage clock and contact while the existing vertical solver runs.
        if(std::ifstream air(std::string(argv[1])+"/source-air-cast-vectors.txt");air.good()){
            unsigned count,damage;CHECK(bool(air>>count>>damage)&&count==160&&damage>0);
            struct Row{bool active;int mana;};std::vector<Row> expected;
            for(unsigned i=1;i<=count;++i){unsigned tick;Row row;CHECK(bool(air>>tick>>row.active>>row.mana)&&tick==i);expected.push_back(row);}
            air>>std::ws;CHECK(air.eof());
            Scene close=field;
            // Test-only relocation of the same source actor on actual terrain.
            CHECK(close.spawn_x==-468000&&close.spawn_z==390000&&close.encounter.height==1098&&close.encounter.player_range==1400&&close.encounter.player_power==480);
            close.encounter.x=close.spawn_x-650;close.encounter.z=close.spawn_z;
            close.encounter.y=std::lround(terrain_at(close,close.encounter.x/1000.,close.encounter.z/1000.).height*1000);
            CHECK(close.encounter.y==36827);
            close.encounter.opening=1000;
            for(bool already_air:{false,true}){
                Session caster(close,42,91),control(close,42,91),replay(close,0,0);
                if(already_air){
                    CHECK(caster.step({player_id,caster.tick(),0,0,false,true})==Result::accepted&&!caster.movement().ground);
                    CHECK(control.step({player_id,control.tick(),0,0,false,true})==Result::accepted);
                }
                SkillConfig cfg;cfg.count=2;cfg.mana=7;cfg.blocks[0]={1,50,1,4,3,0,0};cfg.blocks[1]={1,50,1,3,5,1,0};
                CHECK(caster.start_aimed_skill(player_id,caster.tick(),cfg,{-500000,-866025,0,false}));
                const auto initial=caster.save();CHECK(replay.restore(initial)&&replay.save()==initial);
                const auto hp=caster.encounter().health;
                for(unsigned i=1;i<=count;++i){
                    const bool jump=i==1&&!already_air;
                    CHECK(caster.step({player_id,caster.tick(),0,0,false,jump})==Result::accepted);
                    CHECK(replay.step({player_id,replay.tick(),0,0,false,jump})==Result::accepted);
                    CHECK(control.step({player_id,control.tick(),0,0,false,jump})==Result::accepted);
                    CHECK(caster.save()==replay.save());
                    CHECK(caster.movement().position_metres()==control.movement().position_metres());
                    CHECK(caster.movement().ground==control.movement().ground);
                    CHECK(caster.vitals().mana()==expected[i-1].mana&&bool(caster.encounter().player_start)==expected[i-1].active);
                    if(i==1)CHECK(!caster.movement().ground);
                    if(i==18){
                        CHECK(!caster.movement().ground&&caster.encounter().player_resolved&&caster.encounter().health==hp-int(damage));
                        const auto partial=caster.save();CHECK(replay.restore(partial)&&replay.save()==partial);
                    }
                }
            }
            std::cout<<"PASS original airborne cast / jump forwarding / first airborne contact / 320 live Session ticks\n";
        }
        // Direct original live-player profile oracle. The original source
        // permits fractional attributes; fixed-point projections differ by
        // at most one 1/120 resource unit, with exact Native/WASM replay.
        if(std::ifstream profiles(std::string(argv[1])+"/source-player-profile-vectors.txt");profiles.good()){
            unsigned count;CHECK(bool(profiles>>count)&&count==3);
            for(unsigned k=0;k<count;++k){
                PlayerProfile profile;
                for(auto& x:profile.attributes)CHECK(bool(profiles>>x));
                for(auto& x:profile.overrides)CHECK(bool(profiles>>x));
                int mh,mm,ms,momentum;unsigned mana,repeat,speed,prep,n;
                CHECK(bool(profiles>>profile.physical_control>>profile.magic_control>>mh>>mm>>ms>>momentum>>mana>>repeat>>speed>>prep>>n)&&prep==600&&n==480);
                Scene calm=field;calm.encounter.opening=100000;
                Session actual(calm,42,91),replay(calm,0,0);
                auto initial=actual.save();PlayerProfile invalid=profile;invalid.attributes[0]=-1;
                CHECK(!actual.set_player_profile(invalid)&&actual.save()==initial);
                CHECK(actual.set_player_profile(profile));
                CHECK(actual.vitals().max_health()==mh&&actual.vitals().max_mana()==mm&&actual.movement().stamina_max==ms);
                auto snap=actual.save();CHECK(replay.restore(snap)&&replay.save()==snap);
                int hp,mp,sp,mom;
                const auto compare=[&](){
                    return std::abs(actual.vitals().health()-hp)<=1&&std::abs(actual.vitals().mana()-mp)<=1&&
                        std::abs(actual.movement().stamina-sp)<=1&&actual.vitals().momentum()==mom;
                };
                for(unsigned i=1;i<=prep;++i){
                    unsigned tick;CHECK(bool(profiles>>tick>>hp>>mp>>sp>>mom)&&tick==i);
                    CHECK(actual.step({player_id,actual.tick(),0,0,false})==Result::accepted);
                    CHECK(replay.step({player_id,replay.tick(),0,0,false})==Result::accepted&&actual.save()==replay.save());
                    if(!compare())std::cerr<<"profile preparation divergence case "<<k<<" tick "<<i<<"\n";
                    CHECK(compare());
                }
                actual.gain_player_momentum(momentum);
                SkillConfig cfg;cfg.count=1;cfg.mana=mana;cfg.blocks[0]={1,100,repeat,speed,4,0,0};
                CHECK(actual.start_aimed_skill(player_id,actual.tick(),cfg,{1000000,0,0,false}));
                snap=actual.save();CHECK(!actual.set_player_profile(PlayerProfile{})&&actual.save()==snap);
                CHECK(!actual.start_aimed_skill(player_id,actual.tick(),cfg,{1000000,0,0,false})&&actual.save()==snap);
                CHECK(actual.apply_player_loss(10*resource_unit)==10*resource_unit);
                CHECK(bool(profiles>>hp>>mp>>sp>>mom)&&compare());
                snap=actual.save();CHECK(replay.restore(snap)&&replay.save()==snap);
                for(unsigned i=1;i<=n;++i){
                    unsigned tick;bool active;CHECK(bool(profiles>>tick>>active>>hp>>mp>>sp>>mom)&&tick==i);
                    CHECK(actual.step({player_id,actual.tick(),0,0,false})==Result::accepted);
                    CHECK(replay.step({player_id,replay.tick(),0,0,false})==Result::accepted&&actual.save()==replay.save());
                    if(!compare())std::cerr<<"profile paid cast divergence case "<<k<<" tick "<<i<<"\n";
                    CHECK(compare()&&bool(actual.encounter().player_start)==active);
                    if(i==13||i==70||i==144||i==401){snap=actual.save();CHECK(replay.restore(snap)&&replay.save()==snap);}
                }
                // Canonical read must reject invalid profile data atomically.
                snap=actual.save();
                if(auto at=snap.find("SBPROFILE1 ");at!=std::string::npos){
                    auto corrupt=snap;const auto start=at+11,end=corrupt.find(' ',start);
                    corrupt.replace(start,end-start,"-1");
                    CHECK(!replay.restore(corrupt)&&replay.save()==snap);
                }
            }
            unsigned numbers;CHECK(bool(profiles>>numbers)&&numbers==4);
            for(unsigned i=0;i<numbers;++i){double base,intellect;int mana,momentum,expected;
                CHECK(bool(profiles>>base>>mana>>intellect>>momentum>>expected));
                CHECK(attack_power(base,mana,intellect,momentum)==expected);
            }
            profiles>>std::ws;CHECK(profiles.eof());
            std::cout<<"PASS source derived player profile / mastery / paid resource trace / 3240 Session ticks / save replay\n";
        }
        // Exact source item-record and paid resolver vectors. Registration
        // is a trusted import fixture; ownership/equip/skill are live Session paths.
        if(std::ifstream gears(std::string(argv[1])+"/source-weapon-vectors.txt");gears.good()){
            Scene calm=field;calm.encounter.opening=100000;
            Session actual(calm,42,91),replay(calm,0,0);
            std::array<DurableWeapon,4> records;
            std::array<uint32_t,4> ids{};
            for(unsigned i=0;i<records.size();++i){
                auto& w=records[i];w.owner=i?player_id:encounter_actor;
                CHECK(bool(gears>>w.definition>>w.power>>w.rate>>w.reach>>w.wear>>w.quality>>w.level>>w.grade));
                ids[i]=actual.register_weapon(w);CHECK(ids[i]&&(!i||ids[i]>ids[i-1]));
                if(i==0){
                    auto save=actual.save();
                    CHECK(!actual.equip_weapon(player_id,actual.tick(),ids[0],1)&&actual.save()==save);
                    CHECK(!actual.equip_single_weapon(player_id,actual.tick(),"training_wand")&&actual.save()==save);
                    auto cfg=single_thrust(25);cfg.blocks[0].fragment=nova_fragment;
                    CHECK(!actual.start_aimed_skill(player_id,actual.tick(),cfg,{1000000,0,0,false})&&actual.save()==save);
                }
            }
            auto save=actual.save();
            CHECK(!actual.equip_weapon(player_id,actual.tick(),ids[2],1)&&actual.save()==save);
            CHECK(actual.equip_weapon(player_id,actual.tick(),ids[3],2));
            CHECK(actual.equip_single_weapon(player_id,actual.tick(),"training_wand"));
            CHECK(!actual.ledger().equipped_weapon(player_id,2));
            const auto* equipped=actual.ledger().equipped_weapon(player_id,1);
            CHECK(equipped&&equipped->id==ids[1]&&equipped->power==records[1].power&&equipped->reach==records[1].reach&&equipped->wear==99);
            CHECK(actual.current_weapon().catalog==training_wand_profile);
            save=actual.save();CHECK(replay.restore(save)&&replay.save()==save);
            CHECK(replay.current_weapon().record==ids[1]&&replay.current_weapon().power==records[1].power);
            auto cfg=single_thrust(25);cfg.blocks[0].fragment=nova_fragment;
            CHECK(actual.start_aimed_skill(player_id,actual.tick(),cfg,{1000000,0,0,false}));
            CHECK(actual.equip_weapon(player_id,actual.tick(),ids[3],2));
            CHECK(actual.step({player_id,actual.tick(),0,0,false})==Result::accepted);
            CHECK(!actual.encounter().player_start&&actual.vitals().mana()==100*resource_unit);
            CHECK(!actual.start_aimed_skill(player_id,actual.tick(),cfg,{1000000,0,0,false}));
            // Procedural thrust freezes the selected instance; changing hands
            // after admission must not replace that cast's stats.
            CHECK(actual.equip_single_weapon(player_id,actual.tick(),"training_wand"));
            CHECK(actual.start_aimed_skill(player_id,actual.tick(),single_thrust(4),{1000000,0,0,false}));
            CHECK(actual.equip_single_weapon(player_id,actual.tick(),"training_bow"));
            CHECK(actual.encounter().weapon.record==ids[1]&&actual.current_weapon().record==ids[3]);
            save=actual.save();CHECK(replay.restore(save)&&replay.save()==save);
            for(unsigned i=0;i<33;++i){
                CHECK(actual.step({player_id,actual.tick(),0,0,false})==Result::accepted);
                CHECK(replay.step({player_id,replay.tick(),0,0,false})==Result::accepted&&actual.save()==replay.save());
            }
            // Valid miss, zero reach and zero power all have scheduled
            // stage 1. Only the first receives a source release receipt.
            for(unsigned k=0;k<3;++k){
                int reach,power,expected;unsigned released;
                CHECK(bool(gears>>reach>>power>>released>>expected));
                Session live(calm,42,91),restored(calm,0,0);
                auto w=records[1];w.reach=reach;w.power=power;
                auto id=live.register_weapon(w);CHECK(id&&live.equip_weapon(player_id,0,id,1));
                PlayerProfile profile;profile.physical_control=1;CHECK(live.set_player_profile(profile));
                auto repeat=single_thrust(7);repeat.blocks[0].repeat=2;
                CHECK(live.start_aimed_skill(player_id,0,repeat,{0,1000000,0,false}));
                for(unsigned i=0;i<18;++i)CHECK(live.step({player_id,live.tick(),0,0,false})==Result::accepted);
                CHECK(live.encounter().player_resolved&&live.encounter().released_mask==released);
                const auto snap=live.save();CHECK(restored.restore(snap)&&restored.save()==snap);
                CHECK(live.apply_player_loss(live.vitals().health())>0);
                CHECK(restored.apply_player_loss(restored.vitals().health())>0);
                CHECK(live.step({player_id,live.tick(),0,0,false})==Result::accepted);
                CHECK(restored.step({player_id,restored.tick(),0,0,false})==Result::accepted);
                CHECK(live.save()==restored.save()&&!live.encounter().player_start&&live.vitals().mana()==expected);
                if(k==0){
                    int damage;CHECK(bool(gears>>damage)&&damage>0);
                    Scene close=calm;close.encounter.x=close.spawn_x-650;close.encounter.z=close.spawn_z;
                    close.encounter.y=std::lround(terrain_at(close,close.encounter.x/1000.,close.encounter.z/1000.).height*1000);
                    Session hit(close,42,91);auto owned=hit.register_weapon(records[1]);CHECK(owned&&hit.equip_weapon(player_id,0,owned,1));
                    auto hp=hit.encounter().health;
                    CHECK(hit.start_aimed_skill(player_id,0,single_thrust(4),{-500000,-866025,0,false}));
                    for(unsigned i=0;i<18;++i)CHECK(hit.step({player_id,hit.tick(),0,0,false})==Result::accepted);
                    CHECK(hit.encounter().health==hp-damage);
                }
            }
            // Replay the original allocation script. A round trip after
            // every command also forces subsequent operations through restore.
            {
                Session inventory(calm,42,91),checkpoint(calm,0,0);
                auto foreign=inventory.register_weapon(records[0]);
                auto wand=inventory.register_weapon(records[1]);
                CHECK(inventory.register_weapon(records[2]));
                auto bow=inventory.register_weapon(records[3]);
                CHECK(foreign&&wand&&bow);
                const auto before=inventory.save();
                CHECK(!inventory.reserve_weapons(player_id,"bad.owner",1,{wand,foreign}));
                CHECK(!inventory.reserve_weapons(player_id,"bad.duplicate",1,{wand,wand}));
                CHECK(!inventory.reserve_weapons(player_id,"bad..id",1,{wand})&&inventory.save()==before);
                unsigned steps;CHECK(bool(gears>>steps)&&steps==26);
                for(unsigned i=0;i<steps;++i){
                    char op;CHECK(bool(gears>>op));
                    const auto prior=inventory.save();bool result=false;
                    if(op=='R'){
                        std::string key;unsigned expires,mask;CHECK(bool(gears>>key>>expires>>mask));
                        std::vector<uint32_t> batch;
                        if(mask&1)batch.push_back(wand);
                        if(mask&2)batch.push_back(bow);
                        result=inventory.reserve_weapons(player_id,key,expires,batch);
                    }else if(op=='L'){
                        std::string key;CHECK(bool(gears>>key));result=inventory.release_weapons(key);
                    }else if(op=='X'){
                        unsigned now,limit,count;CHECK(bool(gears>>now>>limit>>count));
                        while(inventory.tick()<now)CHECK(inventory.step({player_id,inventory.tick(),0,0,false})==Result::accepted);
                        CHECK(inventory.tick()==now&&inventory.release_expired_weapons(limit)==count);result=true;
                    }else if(op=='E')result=inventory.equip_weapon(player_id,inventory.tick(),wand,1);
                    else if(op=='B')result=inventory.equip_weapon(player_id,inventory.tick(),bow,2);
                    else if(op=='S')result=inventory.equip_single_weapon(player_id,inventory.tick(),"training_wand");
                    else if(op=='U')result=inventory.unequip_weapon(player_id,inventory.tick(),"training_wand");
                    else CHECK(false);
                    bool accepted;unsigned right,left;CHECK(bool(gears>>accepted>>right>>left));
                    auto hand=[&](unsigned slot){
                        const auto* w=inventory.ledger().equipped_weapon(player_id,slot);
                        return !w?0u:w->id==wand?1u:w->id==bow?2u:3u;
                    };
                    if(result!=accepted||hand(1)!=right||hand(2)!=left){
                        std::cerr<<"Reservation divergence at "<<i<<" "<<op<<"\n";return 1;
                    }
                    const auto snapshot=inventory.save();
                    if(!result||i==1)CHECK(snapshot==prior);
                    CHECK(checkpoint.restore(snapshot)&&checkpoint.save()==snapshot);
                    if(i==0){
                        const auto pos=snapshot.find("order.a ");CHECK(pos!=std::string::npos);
                        auto corrupt=snapshot;
                        corrupt.replace(pos,corrupt.find('\n',pos)-pos,"order.a "+std::to_string(player_id)+" 1 1 "+std::to_string(foreign));
                        CHECK(!checkpoint.restore(corrupt)&&checkpoint.save()==snapshot);
                    }
                    CHECK(inventory.restore(snapshot));
                }
                CHECK(inventory.save().find("SBWEAPONS1 ")!=std::string::npos);
                std::cout<<"PASS source owned reservations / atomic equipment / expiry / save replay\n";
            }
            {
                unsigned first,second;int remaining;CHECK(bool(gears>>first>>second>>remaining));
                Session split(calm,42,91),old(calm,0,0),copy(calm,0,0);
                SkillConfig paid;paid.count=3;paid.mana=15;
                paid.blocks={SkillBlock{1,32,1,4,4,0,0},SkillBlock{1,44,1,4,4,1,0},SkillBlock{1,24,1,4,4,2,0}};
                CHECK(split.start_aimed_skill(player_id,0,paid,{0,1000000,0,false}));
                for(unsigned i=0;i<51;++i)CHECK(split.step({player_id,split.tick(),0,0,false})==Result::accepted);
                const auto& stages=split.encounter().plan.stages;
                CHECK(split.encounter().released_mask==3&&stages[0].mana==first&&stages[1].mana==second);
                const auto mid=split.save();
                CHECK(copy.restore(mid)&&copy.save()==mid);
                auto prior=mid;const auto tag=prior.find("SBENCOUNTER3 ");CHECK(tag!=std::string::npos);
                prior.replace(tag,12,"SBENCOUNTER2");
                CHECK(old.restore(prior)&&old.save()==prior&&old.encounter().unreleased_mana()==3);
                for(auto* session:{&split,&copy,&old}){
                    CHECK(session->apply_player_loss(session->vitals().health())>0);
                    CHECK(session->step({player_id,session->tick(),0,0,false})==Result::accepted);
                }
                CHECK(split.save()==copy.save()&&split.vitals().mana()==remaining&&old.vitals().mana()==88*resource_unit);
                std::cout<<"PASS source weighted mana / second release refund / legacy allocation replay\n";
            }
            {
                Scene town;std::ifstream ts(std::string(argv[1])+"/town/scene.txt");
                CHECK(read_scene(ts,town)&&town.economy.player_silver==2);
                {
                    Session current(town,42,91);
                    CHECK(!current.find(2)&&!current.find(3));
                    for(const auto& target:town.targets)CHECK(current.find(target.id));
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-weapon-import-json.txt");source_json.good()){
                    std::string source;
                    for(unsigned i=0;i<2;++i){
                        CHECK(bool(std::getline(source_json,source)));
                        Session imported(town,42,91),replayed(town,0,0);
                        CHECK(imported.import_source_profile_and_weapons_json(source));
                        CHECK(imported.vitals().health()==42*resource_unit&&imported.vitals().mana()==50*resource_unit);
                        const auto* wand=imported.ledger().weapon(1);
                        CHECK(wand&&wand->owner==player_id&&wand->definition=="training_wand"&&wand->quality==67&&wand->level==3&&wand->wear==99&&wand->slot==1);
                        CHECK(wand->power==(i?600:870)&&wand->rate==(i?1400:1125)&&wand->reach==(i?1700:1850)&&wand->grade==(i?0u:2u));
                        CHECK(imported.ledger().weapons().size()==3&&imported.ledger().balance(player_id)==2);
                        CHECK(imported.ledger().weapon(2)&&imported.ledger().weapon(2)->wear==100&&!imported.ledger().weapon(2)->slot);
                        CHECK(imported.ledger().equipped_weapon(player_id,2)&&imported.ledger().equipped_weapon(player_id,2)->id==3);
                        auto checkpoint=imported.save();CHECK(replayed.restore(checkpoint)&&replayed.save()==checkpoint);
                        CHECK(!imported.import_source_profile_and_weapons_json(source)&&imported.save()==checkpoint);
                        CHECK(!imported.equip_weapon(player_id,0,2,1)&&imported.save()==checkpoint);
                        CHECK(imported.equip_single_weapon(player_id,0,"training_wand")&&replayed.equip_single_weapon(player_id,0,"training_wand")&&imported.save()==replayed.save());
                        CHECK(imported.ledger().equipped_weapon(player_id,1)->id==1&&!imported.ledger().equipped_weapon(player_id,2));
                        DurableWeapon extra{0,player_id,"training_wand",600,1400,1700,0,0,50,1,0};
                        CHECK(imported.register_weapon(extra)==4&&replayed.register_weapon(extra)==4&&imported.save()==replayed.save());
                    }
                    unsigned rejected=0;
                    while(std::getline(source_json,source)){
                        Session fresh(town,42,91);const auto before=fresh.save();
                        CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);++rejected;
                    }
                    CHECK(rejected==7);
                    std::cout<<"PASS source JSON owned durable weapons / stable IDs / equipped instance / atomic combined replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-weapon-identities-json.txt");source_json.good()){
                    std::string source;
                    for(unsigned reversed=0;reversed<2;++reversed){
                        CHECK(bool(std::getline(source_json,source)));
                        Session imported(town,42,91),replayed(town,0,0);
                        CHECK(imported.import_source_profile_and_weapons_json(source));
                        const auto& l=imported.ledger();
                        const auto alpha=l.source_weapon_record("legacy:alpha"),numeric=l.source_weapon_record("item:1"),beta=l.source_weapon_record("legacy:beta");
                        CHECK(alpha&&numeric==1&&beta&&alpha!=beta&&l.source_weapon_id(alpha)=="legacy:alpha"&&l.source_weapon_serial()==1);
                        const auto saved=imported.save();CHECK(saved.find("SBWEAPONIDS1 ")!=std::string::npos);
                        CHECK(replayed.restore(saved)&&replayed.save()==saved);
                        CHECK(imported.equip_single_weapon(player_id,0,"training_wand")&&replayed.equip_single_weapon(player_id,0,"training_wand"));
                        CHECK(imported.ledger().equipped_weapon(player_id,1)->id==(reversed?numeric:alpha)&&replayed.save()==imported.save());
                        DurableWeapon extra{0,player_id,"training_bow",600,1400,2100,0,0,50,1,0};
                        const auto added=imported.register_weapon(extra);CHECK(added&&replayed.register_weapon(extra)==added);
                        CHECK(l.source_weapon_id(added)=="item:2"&&l.source_weapon_serial()==3&&replayed.save()==imported.save());
                        CHECK(replayed.restore(imported.save())&&replayed.save()==imported.save());
                    }
                    CHECK(bool(std::getline(source_json,source)));
                    Session fresh(town,42,91);const auto before=fresh.save();
                    CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON legacy item identities / original order / serial allocation / canonical replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-reservation-clock-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session imported(town,42,91),replayed(town,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto& clocks=imported.ledger().source_reservation_clocks();
                    CHECK(clocks.size()==3&&clocks.at("order.now").origin_minute==1920&&clocks.at("order.now").phase==30&&clocks.at("order.now").expiry_minute==1920);
                    CHECK(!clocks.at("order.now").expected.empty());
                    const auto saved=imported.save();CHECK(saved.find("SBRESCLOCK1 ")!=std::string::npos);
                    CHECK(replayed.restore(saved)&&replayed.save()==saved);
                    CHECK(!imported.equip_single_weapon(player_id,0,"training_wand"));
                    CHECK(imported.release_expired_weapons()==1&&replayed.release_expired_weapons()==1&&imported.save()==replayed.save());
                    CHECK(!clocks.count("order.past")&&imported.release_expired_weapons()==0);
                    for(unsigned t=1;t<=90;++t){
                        CHECK(imported.step({player_id,t-1,0,0,false})==Result::accepted&&replayed.step({player_id,t-1,0,0,false})==Result::accepted);
                        const unsigned expected=(t==30||t==90)?1:0;
                        CHECK(imported.release_expired_weapons()==expected&&replayed.release_expired_weapons()==expected&&imported.save()==replayed.save());
                        if(t==29||t==89)CHECK(replayed.restore(imported.save())&&replayed.save()==imported.save());
                    }
                    CHECK(clocks.empty()&&imported.equip_single_weapon(player_id,90,"training_wand"));
                    unsigned rejected=0;
                    while(std::getline(source_json,source)){
                        Session fresh(town,42,91);const auto before=fresh.save();
                        CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);++rejected;
                    }
                    CHECK(rejected==3);
                    std::cout<<"PASS source JSON logical reservation clock / explicit expiry / canonical replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-quarantine-json.txt");source_json.good()){
                    std::string source;
                    for(unsigned i=0;i<3;++i){
                        CHECK(bool(std::getline(source_json,source)));
                        Session imported(town,42,91),replayed(town,0,0);
                        CHECK(imported.import_source_profile_and_weapons_json(source));
                        const auto& ledger=imported.ledger();const auto& archive=ledger.source_quarantine();
                        CHECK(ledger.source_quarantine_flags()==(i==2?6u:5u));
                        CHECK(archive.size()==(i==2?1u:4u)&&ledger.weapons().size()==(i==2?0u:2u));
                        CHECK(!ledger.weapon(1)&&!ledger.equipped_weapon(player_id,1));
                        if(i<2){
                            CHECK(ledger.weapon(2)&&ledger.weapon(2)->wear==2&&ledger.weapon(3)&&!ledger.weapon(4)&&!ledger.weapon(5));
                            CHECK(ledger.source_reservation_clocks().count("demo.lock"));
                            CHECK(!imported.equip_weapon(player_id,0,3,2));
                            source_profile::Value q;
                            CHECK(source_profile::Parser(archive[2]).parse(q));
                            const auto* original=q.get("original");CHECK(original&&original->get("id")->text=="item:4"&&original->get("definitionId")->text=="training_wand"&&original->get("grade")->text=="low");
                            CHECK(original->get("stats")->get("dmg")->n==5);
                            source_profile::Value equipped;
                            CHECK(source_profile::Parser(archive[3]).parse(equipped)&&equipped.get("holding")->get("location")->get("slotId")->text=="right");
                        }
                        const auto saved=imported.save();CHECK(saved.find("SBSOURCEQUAR1 ")!=std::string::npos);
                        CHECK(replayed.restore(saved)&&replayed.save()==saved&&replayed.ledger().source_quarantine()==archive);
                        DurableWeapon extra{0,player_id,"training_bow",600,1400,2100,0,0,50,1,0};
                        CHECK(imported.register_weapon(extra)==(i==2?2u:6u)&&replayed.register_weapon(extra)==(i==2?2u:6u)&&imported.save()==replayed.save());
                    }
                    CHECK(bool(std::getline(source_json,source)));
                    Session fresh(town,42,91);const auto before=fresh.save();
                    CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON recoverable demo quarantine / protected live records / canonical replay\n";
                }
                // Use actual source schedule, terrain and interact checks to
                // admit post-import player commands. No synthetic host path.
                auto funded_vendor_scene=[&](Scene& funded){
                    funded=town;funded.economy.player_silver=16;
                    const auto vendor=funded.economy.vendor;
                    auto t=std::find_if(funded.targets.begin(),funded.targets.end(),[&](const auto& row){return row.id==vendor;});
                    if(t==funded.targets.end())return false;
                    const auto view=Session(funded,42,91).target_view(*t);
                    bool near=false;
                    for(const auto offset:std::array<std::array<int,2>,4>{{{650,0},{-650,0},{0,650},{0,-650}}}){
                        funded.spawn_x=static_cast<int32_t>(std::llround(view.x*1000))+offset[0];
                        funded.spawn_z=static_cast<int32_t>(std::llround(view.z*1000))+offset[1];
                        Session probe(funded,42,91);
                        if(probe.interact(player_id,0,vendor)){near=true;break;}
                    }
                    return near;
                };
                if(std::ifstream source_json(std::string(argv[1])+"/source-lot-import-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Scene funded;CHECK(funded_vendor_scene(funded));
                    const auto vendor=funded.economy.vendor;
                    Session imported(funded,42,91),replayed(funded,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto& l=imported.ledger();
                    CHECK(l.lots().size()==4&&l.weapons().size()==1&&l.source_weapon_record("item:5")==5);
                    CHECK(l.source_record("item:1")==1&&l.source_lot_storage(1)&&!l.source_lot_storage(2));
                    CHECK(l.source_lot_exposed(3)&&!l.source_lot_exposed(4)&&l.lots().at(3).owner==vendor&&l.source_weapon_serial()==6);
                    const auto saved=imported.save();CHECK(saved.find("SBSOURCELOTS1 ")!=std::string::npos);
                    CHECK(replayed.restore(saved)&&replayed.save()==saved);
                    // Exercise the exact shared ledger trade path independently of
                    // player travel/interaction, which is covered by economy.mjs.
                    Ledger traded=l,again=replayed.ledger();
                    CHECK(!traded.trade(funded.economy,vendor,true,4,1,4));
                    CHECK(traded.trade(funded.economy,vendor,false,1,2,2)&&again.trade(funded.economy,vendor,false,1,2,2));
                    CHECK(!traded.source_record("item:1")&&traded.lots().at(3).quantity==6&&traded.source_weapon_serial()==6);
                    CHECK(traded.trade(funded.economy,vendor,true,3,1,4)&&again.trade(funded.economy,vendor,true,3,1,4));
                    CHECK(traded.source_weapon_serial()==7&&traded.balance(player_id)==16&&traded.balance(vendor)==100);
                    CHECK(traded.lots().size()==3&&traded.lots().at(2).quantity==4&&traded.lots().at(3).quantity==5&&traded.lots().at(4).quantity==2);
                    CHECK(!traded.source_record("item:6")&&traded.source_record("item:2")==2&&traded.source_lot_exposed(3)&&!traded.source_lot_exposed(4));
                    std::ostringstream left,right;traded.write(left);again.write(right);traded.write_source_lots(left);again.write_source_lots(right);
                    CHECK(left.str()==right.str());
                    CHECK(traded.source_lot_receipts().size()==2);
                    CHECK(traded.source_lot_receipts()[0].input=="item:1"&&traded.source_lot_receipts()[0].output=="item:3");
                    CHECK(traded.source_lot_receipts()[1].input=="item:3"&&traded.source_lot_receipts()[1].output=="item:2");
                    CHECK(!traded.trade(funded.economy,vendor,true,3,6,4));
                    CHECK(!imported.economy_command(player_id,0,l.revision(),2,vendor,4,1,4)&&imported.save()==saved);
                    CHECK(imported.economy_command(player_id,0,l.revision(),3,vendor,1,2,2));
                    const auto after_sale=imported.save();
                    CHECK(replayed.restore(after_sale)&&replayed.save()==after_sale);
                    CHECK(imported.economy_command(player_id,0,l.revision(),2,vendor,3,1,4));
                    CHECK(replayed.economy_command(player_id,0,replayed.ledger().revision(),2,vendor,3,1,4));
                    CHECK(imported.save()==replayed.save()&&l.source_lot_receipts().size()==2);
                    const auto after_trade=imported.save();
                    CHECK(replayed.restore(after_trade)&&replayed.save()==after_trade);
                    CHECK(l.source_lot_receipts()[0].output=="item:3"&&l.source_lot_receipts()[1].output=="item:2");
                    unsigned rejected=0;
                    while(std::getline(source_json,source)){
                        Session fresh(funded,42,91);const auto before=fresh.save();
                        CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);++rejected;
                    }
                    CHECK(rejected==3);
                    std::cout<<"PASS source JSON mixed lot identity / holding / stock exposure / full and partial trade replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-lot-receipt-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Scene funded=town;funded.economy.player_silver=16;const auto vendor=funded.economy.vendor;
                    Session imported(funded,42,91),replayed(funded,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto& l=imported.ledger();const auto& receipts=l.source_lot_receipts();
                    CHECK(receipts.size()==3&&l.balance(player_id)==18&&l.balance(vendor)==98&&l.source_weapon_serial()==8);
                    CHECK(!l.source_record("item:1")&&receipts[0].input=="item:1"&&receipts[0].output=="item:3");
                    const auto saved=imported.save();CHECK(saved.find("SBLOTRECEIPTS1 ")!=std::string::npos);
                    CHECK(replayed.restore(saved)&&replayed.save()==saved);
                    Ledger traded=l,again=replayed.ledger();std::string result,other;
                    CHECK(traded.trade_source_lot(funded.economy,vendor,false,"item:1",2,2,"trade.full",result)&&result=="item:3");
                    CHECK(traded.trade_source_lot(funded.economy,vendor,true,"item:3",1,4,"trade.split",result)&&result=="item:2");
                    CHECK(!traded.trade_source_lot(funded.economy,vendor,false,"item:1",1,2,"trade.full",result));
                    CHECK(traded.balance(player_id)==18&&traded.source_lot_receipts().size()==3);
                    CHECK(traded.trade_source_lot(funded.economy,vendor,true,"item:7",1,4,"trade.return",result)&&result=="item:7");
                    CHECK(again.trade_source_lot(funded.economy,vendor,true,"item:7",1,4,"trade.return",other)&&other==result);
                    CHECK(traded.source_record("item:7")==7&&traded.lots().at(7).owner==player_id&&!traded.source_lot_exposed(7));
                    CHECK(traded.source_weapon_serial()==8&&traded.balance(player_id)==14&&traded.balance(vendor)==102);
                    std::ostringstream left,right;
                    traded.write(left);again.write(right);traded.write_source_lots(left);again.write_source_lots(right);
                    traded.write_source_lot_receipts(left);again.write_source_lot_receipts(right);CHECK(left.str()==right.str());
                    unsigned rejected=0;
                    while(std::getline(source_json,source)){
                        Session fresh(funded,42,91);const auto before=fresh.save();
                        CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);++rejected;
                    }
                    CHECK(rejected==3);
                    std::cout<<"PASS source JSON lot receipts / erased input identity / exact retry / wallet conservation\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-lot-reservation-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Scene funded;CHECK(funded_vendor_scene(funded));const auto vendor=funded.economy.vendor;
                    Session imported(funded,42,91),replayed(funded,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto& l=imported.ledger();const auto alias=l.source_record("legacy:mugwort");
                    CHECK(alias&&l.lots().size()==3&&l.source_record_id(alias)=="legacy:mugwort");
                    CHECK(l.source_lot_reserved_quantity(alias)==2&&l.source_lot_reserved_quantity(2)==3);
                    CHECK(l.source_lot_reservations().at("lot.market").policy=="fixture.market");
                    const auto saved=imported.save();CHECK(saved.find("SBLOTLOCKS1 ")!=std::string::npos);
                    CHECK(replayed.restore(saved)&&replayed.save()==saved);
                    Ledger traded=l,again=replayed.ledger();std::string result,other;
                    CHECK(!traded.trade_source_lot(funded.economy,vendor,true,"item:2",3,4,"lot.blocked",result));
                    CHECK(traded.trade_source_lot(funded.economy,vendor,true,"item:2",2,4,"lot.free",result)&&result=="item:3");
                    CHECK(again.trade_source_lot(funded.economy,vendor,true,"item:2",2,4,"lot.free",other)&&other==result);
                    CHECK(traded.lots().at(alias).quantity==4&&traded.lots().at(2).quantity==3&&traded.lots().at(3).quantity==4&&traded.source_weapon_serial()==5);
                    CHECK(traded.source_lot_reserved_quantity(2)==3&&!traded.trade(funded.economy,vendor,true,2,1,4));
                    CHECK(traded.release_expired_weapons(59,32)==0&&traded.release_expired_weapons(60,32)==1&&traded.release_expired_weapons(120,32)==1);
                    CHECK(again.release_expired_weapons(59,32)==0&&again.release_expired_weapons(60,32)==1&&again.release_expired_weapons(120,32)==1);
                    CHECK(traded.source_lot_reservations().empty()&&traded.source_lot_reserved_quantity(2)==0);
                    std::ostringstream left,right;traded.write(left);again.write(right);traded.write_source_lots(left);again.write_source_lots(right);
                    traded.write_source_lot_receipts(left);again.write_source_lot_receipts(right);
                    traded.write_source_lot_reservations(left);again.write_source_lot_reservations(right);CHECK(left.str()==right.str());
                    CHECK(!imported.economy_command(player_id,0,l.revision(),2,vendor,2,3,4)&&imported.save()==saved);
                    CHECK(imported.economy_command(player_id,0,l.revision(),2,vendor,2,2,4));
                    CHECK(l.source_lot_reserved_quantity(2)==3&&l.lots().at(2).quantity==3);
                    const auto after_partial=imported.save();
                    CHECK(replayed.restore(after_partial)&&replayed.save()==after_partial);
                    CHECK(replayed.ledger().source_lot_reserved_quantity(2)==3);
                    CHECK(imported.release_weapons("lot.market")&&replayed.release_weapons("lot.market"));
                    CHECK(imported.save()==replayed.save());
                    unsigned rejected=0;
                    while(std::getline(source_json,source)){
                        Session fresh(funded,42,91);const auto before=fresh.save();
                        CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);++rejected;
                    }
                    CHECK(rejected==3);
                    std::cout<<"PASS source JSON partial owned and market lot locks / merge exclusion / expiry replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-reserved-operation-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Scene funded=town;funded.economy.player_silver=16;const auto vendor=funded.economy.vendor;
                    Session imported(funded,42,91),replayed(funded,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto& l=imported.ledger();const auto saved=imported.save();
                    CHECK(replayed.restore(saved)&&replayed.save()==saved);
                    auto command=[&](const std::string& key,const std::string& lock,const std::string& policy,bool purchase){
                        SourceReservedCommand q;q.key=key;q.reservation=lock;q.policy=policy;q.actor=player_id;
                        q.recipient=purchase?player_id:vendor;q.tick=480;q.purchase=purchase;
                        const auto& reservation=l.source_lot_reservations().at(lock);
                        for(size_t i=0;i<reservation.allocations.size();++i){
                            const auto& a=reservation.allocations[i];
                            q.allocations.push_back({l.source_record_id(a.record),reservation.clock.expected[i],a.quantity,a.merchant,a.unit_price});
                        }
                        return q;
                    };
                    const auto move=command("mix.commit","mix.lock","fixture.transfer",false),buy=command("market.commit","market.lock","fixture.purchase",true);
                    bool allowed=false;unsigned calls=0;Ledger::SourcePolicyGuard guard=[&](const auto&,const auto&){++calls;return allowed;};
                    SourceReservedResult result;
                    CHECK(!imported.equip_weapon(player_id,0,2,1)&&imported.save()==saved);
                    CHECK(!imported.commit_source_reserved(move,guard,result)&&!imported.commit_source_reserved(buy,guard,result)&&calls==2&&imported.save()==saved);
                    allowed=true;
                    CHECK(imported.commit_source_reserved(move,guard,result));
                    CHECK(result.allocations.size()==2&&result.allocations[0].first=="item:4"&&result.allocations[1].first=="item:2");
                    CHECK(l.weapon(2)&&l.weapon(2)->owner==vendor&&!l.weapon(2)->slot);
                    const auto after_move=imported.save();CHECK(replayed.restore(after_move)&&replayed.save()==after_move);
                    CHECK(imported.commit_source_reserved(buy,guard,result)&&result.total==8&&result.allocations[0].first=="item:1");
                    CHECK(l.lots().at(1).quantity==4&&l.lots().at(3).quantity==3&&l.lots().at(4).quantity==2&&l.source_weapon_serial()==6);
                    CHECK(l.balance(player_id)==8&&l.balance(vendor)==108&&l.source_lot_reservations().empty());
                    const auto committed=imported.save();CHECK(committed.find("SBRESRECEIPTS1 ")!=std::string::npos);
                    CHECK(replayed.restore(committed)&&replayed.save()==committed);
                    allowed=false;const auto prior_calls=calls;
                    CHECK(replayed.commit_source_reserved(move,guard,result)&&result.allocations[0].first=="item:4");
                    CHECK(replayed.commit_source_reserved(buy,guard,result)&&result.total==8&&calls==prior_calls&&replayed.save()==committed);
                    auto conflict=buy;conflict.tick=481;
                    CHECK(!replayed.commit_source_reserved(conflict,guard,result)&&replayed.save()==committed);
                    CHECK(bool(std::getline(source_json,source)));
                    Session fresh(funded,42,91);const auto before=fresh.save();
                    CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON mixed owned reservation transfer / guarded purchase / exact operation replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-production-history-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session imported(town,42,91),replayed(town,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto& l=imported.ledger();const auto worker=town.economy.worker;
                    CHECK(l.source_pruned_receipts()==81&&l.source_production_receipts().size()==120);
                    CHECK(l.source_production_summary().at({worker,"starter:craft:starter_dried_mugwort"})==81&&l.produced(worker)==201);
                    CHECK(l.source_production_receipts().front().key=="produce:81"&&l.source_production_receipts().back().key=="produce:200");
                    CHECK(!l.source_record("item:1")&&l.lots().size()==1&&l.lots().at(2).quantity==201&&l.lots().at(2).quality==67&&l.source_weapon_serial()==203);
                    const auto saved=imported.save();CHECK(saved.find("SBPRODHIST1 ")!=std::string::npos);
                    CHECK(replayed.restore(saved)&&replayed.save()==saved&&replayed.ledger().produced(worker)==201);
                    unsigned rejected=0;
                    while(std::getline(source_json,source)){
                        Session fresh(town,42,91);const auto before=fresh.save();
                        CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);++rejected;
                    }
                    CHECK(rejected==3);
                    std::cout<<"PASS source JSON NPC production and compacted recipe receipt history / canonical replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-npc-receipt-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session imported(town,42,91),replayed(town,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto& l=imported.ledger();const auto worker=town.economy.worker,vendor=town.economy.vendor;
                    CHECK(l.balance(player_id)==4&&l.balance(vendor)==102&&l.balance(worker)==0&&l.produced(worker)==1);
                    CHECK(l.source_lot_receipts().size()==1&&l.source_reserved_receipts().size()==1&&l.source_production_receipts().size()==1);
                    CHECK(l.source_receipt_order()==std::vector<std::string>({"player.sale","npc.purchase","npc.produce"}));
                    CHECK(!l.source_record("item:2")&&l.lots().at(3).owner==worker&&l.source_weapon_serial()==4);
                    CHECK(l.quote(town.economy,vendor,3,true)==6&&l.quote(town.economy,vendor,3,false)==3);
                    CHECK(town.economy.quote(vendor,3,true)==0); // legacy command table unchanged
                    const auto saved=imported.save();CHECK(saved.find("SBRECEIPTORDER1 ")!=std::string::npos);
                    CHECK(replayed.restore(saved)&&replayed.save()==saved);
                    const auto& prior=l.source_reserved_receipts().front();
                    SourceReservedResult result;Ledger::SourcePolicyGuard denied=[](const auto&,const auto&){return false;};
                    CHECK(replayed.commit_source_reserved(prior.command,denied,result)&&result.total==4&&result.allocations[0].first=="item:2");
                    CHECK(replayed.save()==saved);
                    unsigned rejected=0;
                    while(std::getline(source_json,source)){
                        Session fresh(town,42,91);const auto before=fresh.save();
                        CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);++rejected;
                    }
                    CHECK(rejected==4);
                    std::cout<<"PASS source JSON interleaved NPC purchase / production / wallet history replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-mixed-compaction-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Scene funded=town;funded.economy.player_silver=500;
                    Session imported(funded,42,91),replayed(funded,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto worker=funded.economy.worker,vendor=funded.economy.vendor;
                    const auto initial=imported.save();CHECK(replayed.restore(initial)&&replayed.save()==initial);
                    Ledger l=imported.ledger(),again=replayed.ledger();std::string result,other;
                    for(unsigned i=0;i<81;++i){
                        const bool buy=i%2==1;const auto key="mix.trade:"+std::to_string(i);
                        CHECK(l.trade_source_lot(funded.economy,vendor,buy,"item:203",1,buy?4:2,key,result)&&result=="item:203");
                        CHECK(again.trade_source_lot(funded.economy,vendor,buy,"item:203",1,buy?4:2,key,other)&&other==result);
                    }
                    CHECK(l.source_pruned_receipts()==162&&l.source_production_summary().at({worker,"starter:craft:starter_dried_mugwort"})==162&&l.produced(worker)==201);
                    CHECK(l.source_production_receipts().size()==39&&l.source_lot_receipts().size()==81&&l.source_receipt_order().size()==120);
                    CHECK(l.source_receipt_order()[0]=="mix.produce:162"&&l.source_receipt_order()[39]=="mix.trade:0"&&l.source_receipt_order()[119]=="mix.trade:80");
                    CHECK(l.balance(player_id)==422&&l.balance(vendor)==178&&l.source_weapon_serial()==204);
                    std::ostringstream left,right;
                    l.write(left);again.write(right);l.write_source_lots(left);again.write_source_lots(right);
                    l.write_source_lot_receipts(left);again.write_source_lot_receipts(right);
                    l.write_source_production_history(left);again.write_source_production_history(right);
                    l.write_source_receipt_order(left);again.write_source_receipt_order(right);
                    CHECK(left.str()==right.str());
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON cross-kind receipt compaction / production count / chronological keys\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-reserved-produce-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session imported(town,42,91),replayed(town,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto& l=imported.ledger();const auto worker=town.economy.worker;
                    const auto saved=imported.save();CHECK(replayed.restore(saved)&&replayed.save()==saved);
                    SourceProduceCommand q;q.key="produce.commit";q.reservation="produce.lock";q.recipe="starter:craft:starter_dried_mugwort";
                    q.actor=worker;q.tick=480;q.seed=17;q.input="item:1";q.expected=l.source_lot_reservations().at(q.reservation).clock.expected.front();
                    bool allowed=false;unsigned calls=0;
                    Ledger::SourceProduceGuard guard=[&](const auto&,const auto&){++calls;return allowed;};
                    SourceProductionReceipt result,other;
                    CHECK(!imported.commit_source_produce(q,guard,result)&&calls==1&&imported.save()==saved);
                    allowed=true;CHECK(imported.commit_source_produce(q,guard,result)&&calls==2);
                    CHECK(result.output=="item:2"&&result.item==3&&result.quality==73&&!l.source_record("item:1"));
                    CHECK(l.lots().at(2).quantity==1&&l.produced(worker)==1&&l.source_lot_reservations().empty());
                    CHECK(replayed.commit_source_produce(q,guard,other)&&other.output==result.output&&replayed.save()==imported.save());
                    const auto committed=imported.save();CHECK(replayed.restore(committed)&&replayed.save()==committed);
                    const auto before=calls;allowed=false;
                    CHECK(replayed.commit_source_produce(q,guard,other)&&other.output=="item:2"&&calls==before);
                    auto conflict=q;conflict.seed=18;
                    CHECK(!replayed.commit_source_produce(conflict,guard,other)&&replayed.save()==committed);
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON reserved production / quality and exact receipt retry\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-clock-acquired-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session imported(town,42,91),replayed(town,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    CHECK(imported.source_game_minute()==2250&&imported.source_game_phase()==30);
                    const auto& times=imported.source_acquired_at();
                    CHECK(times.size()==3&&times.at("retired:material")==8000000000000000ULL&&times.at("roadside_mugwort")==8000000000000001ULL&&times.at("wave_cap_mushroom")==8000000000000002ULL);
                    const auto vendor=std::find_if(town.targets.begin(),town.targets.end(),[&](const auto& t){return t.id==town.economy.vendor;});
                    CHECK(vendor!=town.targets.end());
                    const auto expected=resident_at(town,*vendor,330*60+30),actual=imported.target_view(*vendor);
                    CHECK(actual.x==expected.x&&actual.y==expected.y&&actual.z==expected.z&&actual.mode==expected.mode);
                    const auto saved=imported.save();CHECK(saved.find("SBSOURCECLOCK1 2250 30")!=std::string::npos&&saved.find("SBACQUIRED1 3")!=std::string::npos);
                    CHECK(replayed.restore(saved)&&replayed.save()==saved);
                    for(uint64_t i=0;i<30;++i){
                        CHECK(imported.step({player_id,i,0,0,false})==Result::accepted);
                        CHECK(replayed.step({player_id,i,0,0,false})==Result::accepted);
                        if(i==28)CHECK(imported.source_game_minute()==2250&&imported.source_game_phase()==59);
                    }
                    CHECK(imported.source_game_minute()==2251&&imported.source_game_phase()==0&&imported.save()==replayed.save());
                    const auto advanced=imported.save();CHECK(replayed.restore(advanced)&&replayed.save()==advanced);
                    unsigned rejected=0;
                    while(std::getline(source_json,source)){
                        Session fresh(town,42,91);const auto before=fresh.save();
                        CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);++rejected;
                    }
                    CHECK(rejected==2);
                    std::cout<<"PASS source JSON absolute logical clock / resident phase / acquisition metadata replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-scheduler-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session imported(town,42,91),replayed(town,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto worker=town.economy.worker,vendor=town.economy.vendor;
                    CHECK(imported.source_game_minute()==1980&&imported.source_scheduler()->world_tick==1980);
                    CHECK(imported.source_scheduler()->jobs.at(worker).key=="npcjob:2"&&imported.source_scheduler()->jobs.at(worker).due==1992);
                    CHECK(imported.source_scheduler()->signals.at("serneld_road_safe")==0);
                    const auto saved=imported.save();CHECK(saved.find("SBSOURCEWORLD1 ")!=std::string::npos);
                    CHECK(replayed.restore(saved)&&replayed.save()==saved);
                    for(uint64_t i=0;i<12*60;++i){
                        CHECK(imported.step({player_id,i,0,0,false})==Result::accepted);
                        CHECK(replayed.step({player_id,i,0,0,false})==Result::accepted);
                        if(i==359){const auto midway=imported.save();CHECK(replayed.restore(midway)&&replayed.save()==midway);}
                        if(i==12*60-2)CHECK(imported.ledger().quantity(worker,3)==0);
                    }
                    CHECK(imported.ledger().quantity(worker,3)==1&&imported.ledger().lots().at(2).quality==73&&imported.ledger().produced(worker)==1);
                    const auto& completed=imported.source_scheduler()->jobs.at(worker);
                    CHECK(completed.kind==0&&completed.key=="npcjob:3"&&completed.last_key=="npcjob:2"&&completed.last_ok&&completed.due==1993);
                    CHECK(imported.source_scheduler()->world_tick==1992&&imported.source_scheduler()->next_serial==4&&imported.ledger().jobs().empty()&&imported.save()==replayed.save());
                    const auto after=imported.save();CHECK(replayed.restore(after)&&replayed.save()==after);
                    for(unsigned i=0;i<2;++i){
                        CHECK(bool(std::getline(source_json,source)));
                        Session fresh(town,42,91);const auto before=fresh.save();
                        CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);
                    }
                    CHECK(bool(std::getline(source_json,source)));
                    Session buying(town,42,91),again(town,0,0);
                    CHECK(buying.import_source_profile_and_weapons_json(source));
                    CHECK(buying.source_scheduler()->jobs.at(worker).key=="npcjob:4"&&buying.source_scheduler()->jobs.at(vendor).key=="npcjob:2");
                    CHECK(again.restore(buying.save())&&again.save()==buying.save());
                    for(uint64_t i=0;i<60;++i){
                        CHECK(buying.step({player_id,i,0,0,false})==Result::accepted);
                        CHECK(again.step({player_id,i,0,0,false})==Result::accepted);
                    }
                    CHECK(buying.ledger().balance(worker)==0&&buying.ledger().balance(vendor)==104&&buying.ledger().quantity(worker,1)==1);
                    CHECK(buying.ledger().source_reserved_receipts().size()==1&&buying.ledger().source_reserved_receipts()[0].command.key=="npcjob:4");
                    const auto& settled=buying.source_scheduler()->jobs.at(worker);const auto& peer=buying.source_scheduler()->jobs.at(vendor);
                    CHECK(settled.kind==0&&settled.key=="npcjob:5"&&settled.last_ok&&settled.affinity==1&&peer.affinity==1);
                    CHECK(settled.cooperation_tick==1981&&peer.cooperation_tick==1981&&buying.ledger().jobs().empty()&&buying.save()==again.save());
                    const auto after_buy=buying.save();CHECK(again.restore(after_buy)&&again.save()==after_buy);
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON authored stationary NPC scheduler / logical completion / policy settlement and replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-scheduler-continuation-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session s(town,42,91),again(town,0,0);const auto worker=town.economy.worker,vendor=town.economy.vendor;
                    CHECK(s.import_source_profile_and_weapons_json(source));
                    for(uint64_t i=0;i<4*60;++i)CHECK(s.step({player_id,i,0,0,false})==Result::accepted);
                    const auto& running=s.source_scheduler()->jobs.at(worker);
                    CHECK(running.kind==1&&running.key=="npcjob:2"&&running.due==1993&&running.produce_seed==1981);
                    CHECK(s.ledger().source_lot_reservations().at("npcjob:2").clock.expected[0]==running.expected);
                    CHECK(s.pause_source_npc(worker,"npcjob:2")&&s.ledger().source_lot_reservations().empty());
                    CHECK(s.source_scheduler()->jobs.at(worker).remaining==9);
                    const auto paused=s.save();CHECK(paused.find("SBSOURCEWORLD2 ")!=std::string::npos&&again.restore(paused)&&again.save()==paused);
                    CHECK(bool(std::getline(source_json,source)));
                    Session fromSource(town,42,91);
                    CHECK(fromSource.import_source_profile_and_weapons_json(source));
                    CHECK(fromSource.source_scheduler()->jobs.at(worker).remaining==9&&fromSource.ledger().source_lot_reservations().empty());
                    for(uint64_t i=4*60;i<6*60;++i){
                        CHECK(s.step({player_id,i,0,0,false})==Result::accepted);
                        CHECK(again.step({player_id,i,0,0,false})==Result::accepted);
                        CHECK(fromSource.step({player_id,i-4*60,0,0,false})==Result::accepted);
                    }
                    CHECK(s.resume_source_npc(worker,"npcjob:2")&&again.resume_source_npc(worker,"npcjob:2")&&fromSource.resume_source_npc(worker,"npcjob:2"));
                    CHECK(s.source_scheduler()->jobs.at(worker).due==1995&&s.source_scheduler()->jobs.at(worker).produce_seed==1986);
                    const auto resumed=s.save();CHECK(again.restore(resumed)&&again.save()==resumed);
                    for(uint64_t i=6*60;i<15*60;++i){
                        CHECK(s.step({player_id,i,0,0,false})==Result::accepted);
                        CHECK(again.step({player_id,i,0,0,false})==Result::accepted);
                        CHECK(fromSource.step({player_id,i-4*60,0,0,false})==Result::accepted);
                    }
                    CHECK(s.save()==again.save()&&s.ledger().quantity(worker,3)==1&&fromSource.ledger().quantity(worker,3)==1);
                    CHECK(s.source_scheduler()->jobs.at(worker).key=="npcjob:3"&&fromSource.source_scheduler()->jobs.at(worker).key=="npcjob:3");
                    CHECK(bool(std::getline(source_json,source)));
                    Session v(town,42,91);CHECK(v.import_source_profile_and_weapons_json(source));
                    for(uint64_t i=0;i<26*60;++i)CHECK(v.step({player_id,i,0,0,false})==Result::accepted);
                    const auto& work=v.source_scheduler()->jobs.at(vendor);
                    CHECK(work.kind==3&&work.key=="npcjob:4"&&work.last_key=="npcjob:2"&&work.last_ok&&work.due==2031);
                    CHECK(std::abs(work.duty-30.38)<1e-9&&std::abs(work.fatigue-29.34)<1e-9);
                    CHECK(again.restore(v.save())&&again.save()==v.save());
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON authored production decision / pause resume / stationary work continuation\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-scheduler-travel-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session s(town,42,91),again(town,0,0);const auto worker=town.economy.worker;
                    CHECK(s.import_source_profile_and_weapons_json(source));
                    const auto& initial=s.source_scheduler()->jobs.at(worker);const auto duration=initial.due-initial.start;
                    CHECK(initial.kind==5&&duration>2);
                    const auto target=std::find_if(town.targets.begin(),town.targets.end(),[&](const auto& t){return t.id==worker;});CHECK(target!=town.targets.end());
                    const auto before=s.target_view(*target);CHECK(before.mode==3);
                    for(uint64_t i=0;i<60;++i)CHECK(s.step({player_id,i,0,0,false})==Result::accepted);
                    const auto moved=s.target_view(*target);
                    CHECK(std::hypot(moved.x-before.x,moved.z-before.z)>.01);
                    CHECK(s.pause_source_npc(worker,"npcjob:2")&&s.source_scheduler()->jobs.at(worker).remaining==duration-1);
                    CHECK(s.target_view(*target).x==moved.x&&s.target_view(*target).z==moved.z);
                    const auto paused=s.save();CHECK(paused.find("SBSOURCEWORLD3 ")!=std::string::npos&&again.restore(paused)&&again.save()==paused);
                    CHECK(bool(std::getline(source_json,source)));Session imported(town,42,91);CHECK(imported.import_source_profile_and_weapons_json(source));
                    CHECK(imported.source_scheduler()->jobs.at(worker).remaining==duration-1&&std::hypot(imported.target_view(*target).x-moved.x,imported.target_view(*target).z-moved.z)<1e-6);
                    for(uint64_t i=60;i<120;++i)CHECK(s.step({player_id,i,0,0,false})==Result::accepted);
                    CHECK(s.resume_source_npc(worker,"npcjob:2"));
                    CHECK(s.source_scheduler()->jobs.at(worker).start==1983);
                    const auto resumed=s.save();CHECK(again.restore(resumed)&&again.save()==resumed);
                    const auto finish=s.source_scheduler()->jobs.at(worker).due;
                    for(uint64_t i=120;i<(finish-1981)*60;++i)CHECK(s.step({player_id,i,0,0,false})==Result::accepted);
                    const auto& arrived=s.source_scheduler()->jobs.at(worker);
                    CHECK(arrived.kind==0&&arrived.key=="npcjob:3"&&arrived.last_ok&&arrived.last_action=="starter_travel");
                    CHECK(std::hypot(arrived.point[0]-target->x/1000.,arrived.point[2]-target->z/1000.)<=.02);
                    CHECK(again.restore(s.save())&&again.save()==s.save());
                    CHECK(bool(std::getline(source_json,source)));Session bad(town,42,91);const auto initialBad=bad.save();CHECK(!bad.import_source_profile_and_weapons_json(source)&&bad.save()==initialBad);
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON authored return travel / pause replan / logical arrival and replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-scheduler-failed-resume-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session s(town,42,91),again(town,0,0);const auto worker=town.economy.worker;
                    CHECK(s.import_source_profile_and_weapons_json(source));
                    const auto saved=s.save();CHECK(again.restore(saved)&&again.save()==saved);
                    bool resumed=true;
                    CHECK(!s.resume_source_npc(worker,"npcjob:wrong",&resumed)&&!resumed&&s.save()==saved);
                    CHECK(s.resume_source_npc(worker,"npcjob:2",&resumed)&&!resumed);
                    CHECK(again.resume_source_npc(worker,"npcjob:2",&resumed)&&!resumed&&again.save()==s.save());
                    const auto& j=s.source_scheduler()->jobs.at(worker);
                    CHECK(j.kind==0&&j.key=="npcjob:3"&&j.due==1983&&j.last_key=="npcjob:2"&&!j.last_ok&&j.last_reason=="unavailable"&&j.backoff==1987);
                    CHECK(s.ledger().source_lot_reservations().empty()&&s.ledger().quantity(worker,1)==1&&s.ledger().quantity(worker,3)==1);
                    CHECK(again.restore(s.save())&&again.save()==s.save());
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON unavailable NPC resume / action backoff / exact decision replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-scheduler-market-decision-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session s(town,42,91),again(town,0,0);const auto worker=town.economy.worker,vendor=town.economy.vendor;
                    CHECK(s.import_source_profile_and_weapons_json(source));
                    for(uint64_t i=0;i<60;++i)CHECK(s.step({player_id,i,0,0,false})==Result::accepted);
                    const auto& purchase=s.source_scheduler()->jobs.at(worker);
                    CHECK(purchase.kind==2&&purchase.key=="npcjob:4"&&purchase.due==1982);
                    CHECK(s.ledger().source_lot_reservations().count(purchase.key)&&again.restore(s.save()));
                    for(uint64_t i=60;i<120;++i){CHECK(s.step({player_id,i,0,0,false})==Result::accepted);CHECK(again.step({player_id,i,0,0,false})==Result::accepted);}
                    CHECK(s.save()==again.save()&&s.ledger().balance(worker)==0&&s.ledger().balance(vendor)==104&&s.ledger().quantity(worker,1)==1);
                    CHECK(bool(std::getline(source_json,source)));
                    Session outgoing(town,42,91);CHECK(outgoing.import_source_profile_and_weapons_json(source));
                    for(uint64_t i=0;i<60;++i)CHECK(outgoing.step({player_id,i,0,0,false})==Result::accepted);
                    const auto& trip=outgoing.source_scheduler()->jobs.at(worker);
                    CHECK(trip.kind==5&&trip.place=="craft_market_1"&&trip.key=="npcjob:2");
                    CHECK(bool(std::getline(source_json,source)));
                    Session original(town,42,91);CHECK(original.import_source_profile_and_weapons_json(source));
                    const auto& expected=original.source_scheduler()->jobs.at(worker);
                    CHECK(trip.route==expected.route&&trip.due==expected.due);
                    CHECK(again.restore(outgoing.save())&&again.save()==outgoing.save());
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON market decision / reservation admission / outbound route replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-scheduler-joint-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    const auto assistant=town.source_joint.assistant,carpenter=town.source_joint.carpenter;
                    CHECK(assistant&&carpenter&&town.source_joint.route.size()>1);
                    Session s(town,42,91),again(town,0,0);CHECK(s.import_source_profile_and_weapons_json(source));
                    CHECK(s.source_scheduler()->jobs.at(assistant).kind==0&&s.source_scheduler()->jobs.at(carpenter).kind==3);
                    CHECK(s.step({player_id,0,0,0,false})==Result::accepted);
                    const auto& j=s.source_scheduler()->jobs.at(assistant);
                    CHECK(j.kind==7&&j.peer_worker==carpenter&&j.peer_job==s.source_scheduler()->jobs.at(carpenter).key);
                    CHECK(again.restore(s.save())&&again.save()==s.save());
                    CHECK(bool(std::getline(source_json,source)));Session pending(town,42,91);CHECK(pending.import_source_profile_and_weapons_json(source));
                    CHECK(pending.source_scheduler()->jobs.at(assistant).peer_job==j.peer_job);
                    for(uint64_t i=1;i<480;++i){CHECK(s.step({player_id,i,0,0,false})==Result::accepted);CHECK(again.step({player_id,i,0,0,false})==Result::accepted);}
                    CHECK(s.save()==again.save());
                    const auto& a=s.source_scheduler()->jobs.at(assistant);const auto& c=s.source_scheduler()->jobs.at(carpenter);
                    CHECK(a.kind==0&&a.last_ok&&a.last_action=="starter_joint_carpentry"&&a.cooperation_peer==carpenter&&a.affinity==1&&a.cooperation_tick==1988);
                    CHECK(c.kind==3&&c.cooperation_peer==assistant&&c.affinity==1&&c.cooperation_tick==1988);
                    CHECK(std::abs(a.duty-(55+8*.13-20))<1e-9&&std::abs(a.fatigue-(15+8*.09+8))<1e-9&&std::abs(c.duty-(55+8*.13-12))<1e-9);
                    CHECK(again.restore(s.save())&&again.save()==s.save());
                    CHECK(bool(std::getline(source_json,source)));Session success(town,42,91);CHECK(success.import_source_profile_and_weapons_json(source));
                    CHECK(success.source_scheduler()->jobs.at(assistant).affinity==a.affinity&&success.source_scheduler()->jobs.at(carpenter).duty==c.duty);
                    for(uint64_t i=0;i<60;++i)CHECK(pending.step({player_id,i,0,0,false})==Result::accepted);
                    const auto peer=pending.source_scheduler()->jobs.at(carpenter).key;
                    CHECK(pending.pause_source_npc(carpenter,peer));
                    for(uint64_t i=60;i<480;++i)CHECK(pending.step({player_id,i,0,0,false})==Result::accepted);
                    const auto& f=pending.source_scheduler()->jobs.at(assistant);
                    CHECK(!f.last_ok&&f.last_reason=="unavailable"&&f.backoff==1993&&!f.cooperation_tick&&pending.source_scheduler()->jobs.at(carpenter).remaining);
                    CHECK(again.restore(pending.save())&&again.save()==pending.save());
                    CHECK(bool(std::getline(source_json,source)));Session failed(town,42,91);CHECK(failed.import_source_profile_and_weapons_json(source));
                    CHECK(failed.source_scheduler()->jobs.at(assistant).last_reason=="unavailable"&&!std::getline(source_json,source));
                    std::cout<<"PASS source JSON joint carpenter / exact peer job / two-sided needs and interrupted peer replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-scheduler-roster-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session s(town,42,91),again(town,0,0);
                    CHECK(s.import_source_profile_and_weapons_json(source));
                    CHECK(s.source_scheduler()&&s.source_scheduler()->jobs.size()==35&&s.ledger().wallets().size()==36);
                    const auto npc=[&](const std::string& name)->Id{for(const auto& t:town.targets)if(t.kind==4&&t.identity==name)return t.id;return 0;};
                    CHECK(s.ledger().balance(npc("starter-worker-shop-04"))==10);
                    CHECK(s.ledger().balance(npc("starter-worker-workshop-03"))==2);
                    CHECK(s.ledger().balance(npc("starter-worker-stall-04"))==8);
                    CHECK(s.ledger().has_wallet(npc("starter-carpenter-01"))&&s.ledger().balance(npc("starter-carpenter-01"))==0);
                    CHECK(s.ledger().quantity(npc("starter-worker-workshop-03"),source_starter_item("sunpetal"))==1);
                    CHECK(s.ledger().source_offer(town.economy.vendor,source_starter_item("salt_star_herb"))->buy==10);
                    CHECK(s.source_scheduler()->jobs.at(town.economy.worker).kind==1);
                    CHECK(s.source_scheduler()->jobs.at(npc("starter-carpenter-01")).default_dialogue);
                    CHECK(s.source_scheduler()->jobs.at(town.economy.vendor).extra_needs.at("serneld_memorial")==100);
                    CHECK(s.source_scheduler()->jobs.at(npc("starter-cook-01")).extra_needs.at("starter_kitchen_supply")==60);
                    const auto saved=s.save();
                    CHECK(saved.find("SBSOURCEACTORS1 ")!=std::string::npos&&saved.find("SBSOURCEWORLD5 ")!=std::string::npos);
                    CHECK(again.restore(saved)&&again.save()==saved);
                    CHECK(again.ledger().wallets()==s.ledger().wallets()&&again.source_scheduler()->jobs.size()==35);
                    for(unsigned i=0;i<30*60;++i){
                        CHECK(s.step({player_id,i,0,0,false})==Result::accepted);
                        CHECK(again.step({player_id,i,0,0,false})==Result::accepted);
                        CHECK(s.source_scheduler()->world_tick==s.source_game_minute());
                        if(i==899)CHECK(again.restore(s.save()));
                    }
                    CHECK(s.save()==again.save()&&again.restore(s.save()));
                    CHECK(s.source_scheduler()->jobs.at(town.economy.worker).last_ok);
                    for(unsigned i=0;i<2;++i){
                        CHECK(bool(std::getline(source_json,source)));Session bad(town,42,91);const auto pristine=bad.save();
                        CHECK(!bad.import_source_profile_and_weapons_json(source)&&bad.save()==pristine);
                    }
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON 35-resident wallet capital / common material offers / exact scheduler queue replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-scheduler-offer-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session s(town,42,91),again(town,0,0);const auto vendor=town.economy.vendor,worker=town.economy.worker;
                    CHECK(s.import_source_profile_and_weapons_json(source));
                    const auto& j=s.source_scheduler()->jobs.at(vendor);
                    CHECK(j.kind==6&&j.key=="npcjob:2"&&j.offer_update&&j.offer_update->expected&&!j.offer_update->expected->minimum_present);
                    CHECK(s.ledger().source_offer(vendor,1)->stock.empty());
                    CHECK(again.restore(s.save())&&again.save()==s.save());
                    for(uint64_t i=0;i<120;++i){
                        CHECK(s.step({player_id,i,0,0,false})==Result::accepted);
                        CHECK(again.step({player_id,i,0,0,false})==Result::accepted);
                    }
                    const auto listed=s.ledger().source_offer(vendor,1);
                    CHECK(listed&&listed->minimum_present&&listed->stock==std::vector<std::string>({"item:1","item:2"})&&s.save()==again.save());
                    CHECK(s.ledger().source_offer_receipts().size()==1);
                    CHECK(bool(std::getline(source_json,source)));Session fromSource(town,42,91);CHECK(fromSource.import_source_profile_and_weapons_json(source));
                    CHECK(fromSource.ledger().source_offer(vendor,1)==listed&&fromSource.ledger().source_offer_receipts()[0]==s.ledger().source_offer_receipts()[0]);
                    CHECK(again.restore(fromSource.save())&&again.save()==fromSource.save());
                    Ledger l=fromSource.ledger();const auto q=l.source_offer_receipts()[0];unsigned calls=0;
                    CHECK(l.commit_source_offer(town.economy,q,[&](const auto&,const auto&){++calls;return false;})&&calls==0);
                    auto wrong=q;wrong.offer.stock.pop_back();
                    CHECK(!l.commit_source_offer(town.economy,wrong,[&](const auto&,const auto&){++calls;return true;})&&calls==0);
                    CHECK(bool(std::getline(source_json,source)));
                    Session craft(town,42,91);CHECK(craft.import_source_profile_and_weapons_json(source));
                    CHECK(craft.source_scheduler()->jobs.at(worker).kind==6&&craft.source_scheduler()->jobs.at(worker).offer_update&&!craft.source_scheduler()->jobs.at(worker).offer_update->expected);
                    CHECK(again.restore(craft.save())&&again.save()==craft.save());
                    for(uint64_t i=0;i<60;++i){
                        CHECK(craft.step({player_id,i,0,0,false})==Result::accepted);
                        CHECK(again.step({player_id,i,0,0,false})==Result::accepted);
                    }
                    CHECK(craft.ledger().source_offer(worker,3)->stock==std::vector<std::string>({"item:2"})&&craft.ledger().source_offer_receipts().size()==1&&craft.save()==again.save());
                    CHECK(craft.ledger().source_receipt_order()==std::vector<std::string>({"npcjob:2","npcjob:4"}));
                    CHECK(bool(std::getline(source_json,source)));
                    Session listedCraft(town,42,91);CHECK(listedCraft.import_source_profile_and_weapons_json(source));
                    CHECK(listedCraft.ledger().source_offer(worker,3)==craft.ledger().source_offer(worker,3)&&listedCraft.ledger().source_offer_receipts()[0]==craft.ledger().source_offer_receipts()[0]);
                    CHECK(again.restore(listedCraft.save())&&again.save()==listedCraft.save());
                    CHECK(bool(std::getline(source_json,source)));
                    Session bad(town,42,91);const auto before=bad.save();
                    CHECK(!bad.import_source_profile_and_weapons_json(source)&&bad.save()==before&&!std::getline(source_json,source));
                    std::cout<<"PASS source JSON authored restock / produced goods offerUpdate / exact receipt replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-mixed-smith-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Session imported(town,42,91),replayed(town,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto& l=imported.ledger();const auto vendor=town.economy.vendor;
                    const auto smith=std::find_if(town.targets.begin(),town.targets.end(),[](const auto& t){return t.identity=="starter-smith-01";});
                    CHECK(smith!=town.targets.end()&&l.balance(player_id)==4&&l.balance(vendor)==94&&l.balance(smith->id)==104);
                    CHECK(l.source_lot_receipts().size()==3&&l.source_receipt_order()==std::vector<std::string>({"mixed.sale.1","mixed.weapon","mixed.sale.2","mixed.sale.3"}));
                    CHECK(l.equipped_weapon(player_id,2)&&l.equipped_weapon(player_id,2)->definition=="training_wand");
                    const auto saved=imported.save();CHECK(saved.find("SBRECEIPTORDER2 ")!=std::string::npos);
                    CHECK(replayed.restore(saved)&&replayed.save()==saved);
                    Ledger traded=l,again=replayed.ledger();const auto wand=l.equipped_weapon(player_id,2)->id;
                    CHECK(traded.buy_smith(smith->id,wand,4,"mixed.weapon")&&traded.balance(player_id)==4);
                    CHECK(!traded.buy_smith(smith->id,wand,3,"mixed.weapon"));
                    const auto sword=l.smith_records()[0];
                    CHECK(traded.buy_smith(smith->id,sword,3,"mixed.weapon.2")&&again.buy_smith(smith->id,sword,3,"mixed.weapon.2"));
                    CHECK(traded.balance(player_id)==1&&traded.balance(smith->id)==107&&traded.source_receipt_order().back()=="mixed.weapon.2");
                    std::ostringstream left,right;traded.write(left);again.write(right);traded.write_weapons(left);again.write_weapons(right);
                    traded.write_source_lots(left);again.write_source_lots(right);traded.write_source_lot_receipts(left);again.write_source_lot_receipts(right);
                    traded.write_source_receipt_order(left);again.write_source_receipt_order(right);CHECK(left.str()==right.str());
                    unsigned rejected=0;
                    while(std::getline(source_json,source)){
                        Session fresh(town,42,91);const auto before=fresh.save();
                        CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);++rejected;
                    }
                    CHECK(rejected==2);
                    std::cout<<"PASS source JSON mixed smith and lot receipt order / sale-funded purchase / exact replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-pruned-smith-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Scene funded;CHECK(funded_vendor_scene(funded));funded.economy.player_silver=500;
                    Session s(funded,42,91),again(funded,0,0);const auto vendor=funded.economy.vendor;
                    const auto smith=std::find_if(funded.targets.begin(),funded.targets.end(),[](const auto& t){return t.identity=="starter-smith-01";});CHECK(smith!=funded.targets.end());
                    CHECK(s.import_source_profile_and_weapons_json(source));
                    const auto& l=s.ledger();const auto wand=l.smith_records()[3];CHECK(l.source_record("item:5")==5);
                    for(unsigned i=0;i<199;++i){
                        const bool buy=i%2==0;
                        CHECK(s.economy_command(player_id,0,l.revision(),buy?2:3,vendor,5,1,buy?4:2));
                    }
                    CHECK(l.source_pruned_receipts()==81&&l.source_lot_receipts().size()==120&&l.source_lot_receipts().front().key=="trade:6:81"&&l.source_lot_receipts().back().key=="trade:6:200");
                    CHECK(l.balance(player_id)==296&&l.balance(vendor)==300&&l.balance(smith->id)==104&&l.weapon(wand)->owner==player_id);
                    const auto checkpoint=s.save();CHECK(checkpoint.find("SBSMITH3 ")!=std::string::npos&&again.restore(checkpoint)&&again.save()==checkpoint);
                    CHECK(bool(std::getline(source_json,source)));
                    Session imported(funded,42,91);CHECK(imported.import_source_profile_and_weapons_json(source));
                    const auto& p=imported.ledger();
                    CHECK(p.source_pruned_receipts()==81&&p.source_lot_receipts().front().key=="trade:6:81"&&p.balance(player_id)==296&&p.balance(vendor)==300&&p.balance(smith->id)==104);
                    CHECK(again.restore(imported.save())&&again.save()==imported.save());
                    Ledger traded=l,other=p;
                    CHECK(!traded.buy_smith(smith->id,wand,4,"prune.weapon"));
                    CHECK(traded.buy_smith(smith->id,l.smith_records()[0],3,"prune.weapon")&&other.buy_smith(smith->id,p.smith_records()[0],3,"prune.weapon"));
                    CHECK(traded.balance(player_id)==293&&other.balance(player_id)==293&&traded.balance(smith->id)==107&&traded.source_receipt_order().back()=="prune.weapon");
                    unsigned rejected=0;
                    while(std::getline(source_json,source)){Session bad(funded,42,91);const auto before=bad.save();CHECK(!bad.import_source_profile_and_weapons_json(source)&&bad.save()==before);++rejected;}
                    CHECK(rejected==2);
                    std::cout<<"PASS source JSON pruned smith mixed receipts / live compaction / checkpoint import\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-live-acquired-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Scene funded;CHECK(funded_vendor_scene(funded));const auto vendor=funded.economy.vendor;
                    Session s(funded,42,91),again(funded,0,0);CHECK(s.import_source_profile_and_weapons_json(source));
                    const auto& l=s.ledger();const auto& times=s.source_acquired_at();
                    CHECK(times.at("roadside_mugwort")==8000000000000001ULL&&l.source_record("item:1")==1);
                    CHECK(s.economy_command(player_id,0,l.revision(),2,vendor,1,1,4,1700000000000ULL));
                    CHECK(times.at("roadside_mugwort")==8000000000000002ULL);
                    CHECK(s.economy_command(player_id,0,l.revision(),3,vendor,1,1,2,1700000000000ULL));
                    CHECK(times.at("roadside_mugwort")==8000000000000002ULL);
                    CHECK(s.economy_command(player_id,0,l.revision(),2,vendor,1,1,4,8000000000000100ULL));
                    CHECK(times.at("roadside_mugwort")==8000000000000100ULL);
                    const auto saved=s.save();CHECK(!s.economy_command(player_id,0,l.revision(),2,vendor,1,1,4,8000000000000200ULL)&&s.save()==saved);
                    CHECK(again.restore(saved)&&again.save()==saved);
                    CHECK(!std::getline(source_json,source));
                    std::cout<<"PASS source JSON live acquisition gain-only wall stamp / monotonic metadata replay\n";
                }
                if(std::ifstream source_json(std::string(argv[1])+"/source-durable-market-json.txt");source_json.good()){
                    std::string source;CHECK(bool(std::getline(source_json,source)));
                    Scene funded;CHECK(funded_vendor_scene(funded));const auto vendor=funded.economy.vendor;
                    Session s(funded,42,91),again(funded,0,0);CHECK(s.import_source_profile_and_weapons_json(source));
                    const auto& l=s.ledger();const auto id=l.smith_records()[3];const auto name=l.source_record_id(id);
                    CHECK(l.weapon(id)->owner==player_id&&l.weapon(id)->wear==17&&l.weapon(id)->power==990&&l.weapon(id)->quality==82);
                    CHECK(s.equip_weapon(player_id,0,id,2));
                    CHECK(!s.economy_command(player_id,0,l.revision(),3,vendor,id,1,3));
                    CHECK(s.unequip_weapon(player_id,0,"training_wand"));
                    CHECK(s.economy_command(player_id,0,l.revision(),3,vendor,id,1,3)&&l.weapon(id)->owner==vendor&&l.balance(player_id)==15);
                    CHECK(l.source_durable_offers().at({vendor,"training_wand"}).stock_order==std::vector<uint32_t>({id}));
                    CHECK(again.restore(s.save())&&again.save()==s.save());
                    CHECK(bool(std::getline(source_json,source)));Session sold(funded,42,91);CHECK(sold.import_source_profile_and_weapons_json(source));
                    CHECK(sold.ledger().weapon(id)->owner==vendor&&sold.ledger().balance(player_id)==15);
                    CHECK(again.restore(sold.save())&&again.save()==sold.save());
                    CHECK(s.economy_command(player_id,0,l.revision(),2,vendor,id,1,7)&&l.weapon(id)->owner==player_id&&l.balance(player_id)==8);
                    CHECK(l.weapon(id)->wear==17&&l.weapon(id)->grade==3&&l.weapon(id)->level==3&&l.source_record_id(id)==name);
                    CHECK(again.restore(s.save())&&again.save()==s.save());
                    CHECK(bool(std::getline(source_json,source)));Session rebought(funded,42,91);CHECK(rebought.import_source_profile_and_weapons_json(source));
                    CHECK(rebought.ledger().weapon(id)->owner==player_id&&rebought.ledger().balance(player_id)==8);
                    CHECK(bool(std::getline(source_json,source)));Session locked(funded,42,91);CHECK(locked.import_source_profile_and_weapons_json(source));
                    const auto& k=locked.ledger();CHECK(k.source_lot_reserved_quantity(id)==1&&k.weapon(id)->owner==vendor);
                    CHECK(!locked.economy_command(player_id,0,k.revision(),2,vendor,id,1,7));
                    CHECK(again.restore(locked.save())&&again.save()==locked.save());
                    SourceReservedCommand q;q.key="durable.reserved";q.reservation="durable.lock";q.policy="fixture:durable_market";q.actor=player_id;q.recipient=player_id;q.tick=480;q.purchase=true;
                    q.allocations.push_back({name,k.source_lot_reservations().at(q.reservation).clock.expected[0],1,vendor,7});
                    SourceReservedResult result;const auto before=locked.save();
                    CHECK(!locked.commit_source_reserved(q,[](const auto&,const auto&){return false;},result)&&locked.save()==before);
                    CHECK(locked.commit_source_reserved(q,[](const auto&,const auto&){return true;},result)&&k.weapon(id)->owner==player_id&&k.balance(player_id)==8&&result.total==7&&result.allocations[0].first==name);
                    CHECK(again.restore(locked.save())&&again.save()==locked.save());
                    CHECK(locked.commit_source_reserved(q,[](const auto&,const auto&){return false;},result)&&locked.save()==again.save());
                    CHECK(bool(std::getline(source_json,source)));Session settled(funded,42,91);CHECK(settled.import_source_profile_and_weapons_json(source));
                    CHECK(settled.ledger().weapon(id)->owner==player_id&&settled.ledger().weapon(id)->wear==17&&settled.ledger().balance(player_id)==8);
                    CHECK(again.restore(settled.save())&&again.save()==settled.save());
                    CHECK(bool(std::getline(source_json,source)));Session bad(funded,42,91);const auto pristine=bad.save();
                    CHECK(!bad.import_source_profile_and_weapons_json(source)&&bad.save()==pristine&&!std::getline(source_json,source));
                    std::cout<<"PASS source JSON general durable market / modified resale / guarded reserved repurchase\n";
                }
                auto target=std::find_if(town.targets.begin(),town.targets.end(),[](const auto& t){return t.identity=="starter-smith-01";});
                CHECK(target!=town.targets.end());const auto smith=target->id;
                {
                    Session far(town,42,91);auto initial=far.save();
                    CHECK(!far.open_smith(player_id,0,smith)&&far.save()==initial);
                }
                // Source-position fixture only. Use the real schedule,
                // distance, visibility and collision checks for admission.
                town.spawn_x=target->x+650;town.spawn_z=target->z;
                {
                    Session poor(town,42,91);
                    CHECK(poor.open_smith(player_id,0,smith));
                    auto initial=poor.save();
                    CHECK(!poor.buy_smith(player_id,0,smith,poor.ledger().smith_records()[0],3,"poor")&&poor.save()==initial);
                }
                town.economy.player_silver=16; // Funded differential fixture only.
                if(std::ifstream source_json(std::string(argv[1])+"/source-smith-import-json.txt");source_json.good()){
                    std::string source;
                    for(unsigned modified=0;modified<2;++modified){
                    CHECK(bool(std::getline(source_json,source)));
                    Session imported(town,42,91),replayed(town,0,0);
                    CHECK(imported.import_source_profile_and_weapons_json(source));
                    CHECK(imported.ledger().weapons().size()==5&&imported.ledger().balance(player_id)==9&&imported.ledger().balance(smith)==107);
                    const auto& stock=imported.ledger().smith_records();
                    CHECK(stock[0]==2&&stock[1]==3&&stock[2]==4&&stock[3]==5);
                    CHECK(imported.ledger().equipped_weapon(player_id,1)&&imported.ledger().equipped_weapon(player_id,1)->id==5);
                    CHECK(imported.ledger().equipped_weapon(player_id,2)&&imported.ledger().equipped_weapon(player_id,2)->id==1);
                    CHECK(imported.ledger().weapon(1)->quality==73);
                    const auto* wand=imported.ledger().weapon(5);
                    CHECK(wand&&wand->wear==(modified?99u:0u)&&wand->level==(modified?4u:1u)&&wand->grade==(modified?3u:0u)&&wand->quality==(modified?82u:50u));
                    CHECK(wand->power==(modified?990:600)&&wand->rate==(modified?1125:1400)&&wand->reach==(modified?1850:1700));
                    const auto saved=imported.save();const auto tag=saved.find(modified?"SBSMITH2 ":"SBSMITH1 ");CHECK(tag!=std::string::npos);
                    CHECK(replayed.restore(saved)&&replayed.save()==saved);
                    auto wrong_version=saved;wrong_version[tag+7]=modified?'1':'2';
                    CHECK(!replayed.restore(wrong_version)&&replayed.save()==saved);
                    CHECK(imported.open_smith(player_id,0,smith)&&imported.save()==saved);
                    CHECK(imported.buy_smith(player_id,0,smith,2,3,"purchase.sword")&&imported.save()==saved);
                    CHECK(imported.buy_smith(player_id,0,smith,5,4,"purchase.wand")&&imported.save()==saved);
                    CHECK(!imported.buy_smith(player_id,0,smith,3,5,"purchase.wand")&&imported.save()==saved);
                    CHECK(imported.buy_smith(player_id,0,smith,4,4,"purchase.bow")&&replayed.buy_smith(player_id,0,smith,4,4,"purchase.bow")&&imported.save()==replayed.save());
                    CHECK(imported.ledger().balance(player_id)==5&&imported.ledger().balance(smith)==111&&imported.ledger().weapon(4)->owner==player_id);
                    DurableWeapon extra{0,player_id,"training_wand",600,1400,1700,0,0,50,1,0};
                    CHECK(imported.register_weapon(extra)==6&&replayed.register_weapon(extra)==6&&imported.save()==replayed.save());
                    CHECK(replayed.restore(imported.save())&&replayed.save()==imported.save());
                    }
                    unsigned rejected=0;
                    while(std::getline(source_json,source)){
                        Session fresh(town,42,91);const auto before=fresh.save();
                        CHECK(!fresh.import_source_profile_and_weapons_json(source)&&fresh.save()==before);++rejected;
                    }
                    CHECK(rejected==6);
                    std::cout<<"PASS source JSON starter smith receipts / wallet conservation / idempotent canonical replay\n";
                }
                Session buyer(town,42,91);
                const auto initial=buyer.save();
                CHECK(!buyer.open_smith(player_id,1,smith)&&!buyer.open_smith(player_id,0,town.economy.vendor));
                CHECK(buyer.save()==initial&&buyer.open_smith(player_id,0,smith));
                const auto stock=buyer.ledger().smith_records();
                for(auto id:stock){
                    std::string definition;unsigned price,quality,level,wear;int power,rate,reach;
                    CHECK(bool(gears>>definition>>price>>power>>rate>>reach>>quality>>level>>wear));
                    const auto* w=buyer.ledger().weapon(id);
                    CHECK(w&&w->owner==smith&&w->definition==definition&&w->power==power&&w->rate==rate&&w->reach==reach);
                    CHECK(w->quality==quality&&w->level==level&&w->wear==wear&&!w->grade&&buyer.ledger().smith_price(id)==price);
                    CHECK(!buyer.equip_weapon(player_id,0,id,1));
                }
                CHECK(buyer.reserve_weapons(smith,"stock",1,{stock[0]}));
                const auto held=buyer.save();
                CHECK(!buyer.buy_smith(player_id,0,smith,stock[0],3,"locked")&&buyer.save()==held);
                CHECK(buyer.restore(held)&&buyer.release_weapons("stock"));
                const auto unchanged=buyer.save();
                CHECK(!buyer.buy_smith(player_id,1,smith,stock[0],3,"late"));
                CHECK(!buyer.buy_smith(smith,0,smith,stock[0],3,"foreign")&&buyer.save()==unchanged);
                unsigned trades;CHECK(bool(gears>>trades)&&trades==9);
                for(unsigned i=0;i<trades;++i){
                    unsigned index,price,silver,capital;bool expected;std::string key;
                    CHECK(bool(gears>>index>>key>>price>>expected>>silver>>capital)&&index<stock.size());
                    const auto before=buyer.save();const auto record=stock[index];
                    const bool sold=buyer.ledger().weapon(record)->owner==player_id;
                    const auto result=buyer.buy_smith(player_id,0,smith,record,price,key);
                    CHECK(result==expected&&buyer.ledger().balance(player_id)==silver&&buyer.ledger().balance(smith)==capital);
                    if(result)CHECK(buyer.ledger().weapon(record)->owner==player_id&&!buyer.ledger().smith_price(record));
                    const auto snap=buyer.save();
                    if(!result||sold)CHECK(snap==before);
                    CHECK(buyer.restore(snap)&&buyer.open_smith(player_id,0,smith)&&buyer.save()==snap);
                }
                CHECK(buyer.equip_single_weapon(player_id,0,"training_wand")&&buyer.current_weapon().record==stock[3]);
                CHECK(buyer.reserve_weapons(player_id,"held",2,{stock[0]}));
                const auto done=buyer.save();CHECK(buyer.restore(done)&&buyer.save()==done);
                auto corrupt=done;const auto marker=corrupt.find(" first\n");CHECK(marker!=std::string::npos);
                corrupt.replace(marker,6," -");
                CHECK(!buyer.restore(corrupt)&&buyer.save()==done);
                CHECK(buyer.restore(initial)&&buyer.save()==initial);
                std::cout<<"PASS source starter smith / unique purchases / receipts / wallet and stock replay\n";
            }
            gears>>std::ws;CHECK(gears.eof());
            std::cout<<"PASS source durable weapon ownership / instance stats / paid release / save replay\n";
        }
        // Original skill cycle as the production game wires it: SkillLibrary
        // bound to the world equipment key, Combat.cycleFor reloads, release
        // callback completion. Vectors come from pinned JavaScript only.
        if(std::ifstream cycles(std::string(argv[1])+"/source-skill-cycle-vectors.txt");cycles.good()){
            Scene calm=field;calm.encounter.opening=100000;
            const AimInput up{0,1000000,0,false};
            unsigned count;CHECK(bool(cycles>>count)&&count==4);
            std::vector<DurableWeapon> loadout(count);
            for(auto& w:loadout){w.owner=player_id;CHECK(bool(cycles>>w.definition>>w.power>>w.rate>>w.reach>>w.wear>>w.quality>>w.level>>w.grade));}
            auto read_slots=[&](std::vector<CycleSlot>& out){
                std::size_t n;if(!(cycles>>n)||!n)return false;out.resize(n);
                for(auto& x:out)if(!(cycles>>x.fragment>>x.mana_per_repeat>>x.repeat>>x.nature))return false;
                return true;
            };
            std::vector<CycleSlot> slots,single;CHECK(read_slots(slots)&&read_slots(single));
            bool setup=true;
            // Same record order as the source item runtime; the first wand may
            // carry modified instance stats. Returns registered shared IDs.
            auto make=[&](Session& s,std::int32_t reach,std::int32_t power,unsigned control,std::int32_t intellect,std::int32_t max_mana){
                std::vector<std::uint32_t> ids;
                for(unsigned i=0;i<loadout.size();++i){auto w=loadout[i];if(!i){w.reach=reach;w.power=power;}ids.push_back(s.register_weapon(w));setup=setup&&ids.back();}
                PlayerProfile profile;profile.physical_control=control;profile.attributes[2]=intellect;profile.overrides[1]=max_mana;
                setup=setup&&s.set_player_profile(profile);return ids;
            };
            auto loaded_index=[](const Session& s,const std::vector<std::uint32_t>& ids){
                const auto it=std::find(ids.begin(),ids.end(),s.skill_cycle().loaded);
                return s.skill_cycle().loaded&&it!=ids.end()?int(it-ids.begin()):-1;
            };
            // Expected row: MP units, cursor, active paid plan, loaded weapon index.
            auto row=[&](const Session& s,const std::vector<std::uint32_t>& ids,const char* where){
                std::int32_t mana;unsigned cursor,active;int loaded;
                if(!(cycles>>mana>>cursor>>active>>loaded))return false;
                const bool ok=s.vitals().mana()==mana&&s.skill_cycle().cursor==cursor&&bool(s.encounter().player_start)==bool(active)&&
                    loaded_index(s,ids)==loaded&&s.skill_cycle().casting==bool(active);
                if(!ok)std::cerr<<"cycle divergence "<<where<<" tick "<<s.tick()<<" mana "<<s.vitals().mana()<<"/"<<mana<<" cursor "<<s.skill_cycle().cursor<<"/"<<cursor
                                <<" active "<<bool(s.encounter().player_start)<<"/"<<active<<" loaded "<<loaded_index(s,ids)<<"/"<<loaded<<"\n";
                return ok;
            };
            unsigned timelines;CHECK(bool(cycles>>timelines)&&timelines==3);
            std::int32_t live_reach=0,live_power=0; // first timeline: releasing wand
            for(unsigned t=0;t<timelines;++t){
                std::int32_t reach,power;unsigned casts,ticks;CHECK(bool(cycles>>reach>>power>>casts>>ticks));
                if(!t){live_reach=reach;live_power=power;}
                Session actual(calm,42,91),replay(calm,0,0);const auto ids=make(actual,reach,power,1,1200,0);CHECK(setup);
                const auto pristine=actual.save();
                // No equipment key: no cast and no binding.
                CHECK(!actual.cast_skill_cycle(player_id,actual.tick(),up)&&!actual.equip_skill_cycle(player_id,actual.tick(),slots)&&actual.save()==pristine);
                CHECK(actual.equip_weapon(player_id,actual.tick(),ids[0],1)&&actual.equip_skill_cycle(player_id,actual.tick(),slots));
                CHECK(row(actual,ids,"equip"));
                auto snap=actual.save();CHECK(snap.find("SBCYCLE1 1 "+std::to_string(ids[0])+" 0 0\n")!=std::string::npos&&replay.restore(snap)&&replay.save()==snap);
                for(unsigned k=0;k<casts;++k){
                    CHECK(actual.cast_skill_cycle(player_id,actual.tick(),up));
                    snap=actual.save();
                    CHECK(!actual.cast_skill_cycle(player_id,actual.tick(),up)&&!actual.equip_skill_cycle(player_id,actual.tick(),slots)&&
                          !actual.equip_skill_cycle(player_id,actual.tick(),{})&&!actual.reset_skill_cycle(player_id,actual.tick())&&actual.save()==snap);
                    CHECK(row(actual,ids,"cast")&&replay.restore(snap)&&replay.save()==snap);
                    for(unsigned i=1;i<=ticks;++i){
                        CHECK(actual.step({player_id,actual.tick(),0,0,false})==Result::accepted);
                        CHECK(replay.step({player_id,replay.tick(),0,0,false})==Result::accepted&&replay.save()==actual.save());
                        CHECK(row(actual,ids,"timeline"));
                        if(i==17||i==18||i==44||i==59){snap=actual.save();CHECK(replay.restore(snap)&&replay.save()==snap);}
                    }
                }
                // Canonical read rejects corrupt cycle state atomically.
                snap=actual.save();const auto at=snap.find("SBCYCLE1 ");CHECK(at!=std::string::npos);
                const auto cursor=std::to_string(actual.skill_cycle().cursor);
                const auto head="SBCYCLE1 1 "+std::to_string(ids[0])+" "+cursor+" 0";
                for(const auto& bad:{"SBCYCLE1 1 "+std::to_string(ids[0])+" 2 0","SBCYCLE1 1 "+std::to_string(ids[0])+" "+cursor+" 1",
                                     "SBCYCLE1 1 "+std::to_string(ids[1])+" 0 0",std::string("SBCYCLE1 1 0 1 0")}){
                    auto corrupt=snap;CHECK(corrupt.compare(at,head.size(),head)==0);corrupt.replace(at,head.size(),bad);
                    CHECK(corrupt!=snap&&!replay.restore(corrupt)&&replay.save()==snap);
                }
                // A binding must name a player-owned weapon of a suitable model.
                auto foreign=snap;const auto line=foreign.find('\n',at)+1;
                foreign.replace(line,std::to_string(ids[0]).size(),std::to_string(ids[2]+100));
                CHECK(!replay.restore(foreign)&&replay.save()==snap);
                CHECK(actual.reset_skill_cycle(player_id,actual.tick())&&actual.skill_cycle().cursor==0);
                CHECK(actual.equip_skill_cycle(player_id,actual.tick(),{})&&actual.save().find("SBCYCLE1")==std::string::npos);
            }
            {
                // Per-equipment bindings, reloads and the busy deferral.
                const std::int32_t power=live_power,reach=live_reach;
                Session actual(calm,42,91),replay(calm,0,0);const auto ids=make(actual,reach,power,1,1200,0);CHECK(setup);
                unsigned ops;CHECK(bool(cycles>>ops)&&ops);
                for(unsigned k=0;k<ops;++k){
                    std::string op;CHECK(bool(cycles>>op));
                    if(op=="T"){
                        unsigned n;CHECK(bool(cycles>>n));
                        for(unsigned i=0;i<n;++i){
                            CHECK(actual.step({player_id,actual.tick(),0,0,false})==Result::accepted);
                            CHECK(replay.step({player_id,replay.tick(),0,0,false})==Result::accepted&&replay.save()==actual.save());
                            CHECK(row(actual,ids,"binding tick"));
                        }
                        continue;
                    }
                    bool result=false;unsigned expected;
                    if(op=="E"){unsigned i,slot;CHECK(bool(cycles>>i>>slot));result=actual.equip_weapon(player_id,actual.tick(),ids[i],slot);}
                    else if(op=="U"){unsigned i;CHECK(bool(cycles>>i));result=actual.unequip_weapon(player_id,actual.tick(),loadout[i].definition);}
                    else if(op=="B"){unsigned which;CHECK(bool(cycles>>which)&&which<=2);
                        result=actual.equip_skill_cycle(player_id,actual.tick(),which==0?std::vector<CycleSlot>{}:which==1?single:slots);}
                    else if(op=="C")result=actual.cast_skill_cycle(player_id,actual.tick(),up);
                    else CHECK(false);
                    CHECK(bool(cycles>>expected));
                    if(result!=bool(expected))std::cerr<<"cycle op divergence "<<op<<" at tick "<<actual.tick()<<"\n";
                    CHECK(result==bool(expected)&&row(actual,ids,op.c_str()));
                    const auto snap=actual.save();CHECK(replay.restore(snap)&&replay.save()==snap);
                }
            }
            {
                // Ordinary custom cast of the same plan has no release callback.
                std::int32_t expected;CHECK(bool(cycles>>expected));
                Session s(calm,42,91);const auto ids=make(s,0,loadout[0].power,1,1200,0);CHECK(setup&&s.equip_weapon(player_id,0,ids[0],1));
                CHECK(s.start_aimed_skill(player_id,0,cycle_slot_config(slots[0]),up)&&!s.skill_cycle().casting);
                for(unsigned i=0;i<150;++i)CHECK(s.step({player_id,s.tick(),0,0,false})==Result::accepted);
                CHECK(s.vitals().mana()==expected);
            }
            {
                // Cancellation after the first release keeps the advanced cursor.
                const std::int32_t power=live_power,reach=live_reach;
                Session s(calm,42,91),restored(calm,0,0);const auto ids=make(s,reach,power,1,1200,0);CHECK(setup);
                CHECK(s.equip_weapon(player_id,0,ids[0],1)&&s.equip_skill_cycle(player_id,0,slots)&&s.cast_skill_cycle(player_id,0,up));
                for(unsigned i=0;i<20;++i)CHECK(s.step({player_id,s.tick(),0,0,false})==Result::accepted);
                const auto snap=s.save();CHECK(snap.find("SBCYCLE1 1 "+std::to_string(ids[0])+" 1 1\n")!=std::string::npos&&restored.restore(snap)&&restored.save()==snap);
                CHECK(s.apply_player_loss(s.vitals().health())>0&&restored.apply_player_loss(restored.vitals().health())>0);
                CHECK(s.step({player_id,s.tick(),0,0,false})==Result::accepted&&restored.step({player_id,restored.tick(),0,0,false})==Result::accepted);
                CHECK(s.save()==restored.save()&&row(s,ids,"cancel"));
            }
            unsigned validations;CHECK(bool(cycles>>validations));
            for(unsigned v=0;v<validations;++v){
                std::string label;unsigned weapon,control,ok;std::int32_t intellect,max_mana;std::vector<CycleSlot> candidate;
                CHECK(bool(cycles>>label>>weapon>>control>>intellect>>max_mana>>ok)&&weapon<loadout.size()&&read_slots(candidate));
                Session s(calm,42,91);const auto ids=make(s,loadout[0].reach,loadout[0].power,control,intellect,max_mana);
                CHECK(setup&&s.equip_weapon(player_id,0,ids[weapon],preferred_weapon_slot(loadout[weapon].definition)));
                const auto before=s.save();
                const bool accepted=s.equip_skill_cycle(player_id,s.tick(),candidate);
                if(accepted!=bool(ok))std::cerr<<"cycle validation divergence "<<label<<"\n";
                CHECK(accepted==bool(ok)&&(accepted||(s.save()==before&&!s.skill_cycle().equipped())));
            }
            for(unsigned v=0;v<2;++v){
                unsigned spent,ok;CHECK(bool(cycles>>spent>>ok));
                Session s(calm,42,91);const auto ids=make(s,loadout[0].reach,loadout[0].power,1,1200,0);
                CHECK(setup&&s.equip_weapon(player_id,0,ids[0],1)&&s.equip_skill_cycle(player_id,0,slots)&&s.spend_skill(std::int32_t(spent)*resource_unit,0));
                const auto before=s.save();
                CHECK(s.cast_skill_cycle(player_id,0,up)==bool(ok)&&s.skill_cycle().cursor==0&&(ok||s.save()==before));
            }
            {
                // Binding count follows record count, not slots in one cycle.
                Session s(calm,42,91),restored(calm,0,0);
                uint32_t first=0,last=0;
                for(unsigned i=0;i<1025;++i){
                    last=s.register_weapon(loadout[0]);if(!i)first=last;
                    CHECK(last&&s.equip_weapon(player_id,0,last,1)&&s.equip_skill_cycle(player_id,0,single));
                }
                CHECK(s.cast_skill_cycle(player_id,0,up));
                const auto snap=s.save();
                CHECK(restored.restore(snap)&&restored.save()==snap);
                // Identical stats and slots still cannot move a paid cast to another record.
                auto corrupt=snap;const std::string prefix="SBCYCLE1 1025 ";
                const auto at=corrupt.find(prefix);CHECK(at!=std::string::npos);
                corrupt.replace(at+prefix.size(),std::to_string(last).size(),std::to_string(first));
                CHECK(!restored.restore(corrupt)&&restored.save()==snap);
            }
            unsigned drafts;CHECK(bool(cycles>>drafts)&&drafts==22);
            for(unsigned i=0;i<drafts;++i){
                unsigned weapon,control,max;SkillConfig config;
                CHECK(bool(cycles>>weapon>>control>>max>>config.mana>>config.last_only>>config.count));
                CHECK(weapon<loadout.size()&&config.count<=config.blocks.size());
                for(unsigned j=0;j<config.count;++j){
                    auto& b=config.blocks[j];
                    CHECK(bool(cycles>>b.fragment>>b.share>>b.repeat>>b.speed>>b.power>>b.slot>>b.nature));
                }
                bool valid,ready;CHECK(bool(cycles>>valid>>ready));
                Session s(calm,42,91),restored(calm,0,0);
                const auto ids=make(s,live_reach,live_power,control,1200,max*resource_unit);
                CHECK(setup&&s.equip_weapon(player_id,0,ids[weapon],1));
                const auto before=s.save();
                const auto result=s.preview_legacy_cycle(config);
                CHECK(s.save()==before&&bool(result)==valid);
                if(!valid)continue;
                CHECK(result->draft.size()==config.count&&(!result->ready.empty())==ready);
                for(const auto& slot:result->draft){
                    unsigned fragment,total,repeat,nature;bool uneven,last,reset;
                    CHECK(bool(cycles>>fragment>>total>>repeat>>nature>>uneven>>last>>reset));
                    CHECK(slot.fragment==fragment&&slot.total_mana==total&&slot.repeat==repeat&&slot.nature==nature);
                    CHECK(slot.uneven()==uneven&&slot.last_only==last&&slot.reset_modifiers==reset);
                }
                if(ready){
                    CHECK(s.equip_skill_cycle(player_id,0,result->ready));
                    CHECK(s.cast_skill_cycle(player_id,0,up));
                    const auto snap=s.save();
                    CHECK(restored.restore(snap)&&restored.save()==snap);
                    CHECK(restored.skill_cycle().slots()==result->ready);
                    CHECK(restored.encounter().plan.mana==result->draft.front().total_mana);
                    for(const auto& stage:restored.encounter().plan.stages)
                        CHECK(stage.nature==result->draft.front().nature);
                }
            }
            std::cout<<"PASS source legacy cycle drafts / warnings / explicit equip and paid cast replay\n";
            {
                Session s(calm,42,91),copy(calm,0,0);
                const auto ids=make(s,live_reach,live_power,1,1200,0);
                CHECK(setup&&s.equip_weapon(player_id,0,ids[0],1));
                const auto initial=s.save();
                unsigned actions;CHECK(bool(cycles>>actions)&&actions==18);
                for(unsigned i=0;i<actions;++i){
                    std::string op,entry;bool accepted;unsigned size,mana,cursor;
                    CHECK(bool(cycles>>op>>accepted>>size>>entry>>mana>>cursor));
                    if(op=="repeat"){
                        CHECK(s.cast_skill_cycle(player_id,s.tick(),up));
                        auto busy=s.save();
                        CHECK(!s.remove_cycle_entry(player_id,s.tick(),u"z")&&s.save()==busy);
                        CHECK(copy.restore(busy)&&copy.save()==busy);
                        for(unsigned j=0;j<150;++j){
                            CHECK(s.step({player_id,s.tick(),0,0,false})==Result::accepted);
                            CHECK(copy.step({player_id,copy.tick(),0,0,false})==Result::accepted);
                        }
                        CHECK(copy.save()==s.save());
                    }
                    auto before=s.save();bool ok=false;const auto tick=s.tick();
                    if(op=="bad")ok=s.save_cycle_entry(player_id,tick,u"__proto__",u"bad",slots);
                    else if(op=="blank")ok=s.save_cycle_entry(player_id,tick,u"x",u"\u3000",slots);
                    else if(op=="long")ok=s.save_cycle_entry(player_id,tick,u"x",std::u16string(66,u'x'),slots);
                    else if(op=="put"||op=="repeat")ok=s.save_cycle_entry(player_id,tick,u"z",u"물결 🌊",slots);
                    else if(op=="copy")ok=s.save_cycle_entry(player_id,tick,u"a",u"두 번째",single);
                    else if(op=="bind"||op=="share"||op=="incompatible"||op=="missing")ok=s.equip_cycle_entry(player_id,tick,u"z");
                    else if(op=="replace")ok=s.equip_cycle_entry(player_id,tick,u"a");
                    else if(op=="delete"||op=="last")ok=s.remove_cycle_entry(player_id,tick,op=="delete"?u"z":u"a");
                    else if(op=="unbind")ok=s.equip_skill_cycle(player_id,tick,{});
                    else if(op=="other"||op=="sword"||op=="back"||op=="check"){
                        ok=s.equip_weapon(player_id,tick,ids[op=="back"?0:op=="sword"?2:1],1);
                        CHECK(s.step({player_id,tick,0,0,false})==Result::accepted);
                    }else CHECK(false);
                    const auto& lib=s.skill_cycle();
                    if(ok!=accepted||lib.entries.size()!=size||lib.cursor!=cursor||lib.equipped()!=(entry!="-")){
                        std::cerr<<"library divergence "<<op<<"\n";return 1;
                    }
                    if(lib.equipped()){
                        const auto& e=lib.entries.at(lib.bindings.at(lib.loaded).entry-1);
                        CHECK(e.id==(entry=="z"?u"z":u"a")&&lib.slots().front().mana_per_repeat==mana);
                        CHECK(e.name==(entry=="z"?u"물결 🌊":u"두 번째"));
                    }
                    const auto snap=s.save();
                    if(!ok||op=="repeat")CHECK(snap==before);
                    if(op=="bad")CHECK(snap==initial);
                    CHECK(s.restore(snap)&&s.save()==snap);
                    if(op=="bind"){
                        auto bad=snap;
                        const auto marker="\n"+std::to_string(ids[0])+" 1\nSBLEDGER";
                        const auto pos=bad.find(marker);CHECK(pos!=std::string::npos);
                        bad[pos+std::to_string(ids[0]).size()+2]='2';
                        CHECK(!s.restore(bad)&&s.save()==snap);
                    }
                }
                CHECK(s.save().find("SBCYCLE")==std::string::npos);
                // Anonymous bindings coexist with named ones. Removing
                // an earlier entry must not retarget the surviving index.
                const auto tick=s.tick();
                CHECK(s.equip_skill_cycle(player_id,tick,slots));
                CHECK(s.save_cycle_entry(player_id,tick,u"one",u"가",slots));
                CHECK(s.save_cycle_entry(player_id,tick,u"two",std::u16string(64,u'나'),single));
                CHECK(s.equip_weapon(player_id,tick,ids[0],1)&&s.equip_cycle_entry(player_id,tick,u"two"));
                const auto mixed=s.save();
                CHECK(!s.save_cycle_entry(player_id,tick,u"two",u"changed",slots));
                CHECK(!s.remove_cycle_entry(player_id,tick+1,u"one"));
                CHECK(!s.equip_cycle_entry(encounter_actor,tick,u"one")&&s.save()==mixed);
                CHECK(copy.restore(mixed)&&copy.save()==mixed);
                CHECK(copy.remove_cycle_entry(player_id,tick,u"one")&&copy.skill_cycle().slots()==single);
                CHECK(s.restore(copy.save())&&s.skill_cycle().entries.front().id==u"two");
                CHECK(s.remove_cycle_entry(player_id,tick,u"two"));
                const auto anonymous=s.save();
                CHECK(anonymous.find("SBCYCLE1 ")!=std::string::npos&&copy.restore(anonymous));
                CHECK(copy.equip_weapon(player_id,tick,ids[1],1));
                CHECK(copy.step({player_id,tick,0,0,false})==Result::accepted&&copy.skill_cycle().slots()==slots);
                std::cout<<"PASS source named cycle storage / per-record sharing / removal / paid replay\n";
            }
            cycles>>std::ws;CHECK(cycles.eof());
            std::cout<<"PASS source skill cycle / equipment-bound reload / release-advanced cursor / callback completion refund / save replay\n";
        }
        // Source dodge: exact committed resource and motion, mid-action
        // canonical replay, buffer/cooldown and actual incoming contact.
        {
            Session roll(field,42,91),rollReplay(field,0,0);
            auto before=roll.save();CHECK(!roll.request_dodge(2,0,1000,0)&&roll.save()==before);
            CHECK(!roll.request_dodge(player_id,0,0,0)&&roll.save()==before);
            CHECK(!roll.request_dodge(player_id,1,1000,0)&&roll.save()==before);
            CHECK(roll.request_dodge(player_id,0,1000,0));
            auto queued=roll.save();CHECK(rollReplay.restore(queued)&&rollReplay.save()==queued);
            double travel=0;unsigned evade=0;
            std::ifstream dv(std::string(argv[1])+"/dodge-vectors.txt");
            if(dv){double distance,duration,immune,stamina,buffer,cooldown;unsigned n;CHECK(bool(dv>>distance>>duration>>immune>>stamina>>buffer>>cooldown>>n));CHECK(distance==3.4&&duration==.32&&immune==.24&&stamina==14&&buffer==.3&&cooldown==.12&&n==20);DodgeState source;source.start(1000,0);for(unsigned i=0;i<n;++i){double speed;bool evading;CHECK(bool(dv>>speed>>evading));CHECK(std::abs(source.speed()-speed)<1e-8);--source.remaining;CHECK(source.evading()==evading);}dv>>std::ws;CHECK(dv.eof());}
            DodgeState profile;profile.start(1000,0);
            while(profile.remaining){travel+=profile.speed()/60.;--profile.remaining;if(profile.evading())++evade;}
            CHECK(std::abs(travel-3.4)<1e-9&&evade==14);
            for(unsigned i=0;i<20;++i){
                CHECK(roll.step({player_id,roll.tick(),0,0,false})==Result::accepted);
                CHECK(rollReplay.step({player_id,rollReplay.tick(),0,0,false})==Result::accepted);
                CHECK(roll.save()==rollReplay.save());
                if(i==0){CHECK(roll.dodge().active()&&roll.dodge().evading()&&roll.movement().stamina==100*resource_unit-14*resource_unit);}
                if(i==7){auto snapshot=roll.save();CHECK(rollReplay.restore(snapshot)&&rollReplay.save()==snapshot);}
            }
            CHECK(!roll.dodge().active()&&roll.dodge().cooldown==8);
            CHECK(std::hypot(double(roll.find(player_id)->x-field.spawn_x),double(roll.find(player_id)->z-field.spawn_z))>1000);
            // Approach until a real enemy action is committed, then request
            // a dodge that overlaps its source contact tick.
            Session evadeLive(field,42,91);
            for(unsigned i=0;i<1200&&!evadeLive.encounter().enemy_start;++i){
                auto p=evadeLive.find(player_id);auto e=evadeLive.encounter_enemy();
                double dx=e->x-p->x,dz=p->z-e->z,n=std::hypot(dx,dz);
                auto axis=[&](double v){return n>0?std::int32_t(std::lround(v/n*1000)):0;};
                CHECK(evadeLive.step({player_id,evadeLive.tick(),n>1100?axis(dx):0,n>1100?axis(dz):0,false})==Result::accepted);
            }
            CHECK(evadeLive.encounter().enemy_start);
            auto phase=evadeLive.tick()-(evadeLive.encounter().enemy_start-1);
            while(phase+1<e.contact){
                CHECK(evadeLive.step({player_id,evadeLive.tick(),0,0,false})==Result::accepted);++phase;
            }
            const auto hp=evadeLive.vitals().health();auto control=evadeLive;
            CHECK(evadeLive.request_dodge(player_id,evadeLive.tick(),1000,0));
            CHECK(evadeLive.step({player_id,evadeLive.tick(),0,0,false})==Result::accepted);
            CHECK(control.step({player_id,control.tick(),0,0,false})==Result::accepted);
            CHECK(control.vitals().health()<hp&&evadeLive.vitals().health()==hp&&evadeLive.dodge().evading());
            if(encounter_contact_end(e)>e.contact){
                CHECK(!evadeLive.encounter().enemy_resolved&&control.encounter().enemy_resolved);
                Session restored(field,0,0);const auto mid=evadeLive.save();CHECK(restored.restore(mid)&&restored.save()==mid);
                for(unsigned i=e.contact+1;i<=encounter_contact_end(e);++i){
                    CHECK(evadeLive.step({player_id,evadeLive.tick(),0,0,false})==Result::accepted);
                    CHECK(restored.step({player_id,restored.tick(),0,0,false})==Result::accepted);
                    CHECK(evadeLive.save()==restored.save());
                    const auto before=control.vitals().health();
                    CHECK(control.step({player_id,control.tick(),0,0,false})==Result::accepted);
                    CHECK(control.vitals().health()==before);
                }
                CHECK(evadeLive.encounter().enemy_resolved);
            }
            std::cout<<"PASS source dodge resource / motion / immunity / exact replay\n";
        }
        // Reaction authority uses original authored durations and pure
        // source policy; stress variants change only immutable fixture power.
        {
            std::ifstream rv(std::string(argv[1])+"/reaction-vectors.txt");
            if(rv){unsigned count;CHECK(bool(rv>>count)&&count==4);for(unsigned i=1;i<=count;++i){
                unsigned kind,ticks,lock;bool interrupt;double shove;
                CHECK(bool(rv>>kind>>ticks>>lock>>interrupt>>shove)&&kind==i);
                CombatReaction r;r.start(Reaction(kind),-1000,0);
                CHECK(r.duration()==ticks&&r.lock_ticks()==lock&&r.interrupts(r.kind)==interrupt);
                double total=0;for(unsigned j=0;j<ticks;++j){double expected;CHECK(bool(rv>>expected));const auto next=r.next_age(true);const auto step=r.displacement(next);CHECK(std::abs(step-expected)<1e-8);total+=step;r.advance(next);}
                CHECK(std::abs(total-shove)<1e-8&&(i==4?r.fatal()&&!r.displacement(r.next_age(true)):!r.active()));
            }rv>>std::ws;CHECK(rv.eof());}
            CombatReaction rank;rank.start(Reaction::heavy,1000,0);
            CHECK(!rank.accepts(Reaction::hit)&&!rank.accepts(Reaction::heavy)&&rank.accepts(Reaction::blast));
            for(const bool blast:{false,true}){
                Scene stress=field;stress.encounter.power=(blast?40:20)*resource_unit;
                Session actual(stress,42,91),restored(stress,0,0);
                for(unsigned i=0;i<1200&&!actual.encounter().enemy_start;++i){
                    auto p=actual.find(player_id);auto enemy=actual.encounter_enemy();
                    double dx=enemy->x-p->x,dz=p->z-enemy->z,n=std::hypot(dx,dz);
                    auto axis=[&](double v){return n>0?std::int32_t(std::lround(v/n*1000)):0;};
                    CHECK(actual.step({player_id,actual.tick(),n>1100?axis(dx):0,n>1100?axis(dz):0,false})==Result::accepted);
                }
                CHECK(actual.encounter().enemy_start);
                while(actual.tick()-(actual.encounter().enemy_start-1)+1<e.contact)CHECK(actual.step({player_id,actual.tick(),0,0,false})==Result::accepted);
                CHECK(actual.encounter_allowed(player_id,actual.tick(),encounter_actor,1,4));
                const auto hp=actual.vitals().health(),mana=actual.vitals().mana();
                CHECK(actual.encounter_command(player_id,actual.tick(),encounter_actor,1,4));
                CHECK(actual.step({player_id,actual.tick(),0,0,false})==Result::accepted);
                CHECK(actual.vitals().health()<hp);
                if(blast){
                    CHECK(actual.reaction().kind==Reaction::blast&&actual.reaction().locked()&&!actual.encounter().player_start);
                    CHECK(actual.vitals().mana()==mana);
                    CHECK(!actual.encounter_command(player_id,actual.tick(),encounter_actor,1));
                    auto snapshot=actual.save();CHECK(restored.restore(snapshot)&&restored.save()==snapshot);
                    CHECK(actual.request_dodge(player_id,actual.tick(),1000,0)&&restored.request_dodge(player_id,restored.tick(),1000,0));
                    for(unsigned i=0;i<20;++i){CHECK(actual.step({player_id,actual.tick(),1000,0,false})==Result::accepted);CHECK(restored.step({player_id,restored.tick(),1000,0,false})==Result::accepted);CHECK(actual.save()==restored.save()&&!actual.dodge().active());}
                    CHECK(actual.reaction().locked()&&!actual.dodge().buffer);
                }else CHECK(!actual.reaction().active()&&actual.encounter().player_start&&actual.vitals().mana()==mana-4*resource_unit);
            }
            std::cout<<"PASS source reaction priority / protected cast / blast refund / lock and replay\n";
        }
        // Directional cast on original terrain: approach physically closes
        // distance, a queued manual turn cannot retarget the current stage,
        // and the next stage uses the new committed direction.
        {
            std::ifstream av(std::string(argv[1])+"/approach-vectors.txt");
            if(av){unsigned n;CHECK(bool(av>>n)&&n==27);for(unsigned i=0;i<n;++i){double distance,reach,glide,duration;CHECK(bool(av>>distance>>reach>>glide>>duration));CHECK(std::abs(approach_distance(distance,reach)-glide)<1e-9&&std::abs(approach_duration(glide)-duration)<1e-9);}av>>std::ws;CHECK(av.eof());}
            AimCast curve;curve.active=true;curve.target=4;curve.set_direction(1,0,0);curve.begin_glide(2,0);double moved=0;
            while(curve.gliding()){moved+=curve.advance()[0];CHECK(curve.valid());}CHECK(std::abs(moved-2)<1e-9);
            Session aimed(field,42,91),restored(field,0,0);
            SkillConfig cfg;cfg.count=2;cfg.mana=7;cfg.blocks[0]={1,50,1,4,3,0,0};cfg.blocks[1]={1,50,1,3,5,1,0};
            bool started=false;
            for(unsigned i=0;i<1200&&!started;++i){
                const auto* p=aimed.find(player_id);const auto* enemy=aimed.encounter_enemy();
                const double dx=double(enemy->x)-p->x,dz=double(enemy->z)-p->z,n=std::hypot(dx,dz);
                if(n>1700&&n<2600){
                    auto trial=aimed;
                    if(trial.start_aimed_skill(player_id,trial.tick(),cfg,{int(std::lround(dx/n*1000000)),0,int(std::lround(dz/n*1000000)),true})&&trial.aim().target==encounter_actor&&trial.aim().gliding()){
                        aimed=std::move(trial);started=true;break;
                    }
                }
                auto axis=[&](double v){return n>0?std::int32_t(std::lround(v/n*1000)):0;};
                CHECK(aimed.step({player_id,aimed.tick(),n>2000?axis(dx):0,n>2000?axis(-dz):0,false})==Result::accepted);
            }
            CHECK(started);const auto initialDirection=aimed.aim().direction;const auto origin=*aimed.find(player_id);
            CHECK(aimed.update_aim(player_id,aimed.tick(),{-initialDirection.x,0,-initialDirection.z,false}));
            const auto paid=aimed.save();CHECK(restored.restore(paid)&&restored.save()==paid);
            const auto hp=aimed.encounter().health;auto afterFirst=hp;const auto plan=aimed.encounter().plan;
            for(unsigned i=1;i<=plan.duration;++i){
                CHECK(aimed.step({player_id,aimed.tick(),0,0,false})==Result::accepted);
                CHECK(restored.step({player_id,restored.tick(),0,0,false})==Result::accepted);
                CHECK(aimed.save()==restored.save());
                if(i<plan.stages[1].begin){CHECK(aimed.aim().direction.x==initialDirection.x&&aimed.aim().direction.z==initialDirection.z);}
                if(i==plan.stages[0].at){
                    afterFirst=aimed.encounter().health;
                    CHECK(afterFirst<hp&&std::hypot(double(aimed.find(player_id)->x)-origin.x,double(aimed.find(player_id)->z)-origin.z)>250);
                    const auto partial=aimed.save();CHECK(restored.restore(partial)&&restored.save()==partial);
                }
                if(i==plan.stages[1].at)CHECK(aimed.aim().stage==1&&aimed.aim().target==0&&aimed.encounter().health==afterFirst);
            }
            CHECK(!aimed.aim().active&&!aimed.encounter().player_start&&afterFirst<hp);
            std::cout<<"PASS source committed aim / approach / stage redirect / exact replay\n";
        }
        // Independent real source-world cast, not a synthetic stage callback.
        Session combo(field,42,91),comboReplay(field,0,0);
        SkillConfig config;config.count=2;config.mana=7;config.blocks[0]={1,50,1,4,3,0,0};config.blocks[1]={1,50,1,3,5,1,0};
        auto expectedPlan=compile_skill(config,{100,100,100,0},encounter_skill_catalog());CHECK(expectedPlan&&expectedPlan->stages.size()==2);
        for(unsigned t=0;t<1800&&!combo.encounter_allowed(player_id,combo.tick(),encounter_actor,1,4);++t){
            auto p=combo.find(player_id);auto enemy=combo.encounter_enemy();
            double dx=double(enemy->x)-p->x,dz=double(p->z)-enemy->z,dist=std::hypot(dx,dz);
            auto axis=[&](double n){return dist>0?std::int32_t(std::lround(n/dist*1000)):0;};
            CHECK(combo.step({player_id,combo.tick(),dist>e.player_range*.90?axis(dx):0,dist>e.player_range*.90?axis(dz):0,false})==Result::accepted);
        }
        CHECK(combo.encounter_allowed(player_id,combo.tick(),encounter_actor,1,4));
        auto beforeCombo=combo.save();auto invalid=config;invalid.blocks[1].repeat=2;
        CHECK(!combo.start_skill(player_id,combo.tick(),encounter_actor,invalid)&&combo.save()==beforeCombo);
        auto mp0=combo.vitals().mana(),sp0=combo.movement().stamina;
        CHECK(combo.start_skill(player_id,combo.tick(),encounter_actor,config));
        CHECK(combo.vitals().mana()==mp0-7*resource_unit&&combo.movement().stamina==sp0-std::int32_t(expectedPlan->stamina)*resource_unit);
        auto paidCombo=combo.save();CHECK(paidCombo.find("SBENCOUNTER2 ")!=std::string::npos);
        CHECK(!combo.start_skill(player_id,combo.tick(),encounter_actor,config)&&combo.save()==paidCombo);
        CHECK(comboReplay.restore(paidCombo)&&comboReplay.save()==paidCombo);
        auto health0=combo.encounter().health,health1=health0;
        for(unsigned t=1;t<=expectedPlan->duration;++t){
            CHECK(combo.step({player_id,combo.tick(),0,0,false})==Result::accepted);
            CHECK(comboReplay.step({player_id,comboReplay.tick(),0,0,false})==Result::accepted);
            CHECK(combo.save()==comboReplay.save());
            if(t==expectedPlan->stages.front().at){
                CHECK(combo.encounter().health<health0);health1=combo.encounter().health;
                const auto partial=combo.save();CHECK(comboReplay.restore(partial)&&comboReplay.save()==partial);
            }
        }
        CHECK(!combo.encounter().player_start&&combo.encounter().health<health1);
        std::cout<<"PASS live composite skill save and stage replay\n";
        unsigned casts=0;bool replayed=false,paid=false;
        for(unsigned t=0;t<3600&&live.encounter().health;++t){
            CHECK(live.vitals().alive());
            const auto* p=live.find(player_id);const auto* enemy=live.encounter_enemy();
            const auto distance=std::hypot(double(enemy->x)-p->x,double(enemy->z)-p->z);
            if(!live.encounter().player_start){
                const unsigned mana=casts==0?4:0;
                const auto before=live.save();const auto mp=live.vitals().mana(),sp=live.movement().stamina;
                if(live.encounter_command(player_id,live.tick(),encounter_actor,1,mana)){
                    ++casts;CHECK(live.vitals().mana()==mp-std::int32_t(mana)*resource_unit);
                    CHECK(live.movement().stamina==sp-e.player_cost);
                    const auto committed=live.save();CHECK(!live.encounter_command(player_id,live.tick(),encounter_actor,1,mana)&&live.save()==committed);
                    if(mana)paid=true;
                    if(!replayed){
                        CHECK(resumed.restore(committed)&&resumed.save()==committed);
                        for(unsigned j=0;j<e.player_duration;++j){
                            CHECK(live.step({player_id,live.tick(),0,0,false})==Result::accepted);
                            CHECK(resumed.step({player_id,resumed.tick(),0,0,false})==Result::accepted);
                        }
                        CHECK(live.save()==resumed.save());replayed=true;
                        continue;
                    }
                }else CHECK(live.save()==before);
            }
            const auto move=distance>e.player_range*.90&&!live.encounter().player_start;
            const auto axis=[&](double n){return distance>0?std::int32_t(std::lround(n/distance*1000)):0;};
            const auto x=move?axis(double(enemy->x)-p->x):0,z=move?axis(double(p->z)-enemy->z):0;
            CHECK(live.step({player_id,live.tick(),x,z,false})==Result::accepted);
        }
        CHECK(casts>1&&paid&&replayed&&live.encounter().health==0);
        CHECK(!live.encounter_enemy()->alive&&!live.find(encounter_actor));
        CHECK(live.ledger().quantity(encounter_actor,encounter_bone_item)==2&&live.ledger().quantity(player_id,encounter_bone_item)==0);
        const auto defeated=live.save();CHECK(resumed.restore(defeated)&&resumed.save()==defeated);
        CHECK(live.encounter_command(player_id,live.tick(),encounter_actor,2));
        CHECK(live.ledger().quantity(player_id,encounter_bone_item)==2&&live.ledger().quantity(encounter_actor,encounter_bone_item)==0);
        const auto collected=live.save();CHECK(!live.encounter_command(player_id,live.tick(),encounter_actor,2)&&live.save()==collected);
        CHECK(resumed.restore(collected)&&resumed.save()==collected);
        auto corrupt=collected;auto pos=corrupt.find("SBENCOUNTER1 0 ");CHECK(pos!=std::string::npos);corrupt.replace(pos,15,"SBENCOUNTER1 1 ");
        CHECK(!resumed.restore(corrupt)&&resumed.save()==collected);
        std::cout<<"PASS source encounter / paid action / defeat / canonical drop pickup / exact replay\n";
    }
    {
        std::ifstream nova(std::string(argv[1])+"/nova-anchor-vectors.txt");
        if(nova){
            unsigned n;CHECK(bool(nova>>n)&&n==20);
            for(unsigned i=0;i<n;++i){
                CombatPoint actor,heading,expected;double ground;
                CHECK(bool(nova>>actor[0]>>actor[1]>>actor[2]>>ground>>heading[0]>>heading[1]>>heading[2]>>expected[0]>>expected[1]>>expected[2]));
                const auto actual=nova_contact_origin(actor,ground,heading);
                for(unsigned j=0;j<3;++j)CHECK(std::abs(actual[j]-expected[j])<1e-8);
            }
            nova>>std::ws;CHECK(nova.eof());
            std::cout<<"PASS source Nova world anchor coordinates\n";
        }
        std::ifstream root(std::string(argv[1])+"/authored-root-vectors.txt");
        if(root){unsigned n;CHECK(bool(root>>n)&&n>400);for(unsigned i=0;i<n;++i){unsigned fragment,tick,speed;double expected;CHECK(bool(root>>fragment>>tick>>speed>>expected));CHECK(std::abs(authored_root_distance(fragment,tick,speed)-expected)<1e-8);}root>>std::ws;CHECK(root.eof());}
        std::ifstream cue(std::string(argv[1])+"/thunder-cue-vectors.txt");
        if(cue){
            unsigned count;CHECK(bool(cue>>count)&&count==9);
            for(unsigned i=0;i<count;++i){
                unsigned speed,repeat,n;CHECK(bool(cue>>speed>>repeat>>n));
                auto cfg=single_thrust(25);cfg.blocks[0].fragment=thunder_fragment;cfg.blocks[0].speed=speed;cfg.blocks[0].repeat=repeat;
                const auto plan=compile_skill(cfg,{100,100,100,2},encounter_skill_catalog(training_wand_profile));
                CHECK(plan&&plan->stages.size()==n);
                for(const auto& stage:plan->stages){unsigned warning,strike;CHECK(bool(cue>>warning>>strike)&&stage.cue==warning&&stage.at==strike);}
            }
            cue>>std::ws;CHECK(cue.eof());
            std::cout<<"PASS source Thunder cue and strike timeline\n";
        }
        std::ifstream v(std::string(argv[1])+"/authored-area-vectors.txt");
        if(v){
            unsigned n;CHECK(bool(v>>n)&&n==20);
            for(unsigned i=0;i<n;++i){
                unsigned fragment,mana,speed;bool valid;CHECK(bool(v>>fragment>>mana>>speed>>valid));
                auto cfg=single_thrust(mana);cfg.blocks[0].fragment=fragment;cfg.blocks[0].speed=speed;
                CHECK(!compile_skill(cfg,{100,100,100,0},encounter_skill_catalog()));
                auto plan=compile_skill(cfg,{100,100,100,0},encounter_skill_catalog(training_wand_profile));
                CHECK(bool(plan)==valid);
                if(valid){unsigned duration,release,sp,mp;double scale;CHECK(bool(v>>duration>>release>>sp>>mp>>scale));
                    CHECK(plan->duration==duration&&plan->stages[0].begin==0&&plan->stages[0].at==release&&plan->stamina==sp&&plan->mana==mp&&std::abs(authored_mana_scale(mana)-scale)<1e-9);}
            }v>>std::ws;CHECK(v.eof());
        }
    }
    if(std::ifstream(std::string(argv[1])+"/encounter-wand/scene.txt").good()){
        Scene field;std::ifstream fs(std::string(argv[1])+"/encounter-wand/scene.txt"),fg(std::string(argv[1])+"/encounter-wand/world.glb",std::ios::binary);
        CHECK(read_scene(fs,field)&&validate_glb(fg,field.asset_bytes)&&field.encounter.equipment==training_wand_profile);
        for(unsigned fragment:{nova_fragment,thunder_fragment}){
            Session live(field,42,91),replay(field,0,0);auto cfg=single_thrust(25);cfg.blocks[0].fragment=fragment;
            auto rejected=cfg;rejected.mana=0;auto before=live.save();
            CHECK(!live.start_aimed_skill(player_id,0,rejected,{1000000,0,0,true})&&live.save()==before);
            bool started=false;
            for(unsigned i=0;i<1200&&!started;++i){
                auto p=live.find(player_id);auto target=live.encounter_enemy();double dx=target->x-p->x,dz=target->z-p->z,n=std::hypot(dx,dz);
                // Stay within original area and ensure both group actors have
                // approached; do not teleport or modify their health.
                auto second=live.encounter_enemy(5);const double n2=std::hypot(double(second->x)-p->x,double(second->z)-p->z);
                if(n<2200&&n2<2600&&n>500){
                    auto trial=live;
                    if(trial.start_aimed_skill(player_id,trial.tick(),cfg,{int(std::lround(dx/n*1e6)),0,int(std::lround(dz/n*1e6)),true})&&trial.aim().target){
                        live=std::move(trial);started=true;break;
                    }
                }
                auto axis=[&](double x){return n>0?std::int32_t(std::lround(x/n*1000)):0;};
                CHECK(live.step({player_id,live.tick(),n>1700?axis(dx):0,n>1700?axis(-dz):0,false})==Result::accepted);
            }
            CHECK(started&&!live.aim().ground_mark&&live.aim().ground_pending==(fragment==thunder_fragment));
            const auto initial=live.save();CHECK(replay.restore(initial)&&replay.save()==initial);
            const auto plan=live.encounter().plan;auto hp4=live.enemy_state(4)->health,hp5=live.enemy_state(5)->health;
            const auto cue=plan.stages[0].cue;
            int novaGround=0;
            if(fragment==nova_fragment){
                CHECK(live.aim().nova_ground&&!live.aim().nova_ground_ready&&initial.find("SBAIM4 ")!=std::string::npos);
                auto legacy=initial;auto start=legacy.find("SBAIM4 ");auto end=legacy.find('\n',start);
                CHECK(end!=std::string::npos&&legacy.substr(end-4,4)==" 0 0");legacy.erase(end-4,4);legacy.replace(start,7,"SBAIM1 ");
                Session old(field,0,0);CHECK(old.restore(legacy)&&old.save()==legacy&&!old.aim().nova_ground);
            }
            if(fragment==thunder_fragment){
                CHECK(cue==3&&initial.find("SBAIM3 ")!=std::string::npos);
                auto legacy=initial;legacy.replace(legacy.find("SBAIM3 "),7,"SBAIM2 ");
                Session old(field,0,0);CHECK(old.restore(legacy)&&old.save()==legacy&&old.aim().ground_mark);
            }
            for(unsigned i=1;i<=plan.duration;++i){
                CHECK(live.step({player_id,live.tick(),0,0,false})==Result::accepted);
                CHECK(replay.step({player_id,replay.tick(),0,0,false})==Result::accepted);
                CHECK(live.save()==replay.save());
                if(fragment==nova_fragment&&i<plan.duration){
                    CHECK(live.aim().nova_ground&&live.aim().nova_ground_ready);
                    if(i==1){novaGround=live.aim().nova_ground_mm;auto checkpoint=live.save();CHECK(replay.restore(checkpoint)&&replay.save()==checkpoint);}
                    CHECK(live.aim().nova_ground_mm==novaGround);
                }
                if(fragment==thunder_fragment&&i<plan.duration){
                    CHECK(live.aim().ground_mark==(i>=cue)&&live.aim().ground_pending==(i<cue));
                    if(i==cue-1||i==cue){auto checkpoint=live.save();CHECK(replay.restore(checkpoint)&&replay.save()==checkpoint);}
                }
                if(i<plan.stages[0].at)CHECK(live.enemy_state(4)->health==hp4&&live.enemy_state(5)->health==hp5);
                if(i==plan.stages[0].at){CHECK(live.enemy_state(4)->health<hp4&&live.enemy_state(5)->health<hp5);auto s=live.save();CHECK(replay.restore(s)&&replay.save()==s);}
            }
            CHECK(!live.aim().active&&!live.encounter().player_start);
        }
        std::cout<<"PASS equipped original Nova and Thunder multi-actor contact / cost / replay\n";
    }
    if(std::ifstream(std::string(argv[1])+"/encounter-group/scene.txt").good()){
        Scene group;std::ifstream fs(std::string(argv[1])+"/encounter-group/scene.txt"),fg(std::string(argv[1])+"/encounter-group/world.glb",std::ios::binary);
        CHECK(read_scene(fs,group)&&validate_glb(fg,group.asset_bytes));
        const auto& d=group.encounter;CHECK(d.others.size()==1&&d.roster_end()==6&&d.identity!=d.others[0].identity);
        Session live(group,42,91),replay(group,0,0);
        CHECK(live.encounter_enemy(4)&&live.encounter_enemy(5)&&live.encounter_enemy(5)->alive);
        CHECK(live.enemy_state(4)->health==d.health&&live.enemy_state(5)->health==d.others[0].health);
        auto initial=live.save();CHECK(replay.restore(initial)&&replay.save()==initial);
        CHECK(!live.encounter_command(player_id,0,6,1)&&live.save()==initial);
        bool mid=false,second=false;unsigned collected=0;
        for(unsigned i=0;i<3600&&collected<2;++i){
            CHECK(live.vitals().alive());
            Id target=live.encounter_focus(2);
            if(target&&live.encounter_allowed(player_id,live.tick(),target,2)){
                CHECK(live.encounter_command(player_id,live.tick(),target,2));++collected;
                auto snapshot=live.save();CHECK(!live.encounter_command(player_id,live.tick(),target,2)&&live.save()==snapshot);
                CHECK(replay.restore(snapshot)&&replay.save()==snapshot);
                CHECK(live.ledger().quantity(player_id,encounter_bone_item)==collected*2);
            }
            if(collected==2)break;
            target=live.encounter_focus(1);
            if(target&&!live.encounter().player_start&&live.encounter_allowed(player_id,live.tick(),target,1)){
                SkillConfig cfg=single_thrust(std::min(40u,unsigned(live.vitals().mana()/resource_unit)));
                cfg.blocks[0].power=5;
                if(live.start_skill(player_id,live.tick(),target,cfg)){
                    if(target==5)second=true;
                    if(!mid){
                        auto snapshot=live.save();CHECK(replay.restore(snapshot)&&replay.save()==snapshot&&replay.cast_target()==target);
                        for(unsigned j=0;j<d.player_duration;++j){CHECK(live.step({player_id,live.tick(),0,0,false})==Result::accepted);CHECK(replay.step({player_id,replay.tick(),0,0,false})==Result::accepted);CHECK(live.save()==replay.save());}
                        mid=true;continue;
                    }
                }
            }
            // Pick up a nearby defeated actor first; otherwise follow the
            // nearest living registered actor using ordinary movement.
            auto drop=live.encounter_focus(2);if(drop&&!live.encounter().player_start)target=drop;
            if(!target)target=drop;
            auto p=live.find(player_id);auto e=live.encounter_enemy(target);
            double dx=e?double(e->x)-p->x:0,dz=e?double(p->z)-e->z:0,dist=std::hypot(dx,dz);
            const auto move=!live.encounter().player_start&&dist>d.player_range*.90;
            auto axis=[&](double n){return dist>0?std::int32_t(std::lround(n/dist*1000)):0;};
            CHECK(live.step({player_id,live.tick(),move?axis(dx):0,move?axis(dz):0,false})==Result::accepted);
        }
        CHECK(mid&&second&&collected==2&&live.ledger().quantity(player_id,encounter_bone_item)==4);
        for(Id id=4;id<6;++id)CHECK(!live.encounter_enemy(id)->alive&&!live.enemy_state(id)->health&&live.enemy_state(id)->collected);
        const auto final=live.save();CHECK(replay.restore(final)&&replay.save()==final);
        auto corrupt=final;const auto section=corrupt.find("SBROSTER1 ");CHECK(section!=std::string::npos);
        const auto pos=corrupt.find("\n5 0 ",section);CHECK(pos!=std::string::npos);corrupt[pos+1]='6';
        CHECK(!replay.restore(corrupt)&&replay.save()==final);
        std::cout<<"PASS original multi-actor encounter / independent defeat / two canonical rewards / replay\n";
    }
    Session a(scene,42,91),b(scene,42,91),c(scene,42,92);
    const auto projection_matches=[](const Session& s){const auto* p=s.find(player_id);return p&&s.movement().position_mm()==std::array<std::int32_t,3>{p->x,p->y,p->z};};
    CHECK(projection_matches(a));
    CHECK(a.save()==b.save());CHECK(a.find(3)->x==c.find(3)->x);
    auto initial=a.save();
    CHECK(a.step({3,0,0,0,false})==Result::invalid_actor);
    CHECK(a.step({player_id,1,0,0,false})==Result::stale_tick);
    CHECK(a.step({player_id,0,1001,0,false})==Result::invalid_input);
    CHECK(a.save()==initial);
    CHECK(a.draw(3,2)==b.draw(3,2));
    (void)a.draw(3,3);(void)a.draw(player_id,2);
    CHECK(a.draw(3,2)==b.draw(3,2));
    CHECK(a.draw(3,2)!=c.draw(3,2));
    auto generated=a.spawn_fixture(10,20);CHECK(generated==4);CHECK(a.erase_fixture(generated));
    CHECK(!a.find(generated));CHECK(!a.erase_fixture(player_id));
    CHECK(a.changes(0).size()==1&&!a.changes(0)[0].alive);
    for(int i=0;i<150;++i){CHECK(a.step({player_id,a.tick(),0,1000,false})==Result::accepted);CHECK(projection_matches(a));}
    CHECK(a.find(player_id)->z<3000);CHECK(a.find(player_id)->y==316);
    CHECK(a.find(player_id)->z>=1620); // anvil proxy stops straight movement
    // Save mid-motion and replay exact continuation, including jump and stamina.
    Session moving(scene,42,91);
    for(int i=0;i<120;++i)CHECK(moving.step({1,moving.tick(),0,-1000,true})==Result::accepted);
    CHECK(moving.movement().stamina==9000);
    CHECK(moving.step({1,moving.tick(),0,-1000,false,true})==Result::accepted);
    CHECK(!moving.movement().ground);
    auto mid=moving.save();Session replay(scene,0,0);CHECK(replay.restore(mid));CHECK(projection_matches(moving)&&projection_matches(replay));
    {const auto before=replay.save();CHECK(replay.tick()>0&&replay.revision()>0);CHECK(!replay.restore(mid,replay.tick()-1,UINT64_MAX));CHECK(replay.save()==before);CHECK(!replay.restore(mid,UINT64_MAX,replay.revision()-1));CHECK(replay.save()==before);CHECK(replay.restore(mid,replay.tick(),replay.revision()));CHECK(replay.save()==before);}
    for(int i=0;i<90;++i){CHECK(moving.step({1,moving.tick(),0,0,false})==Result::accepted);CHECK(replay.step({1,replay.tick(),0,0,false})==Result::accepted);}
    CHECK(moving.save()==replay.save());CHECK(moving.movement().ground);
    Session migrated(scene,0,0);
    CHECK(migrated.restore(initial));
    for(char obsolete='1';obsolete<='4';++obsolete){
        auto invalid=initial;invalid[6]=obsolete;
        CHECK(!migrated.restore(invalid));CHECK(migrated.save()==initial);
    }
    CHECK(migrated.find(1)->z==6000);CHECK(projection_matches(migrated));
    {
        auto late=initial;const auto end=late.find('\n');std::istringstream h(late.substr(0,end));
        std::string tag,content;uint64_t seed,secret,tick,rev,next;CHECK(bool(h>>tag>>content>>seed>>secret>>tick>>rev>>next));
        std::ostringstream header;header<<tag<<" "<<content<<" "<<seed<<" "<<secret<<" "<<uint64_t(UINT32_MAX)<<" "<<rev<<" "<<next;
        late.replace(0,end,header.str());const auto before=migrated.save();
        CHECK(!migrated.restore(late,UINT32_MAX-1,UINT32_MAX));CHECK(migrated.save()==before);
        CHECK(migrated.restore(late)&&migrated.tick()==UINT32_MAX);
    }
    // A pre-extension SBSAVE5 must still restore and re-encode byte for byte.
    const auto motionAt=mid.find("SBMOTION1 ");CHECK(motionAt!=std::string::npos);
    const auto motionEnd=mid.find('\n',motionAt);CHECK(motionEnd!=std::string::npos);
    auto oldMid=mid;oldMid.erase(motionAt,motionEnd-motionAt+1);
    // Genuine pre-scheduler saves do not contain a search extension.
    if(auto at=oldMid.find("SBSEARCH1 ");at!=std::string::npos)oldMid.erase(at,oldMid.find('\n',at)-at+1);
    Session old5(scene,0,0);CHECK(old5.restore(oldMid)&&old5.save()==oldMid&&!old5.movement().continuous);
    CHECK(old5.step({1,old5.tick(),0,0,false})==Result::accepted);
    CHECK(old5.movement().continuous.has_value());
    auto corruptMotion=mid;corruptMotion.replace(motionAt,motionEnd-motionAt,"SBMOTION1 9221120237041090560 0 0 0 0 0");
    const auto beforeReject=replay.save();CHECK(!replay.restore(corruptMotion)&&replay.save()==beforeReject);
    auto wrongMotion=mid;wrongMotion.replace(motionAt,motionEnd-motionAt,"SBMOTION1 0 0 0 0 0 0");
    CHECK(!replay.restore(wrongMotion)&&replay.save()==beforeReject);
    CHECK(moving.movement().continuous==replay.movement().continuous);
    std::cout<<"PASS binary64 motion exact save replay / obsolete SBSAVE1-4 rejection / corrupt state rejection\n";
    // Same authored dense-boundary geometry as the independent JS oracle.
    // Persist every deferred prefix and compare the entire subsequent session.
    {
        Scene dense=scene;dense.content=std::string(64,'b');dense.boxes.clear();dense.patches.clear();dense.water.clear();dense.mesh={};
        dense.terrain={-20000,-20000,20000,3,3,std::vector<std::int32_t>(9,0)};
        dense.spawn_x=120;dense.spawn_z=6000;
        auto tri=[&](unsigned id,Point3 a,Point3 b,Point3 c){MeshFace f;f.source=id;f.support=f.traverse=true;f.points={a,b,c};dense.mesh.faces.push_back(f);};
        for(unsigned id=1;id<=7;++id){
            tri(id,{.55,0,4},{.55,0,8},{.55,.8,4});
            tri(id,{.55,.8,4},{.55,0,8},{.55,.8,8});
        }
        tri(7,{.55,.8,4},{.55,.8,8},{3.2,.8,4});
        tri(7,{3.2,.8,4},{.55,.8,8},{3.2,.8,8});
        CHECK(dense.mesh.build());
        Session live(dense,42,91);unsigned deferrals=0,committed=999;bool hit=false;
        for(unsigned i=0;i<180;++i){
            CHECK(live.step({1,live.tick(),i<150?1000:0,0,false})==Result::accepted);
            const auto& m=live.movement();
            CHECK(m.search_stats.tick_queries<=384&&m.search.memo.size()<=4096);
            if(m.mesh_action&&committed==999)committed=i;
            hit|=m.search_stats.hits>0;
            if(!m.search.pending)continue;
            ++deferrals;const auto snapshot=live.save();CHECK(snapshot.find("SBSEARCH1 ")!=std::string::npos);
            Session restored(dense,0,0),control=live;
            CHECK(restored.restore(snapshot)&&restored.save()==snapshot);
            CHECK(restored.movement().search.memo.size()==m.search.memo.size());
            for(unsigned j=i+1;j<180;++j){
                const int x=j<150?1000:0;
                CHECK(restored.step({1,restored.tick(),x,0,false})==Result::accepted);
                CHECK(control.step({1,control.tick(),x,0,false})==Result::accepted);
                CHECK(restored.save()==control.save());
                CHECK(restored.movement().search_stats.tick_queries==control.movement().search_stats.tick_queries);
            }
            const auto before=restored.save();auto bad=snapshot;
            auto at=bad.find("SBSEARCH1 ");auto end=bad.find('\n',at);
            bad.replace(at,end-at,"SBSEARCH1 1 0 4097");
            CHECK(!restored.restore(bad)&&restored.save()==before);
            Session changed(dense,0,0);CHECK(changed.restore(snapshot));
            CHECK(changed.step({1,changed.tick(),-1000,0,false})==Result::accepted);
            CHECK(changed.movement().search.key!=m.search.key);
            CHECK(changed.step({1,changed.tick(),0,0,false})==Result::accepted);
            CHECK(!changed.movement().search.pending&&changed.movement().search.memo.empty());
        }
        CHECK(deferrals==4&&committed==8&&hit);
        std::cout<<"PASS dense traversal actual save/restore at every deferral, direction/release invalidation, bounded memo, corrupt rejection, commit tick "<<committed<<"\n";
    }
    // Direct scheduler contract: failure is cached, changing key invalidates,
    // multiple attempts share one tick budget, and cached misses count once.
    {
        namespace ts=traversal_search;
        ts::Work w;ts::Stats stats;int reads=0;
        auto fail=[&]()->bool{return ts::memo({ts::clear,1.},[&]{++reads;return false;});};
        CHECK(!ts::attempt(w,stats,{1.},1,fail)&&reads==1);
        stats.begin_tick();CHECK(!ts::attempt(w,stats,{1.},2,fail)&&reads==1&&stats.failed_skips==1);
        CHECK(!ts::attempt(w,stats,{2.},2,fail)&&reads==2);
        stats.begin_tick();CHECK(!ts::attempt(w,stats,{2.},10,fail)&&reads==3);
        stats.begin_tick();
        auto heavy=[&]()->bool{for(unsigned j=0;j<500;++j)ts::memo({ts::clear,double(j)},[&]{++reads;return false;});return true;};
        CHECK(!ts::attempt(w,stats,{3.},11,heavy)&&w.pending&&w.memo.size()==384);
        CHECK(!ts::attempt(w,stats,{3.},11,heavy)&&stats.tick_queries==384);
        stats.begin_tick();CHECK(ts::attempt(w,stats,{3.},12,heavy)&&stats.tick_queries==116&&w.memo.empty());
        std::cout<<"PASS traversal scheduler cooldown, invalidation, cache hits and shared tick budget\n";
    }
    Scene pool=scene;pool.boxes.clear();pool.content=std::string(64,'a');
    pool.terrain={-10000,-10000,2000,16,16,std::vector<std::int32_t>(256,-3000)};
    pool.water={{-10000,-10000,20000,20000,0}};
    CHECK(terrain_at(pool,0,6).height==-3);
    CHECK(water_at(pool,0,6)->surface==0);
    Session swimmer(pool,42,91);
    CHECK(swimmer.find(1)->y==-3000);
    for(int i=0;i<180;++i)CHECK(swimmer.step({1,swimmer.tick(),0,0,false})==Result::accepted);
    CHECK(swimmer.movement().swimming&&!swimmer.movement().ground);
    CHECK(std::abs(swimmer.movement().y+1320000)<80000);
    auto swimSave=swimmer.save();Session swimReplay(pool,0,0);CHECK(swimReplay.restore(swimSave));
    for(int i=0;i<90;++i){CHECK(swimmer.step({1,swimmer.tick(),1000,0,true})==Result::accepted);CHECK(swimReplay.step({1,swimReplay.tick(),1000,0,true})==Result::accepted);}
    CHECK(swimmer.save()==swimReplay.save());CHECK(swimmer.movement().stamina==12000);
    std::cout<<"PASS T2 water replay "<<swimmer.save();
    Scene ramp=pool;ramp.water.clear();ramp.content=std::string(64,'b');
    for(std::size_t i=0;i<ramp.terrain.heights.size();++i)ramp.terrain.heights[i]=static_cast<int>(-4000+800*int(i%16));
    CHECK(std::abs(terrain_at(ramp,.25,6.5).height-.1)<1e-9);
    Session walker(ramp,42,91);
    for(int i=0;i<120;++i)CHECK(walker.step({1,walker.tick(),1000,0,false})==Result::accepted);
    CHECK(walker.movement().ground&&walker.movement().x>4000000);
    CHECK(std::abs(walker.movement().y-walker.movement().x*.4)<2000);
    std::cout<<"PASS T2 triangle ramp "<<walker.save();
    Scene ledge=scene;ledge.content=std::string(64,'c');ledge.boxes={{550,0,4500,1750,650,7500,true}};
    Session climber(ledge,42,91);bool mantle=false,landed=false;
    for(int i=0;i<180;++i){
        CHECK(climber.step({1,climber.tick(),1000,0,false})==Result::accepted);
        if(climber.movement().mantle.source&&!mantle){mantle=true;auto snap=climber.save();Session re(ledge,0,0);CHECK(re.restore(snap));CHECK(re.save()==snap);
            for(int k=0;k<80;++k){CHECK(re.step({1,re.tick(),1000,0,false})==Result::accepted);}
            CHECK(re.movement().ground&&!re.movement().mantle.source);}
        landed|=climber.movement().ground&&climber.find(1)->y==650;
    }
    CHECK(mantle&&landed);std::cout<<"PASS T2 mantle "<<climber.save();
    Scene overhead=scene;overhead.content=std::string(64,'9');overhead.boxes={{550,1800,4000,3200,2100,8000,false}};
    overhead.spawn_x=120;
    Session pull(overhead,42,91);bool pullReplay=false;
    for(int i=0;i<220&&!pullReplay;++i){
        CHECK(pull.step({1,pull.tick(),1000,0,false,i==0})==Result::accepted);
        if(pull.movement().mesh_action&&pull.movement().mesh_action->pull){
            auto save=pull.save();CHECK(save.find("SBPLAN1 ")!=std::string::npos);
            Session re(overhead,0,0);CHECK(re.restore(save)&&re.save()==save);
            for(int j=0;j<90;++j){CHECK(re.step({1,re.tick(),1000,0,false})==Result::accepted);CHECK(pull.step({1,pull.tick(),1000,0,false})==Result::accepted);CHECK(re.save()==pull.save());}
            CHECK(re.movement().ground&&re.find(1)->y==2100);pullReplay=true;
        }
    }
    CHECK(pullReplay);std::cout<<"PASS overhead pull exact save replay "<<pull.save();
    Scene blocked=ledge;blocked.boxes.push_back({400,1800,4000,2000,2000,8000,false});
    Session denied(blocked,42,91);for(int i=0;i<120;++i){CHECK(denied.step({1,denied.tick(),1000,0,false})==Result::accepted);CHECK(!denied.movement().mantle.source);}
    // Steep support cannot grant a standing/jumping state.
    Scene steep=ramp;for(std::size_t i=0;i<steep.terrain.heights.size();++i)steep.terrain.heights[i]=static_cast<int>(-20000+4000*int(i%16));
    Session slider(steep,42,91);bool sliding=false;
    for(int i=0;i<90;++i){CHECK(slider.step({1,slider.tick(),0,0,false})==Result::accepted);sliding|=slider.movement().sliding;}
    CHECK(sliding&&slider.movement().x< -100000);std::cout<<"PASS T2 slide "<<slider.save();
    Scene wall=scene;wall.content=std::string(64,'d');wall.boxes={{550,0,4500,4550,6000,7500,true}};
    Session tall(wall,42,91);bool grabbed=false,crest=false;int tick=0;
    for(;tick<1000;++tick){
        bool jump=tick==5;CHECK(tall.step({1,tall.tick(),1000,0,false,jump})==Result::accepted);
        if(tall.movement().climb.source&&!grabbed){
            grabbed=true;auto saved=tall.save();Session copy(wall,0,0);CHECK(copy.restore(saved));CHECK(copy.save()==saved);
        }
        if(tall.movement().ground&&tall.find(1)->y==6000){crest=true;break;}
    }
    CHECK(grabbed&&crest&&tall.movement().stamina<12000);std::cout<<"PASS T2 tall wall latch, climb, crest "<<tall.save();
    // Any other body on the same solver: its build decides what it may do.
    auto lent=[](const Scene& s,Build build,double rise,int ticks,bool& gripped){
        Walker w;const Session at(s,42,91);const auto p=at.movement().position_metres();
        place(w,p[0],p[1],p[2]);w.build=build;gripped=false;
        for(int i=0;i<ticks;++i){walk(s,w,{1,0,2.6,rise},std::uint64_t(i));gripped|=way(w)==Way::mantle||way(w)==Way::climb;if(gripped&&w.body.ground)break;}
        return w;
    };
    bool gripped=false;
    {const auto up=lent(ledge,{1.6,0},0,200,gripped);CHECK(gripped&&up.body.ground&&up.body.position_metres()[1]>.5);}
    {const auto low=lent(ledge,{0,0},0,200,gripped);CHECK(!gripped&&low.body.ground&&low.body.position_metres()[1]<.1);}
    {const auto stays=lent(wall,{1.6,0},6,400,gripped);CHECK(!gripped&&stays.body.position_metres()[1]<.1);}
    {const auto level=lent(wall,{1.6,1.2},0,400,gripped);CHECK(!gripped&&level.body.position_metres()[1]<.1);}
    {auto over=lent(wall,{1.6,1.2},6,900,gripped);CHECK(gripped&&over.body.position_metres()[1]>5.9);
     // Shoved off the edge it falls; losing its hold it falls as well.
     for(int i=0;i<240;++i)shove(wall,over,.05,0,std::uint64_t(i));CHECK(over.body.ground&&over.body.position_metres()[1]<.1);}
    {Walker w;const auto p=Session(wall,42,91).movement().position_metres();place(w,p[0],p[1],p[2]);w.build={1.6,1.2};int i=0;
     while(way(w)!=Way::climb&&i<400)walk(wall,w,{1,0,2.6,6},std::uint64_t(i++));for(int k=0;k<60;++k)walk(wall,w,{1,0,2.6,6},std::uint64_t(i++));
     CHECK(way(w)==Way::climb);release(w);CHECK(way(w)==Way::air);for(int k=0;k<90;++k)shove(wall,w,0,0,std::uint64_t(i++));CHECK(w.body.ground);}
    std::cout<<"PASS walkers: mantle, climb, build limits, fall, release\n";
    Session dropped(wall,42,91);for(int i=0;i<95;++i)CHECK(dropped.step({1,dropped.tick(),1000,0,false,i==5})==Result::accepted);
    CHECK(dropped.movement().climb.source);CHECK(dropped.step({1,dropped.tick(),-1000,0,false})==Result::accepted);CHECK(!dropped.movement().climb.source&&dropped.movement().vy<0);
    // Original third-person boom: compress immediately at a wall, recover
    // smoothly when room opens, and keep presentation outside authority.
    Scene viewScene;viewScene.boxes={{-3000,0,7500,3000,4000,8000,false}};
    Locomotion viewMotion;auto cam=third_person_camera(viewScene,viewMotion,{},0,-.4,1.6,1./60,true);
    CHECK(!cam.fallback&&cam.boom>.85&&cam.boom<1.6);
    viewScene.boxes.clear();auto expanded=third_person_camera(viewScene,viewMotion,cam,0,-.4,1.6,1./60,false);
    CHECK(expanded.boom>cam.boom&&expanded.boom<3.1);
    CHECK(std::abs(camera_ray(viewScene,{0,1,0},{0,0,1},3)-3)<1e-9);
    {Scene trunk;trunk.cylinders.push_back({0,2000,500,0,4000});trunk.cylinder_grid[{0,0}]={0};trunk.cylinder_grid[{-1,0}]={0};
     CHECK(std::abs(camera_ray(trunk,{0,1,0},{0,0,1},3)-1.5)<1e-9);
     CHECK(std::abs(camera_ray(trunk,{.51,1,0},{0,0,1},3)-3)<1e-9);
     CHECK(std::abs(camera_ray(trunk,{0,5,2},{0,-1,0},2)-1)<1e-9);
     CHECK(std::abs(camera_ray(trunk,{0,1,2},{0,0,1},3))<1e-9);}

    // Rotated mesh-only wall, with source policy and real face holds.
    Scene meshWall=scene;meshWall.boxes.clear();meshWall.content=std::string(64,'e');
    auto add=[&](Point3 a,Point3 b,Point3 c){MeshFace f;f.source=1;f.support=f.traverse=true;f.points={a,b,c};meshWall.mesh.faces.push_back(f);};
    add({.55,0,4},{.55,0,8},{.55,6,4});add({.55,6,4},{.55,0,8},{.55,6,8});
    add({.55,6,4},{.55,6,8},{4.55,6,4});add({4.55,6,4},{.55,6,8},{4.55,6,8});
    CHECK(meshWall.mesh.build());Session meshClimber(meshWall,42,91);
    bool meshGrab=false,meshCrest=false,meshReplayChecked=false;
    for(int i=0;i<1000;++i){
        CHECK(meshClimber.step({1,meshClimber.tick(),1000,0,false,i==5})==Result::accepted);
        meshGrab|=(meshClimber.movement().climb.source&0x80000000u)!=0;
        if(meshClimber.movement().mesh_action&&!meshReplayChecked){
            const auto snapshot=meshClimber.save();CHECK(snapshot.find("SBTRAVERSE1 ")!=std::string::npos);
            Session resumed(meshWall,0,0),control=meshClimber;
            CHECK(resumed.restore(snapshot)&&resumed.save()==snapshot);
            for(int j=0;j<45;++j){CHECK(resumed.step({1,resumed.tick(),1000,0,false})==Result::accepted);CHECK(control.step({1,control.tick(),1000,0,false})==Result::accepted);CHECK(resumed.save()==control.save());}
            auto bad=snapshot;auto at=bad.find("SBTRAVERSE1 ");bad.insert(at,"SBTRAVERSE1 9 0 0\n");CHECK(!resumed.restore(bad));
            meshReplayChecked=true;
        }
        if(meshClimber.movement().climb.source){
            auto f=traversal_frame(meshWall,meshClimber.movement());CHECK(f.mode==2&&std::abs(f.nx+1)<1e-8);
            for(auto& h:f.contacts)if(h.weight>.99)CHECK(std::abs(h.point[0]-.55)<.15&&h.normal[0]<-.99);
        }
        if(meshClimber.movement().ground&&meshClimber.find(1)->y==6000){meshCrest=true;break;}
    }
    CHECK(meshGrab&&meshCrest&&meshReplayChecked);std::cout<<"PASS T2 mesh wall latch, climb and crest "<<meshClimber.save();
    // Same immutable terrain state survives a real mid-latch save/restore.
    Scene terrainWall=scene;terrainWall.boxes.clear();terrainWall.mesh={};terrainWall.patches.clear();terrainWall.water.clear();
    terrainWall.content=std::string(64,'f');terrainWall.spawn_x=0;terrainWall.spawn_z=6000;
    terrainWall.patches.push_back({500,4000,3500,8000,0,5200,0});
    terrainWall.patches.push_back({3500,4000,9000,8000,5200,5200,0});
    Session terrainClimber(terrainWall,42,91);bool terrainReplay=false;
    for(int i=0;i<500&&!terrainReplay;++i){
        CHECK(terrainClimber.step({1,terrainClimber.tick(),1000,0,false})==Result::accepted);
        if(terrainClimber.movement().mesh_action&&terrainClimber.movement().mesh_action->feature==terrain_traversal_feature){
            auto save=terrainClimber.save();Session restore(terrainWall,0,0);
            CHECK(restore.restore(save)&&restore.save()==save);
            for(int j=0;j<40;++j){CHECK(terrainClimber.step({1,terrainClimber.tick(),1000,0,false})==Result::accepted);CHECK(restore.step({1,restore.tick(),1000,0,false})==Result::accepted);CHECK(restore.save()==terrainClimber.save());}
            terrainReplay=true;
        }
    }
    CHECK(terrainReplay);std::cout<<"PASS terrain action exact save replay "<<terrainClimber.save();
    auto ik=solve_limb({0,0,0},{0,.5,0},{0,1,0},{.5,.5,0},{0,0,1},1);
    CHECK(ik.valid&&ik.error<1e-9);
    auto far=solve_limb({0,0,0},{0,.5,0},{0,1,0},{3,0,0},{0,0,1},1);
    CHECK(far.valid&&far.error>2);
    auto snapshot=a.save();Session restored(scene,0,0);
    CHECK(restored.restore(snapshot));CHECK(restored.save()==snapshot);
    CHECK(restored.draw(3,2)==a.draw(3,2));
    CHECK(restored.spawn_fixture(1,2)==5);
    CHECK(a.spawn_fixture(1,2)==5);
    CHECK(restored.save()==a.save());
    auto before=restored.save();CHECK(!restored.restore(before+"junk"));CHECK(restored.save()==before);
    Scene different=scene;different.content=std::string(64,'0');Session wrong(different,1,2);
    CHECK(!wrong.restore(before));
    CHECK(a.changes(a.revision()).empty());
    std::cout<<"PASS authority fixture "<<scene.content<<" tick "<<a.tick()<<" revision "<<a.revision()<<" player "<<a.find(1)->x<<" "<<a.find(1)->y<<" "<<a.find(1)->z<<"\n";
    std::cout<<a.save(); // test evidence only; never a presentation API
}
