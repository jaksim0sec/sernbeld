package dev.sernbeld.authority
import kotlin.math.*

/** Source gait anchors and tread-edge sampling; read-only floor callback uses
 * the same feet-height search ceiling as Web. */
internal object NativeFootSupport {
    data class Anchor(val x:Double=0.0,val z:Double=0.0,val y:Double=0.0,val age:Double=0.0,val blocked:Boolean=false)
    data class Contact(val state:Anchor?,val weight:Double,val x:Double,val z:Double)
    data class Tread(val active:Boolean,val exact:Double,val target:Double)
    private fun clamp(x:Double)=x.coerceIn(0.0,1.0)
    private fun valid(h:Double,feet:Double)=h.isFinite()&&abs(h-feet)<=.5
    fun gait(previous:Anchor?,side:Int,phase:Double,speed:Double,foot:DoubleArray,sole:Double,feet:Double,dt:Double,floor:(Double,Double,Double)->Double):Contact{
        val intent=NativeVisualRoot.stance(phase,side);val blend=clamp((speed-.15)/.5)
        fun free(s:Anchor?)=Contact(s,0.0,foot[0],foot[2])
        if(intent==0.0||blend==0.0)return free(null)
        val height=floor(foot[0],foot[2],feet)
        if(!valid(height,feet))return free(Anchor(blocked=true))
        var s=previous
        if(s==null&&abs(height+sole-foot[1])<=.10)s=Anchor(foot[0],foot[2],height)
        if(s==null||s.blocked)return free(s)
        val anchorY=floor(s.x,s.z,feet);val distance=hypot(s.x-foot[0],s.z-foot[2])
        if(!valid(anchorY,feet)||abs(anchorY-s.y)>.04||abs(anchorY-height)>.24||distance>=.32)return free(Anchor(blocked=true))
        s=s.copy(age=min(.09,s.age+max(0.0,dt)))
        val a=clamp(s.age/.09)
        val release=(1-clamp((abs(anchorY-s.y)-.02)/.02))*(1-clamp((abs(anchorY-height)-.12)/.12))
        val weight=intent*blend*a*a*(3-2*a)*release*(1-clamp((distance-.16)/.16))*(1-clamp((abs(height+sole-foot[1])-.10)/.12))
        return Contact(s,weight,foot[0]+(s.x-foot[0])*weight,foot[2]+(s.z-foot[2])*weight)
    }
    fun anticipate(x:Double,z:Double,surface:Double,feet:Double,vx:Double,vz:Double,lock:Double,floor:(Double,Double,Double)->Double):Double{
        val speed=hypot(vx,vz);if(speed<.15||!surface.isFinite())return surface
        val reach=.30*clamp(speed/.65);val dx=vx/speed;val dz=vz/speed
        fun at(d:Double)=floor(x+dx*d,z+dz*d,feet)
        val end=at(reach);if(!valid(end,feet)||end-surface<.06||end-surface>.48)return surface
        var lo=0.0;var hi=reach;var lower=surface;var upper=end
        repeat(6){val mid=(lo+hi)*.5;val h=at(mid);if(!valid(h,feet))return surface;if(h>=surface+.06){hi=mid;upper=h}else{lo=mid;lower=h}}
        if(upper-lower<.06||upper-lower>.48)return surface
        val t=clamp(1-hi/reach);val ease=t*t*(3-2*t)
        return surface+max(0.0,upper-surface)*ease*(1-clamp(lock)*(1-ease))
    }
    fun edge(x:Double,z:Double,h:Double,px:Double,pz:Double,ph:Double,feet:Double,floor:(Double,Double,Double)->Double):Boolean{
        if(!h.isFinite()||!ph.isFinite()||abs(ph-h)<.06||abs(ph-h)>.48)return false
        var lo=0.0;var hi=1.0;var lower=h;var upper=ph;val rising=ph>h;val threshold=(h+ph)*.5
        repeat(7){
            val m=(lo+hi)*.5;val v=floor(x+(px-x)*m,z+(pz-z)*m,feet)
            if(!valid(v,feet))return false
            if(if(rising)v>=threshold else v<=threshold){hi=m;upper=v}else{lo=m;lower=v}
        }
        return abs(upper-lower) in .06.. .48
    }
    fun tread(x:Double,z:Double,surface:Double,feet:Double,vx:Double,vz:Double,offsets:Array<DoubleArray>,lock:Double,guard:Boolean,floor:(Double,Double,Double)->Double):Tread?{
        var active=false;var target=Double.NEGATIVE_INFINITY;var exact=Double.NEGATIVE_INFINITY
        for(p in offsets){
            val px=x+p[0];val pz=z+p[2];val h=floor(px,pz,feet)
            if(!valid(h,feet)||abs(h-surface)>.48)continue
            var ahead=anticipate(px,pz,h,feet,vx,vz,lock,floor)
            val radial=hypot(p[0],p[2])
            if(guard&&radial>.025)ahead=max(ahead,anticipate(px,pz,h,feet,p[0]/radial*.26,p[2]/radial*.26,0.0,floor))
            if(ahead>h+1e-8||edge(x,z,surface,px,pz,h,feet,floor))active=true
            exact=max(exact,h-p[1]);target=max(target,max(h,ahead)-p[1])
        }
        return if(exact.isFinite())Tread(active,exact,target) else null
    }
    fun continueTread(previous:Double,support:Tread?,base:Double,dt:Double):Double?{
        if(support==null||(!support.active&&!previous.isFinite()))return null
        val desired=max(base,if(support.active)support.target else support.exact)
        val carried=if(previous.isFinite())previous-1.2*max(0.0,dt) else desired
        val y=max(desired,carried)
        return if(!support.active&&y<=base+1e-6)null else y
    }
    fun weight(vertical:Double,horizontal:Double):Double{
        val full=if(vertical>0).012 else .035
        val t=clamp((hypot(vertical,horizontal)-.002)/(full-.002))
        return t*t*(3-2*t)
    }
}
