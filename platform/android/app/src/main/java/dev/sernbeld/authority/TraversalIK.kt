package dev.sernbeld.authority
import kotlin.math.*
/** Small actor-local math adapter. The shared C++ solver owns two-link reach.
 * Corrections are applied to all descendant body and garment palette entries. */
internal object TraversalMath{
    fun add(a:DoubleArray,b:DoubleArray,k:Double=1.0)=DoubleArray(3){a[it]+b[it]*k}
    fun scale(a:DoubleArray,k:Double)=DoubleArray(a.size){a[it]*k}
    fun dot(a:DoubleArray,b:DoubleArray)=a.indices.sumOf{a[it]*b[it]}
    fun norm(a:DoubleArray)=sqrt(dot(a,a))
    fun unit(a:DoubleArray):DoubleArray{val n=norm(a);return if(n>1e-9)scale(a,1/n) else a.copyOf()}
    fun cross(a:DoubleArray,b:DoubleArray)=doubleArrayOf(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
    fun mul(a:DoubleArray,b:DoubleArray)=doubleArrayOf(a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2])
    fun conj(a:DoubleArray)=doubleArrayOf(-a[0],-a[1],-a[2],a[3])
    fun rotate(q:DoubleArray,p:DoubleArray):DoubleArray{val a=q.copyOfRange(0,3);val t=scale(cross(a,p),2.0);return add(add(p,t,q[3]),cross(a,t))}
    fun identity()=doubleArrayOf(0.0,0.0,0.0,1.0)
    fun mixIdentity(q:DoubleArray,w:Double):DoubleArray{val sign=if(q[3]<0)-1.0 else 1.0;return unit(DoubleArray(4){i->q[i]*w*sign+if(i==3)1-w else 0.0})}
    fun basis(x:DoubleArray,y:DoubleArray,z:DoubleArray):DoubleArray{
        val a=x[0];val b=y[1];val c=z[2];val tr=a+b+c
        return unit(when{
            tr>0->{val s=sqrt(tr+1)*2;doubleArrayOf((y[2]-z[1])/s,(z[0]-x[2])/s,(x[1]-y[0])/s,.25*s)}
            a>b&&a>c->{val s=sqrt(1+a-b-c)*2;doubleArrayOf(.25*s,(y[0]+x[1])/s,(z[0]+x[2])/s,(y[2]-z[1])/s)}
            b>c->{val s=sqrt(1+b-a-c)*2;doubleArrayOf((y[0]+x[1])/s,.25*s,(z[1]+y[2])/s,(z[0]-x[2])/s)}
            else->{val s=sqrt(1+c-a-b)*2;doubleArrayOf((z[0]+x[2])/s,(z[1]+y[2])/s,.25*s,(x[1]-y[0])/s)}
        })
    }
    data class Frame(val translation:DoubleArray,val rotation:DoubleArray,val scale:Double){
        fun point(p:DoubleArray)=add(translation,rotate(rotation,TraversalMath.scale(p,scale)))
        fun inversePoint(p:DoubleArray)=TraversalMath.scale(rotate(conj(rotation),add(p,translation,-1.0)),1/scale)
        companion object{fun of(m:FloatArray):Frame{
            val x=DoubleArray(3){m[it].toDouble()};val y=DoubleArray(3){m[4+it].toDouble()};val z=DoubleArray(3){m[8+it].toDouble()}
            return Frame(DoubleArray(3){m[12+it].toDouble()},basis(unit(x),unit(y),unit(z)),norm(x))
        }}
    }
    fun transform(q:DoubleArray,d:DoubleArray,p:DoubleArray):DoubleArray{
        val t=mul(d,conj(q));return add(rotate(q,p),t.copyOfRange(0,3),2.0)
    }
    fun ease(a:Double,b:Double,t:Double):Double{val u=((t-a)/(b-a)).coerceIn(0.0,1.0);return u*u*(3-2*u)}
    fun visualY(from:Double,to:Double,t:Double,lowStep:Boolean?=null):Double{
        val reach=ease(0.0,.25,t);val pull=ease(.24,.66,t);val settle=ease(.77,1.0,t);val rise=to-from
        val low=((1.31-rise)/.85).coerceIn(0.0,1.0);val down=from-(if(lowStep?: (rise<=1.10)).37 else .57)*low*reach
        val tuck=max(down,to-.81);val raised=max(tuck,to-.56);val folded=down+(tuck-down)*pull+(raised-tuck)*ease(.57,.76,t)
        return folded+(to-folded)*settle
    }
}
