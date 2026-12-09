package dev.sernbeld.authority
import kotlin.math.*

/** Source-local forward kinematics. The exported rig axes and rest pivots
 * remain canonical; world-space rigid deltas are shared by body and clothing. */
internal object NativeRigPose{
    data class Delta(val rotation:DoubleArray,val translation:DoubleArray)
    data class Grip(val bone:Int,val side:Int,val flex:Double,val min:Double,val max:Double)
    fun rotation(axes:Array<DoubleArray>,angles:DoubleArray):DoubleArray{
        val m=TraversalMath;var q=m.identity()
        for(i in axes.indices){
            val h=(angles.getOrElse(i){0.0})*PI/360
            val a=axes[i]
            q=m.mul(q,doubleArrayOf(a[0]*sin(h),a[1]*sin(h),a[2]*sin(h),cos(h)))
        }
        return m.unit(q)
    }
    fun solve(parents:IntArray,pivots:Array<DoubleArray>,restQ:Array<DoubleArray>,axes:Array<Array<DoubleArray>>,angles:Array<DoubleArray>):Array<Delta>{
        val m=TraversalMath
        val position=arrayOfNulls<DoubleArray>(parents.size);val orientation=arrayOfNulls<DoubleArray>(parents.size)
        fun visit(i:Int){
            if(position[i]!=null)return
            val p=parents[i];val local=rotation(axes[i],angles[i])
            if(p<0){position[i]=pivots[i];orientation[i]=m.mul(restQ[i],local)}
            else{
                visit(p)
                val parentQ=orientation[p]!!
                val relative=m.rotate(m.conj(restQ[p]),m.add(pivots[i],pivots[p],-1.0))
                position[i]=m.add(position[p]!!,m.rotate(parentQ,relative))
                orientation[i]=m.mul(m.mul(parentQ,m.mul(m.conj(restQ[p]),restQ[i])),local)
            }
        }
        return Array(parents.size){i->
            visit(i);val q=m.mul(orientation[i]!!,m.conj(restQ[i]))
            Delta(q,m.add(position[i]!!,m.rotate(q,pivots[i]),-1.0))
        }
    }
    fun palette(delta:Delta,frame:TraversalMath.Frame,reference:DoubleArray):DoubleArray{
        val m=TraversalMath
        val q=m.mul(m.conj(frame.rotation),m.mul(delta.rotation,frame.rotation))
        val shifted=m.add(m.rotate(delta.rotation,frame.translation),delta.translation)
        val t=frame.inversePoint(shifted)
        val d=m.mul(doubleArrayOf(t[0]*.5,t[1]*.5,t[2]*.5,0.0),q)
        val r=reference.copyOfRange(0,4);val dual=reference.copyOfRange(4,8)
        val a=m.mul(d,r);val b=m.mul(q,dual)
        return m.mul(q,r)+DoubleArray(4){a[it]+b[it]}
    }
}
