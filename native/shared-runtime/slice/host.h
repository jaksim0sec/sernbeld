#pragma once
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif
// Single owner, single thread experimental host. All inputs copied or consumed during init.
int slice_init(const char* script, size_t script_len,const char* scene,size_t scene_len,const void* glb,size_t glb_len);
int slice_step(double x,double z,int run,int jump);
const double* slice_state(void); // 9 values until next step
const float* slice_vertices(void); // diagnostic triangle positions + base colors, six floats per vertex
int slice_vertex_count(void);
const char* slice_error(void);
void slice_close(void);
#ifdef __cplusplus
}
#endif
