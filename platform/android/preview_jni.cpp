#include "game/application/preview_host.h"
#include <jni.h>
#define CGLTF_IMPLEMENTATION
#include <cgltf.h>
#include <vector>
#include <cmath>
#include <string>
#include <unordered_set>
static std::vector<float> vertices,detailVertices;
static std::unordered_set<size_t> detailNodes;
static cgltf_node* nodeBase=nullptr;
static std::string error;
static bool mesh(cgltf_node* node,std::vector<float>& main,std::vector<float>& detail,const std::unordered_set<size_t>& ids,cgltf_node* base){
 if(node->mesh){
  auto& output=ids.count(size_t(node-base))?detail:main;
  float m[16];cgltf_node_transform_world(node,m);
  for(size_t i=0;i<node->mesh->primitives_count;i++){
   auto& p=node->mesh->primitives[i];if(p.type!=cgltf_primitive_type_triangles)return false;
   cgltf_accessor* pos=nullptr;cgltf_accessor* vertexColor=nullptr;
   for(size_t k=0;k<p.attributes_count;k++){if(p.attributes[k].type==cgltf_attribute_type_position)pos=p.attributes[k].data;else if(p.attributes[k].type==cgltf_attribute_type_color&&p.attributes[k].index==0)vertexColor=p.attributes[k].data;}
   if(!pos||pos->type!=cgltf_type_vec3)return false;
   size_t count=p.indices?p.indices->count:pos->count;
   if(count%3||count>3000000||(main.size()+detail.size())/6+count>3000000)return false;
   float color[3]={.75f,.75f,.75f};
   if(p.material&&p.material->has_pbr_metallic_roughness)for(int c=0;c<3;c++)color[c]=p.material->pbr_metallic_roughness.base_color_factor[c];
   for(size_t j=0;j<count;j++){
    size_t idx=p.indices?cgltf_accessor_read_index(p.indices,j):j;
    float v[3];if(idx>=pos->count||!cgltf_accessor_read_float(pos,idx,v,3))return false;
    for(int k=0;k<3;k++){float x=m[k]*v[0]+m[4+k]*v[1]+m[8+k]*v[2]+m[12+k];if(!std::isfinite(x))return false;output.push_back(x);}
    float c[4]={1,1,1,1};if(vertexColor&&!cgltf_accessor_read_float(vertexColor,idx,c,4))return false;
    for(int k=0;k<3;k++)output.push_back(color[k]*c[k]);
   }
  }
 }
 for(size_t i=0;i<node->children_count;i++)if(!mesh(node->children[i],main,detail,ids,base))return false;
 return true;
}

