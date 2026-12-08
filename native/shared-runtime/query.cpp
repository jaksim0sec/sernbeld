// SERNBELD shared runtime ABI v1: immutable preorder BVH, inclusive AABB.
#include <cstdint>
extern "C" {
int sb_runtime_version() { return 1; }
int sb_query(const double* nodes, int count, const double* box, int32_t* out, int capacity) {
  if (!nodes || !box || !out || count < 0 || capacity < 0) return -1;
  int written=0;
  for (int i=0; i<count;) {
    const double* n=nodes+8LL*i;
    // An internal node skips its entire subtree on a miss.
    if (!(n[0]<=box[3] && n[3]>=box[0] && n[1]<=box[4] &&
          n[4]>=box[1] && n[2]<=box[5] && n[5]>=box[2])) {
      i=static_cast<int>(n[6]); continue;
    }
    if(n[7]>=0) {
      if(written>=capacity) return -1;
      out[written++]=static_cast<int32_t>(n[7]);
    }
    ++i;
  }
  return written;
}
}
