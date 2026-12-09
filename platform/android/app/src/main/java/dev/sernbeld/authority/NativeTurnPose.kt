package dev.sernbeld.authority
import kotlin.math.*

/** Original Schoolyard pivot state and support ankle target, driven by the
 * actual rendered body turn. No input mapping, camera yaw or physics writes. */
internal class NativeTurnPose {
    var weight=0.0;private set
    var phase=0.0;private set
    var flex=0.0;private set
    data class Foot(var swing:Boolean,var fromX:Double,var fromZ:Double,var lastX:Double,var lastZ:Double)
    data class Target(val state:Foot,val x:Double,val z:Double,val lift:Double)
    fun reset(){weight=0.0;phase=0.0;flex=0.0}
    fun update(dt:Double,turn:Double,speed:Double,enabled:Boolean){
        val d=dt.coerceIn(0.0,.12)
        flex+=((abs(turn)*.16).coerceIn(0.0,1.0)-flex)*(1-exp(-12*d))
        val target=if(enabled)((abs(turn)-.12)/1.2).coerceIn(0.0,1.0)*(1-((speed-.12)/.43).coerceIn(0.0,1.0)) else 0.0
        if(target>.01&&weight<.01)phase=if(turn<0)PI else 0.0
        weight+=(target-weight)*(1-exp(-d*16))
        if(weight<.005)weight=0.0
        if(target>.005)phase=(phase+abs(turn)*4*d)%(2*PI)
        if(!enabled||speed>=.55)weight=0.0
    }
    fun foot(previous:Foot?,side:Int,current:DoubleArray,neutral:DoubleArray):Target=target(previous,side,phase,current,neutral,weight)
    companion object {
        fun target(previous:Foot?,side:Int,phase:Double,current:DoubleArray,neutral:DoubleArray,weight:Double):Target{
            val p=(phase+side*PI)%(2*PI)
            val swing=p<PI;val u=if(swing)p/PI else 0.0;val blend=u*u*(3-2*u)
            val s=previous?:Foot(swing,current[0],current[2],current[0],current[2])
            if(swing!=s.swing){s.fromX=s.lastX;s.fromZ=s.lastZ;s.swing=swing}
            val x=if(swing)s.fromX+(neutral[0]-s.fromX)*blend else s.fromX
            val z=if(swing)s.fromZ+(neutral[2]-s.fromZ)*blend else s.fromZ
            s.lastX=x;s.lastZ=z
            return Target(s,current[0]+(x-current[0])*weight,current[2]+(z-current[2])*weight,if(swing).085*sin(PI*u)*weight else 0.0)
        }
    }
}
