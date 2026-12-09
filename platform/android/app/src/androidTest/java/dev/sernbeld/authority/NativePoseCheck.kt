package dev.sernbeld.authority
import android.content.Context
import java.nio.ByteBuffer
import java.nio.ByteOrder
import org.json.JSONObject
import kotlin.math.*

/** Real canonical mesh and source pose matrices; no GL context required. */
object NativePoseCheck {
    @JvmStatic fun verify(context:Context){
        val b=ByteBuffer.wrap(context.assets.open("lab/studio-preview.bin").use{it.readBytes()}).order(ByteOrder.LITTLE_ENDIAN)
        val magic=ByteArray(8);b.get(magic);check(String(magic,Charsets.US_ASCII)=="SBAV6\u0000\u0000\u0000")
        fun floats(n:Int)=FloatArray(n){b.float}
        val n=b.int;val clips=b.int;val samples=b.int;check(b.int==47);floats(clips)
        val parents=IntArray(47){b.int-1};val rest=floats(47*7);repeat(12){b.int};floats(14);floats(2)
        val names=IntArray(12){b.int}
        val axes=Array(47){Array(b.int){floats(3).map{it.toDouble()}.toDoubleArray()}}
        for(a in axes)floats(a.size*2)
        repeat(2){floats(b.int*3)}
        val grips=Array(b.int){val bone=b.int;val side=b.int;val a=floats(3);NativeRigPose.Grip(bone,side,a[0].toDouble(),a[1].toDouble(),a[2].toDouble())}
        data class Mesh(val mode:Int,val map:IntArray,val frame:TraversalMath.Frame,val reference:FloatArray)
        val meshes=List(n){
            val mode=b.int;val count=b.int;val verts=b.int;val indices=b.int;b.float
            val frame=TraversalMath.Frame.of(floats(16));val map=IntArray(count){b.int};val reference=floats(count*8)
            b.position(b.position()+4*(verts*23+indices+clips*samples*count*8));Mesh(mode,map,frame,reference)
        }
        check(!b.hasRemaining())
        val body=meshes.first{it.mode==0};val m=TraversalMath
        val pivots=Array(47){i->body.frame.point(DoubleArray(3){rest[i*7+it].toDouble()})}
        val rotations=Array(47){i->m.mul(body.frame.rotation,DoubleArray(4){rest[i*7+3+it].toDouble()})}
        val ref=JSONObject(context.assets.open("lab/studio-pose-reference.json").bufferedReader().use{it.readText()}).getJSONArray("fixtures")
        var max=0.0;var count=0
        for(i in 0 until ref.length()){
            val f=ref.getJSONObject(i);val raw=f.getJSONArray("raw")
            val pose=NativeTraversalPose.decode(DoubleArray(82){raw.getDouble(it)})!!
            val tread=if(f.isNull("floor"))null else pose.tread(f.getDouble("floor"))
            val angles=Array(47){DoubleArray(0)};val a=pose.jointAngles(tread)
            for(j in names.indices)angles[names[j]]=a[j]
            for(g in grips)angles[g.bone]=doubleArrayOf((g.flex*pose.grip(g.side)).coerceIn(g.min,g.max))
            val delta=NativeRigPose.solve(parents,pivots,rotations,axes,angles)
            val expected=f.getJSONArray("expected")
            for((j,mesh) in meshes.withIndex()){
                val e=expected.getJSONArray(j)
                for((k,id) in mesh.map.withIndex()){
                    val d=NativeRigPose.palette(delta[id],mesh.frame,DoubleArray(8){mesh.reference[k*8+it].toDouble()})
                    val sign=if((0..3).sumOf{d[it]*e.getDouble(k*8+it)}<0)-1 else 1
                    for(v in 0..7){
                        val error=abs(d[v]*sign-e.getDouble(k*8+v));max=max(max,error)
                        check(error<.0004){"Source base mismatch fixture $i mesh $j bone $id field $v: $error"}
                    };count++
                }
            }
        }
        android.util.Log.i("SERNBELD","PASS actual source rig base matrices: ${ref.length()} fixtures, $count palettes, max error $max")
    }
}
