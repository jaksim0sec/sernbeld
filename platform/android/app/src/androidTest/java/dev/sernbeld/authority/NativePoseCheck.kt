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
        val oracle=JSONObject(context.assets.open("lab/studio-pose-reference.json").bufferedReader().use{it.readText()})
        val ref=oracle.getJSONArray("fixtures")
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
        var maxHinge=0.0
        fun near(a:Double,b:Double,label:String){val e=abs(a-b);maxHinge=max(maxHinge,e);check(e.isFinite()&&e<1e-7){"$label: $a != $b"}}
        val hinges=oracle.getJSONArray("hinges")
        check(hinges.length()==24)
        for(i in 0 until hinges.length()){
            val f=hinges.getJSONObject(i)
            fun v(k:String):DoubleArray{val a=f.getJSONArray(k);return DoubleArray(a.length()){a.getDouble(it)}}
            val upper=v("upper");val lower=v("lower");val lo=f.getDouble("lo");val hi=f.getDouble("hi")
            val distance=NativeContactFit.legDistance(m.norm(upper),m.norm(lower),f.getDouble("length"),hi)
            val q=NativeContactFit.hinge(upper,lower,v("axis"),lo,hi,distance,v("authored"),v("dir"),v("pole"))!!
            near(q.angle,f.getDouble("angle"),"source knee angle")
            near(q.reach,f.getDouble("reach"),"source constrained reach")
            check(q.angle in (lo*PI/180-1e-9)..(hi*PI/180+1e-9))
            val ankle=m.rotate(q.hip,m.add(upper,m.rotate(q.knee,lower)))
            for(j in 0..2)near(ankle[j],v("ankle")[j],"actual posed ankle")
            for((actual,expected) in listOf(q.hip to v("hip"),q.knee to v("knee"))){
                val sign=if(m.dot(actual,expected)<0)-1 else 1
                for(j in 0..3)near(actual[j]*sign,expected[j],"source pose quaternion")
            }
        }
        val reaches=oracle.getJSONArray("reaches")
        check(reaches.length()==27)
        for(i in 0 until reaches.length()){
            val f=reaches.getJSONObject(i);val h=f.getJSONArray("holds")
            val holds=List(h.length()){val a=h.getJSONObject(it);NativeContactFit.Reach(a.getDouble("x"),a.getDouble("y"),a.getDouble("lateral"),a.getDouble("min"),a.getDouble("max"),a.getDouble("weight"))}
            val actual=NativeContactFit.reach(holds);val expected=f.getJSONObject("expected")
            near(actual[0],expected.getDouble("outward"),"source reach offset");near(actual[1],expected.getDouble("vertical"),"source reach offset")
        }
        val armCases=oracle.getJSONArray("arms")
        check(armCases.length()==96)
        val motion=Array(2){NativeArmPose.Motion()}
        var armError=0.0
        fun vector(a:org.json.JSONArray)=DoubleArray(a.length()){a.getDouble(it)}
        fun compare(a:DoubleArray,b:DoubleArray,label:String,quaternion:Boolean=false){
            val sign=if(quaternion&&m.dot(a,b)<0)-1 else 1
            for(j in a.indices){val error=abs(a[j]*sign-b[j]);armError=max(armError,error);check(error.isFinite()&&error<1e-6){"$label component $j: ${a[j]*sign} != ${b[j]}"}}
        }
        for(i in 0 until armCases.length()){
            val f=armCases.getJSONObject(i);fun v(k:String)=vector(f.getJSONArray(k))
            val state=motion[f.getInt("side")]
            val q=NativeArmPose.solve(v("shoulder"),v("target"),v("hand"),v("pole"),v("upper"),v("lower"),v("parent"),v("rotation"),f.getDouble("min"),f.getDouble("max"),state,f.getDouble("dt"))
            val expected=f.getJSONArray("expected")
            for((j,actual) in listOf(q.upper,q.lower,q.hand).withIndex())compare(actual,vector(expected.getJSONArray(j)),"source arm $i joint $j",true)
            compare(q.elbow,v("elbow"),"source elbow $i");compare(q.wrist,v("wrist"),"source wrist $i")
            compare(doubleArrayOf(state.twist,state.rawTwist),doubleArrayOf(f.getDouble("twist"),f.getDouble("rawTwist")),"source twist $i")
            val upperQ=m.mul(v("parent"),q.upper);val lowerQ=m.mul(upperQ,q.lower)
            val elbow=m.add(v("shoulder"),m.rotate(upperQ,v("upper")))
            val wrist=m.add(elbow,m.rotate(lowerQ,v("lower")))
            compare(elbow,v("elbow"),"forward posed elbow $i");compare(wrist,v("wrist"),"forward posed wrist $i")
        }
        val turns=oracle.getJSONArray("turns");check(turns.length()==160)
        val turn=NativeTurnPose();val feet=arrayOfNulls<NativeTurnPose.Foot>(2);var footCases=0
        for(i in 0 until turns.length()){
            val f=turns.getJSONObject(i)
            turn.update(f.getDouble("dt"),f.getDouble("turn"),f.getDouble("speed"),f.getBoolean("enabled"))
            near(turn.weight,f.getDouble("weight"),"source pivot weight");near(turn.phase,f.getDouble("phase"),"source pivot phase")
            val fs=f.getJSONArray("feet")
            for(j in 0..1){
                if(fs.isNull(j)){feet[j]=null;continue}
                val input=fs.getJSONObject(j)
                val target=turn.foot(feet[j],j,vector(input.getJSONArray("current")),vector(input.getJSONArray("neutral")));feet[j]=target.state
                val expected=vector(input.getJSONArray("expected"))
                near(target.x,expected[0],"pivot x");near(target.z,expected[1],"pivot z");near(target.lift,expected[2],"pivot lift");footCases++
            }
        }
        check(footCases>100)
        android.util.Log.i("SERNBELD","PASS source arm alignment/twist: ${armCases.length()} posed cases, max error $armError; pivot ${turns.length()} steps and $footCases support targets")
        android.util.Log.i("SERNBELD","PASS source anatomical hinge / reach: ${hinges.length()} posed limb cases, ${reaches.length()} reach cases, max error $maxHinge")
    }
}
