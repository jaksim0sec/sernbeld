#pragma once
#include "game/character/encounter_pose.hpp"
#include "game/world/fixture.hpp"
#include <fstream>
#include <iostream>
#include <cmath>
inline bool source_live_pose_test(const std::string& path){
    using namespace sb;
    EncounterPoseModel model;std::ifstream model_file(path+"live-pose-model.txt"),oracle(path+"live-pose-oracle.txt");
    if(!read_encounter_pose_model(model_file,model)){std::cerr<<"live pose model rejected\n";return false;}
    unsigned histories;if(!(oracle>>histories)||histories!=4)return false;
    Scene scene;std::ifstream scene_file(path+"../encounter-pose-live/scene.txt"),render(path+"live-pose-render-oracle.txt");
    unsigned parts,render_histories;
    if(!read_scene(scene_file,scene)||!(render>>parts>>render_histories)||parts!=scene.encounter.live_pose_parts.size()||render_histories!=histories)return false;
    bool terrain_changed=false;
    auto check_render=[&](const EncounterRigidPose& pose,unsigned history,unsigned frame,bool adapted){
        double error=0;
        for(const auto& part:scene.encounter.live_pose_parts){
            const auto actual=encounter_part_matrix(pose,part);
            for(auto v:actual){double expected;if(!(render>>expected)||!std::isfinite(v))return false;error=std::max(error,std::abs(v-expected));}
        }
        if(error>2e-4){std::cerr<<"live mesh matrix mismatch history "<<history<<" frame "<<frame<<" adapted "<<adapted<<" error "<<error<<"\n";return false;}
        return true;
    };
    double max_position=0,max_quaternion=0,max_attachment=0;
    for(unsigned k=0;k<histories;++k){
        unsigned n,frames;double gx,gz;if(!(oracle>>n>>frames>>gx>>gz)||n!=180||frames!=44)return false;
        EncounterGait gait;Vec3 root{};
        for(unsigned i=0;i<n;++i){double speed,heading;bool guard;if(!(oracle>>speed>>heading>>guard))return false;
            gait.advance(speed,heading,true,guard);root[0]+=std::sin(heading)*speed/60;root[2]+=std::cos(heading)*speed/60;root[1]=gx*root[0]+gz*root[2];
        }
        const auto yaw=EncounterGait::value(gait.yaw);
        auto check=[&](const EncounterRigidPose& p,unsigned frame){
            Vec3 pelvis,position;std::array<Quat,encounter_joints> rotations;std::array<Vec3,2> attachment;double heading;
            for(auto& v:pelvis)if(!(oracle>>v))return false;
            for(auto& q:rotations)for(auto& v:q)if(!(oracle>>v))return false;
            for(auto& q:attachment)for(auto& v:q)if(!(oracle>>v))return false;
            for(auto& v:position)if(!(oracle>>v))return false;if(!(oracle>>heading))return false;
            double pe=0,qe=0,ae=0,re=0;
            for(unsigned i=0;i<3;++i){pe=std::max(pe,std::abs(p.pelvis[i]-pelvis[i]));re=std::max(re,std::abs(root[i]-position[i]));}
            for(unsigned i=0;i<encounter_joints;++i){double d=0;for(unsigned j=0;j<4;++j)d+=p.rotations[i][j]*rotations[i][j];qe=std::max(qe,2*std::acos(std::clamp(std::abs(d),0.,1.)));}
            for(unsigned i=0;i<2;++i)for(unsigned j=0;j<3;++j)ae=std::max(ae,std::abs(p.attachment[i][j]-attachment[i][j]));
            max_position=std::max(max_position,pe);max_quaternion=std::max(max_quaternion,qe);max_attachment=std::max(max_attachment,ae);
            if(pe>2e-5||qe>2e-4||ae>5e-5||re>2e-5||std::abs(EncounterGait::wrap(yaw-heading))>2e-6){
                std::cerr<<"live pose mismatch history "<<k<<" frame "<<frame<<" pelvis "<<pe<<" quaternion "<<qe<<" attachment "<<ae<<" root "<<re<<"\n";return false;
            }return true;
        };
        const auto entry=encounter_stance_pose(model,gait);if(!check(entry,0)||!check_render(entry,k,0,false))return false;
        double prior=0;
        for(unsigned i=1;i<=frames;++i){
            gait.advance(0,0,false,false);
            const auto travel=encounter_requested_travel(model,i),step=travel-prior;prior=travel;
            root[0]+=std::sin(yaw)*step;root[2]+=std::cos(yaw)*step;root[1]=gx*root[0]+gz*root[2];
            auto pose=encounter_action_pose(model,gait,entry,i,root,yaw,[&](double x,double z){return gx*x+gz*z;});
            if(!check(pose,i)||!check_render(pose,k,i,false))return false;
            const auto adapted=encounter_action_pose(model,gait,entry,i,root,yaw,[&](double x,double z){return gx*x+gz*z;},true);
            if(!check_render(adapted,k,i,true))return false;
            if(k<3&&adapted.rotations!=pose.rotations)return false;
            if(k==3&&adapted.rotations!=pose.rotations)terrain_changed=true;
        }
    }
    oracle>>std::ws;render>>std::ws;if(!oracle.eof()||!render.eof()||!terrain_changed)return false;
    // Do not print noncanonical floating point diagnostics into the
    // byte-compared Native/WASM successful output.
    std::cout<<"PASS dynamic source rigid pose / prior stance / all 21 joints / mounted coordinates / terrain oracle\n";
    std::cout<<"PASS original live mesh matrices / independent per-foot terrain solver / unchanged flat pose\n";
    return true;
}
