package dev.sernbeld.authority

import kotlin.math.*

/** Read-only action adapter for the accepted Web source-pose contact schedule.
 * No local collision planner or action clock; all holds come from the 82-double ABI.
 * This ports contact targets, not the Studio torso/hinge animation solver. */
internal class NativeTraversalPose private constructor(private val v:DoubleArray){
    private val m=TraversalMath
    val kind=v[0].toInt()
    val t=v[1].coerceIn(0.0,1.0)
    val outward=doubleArrayOf(v[2],0.0,v[3])
    val uphill=m.scale(outward,-1.0)
    val across=doubleArrayOf(v[3],0.0,-v[2])
    val from=v.copyOfRange(9,12)
    val to=v.copyOfRange(12,15)
    val rise=to[1]-from[1]
    val moving=v[6].toInt()
    private val previous=(0..3).any{v[49+7*it]!=0.0}
    private val pull=v[7]!=0.0
    data class Hold(val point:DoubleArray,val normal:DoubleArray,val lip:Double,val surfacePoint:DoubleArray=point)
    data class Contact(val hold:Hold,val weight:Double)
    data class Tread(val floor:Double,val guarded:Boolean,val low:Boolean,val shoulder:Boolean,val waist:Boolean,val sloped:Boolean)
    data class Plant(val ankle:DoubleArray,val weight:Double,val blend:Double,val arc:Double,val guarded:Boolean,val minFlex:Double=0.0)
    private fun hold(i:Int,old:Boolean):Hold?{
        val at=15+i*7+(if(old)28 else 0)
        if(v[at+6]==0.0)return null
        return Hold(v.copyOfRange(at,at+3),v.copyOfRange(at+3,at+6),if(i<2&&kind==1&&!old)1.0 else 0.0)
    }
    private fun phase(a:Double,b:Double)=m.ease(a,b,t)
    val key get()=listOf(v[0],v[71],v[9],v[10],v[11],v[12],v[13],v[14],v[6])
    fun atRender(alpha:Double):NativeTraversalPose{
        val a=v.copyOf();a[1]=(t-(1-alpha.coerceIn(0.0,1.0))/(60*v[72])).coerceIn(0.0,1.0)
        return NativeTraversalPose(a)
    }
    private fun mix(a:DoubleArray,b:DoubleArray,u:Double)=m.add(a,m.add(b,a,-1.0),u)
    private fun entry(target:DoubleArray,u:Double):DoubleArray{
        if(v[81]==0.0)return mix(from,target,u)
        val via=v.copyOfRange(78,81);val a=m.norm(m.add(via,from,-1.0));val b=m.norm(m.add(target,via,-1.0))
        if(a+b<1e-12)return target.copyOf()
        val split=a/(a+b)
        return if(u<split)mix(from,via,m.ease(0.0,split,u)) else if(split>=1)via else mix(via,target,m.ease(split,1.0,u))
    }
    fun body():DoubleArray{
        if(kind==4){
            val lift=v[73]!=0.0;val q=mix(from,to,phase(if(lift).53 else .31,1.0));val over=v[74]
            q[1]=from[1]+(over-from[1])*phase(0.0,if(lift).51 else .67)-(over-to[1])*phase(if(lift).91 else .75,1.0)
            return q
        }
        if(kind==1){
            val a=v.copyOfRange(75,78)
            if(t<.25){
                val q=entry(a,phase(if(a[1]<from[1]).06 else 0.0,.25));q[1]=from[1]+(a[1]-from[1])*phase(0.0,.10);return q
            }
            val q=mix(a,to,phase(.63,.92))
            q[1]=a[1]+(v[74]-a[1])*phase(.25,.63)+(to[1]-v[74])*phase(.92,1.0);return q
        }
        if(kind==2&&v[81]!=0.0)return entry(to,t)
        return mix(from,to,phase(if(kind==3).26 else 0.0,1.0))
    }
    /** Same authored base pose before source reach/hinge corrections. */
    fun jointAngles(tread:Tread?):Array<DoubleArray>{
        val mantle=kind==1;val crest=kind==4
        val settle=phase(.77,1.0);val reach=phase(0.0,.25);val pull=phase(.24,.66)
        val crouch=when{mantle->max(((1.31-rise)/.85).coerceIn(0.0,1.0)*reach,.82*pull)*(1-settle);crest->.30*sin(t*PI);else->0.0}
        val curl=if(mantle)phase(.3,.68)*(1-settle)*(if(tread?.low==true).38 else 1.0) else 0.0
        val turn=if(!mantle&&!crest)(if(moving==0)-1.0 else 1.0)*sin(t*PI) else 0.0
        val transfer=if(!mantle&&!crest)0.0 else if(previous)phase(0.0,.24) else 1.0
        fun a(from:Double,to:Double)=from+(to-from)*transfer
        return arrayOf(
            doubleArrayOf(-a(4.0,if(mantle)9+41*crouch else 4.0),turn*5),
            doubleArrayOf(-a(3.0,if(mantle)10*crouch else 3.0),turn*8),
            doubleArrayOf(a(6.0,if(mantle)crouch*16 else 6.0)),
            doubleArrayOf(0.0,a(7.0,if(mantle)crouch*10 else 7.0)),
            doubleArrayOf(a(28.0,14+curl*84),2.0),doubleArrayOf(a(43.0,13+curl*84)),
            doubleArrayOf(a(32.0,10+curl*66),2.0),doubleArrayOf(a(48.0,13+curl*78)),
            doubleArrayOf(a(42.0,if(mantle)22+22*pull else 42.0),8.0),doubleArrayOf(36.0,0.0),
            doubleArrayOf(a(42.0,if(mantle)17+22*pull else 42.0),8.0),doubleArrayOf(36.0,0.0))
    }
    fun grip(side:Int):Double=contact(side)?.let{.055+.095*it.hold.lip}?:.08
    fun lean():Double{
        val old=if(previous)v[5] else 0.0
        if(kind==1)return old*(1-phase(0.0,.25))
        if(kind==4)return old*(1-phase(.14,.84))
        val u=phase(if(kind==2)0.0 else .26,1.0)
        return v[4]*u+v[5]*(1-u)
    }
    private fun swing(a:Hold,b:Hold,u:Double,clearance:Double):Hold{
        val n=m.unit(m.add(a.normal,m.add(b.normal,a.normal,-1.0),u))
        val p=m.add(a.point,m.add(b.point,a.point,-1.0),u)
        return Hold(m.add(p,n,sin(u*PI)*clearance),n,a.lip*(1-u)+b.lip*u,p)
    }
    fun contact(i:Int):Contact?{
        require(i in 0..3)
        val side=i%2;val hand=i<2
        val old=hold(i,true)
        var h=hold(i,false)?:if(kind==1||kind==4)old else null
        h?:return null
        var w=1.0
        when(kind){
            2->w=if(hand)phase(side*.04,.83+side*.13) else phase(.04+side*.05,.88+side*.10)
            3->if(old!=null){
                if(hand&&side==moving)h=swing(old,h,swingPhase(.035,.55,t),.13)
                if(!hand&&side!=moving)h=swing(old,h,phase(.36,.94),.14)
            }
            1->if(hand){
                if(previous&&old!=null)h=swing(old,h,phase(0.0,.25),.07)
                else w=phase(side*.04,.21+side*.04)
                w*=1-phase(.59+side*.038,.79+side*.052)
            }else w=if(pull)1-phase(.02+side*.03,.14+side*.03) else 1-phase(.15+side*.12,.58+side*.12)
            4->w=if(hand)1-phase(.15+side*.11,.58+side*.11) else 1-phase(.10+side*.12,.49+side*.12)
        }
        return Contact(h,w)
    }
    fun tread(floor:Double):Tread?{
        if(kind!=1||previous||pull||!floor.isFinite())return null
        val low=abs(floor-from[1])<.12&&rise<=1.10
        val r=to[1]-floor
        val guarded=from[1]-floor in -.12.. .65&&r in .55..1.48&&(0..1).all{hold(it,false)?.normal?.get(1)?.let{n->n>.995}==true}
        if(!low&&!guarded)return null
        val waist=(low||guarded)&&r in .80.. .90
        val sloped=low&&!waist&&v[8]!=0.0&&(0..1).any{hold(it,false)?.normal?.get(1)?.let{n->n<.995}==true}
        return Tread(floor,guarded,low,guarded&&r>=1.28,waist,sloped)
    }
    /** Exact source landing target schedules. Guarded hip clearance is
     * evaluated against the actual posed thigh, not the collision root. */
    fun plant(side:Int,sole:Double,hipY:Double,tread:Tread?,floor:(Double,Double,Double)->Double):Plant?{
        if(kind!=1&&kind!=4)return null
        val sign=if(side==0)-1.0 else 1.0
        fun supported(p:DoubleArray,y:Double):DoubleArray{
            val f=floor(p[0],p[2],y+.48);p[1]=(if(f.isFinite())f else y)+sole;return p
        }
        if(tread!=null){
            val a=supported(m.add(m.add(from,across,sign*.105),outward,if(side==0).065 else .12),tread.floor)
            val b=supported(m.add(m.add(to,across,sign*.105),uphill,if(side==0).125 else -.055),to[1])
            val lift=when{tread.shoulder->phase(.38+side*.09,.76+side*.04);tread.waist||tread.guarded->phase(.46+side*.09,.76+side*.04);tread.sloped->phase(.29+side*.12,.69+side*.10);else->phase(.32+side*.12,.60+side*.13)}
            var cross=when{tread.shoulder->phase(.75+side*.06,.94+side*.05);tread.waist||tread.guarded->phase(.79+side*.04,.94+side*.05);tread.sloped->phase(.69+side*.09,.92+side*.06);else->phase(.58+side*.13,.82+side*.12)}
            val lower=when{tread.shoulder->phase(.88+side*.045,.97+side*.03);tread.waist||tread.guarded->phase(.87+side*.055,.96+side*.04);tread.sloped->phase(.80+side*.08,.94+side*.055);else->phase(.73+side*.12,.91+side*.08)}
            if(tread.guarded)cross*=m.ease(b[1]+.14,b[1]+.24,hipY)
            val p=m.add(a,m.add(b,a,-1.0),cross)
            p[1]+=lift*(max(a[1],b[1])+.13-p[1])*(1-lower)
            if(tread.guarded||tread.waist)p[1]=min(p[1],hipY-.14)
            else if(tread.sloped)p[1]=min(p[1],hipY-.07)
            return Plant(p,1.0,1.0,0.0,true,if(tread.guarded)24*m.ease(.03,.25,lift)*(1-lower) else 0.0)
        }
        val u=phase(.64+side*.10,.86+side*.105)
        if(u<=0)return null
        val p=supported(m.add(m.add(to,across,sign*.125),uphill,if(side==0).125 else -.055),to[1])
        val arc=sin(u*PI)*.13
        if(kind==4)p[1]+=arc
        return Plant(p,m.ease(0.0,.55,u),u,if(kind==1)arc else 0.0,false)
    }
    companion object{
        fun decode(v:DoubleArray?):NativeTraversalPose?{
            if(v==null)return null
            require(v.size==82&&v.all{it.isFinite()}&&v[0] in 1.0..4.0&&v[0]==v[0].toInt().toDouble()&&v[6] in 0.0..1.0&&v[72]>0){"Invalid raw traversal pose"}
            return NativeTraversalPose(v)
        }
        // Same integrated quadratic velocity ramp as accepted Web V1 polish.
        fun swingPhase(a:Double,b:Double,t:Double):Double{
            val u=((t-a)/(b-a)).coerceIn(0.0,1.0);val e=.25
            fun dist(x:Double)=x*x*(1-x/3)
            return when{u<e->e*dist(u/e)/(1-e*2/3);u>1-e->1-e*dist((1-u)/e)/(1-e*2/3);else->(u-e/3)/(1-e*2/3)}
        }
    }
}
