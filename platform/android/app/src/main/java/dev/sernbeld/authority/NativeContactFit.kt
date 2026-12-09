package dev.sernbeld.authority
import kotlin.math.*

/** Read-only anatomical presentation math ported from Studio. */
internal object NativeContactFit {
    private val m=TraversalMath
    data class Reach(val x:Double,val y:Double,val lateral:Double,val min:Double,val max:Double,val weight:Double)
    data class Hinge(val hip:DoubleArray,val knee:DoubleArray,val angle:Double,val reach:Double)
    fun armDistance(l1:Double,l2:Double,d:Double):Double{
        val hi=max(0.0,l1+l2-.001)
        val lo=sqrt(max(0.0,l1*l1+l2*l2+2*l1*l2*cos(128*PI/180)))
        return d.coerceIn(min(lo,hi),hi)
    }
    fun reach(holds:List<Reach>):DoubleArray{
        var x=0.0;var y=0.0;val weight=holds.maxOfOrNull{it.weight}?:0.0
        repeat(10){for(h in holds){
            if(h.weight<=0)continue
            val dx=h.x-x;val dy=h.y-y;val r=hypot(dx,dy);val d=hypot(r,h.lateral)
            val target=d.coerceIn(h.min,h.max)
            if(abs(d-target)<1e-7||r<1e-8)continue
            val allowed=sqrt(max(0.0,target*target-h.lateral*h.lateral))
            val f=(1-allowed/r)*min(1.0,h.weight*2)*(r/.10).coerceIn(0.0,1.0)
            x=(x+dx*f).coerceIn(-.08,.08);y=(y+dy*f).coerceIn(-.28,.28)
        }}
        return doubleArrayOf(x*weight,y*weight)
    }
    fun axisAngle(axis:DoubleArray,angle:Double):DoubleArray{
        val a=m.unit(axis);return doubleArrayOf(a[0]*sin(angle/2),a[1]*sin(angle/2),a[2]*sin(angle/2),cos(angle/2))
    }
    fun slerp(a:DoubleArray,b:DoubleArray,t:Double):DoubleArray{
        val dot=m.dot(a,b);val sign=if(dot<0)-1.0 else 1.0;val c=abs(dot).coerceIn(0.0,1.0)
        if(c>.999999)return m.unit(DoubleArray(4){a[it]*(1-t)+b[it]*sign*t})
        val angle=acos(c);val d=sin(angle)
        return DoubleArray(4){(a[it]*sin((1-t)*angle)+b[it]*sign*sin(t*angle))/d}
    }
    fun signed(q:DoubleArray,axis:DoubleArray)=2*atan2(m.dot(q.copyOfRange(0,3),axis),q[3])
    fun wrap(x:Double)=atan2(sin(x),cos(x))
    fun legDistance(l1:Double,l2:Double,d:Double,maxFlex:Double):Double{
        val hi=l1+l2-.001;val flex=maxFlex.coerceIn(0.0,179.0)*PI/180
        val lo=max(abs(l1-l2)+.005,sqrt(max(0.0,l1*l1+l2*l2+2*l1*l2*cos(flex))))
        return d.coerceIn(min(lo,hi),hi)
    }
    data class Support(val hip:DoubleArray,val ankle:DoubleArray,val surface:DoubleArray,val normal:DoubleArray,val upper:Double,val lower:Double,val weight:Double)
    data class LegFit(val lean:Double,val drop:Double)
    fun legFit(supports:List<Support>,shoulders:DoubleArray,across:DoubleArray):LegFit{
        var drop=0.0
        fun clear(angle:Double):Boolean{
            val q=axisAngle(across,-angle)
            fun hip(s:Support)=m.add(shoulders,m.rotate(q,m.add(s.hip,shoulders,-1.0)))
            drop=0.0
            if(angle>0)for(s in supports){
                val p=hip(s);val reach=s.upper+s.lower+.004
                val dx=p[0]-s.ankle[0];val dz=p[2]-s.ankle[2]
                val yReach=sqrt(max(0.0,reach*reach-dx*dx-dz*dz))
                drop=max(drop,min(.095,p[1]-s.ankle[1]-yReach)*s.weight)
            }
            return supports.all{s->
                val p=hip(s);p[1]-=drop
                val delta=m.add(s.ankle,p,-1.0);val distance=m.norm(delta).coerceIn(.001,s.upper+s.lower-.001)
                val dir=m.unit(delta);val pole=m.unit(m.cross(across,dir))
                val along=(distance*distance+s.upper*s.upper-s.lower*s.lower)/(2*distance)
                val knee=m.add(m.add(p,dir,along),pole,sqrt(max(0.0,s.upper*s.upper-along*along)))
                m.dot(m.add(knee,s.surface,-1.0),s.normal)>=.035*s.weight-.12*(1-s.weight)
            }
        }
        var lean=0.0
        if(!clear(0.0)){var hi=.36;repeat(7){val mid=(lean+hi)*.5;if(clear(mid))hi=mid else lean=mid};lean=hi;clear(lean)}
        return LegFit(lean,drop)
    }
    fun guidePole(prior:DoubleArray?,pole:DoubleArray,dir:DoubleArray,dt:Double):DoubleArray{
        if(prior==null)return pole
        val p=m.add(prior,dir,-m.dot(prior,dir))
        if(m.dot(p,p)<1e-8)return pole
        val normal=m.unit(p)
        val angle=atan2(m.dot(dir,m.cross(normal,pole)),m.dot(normal,pole))
        return m.rotate(axisAngle(dir,angle.coerceIn(-10*dt,10*dt)),normal)
    }
    fun hingeAngle(a:Double,b:Double,c:Double,lengthSq:Double,distance:Double,lo:Double,hi:Double,authored:Double):Double{
        val wanted=(distance*distance-lengthSq)*.5-c
        val radius=hypot(a,b);val center=atan2(b,a)
        if(radius<1e-12)return authored.coerceIn(lo,hi)
        val spread=acos((wanted/radius).coerceIn(-1.0,1.0))
        var best=authored.coerceIn(lo,hi);var error=Double.POSITIVE_INFINITY
        fun consider(value:Double){
            if(value<lo-1e-9||value>hi+1e-9)return
            val angle=value.coerceIn(lo,hi);val e=abs(a*cos(angle)+b*sin(angle)-wanted)
            if(e<error-1e-10||(abs(e-error)<=1e-10&&abs(angle-authored)<abs(best-authored))){best=angle;error=e}
        }
        consider(lo);consider(hi)
        for(k in -2..2){val base=center+k*2*PI;consider(base+spread);consider(base-spread);consider(base);consider(base+PI)}
        return best
    }
    fun hinge(upper:DoubleArray,lower:DoubleArray,axisInput:DoubleArray,minDeg:Double,maxDeg:Double,distance:Double,authored:DoubleArray,dir:DoubleArray,pole:DoubleArray):Hinge?{
        val axis=m.unit(axisInput);val c=m.dot(upper,axis)*m.dot(lower,axis)
        val a=m.dot(upper,lower)-c;val b=m.dot(upper,m.cross(axis,lower))
        val angle=hingeAngle(a,b,c,m.dot(upper,upper)+m.dot(lower,lower),distance,minDeg*PI/180,maxDeg*PI/180,signed(authored,axis))
        val knee=axisAngle(axis,angle);val source=m.add(upper,m.rotate(knee,lower));val reach=m.norm(source)
        if(reach<1e-8)return null
        val direction=m.scale(source,1/reach)
        var sourcePole=m.add(upper,direction,-m.dot(upper,direction))
        if(m.dot(sourcePole,sourcePole)<1e-12){sourcePole=m.scale(m.cross(direction,axis),if(angle<0)-1.0 else 1.0);if(m.dot(sourcePole,sourcePole)<1e-12)return null}
        sourcePole=m.unit(sourcePole)
        val sourceQ=m.basis(sourcePole,direction,m.unit(m.cross(sourcePole,direction)))
        val targetQ=m.basis(pole,dir,m.unit(m.cross(pole,dir)))
        return Hinge(m.mul(targetQ,m.conj(sourceQ)),knee,angle,reach)
    }
}
