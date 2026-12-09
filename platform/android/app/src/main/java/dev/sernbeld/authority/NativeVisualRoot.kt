package dev.sernbeld.authority
import kotlin.math.*

/** Source-pose root and Studio body support. Render-only state. */
internal class NativeVisualRoot {
    data class Support(val y:Double,val stepped:Boolean)
    data class Height(val y:Double,val velocity:Double)
    private var visualY=Double.NaN
    private var bodyY=Double.NaN
    private var bodyRoot=Double.NaN
    private var velocity=0.0
    private var grounded=false
    var gaitSpeed=0.0;private set
    fun reset(){visualY=Double.NaN;resetBody()}
    fun resetBody(){bodyY=Double.NaN;bodyRoot=Double.NaN;velocity=0.0;grounded=false;gaitSpeed=0.0}
    fun root(p:DoubleArray,prior:DoubleArray?,alpha:Double,dt:Double,raw:NativeTraversalPose?,floor:(Double,Double,Double)->Double):DoubleArray {
        if(raw!=null){val q=raw.body();visualY=q[1];return q}
        val q=p.copyOfRange(0,3)
        if(prior!=null&&p[3]-prior[3] in 0.0..1.0){
            for(i in 0..2)q[i]=prior[i]+(p[i]-prior[i])*alpha.coerceIn(0.0,1.0)
        }
        if(p[8]!=0.0&&p[10]==0.0){
            val old=if(visualY.isFinite())visualY else q[1]
            q[1]=(q[1]+(old-q[1])*exp(-dt*23)).coerceIn(q[1]-.13,q[1]+.13)
        }
        val h=floor(q[0],q[2],max(prior?.get(1)?:p[1],p[1])+.002)
        if(h.isFinite())q[1]=max(q[1],h)
        visualY=q[1];return q
    }
    fun speed(speed:Double,dt:Double){gaitSpeed+=(speed-gaitSpeed)*(1-exp(-dt*12))}
    fun body(root:Double,support:Double,desired:Double,dt:Double,ground:Boolean,speed:Double):Double{
        val target=support+desired
        val next=if(ground&&grounded&&bodyY.isFinite()){
            smooth(bodyY,velocity,target,dt,gaitSpeed)
        }else{
            val y=if(!bodyY.isFinite()||!bodyRoot.isFinite())if(ground)target else root
            else{
                val offset=bodyY-bodyRoot
                if(ground)smoothBody(root+offset,target,dt,speed) else root+offset*exp(-max(0.0,dt)*12)
            }
            Height(y,0.0)
        }
        bodyY=next.y;velocity=next.velocity;bodyRoot=root;grounded=ground;return bodyY
    }
    companion object {
        fun sample(q:DoubleArray,feet:Double,vx:Double,vz:Double,floor:(Double,Double,Double)->Double):Support{
            val raw=q[1];val speed=hypot(vx,vz)
            if(speed<.12)return Support(raw,false)
            val center=floor(q[0],q[2],feet+.48)
            if(!center.isFinite()||abs(center-raw)>.12)return Support(raw,false)
            val reach=.24*(speed/.65).coerceIn(0.0,1.0);var sum=center;var lo=center;var hi=center;var count=1
            for(f in doubleArrayOf(-1.0,-.5,.5,1.0)){
                val h=floor(q[0]+vx/speed*reach*f,q[2]+vz/speed*reach*f,feet+.48)
                if(!h.isFinite()||abs(h-center)>.48)continue
                sum+=h;lo=min(lo,h);hi=max(hi,h);count++
            }
            return if(count!=5||hi-lo>.48)Support(raw,false) else Support(raw+sum/count-center,hi-lo>.08)
        }
        fun correction(errors:List<Double>,stepped:Boolean):Double{
            if(errors.isEmpty())return 0.0
            val hi=errors.maxOrNull()!!;val lo=errors.minOrNull()!!
            return (if(stepped||hi-lo>.12)((hi+lo)*.5).coerceIn(-.08,.06) else hi).coerceIn(-.16,.18)
        }
        fun smooth(previous:Double,velocity:Double,target:Double,dt:Double,speed:Double):Height{
            if(!previous.isFinite())return Height(target,0.0)
            val d=max(0.0,dt);if(d==0.0)return Height(previous,velocity)
            val rate=19+speed.coerceIn(0.0,7.5)*.7;val decay=exp(-rate*d)
            val error=previous-target;val term=velocity+rate*error
            val next=target+(error+term*d)*decay;val v=(velocity-rate*term*d)*decay
            val limit=max(2.4,speed*.8+.6)
            return Height(previous+(next-previous).coerceIn(-limit*d,limit*d),v.coerceIn(-limit,limit))
        }
        private fun smoothBody(previous:Double,target:Double,dt:Double,speed:Double):Double{
            val d=max(0.0,dt);val limit=max(2.4,speed*.8+.6)*d
            return previous+((target-previous)*(1-exp(-d*(12+speed.coerceIn(0.0,7.5)*2)))).coerceIn(-limit,limit)
        }
        fun stance(phase:Double,side:Int)=((-cos(phase+side*PI)-.12)/.5).coerceIn(0.0,1.0)
        fun footCorrection(delta:Double,stance:Double):Double{
            if(delta>=0)return min(.27,delta)
            if(stance<=0||delta<=-.135)return 0.0
            val t=((-delta-.045)/.09).coerceIn(0.0,1.0)
            return max(-.09,delta)*stance*(1-t*t*(3-2*t))
        }
    }
}
