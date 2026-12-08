#include "host.h"
#include <jni.h>
extern "C" JNIEXPORT jboolean JNICALL Java_dev_sernbeld_slice_Native_init(JNIEnv* e,jobject,jbyteArray s,jbyteArray j,jbyteArray g){
 auto* a=e->GetByteArrayElements(s,nullptr);auto* b=e->GetByteArrayElements(j,nullptr);auto* c=e->GetByteArrayElements(g,nullptr);
 int r=a&&b&&c&&slice_init((const char*)a,e->GetArrayLength(s),(const char*)b,e->GetArrayLength(j),c,e->GetArrayLength(g));
 if(a)e->ReleaseByteArrayElements(s,a,JNI_ABORT);if(b)e->ReleaseByteArrayElements(j,b,JNI_ABORT);if(c)e->ReleaseByteArrayElements(g,c,JNI_ABORT);
 return r!=0;
}
extern "C" JNIEXPORT jdoubleArray JNICALL Java_dev_sernbeld_slice_Native_step(JNIEnv* e,jobject,jdouble x,jdouble z,jboolean run,jboolean jump){
 if(!slice_step(x,z,run,jump))return nullptr;auto a=e->NewDoubleArray(9);if(a)e->SetDoubleArrayRegion(a,0,9,slice_state());return a;
}
extern "C" JNIEXPORT jfloatArray JNICALL Java_dev_sernbeld_slice_Native_vertices(JNIEnv* e,jobject){
 int n=slice_vertex_count()*6;auto a=e->NewFloatArray(n);if(a)e->SetFloatArrayRegion(a,0,n,slice_vertices());return a;
}
extern "C" JNIEXPORT jstring JNICALL Java_dev_sernbeld_slice_Native_error(JNIEnv* e,jobject){return e->NewStringUTF(slice_error());}
extern "C" JNIEXPORT void JNICALL Java_dev_sernbeld_slice_Native_close(JNIEnv*,jobject){slice_close();}
