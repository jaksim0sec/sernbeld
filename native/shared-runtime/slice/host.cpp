#include "host.h"
#include <quickjs.h>
#define CGLTF_IMPLEMENTATION
#include <cgltf.h>
#include <vector>
#include <string>
#include <cmath>
#include <chrono>
#include <limits>
static JSRuntime* rt=nullptr;
static JSContext* ctx=nullptr;
static JSValue step_fn=JS_UNDEFINED;
static std::string error;
static double state[9];
static std::vector<float> vertices;
static std::chrono::steady_clock::time_point deadline;
static int interrupt(JSRuntime*,void*){return std::chrono::steady_clock::now()>deadline;}
static void budget(int ms){deadline=std::chrono::steady_clock::now()+std::chrono::milliseconds(ms);}
static int fail(const char* msg){error=msg;return 0;}
static int exception(){
 JSValue e=JS_GetException(ctx);const char* s=JS_ToCString(ctx,e);
 error=s?s:"QuickJS exception";if(s)JS_FreeCString(ctx,s);JS_FreeValue(ctx,e);return 0;
}
extern "C" void slice_close(){
 if(ctx){JS_FreeValue(ctx,step_fn);JS_FreeContext(ctx);}if(rt)JS_FreeRuntime(rt);
 ctx=nullptr;rt=nullptr;step_fn=JS_UNDEFINED;std::vector<float>().swap(vertices);
}
static int snapshot(JSValue val){
 if(JS_IsException(val))return exception();
 if(!JS_IsArray(ctx,val)){JS_FreeValue(ctx,val);return fail("invalid movement state");}
 for(int i=0;i<9;i++){JSValue n=JS_GetPropertyUint32(ctx,val,i);int bad=JS_ToFloat64(ctx,&state[i],n);JS_FreeValue(ctx,n);if(bad||!std::isfinite(state[i])){JS_FreeValue(ctx,val);return fail("invalid state number");}}
 JS_FreeValue(ctx,val);return 1;
}
// Cgltf trial: validate original embedded GLB and consume actual indexed mesh positions,
// using authored world transforms and baseColorFactor. NOT a PBR/material implementation.
static bool mesh(cgltf_node* node){
 if(node->mesh){
  float m[16];cgltf_node_transform_world(node,m);
  for(size_t i=0;i<node->mesh->primitives_count;i++){
   auto& p=node->mesh->primitives[i];if(p.type!=cgltf_primitive_type_triangles)return false;
   cgltf_accessor* pos=nullptr;
   for(size_t k=0;k<p.attributes_count;k++)if(p.attributes[k].type==cgltf_attribute_type_position)pos=p.attributes[k].data;
   if(!pos||pos->type!=cgltf_type_vec3)return false;
   size_t count=p.indices?p.indices->count:pos->count;
   if(count%3||count>3000000||vertices.size()/6+count>3000000)return false;
   float color[3]={.75f,.75f,.75f};
   if(p.material&&p.material->has_pbr_metallic_roughness)for(int c=0;c<3;c++)color[c]=p.material->pbr_metallic_roughness.base_color_factor[c];
   for(size_t j=0;j<count;j++){
    size_t idx=p.indices?cgltf_accessor_read_index(p.indices,j):j;
    float v[3];if(idx>=pos->count||!cgltf_accessor_read_float(pos,idx,v,3))return false;
    for(int k=0;k<3;k++){float x=m[k]*v[0]+m[4+k]*v[1]+m[8+k]*v[2]+m[12+k];if(!std::isfinite(x))return false;vertices.push_back(x);}
    vertices.insert(vertices.end(),color,color+3);
   }
  }
 }
 for(size_t i=0;i<node->children_count;i++)if(!mesh(node->children[i]))return false;
 return true;
}
extern "C" int slice_init(const char* script,size_t script_len,const char* scene,size_t scene_len,const void* glb,size_t glb_len){
 slice_close();error.clear();
 if(!script||!scene||!glb||script_len>16*1024*1024||scene_len>256*1024||glb_len>32*1024*1024)return fail("asset budget");
 cgltf_options opts{};cgltf_data* data=nullptr;
 if(cgltf_parse(&opts,glb,glb_len,&data)!=cgltf_result_success)return fail("cgltf parse");
 // Only original embedded GLB: do not permit external files to be opened.
 bool ok=data->file_type==cgltf_file_type_glb&&data->buffers_count==1&&!data->buffers[0].uri&&cgltf_load_buffers(&opts,data,nullptr)==cgltf_result_success&&cgltf_validate(data)==cgltf_result_success;
 if(ok){auto* s=data->scene?data->scene:(data->scenes_count?&data->scenes[0]:nullptr);ok=s!=nullptr;if(s)for(size_t i=0;ok&&i<s->nodes_count;i++)ok=mesh(s->nodes[i]);}
 cgltf_free(data);if(!ok||vertices.empty())return fail("unsupported/invalid authored mesh");
 rt=JS_NewRuntime();if(!rt)return fail("runtime allocation");
 JS_SetMemoryLimit(rt,48*1024*1024);JS_SetMaxStackSize(rt,512*1024);
 JS_SetInterruptHandler(rt,interrupt,nullptr);ctx=JS_NewContext(rt);if(!ctx)return fail("context allocation");
 // Trusted repository-authored code only. No OS, std, network or browser bindings.
 // QuickJS requires a NUL sentinel even when explicit source length is supplied. JNI byte arrays do not provide one.
 std::string scriptText(script,script_len),sceneText(scene,scene_len);
 budget(5000);JSValue loaded=JS_Eval(ctx,scriptText.c_str(),scriptText.size(),"movement.js",JS_EVAL_TYPE_GLOBAL);
 if(JS_IsException(loaded))return exception();JS_FreeValue(ctx,loaded);
 JSValue global=JS_GetGlobalObject(ctx),reset=JS_GetPropertyStr(ctx,global,"sbReset");
 step_fn=JS_GetPropertyStr(ctx,global,"sbStep");JS_FreeValue(ctx,global);
 JSValue arg=JS_ParseJSON(ctx,sceneText.c_str(),sceneText.size(),"scene.json");if(JS_IsException(arg)){JS_FreeValue(ctx,reset);return exception();}
 budget(1000);JSValue result=JS_Call(ctx,reset,JS_UNDEFINED,1,&arg);JS_FreeValue(ctx,arg);JS_FreeValue(ctx,reset);
 return snapshot(result);
}
extern "C" int slice_step(double x,double z,int run,int jump){
 if(!ctx||!std::isfinite(x)||!std::isfinite(z)||std::abs(x)>1||std::abs(z)>1)return fail("invalid input");
 JSValue a[4]={JS_NewFloat64(ctx,x),JS_NewFloat64(ctx,z),JS_NewBool(ctx,run),JS_NewBool(ctx,jump)};
 budget(100);JSValue r=JS_Call(ctx,step_fn,JS_UNDEFINED,4,a);
 for(auto v:a)JS_FreeValue(ctx,v);return snapshot(r);
}
extern "C" const double* slice_state(){return state;}
extern "C" const float* slice_vertices(){return vertices.data();}
extern "C" int slice_vertex_count(){return static_cast<int>(vertices.size()/6);}
extern "C" const char* slice_error(){return error.c_str();}