extern "C" JNIEXPORT jboolean JNICALL Java_dev_sernbeld_authority_Native_init(JNIEnv* e,jobject,jbyteArray scene,jbyteArray glb,jint low,jint high,jintArray details) {
    auto* s=e->GetByteArrayElements(scene,nullptr);
    auto* g=e->GetByteArrayElements(glb,nullptr);
    bool ok=false;vertices.clear();detailVertices.clear();detailNodes.clear();
    if(details){auto* d=e->GetIntArrayElements(details,nullptr);if(!d)return JNI_FALSE;for(jsize i=0;i<e->GetArrayLength(details);++i)if(d[i]>=0)detailNodes.insert(size_t(d[i]));e->ReleaseIntArrayElements(details,d,JNI_ABORT);}
    error="Authority scene or GLB header rejected";
    if(s&&g&&sb_open(reinterpret_cast<char*>(s),e->GetArrayLength(scene),g,e->GetArrayLength(glb),42,0,uint32_t(low),uint32_t(high))) {
        cgltf_options opts{};cgltf_data* data=nullptr;
        const auto parsed=cgltf_parse(&opts,g,e->GetArrayLength(glb),&data);
        error="cgltf parse "+std::to_string(int(parsed));
        if(parsed==cgltf_result_success){
            ok=data->file_type==cgltf_file_type_glb&&data->buffers_count==1&&!data->buffers[0].uri;
            error="cgltf GLB buffer contract";
            if(ok){auto loaded=cgltf_load_buffers(&opts,data,nullptr);error="cgltf load "+std::to_string(int(loaded));ok=loaded==cgltf_result_success;}
            if(ok){auto valid=cgltf_validate(data);error="cgltf validate "+std::to_string(int(valid));ok=valid==cgltf_result_success;}
            if(ok){auto* root=data->scene?data->scene:(data->scenes_count?&data->scenes[0]:nullptr);ok=root!=nullptr;error="cgltf root mesh extraction";nodeBase=data->nodes;if(root)for(size_t i=0;ok&&i<root->nodes_count;i++)ok=mesh(root->nodes[i],vertices,detailVertices,detailNodes,nodeBase);if(!detailNodes.empty()&&detailVertices.empty())ok=false;}
            cgltf_free(data);
        }
    }
    if(!ok&&error=="Authority scene or GLB header rejected")error+=std::string(": ")+sb_open_error();
    if(s)e->ReleaseByteArrayElements(scene,s,JNI_ABORT);
    if(g)e->ReleaseByteArrayElements(glb,g,JNI_ABORT);
    if(!ok||vertices.empty()){if(ok)error="No drawable vertices";sb_close();vertices.clear();return JNI_FALSE;}
    return JNI_TRUE;
}
static jdoubleArray snapshot(JNIEnv* e) {
    auto p=sb_state();if(!p)return nullptr;
    auto a=e->NewDoubleArray(SB_PLAYER_STATE_COUNT);if(a)e->SetDoubleArrayRegion(a,0,SB_PLAYER_STATE_COUNT,p);return a;
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_state(JNIEnv* e,jobject){return snapshot(e);}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_step(JNIEnv* e,jobject,jint x,jint z,jboolean run,jboolean jump){
    const auto tick=sb_command_tick();
    if(tick<0||!sb_step(1,uint32_t(tick),x,z,(run?1:0)|(jump?2:0))){error="Rejected movement command";return nullptr;}
    return snapshot(e);
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_poseAction(JNIEnv* e,jobject){
    const auto* p=sb_pose_action();if(!p)return nullptr;
    auto a=e->NewDoubleArray(82);if(a)e->SetDoubleArrayRegion(a,0,82,p);return a;
}
extern "C" JNIEXPORT jdouble JNICALL Java_dev_sernbeld_authority_Native_presentationFloor(JNIEnv*,jobject,jdouble x,jdouble z,jdouble maximum){
    return sb_presentation_floor(x,z,maximum);
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_contacts(JNIEnv* e,jobject){
    const auto* p=sb_contacts();if(!p)return nullptr;auto a=e->NewDoubleArray(34);if(a)e->SetDoubleArrayRegion(a,0,34,p);return a;
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_limb(JNIEnv* e,jobject,jdoubleArray data){
    if(!data||e->GetArrayLength(data)!=16)return nullptr;double in[16];e->GetDoubleArrayRegion(data,0,16,in);
    const auto* p=sb_limb_ik(in);if(!p)return nullptr;auto a=e->NewDoubleArray(9);if(a)e->SetDoubleArrayRegion(a,0,9,p);return a;
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_viewDirection(JNIEnv* e,jobject,jdouble yaw,jdouble right,jdouble forward){
    const auto* p=sb_view_direction(yaw,right,forward);if(!p)return nullptr;
    auto a=e->NewDoubleArray(2);if(a)e->SetDoubleArrayRegion(a,0,2,p);return a;
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_camera(JNIEnv* e,jobject,jdouble yaw,jdouble pitch,jdouble aspect,jdouble dt){
    const auto* p=sb_camera(yaw,pitch,aspect,dt,0);if(!p)return nullptr;
    auto a=e->NewDoubleArray(8);if(a)e->SetDoubleArrayRegion(a,0,8,p);return a;
}
extern "C" JNIEXPORT jfloatArray JNICALL Java_dev_sernbeld_authority_Native_vertices(JNIEnv* e,jobject){
    auto a=e->NewFloatArray(static_cast<jsize>(vertices.size()));if(a)e->SetFloatArrayRegion(a,0,static_cast<jsize>(vertices.size()),vertices.data());return a;
}
extern "C" JNIEXPORT jfloatArray JNICALL Java_dev_sernbeld_authority_Native_decodeChunk(JNIEnv* e,jobject,jbyteArray bytes){
    if(!bytes||e->GetArrayLength(bytes)>32*1024*1024)return nullptr;
    auto* g=e->GetByteArrayElements(bytes,nullptr);if(!g)return nullptr;
    cgltf_options opts{};cgltf_data* data=nullptr;std::vector<float> result,unused;const std::unordered_set<size_t> noDetails;
    bool ok=cgltf_parse(&opts,g,e->GetArrayLength(bytes),&data)==cgltf_result_success;
    if(ok){
        ok=data->file_type==cgltf_file_type_glb&&data->buffers_count==1&&!data->buffers[0].uri&&cgltf_load_buffers(&opts,data,nullptr)==cgltf_result_success&&cgltf_validate(data)==cgltf_result_success;
        if(ok){auto* root=data->scene?data->scene:(data->scenes_count?&data->scenes[0]:nullptr);ok=root!=nullptr;if(root)for(size_t i=0;ok&&i<root->nodes_count;i++)ok=mesh(root->nodes[i],result,unused,noDetails,data->nodes);}
        cgltf_free(data);
    }
    e->ReleaseByteArrayElements(bytes,g,JNI_ABORT);
    if(!ok||result.empty())return nullptr;auto a=e->NewFloatArray(jsize(result.size()));if(a)e->SetFloatArrayRegion(a,0,jsize(result.size()),result.data());return a;
}
extern "C" JNIEXPORT jboolean JNICALL Java_dev_sernbeld_authority_Native_chunk(JNIEnv* e,jobject,jdoubleArray bounds,jboolean active){
    if(!bounds||e->GetArrayLength(bounds)!=4)return JNI_FALSE;double b[4];e->GetDoubleArrayRegion(bounds,0,4,b);
    return sb_chunk(b[0],b[1],b[2],b[3],active?1:0)?JNI_TRUE:JNI_FALSE;
}
extern "C" JNIEXPORT jfloatArray JNICALL Java_dev_sernbeld_authority_Native_detailVertices(JNIEnv* e,jobject){
    auto a=e->NewFloatArray(static_cast<jsize>(detailVertices.size()));if(a)e->SetFloatArrayRegion(a,0,static_cast<jsize>(detailVertices.size()),detailVertices.data());return a;
}
extern "C" JNIEXPORT jint JNICALL Java_dev_sernbeld_authority_Native_interior(JNIEnv* e,jobject,jdoubleArray room,jboolean active){
    if(!room||e->GetArrayLength(room)!=7)return 0;double r[7];e->GetDoubleArrayRegion(room,0,7,r);
    return sb_interior(r[0],r[1],r[2],r[3],r[4],r[5],r[6],active?1:0);
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_targets(JNIEnv* e,jobject){
    const auto* p=sb_targets();if(!p)return nullptr;auto count=jsize(1+9*p[0]);auto a=e->NewDoubleArray(count);if(a)e->SetDoubleArrayRegion(a,0,count,p);return a;
}
extern "C" JNIEXPORT jint JNICALL Java_dev_sernbeld_authority_Native_nearby(JNIEnv*,jobject){return jint(sb_nearby());}
extern "C" JNIEXPORT jstring JNICALL Java_dev_sernbeld_authority_Native_interact(JNIEnv* e,jobject,jint id){const auto tick=sb_command_tick();if(tick<0)return nullptr;const auto* s=sb_interact(1,uint32_t(tick),uint32_t(id));return s?e->NewStringUTF(s):nullptr;}
extern "C" JNIEXPORT jstring JNICALL Java_dev_sernbeld_authority_Native_gatherState(JNIEnv* e,jobject){const auto* p=sb_gather_state();return p?e->NewStringUTF(p):nullptr;}
extern "C" JNIEXPORT jstring JNICALL Java_dev_sernbeld_authority_Native_economy(JNIEnv* e,jobject){const auto* p=sb_economy();return p?e->NewStringUTF(p):nullptr;}
extern "C" JNIEXPORT jstring JNICALL Java_dev_sernbeld_authority_Native_playerEquipment(JNIEnv* e,jobject){const auto* p=sb_player_equipment();return p?e->NewStringUTF(p):nullptr;}
extern "C" JNIEXPORT jboolean JNICALL Java_dev_sernbeld_authority_Native_economyCommand(JNIEnv*,jobject,jint revision,jint op,jint target,jint lot,jint quantity,jint price){const auto tick=sb_command_tick();return tick>=0&&sb_economy_command(1,uint32_t(tick),uint32_t(revision),uint32_t(op),uint32_t(target),uint32_t(lot),uint32_t(quantity),uint32_t(price));}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_encounter(JNIEnv* e,jobject){
    const auto* p=sb_encounter();if(!p)return nullptr;auto a=e->NewDoubleArray(15);if(a)e->SetDoubleArrayRegion(a,0,15,p);return a;
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_encounterRoster(JNIEnv* e,jobject){
    const auto* p=sb_encounter_roster();if(!p)return nullptr;const int n=1+11*int(p[0]);auto a=e->NewDoubleArray(n);if(a)e->SetDoubleArrayRegion(a,0,n,p);return a;
}
extern "C" JNIEXPORT jboolean JNICALL Java_dev_sernbeld_authority_Native_dodge(JNIEnv*,jobject,jint x,jint z){
    const auto tick=sb_command_tick();return tick>=0&&sb_dodge(1,uint32_t(tick),x,z);
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_reactionState(JNIEnv* e,jobject){
    const auto* p=sb_reaction_state();if(!p)return nullptr;auto a=e->NewDoubleArray(4);if(a)e->SetDoubleArrayRegion(a,0,4,p);return a;
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_dodgeState(JNIEnv* e,jobject){
    const auto* p=sb_dodge_state();if(!p)return nullptr;auto a=e->NewDoubleArray(4);if(a)e->SetDoubleArrayRegion(a,0,4,p);return a;
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_encounterLivePose(JNIEnv* e,jobject){
    const auto* p=sb_encounter_live_pose();if(!p)return nullptr;const int n=2+int(p[0])*16;auto a=e->NewDoubleArray(n);if(a)e->SetDoubleArrayRegion(a,0,n,p);return a;
}
extern "C" JNIEXPORT jdouble JNICALL Java_dev_sernbeld_authority_Native_encounterPoseSupport(JNIEnv*,jobject){return sb_encounter_pose_support();}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_encounterPoseHeading(JNIEnv* e,jobject){
    const auto* p=sb_encounter_pose_heading();if(!p)return nullptr;auto a=e->NewDoubleArray(2);if(a)e->SetDoubleArrayRegion(a,0,2,p);return a;
}
extern "C" JNIEXPORT jint JNICALL Java_dev_sernbeld_authority_Native_encounterFocus(JNIEnv*,jobject,jint op){return jint(sb_encounter_focus(uint32_t(op)));}
extern "C" JNIEXPORT jboolean JNICALL Java_dev_sernbeld_authority_Native_encounterCommand(JNIEnv*,jobject,jint op,jint mana){
    const auto tick=sb_command_tick();return tick>=0&&sb_encounter_command(1,uint32_t(tick),sb_encounter_focus(uint32_t(op)),uint32_t(op),uint32_t(mana));
}
extern "C" JNIEXPORT jboolean JNICALL Java_dev_sernbeld_authority_Native_skillCommand(JNIEnv* e,jobject,jint mana,jboolean last,jintArray words){
    if(!words||mana<0)return JNI_FALSE;
    auto n=e->GetArrayLength(words);if(n<7||n>21||n%7)return JNI_FALSE;
    jint input[21];e->GetIntArrayRegion(words,0,n,input);uint32_t blocks[21];
    for(int i=0;i<n;++i){if(input[i]<0)return JNI_FALSE;blocks[i]=uint32_t(input[i]);}
    const auto tick=sb_command_tick();return tick>=0&&sb_skill_command(1,uint32_t(tick),sb_encounter_focus(1),uint32_t(mana),last?1:0,n/7,blocks);
}
extern "C" JNIEXPORT jboolean JNICALL Java_dev_sernbeld_authority_Native_aimedSkill(JNIEnv* e,jobject,jint mana,jboolean last,jintArray words,jint x,jint y,jint z,jboolean assist){
    if(!words||mana<0)return JNI_FALSE;
    auto n=e->GetArrayLength(words);if(n<7||n>21||n%7)return JNI_FALSE;
    jint input[21];e->GetIntArrayRegion(words,0,n,input);uint32_t blocks[21];
    for(int i=0;i<n;++i){if(input[i]<0)return JNI_FALSE;blocks[i]=uint32_t(input[i]);}
    const auto tick=sb_command_tick();return tick>=0&&sb_aimed_skill_command(1,uint32_t(tick),uint32_t(mana),last?1:0,n/7,blocks,x,y,z,assist?1:0);
}
extern "C" JNIEXPORT jboolean JNICALL Java_dev_sernbeld_authority_Native_aimInput(JNIEnv*,jobject,jint x,jint y,jint z,jboolean assist){
    const auto tick=sb_command_tick();return tick>=0&&sb_aim_input(1,uint32_t(tick),x,y,z,assist?1:0);
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_authority_Native_aimState(JNIEnv* e,jobject){
    const auto* p=sb_aim_state();if(!p)return nullptr;auto a=e->NewDoubleArray(8);if(a)e->SetDoubleArrayRegion(a,0,8,p);return a;
}
extern "C" JNIEXPORT jstring JNICALL Java_dev_sernbeld_authority_Native_save(JNIEnv* e,jobject){const auto* s=sb_save();return s?e->NewStringUTF(s):nullptr;}
extern "C" JNIEXPORT jboolean JNICALL Java_dev_sernbeld_authority_Native_restore(JNIEnv* e,jobject,jstring value){
    const auto* s=e->GetStringUTFChars(value,nullptr);if(!s)return JNI_FALSE;
    auto ok=sb_restore(s,e->GetStringUTFLength(value));e->ReleaseStringUTFChars(value,s);return ok?JNI_TRUE:JNI_FALSE;
}
extern "C" JNIEXPORT jstring JNICALL Java_dev_sernbeld_authority_Native_error(JNIEnv* e,jobject){return e->NewStringUTF(error.c_str());}
extern "C" JNIEXPORT void JNICALL Java_dev_sernbeld_authority_Native_close(JNIEnv*,jobject){sb_close();std::vector<float>().swap(vertices);std::vector<float>().swap(detailVertices);detailNodes.clear();nodeBase=nullptr;}
