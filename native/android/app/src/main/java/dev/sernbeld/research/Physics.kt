package dev.sernbeld.research

import kotlin.math.*

/** Experimental contract v1. Metres, +Y up, yaw zero looks toward -Z.
 * Single simulation owner; presentation consumes snapshots, not a second solver.
 * Scope: extracted legacy primitive/terrain path, NOT production mesh parity. */
const val CONTRACT_VERSION = 1
const val H = 1.0 / 60.0
const val SKIN = .002
data class Vec(val x: Double, val y: Double, val z: Double)
data class Command(val x: Double = 0.0, val y: Double = 0.0, val run: Boolean = false, val jump: Boolean = false, val yaw: Double = 0.0)
data class Config(val radius: Double = .35, val body: Double = 1.72, val walk: Double = 2.6, val run: Double = 7.5, val jump: Double = 7.0, val gravity: Double = 24.0, val step: Double = .48)
data class Snapshot(val position: Vec, val velocity: Vec, val grounded: Boolean, val swimming: Boolean, val stamina: Double, val ticks: Long)
data class Primitive(val id: String, val x: Double, val z: Double, val bottom: Double, val top: Double, val hx: Double, val hz: Double, val yaw: Double = 0.0, val cylinder: Boolean = false) {
    init { require(id.isNotBlank() && listOf(x,z,bottom,top,hx,hz,yaw).all { it.isFinite() } && top > bottom && hx > 0 && hz > 0 && (!cylinder || hx == hz)) }
}
data class Contact(val id: String, val nx: Double, val nz: Double, val depth: Double)
interface Surface {
    fun ground(x: Double, z: Double): Double
    fun stair(x: Double, z: Double): Double? = null
    fun water(x: Double, z: Double): Double = Double.NEGATIVE_INFINITY
}
class CollisionWorld(val surface: Surface) {
    private val cells = HashMap<Pair<Int,Int>, LinkedHashSet<String>>()
    private val solids = LinkedHashMap<String, Primitive>()
    private fun cell(v: Double) = floor(v / 32).toInt()
    private fun keys(x: Double,z: Double,r: Double) = sequence {
        for (i in cell(x-r)..cell(x+r)) for (j in cell(z-r)..cell(z+r)) yield(i to j)
    }
    fun register(p: Primitive) {
        require(p.id !in solids)
        solids[p.id] = p
        keys(p.x,p.z,hypot(p.hx,p.hz)).forEach { cells.getOrPut(it) { linkedSetOf() }.add(p.id) }
    }
    fun remove(id: String) {
        val p = solids.remove(id) ?: return
        keys(p.x,p.z,hypot(p.hx,p.hz)).forEach { key -> cells[key]?.let { it.remove(id); if(it.isEmpty()) cells.remove(key) } }
    }
    fun primitives(): List<Primitive> = solids.values.toList()
    fun query(x: Double,z: Double,r: Double): List<Primitive> {
        val ids = linkedSetOf<String>()
        keys(x,z,r).forEach { cells[it]?.let(ids::addAll) }
        return ids.mapNotNull { solids[it] }
    }
    fun terrain(x: Double,z: Double) = surface.stair(x,z) ?: surface.ground(x,z)
    fun contact(p: Primitive,x: Double,z: Double,r: Double): Contact? {
        val dx=x-p.x; val dz=z-p.z
        if(p.cylinder) {
            val d=hypot(dx,dz); val depth=p.hx+r-d
            return if(depth>SKIN) Contact(p.id,if(d>1e-8) dx/d else 1.0,if(d>1e-8) dz/d else 0.0,depth) else null
        }
        val c=cos(p.yaw); val s=sin(p.yaw)
        val lx=dx*c-dz*s; val lz=dx*s+dz*c
        var nx=lx-lx.coerceIn(-p.hx,p.hx); var nz=lz-lz.coerceIn(-p.hz,p.hz)
        val d=hypot(nx,nz); var depth=r-d
        if(d>1e-8) { if(depth<=SKIN) return null; nx/=d; nz/=d }
        else {
            val a=p.hx-abs(lx); val b=p.hz-abs(lz)
            if(a<b) { nx=if(lx<0) -1.0 else 1.0; nz=0.0; depth=r+a }
            else { nx=0.0; nz=if(lz<0) -1.0 else 1.0; depth=r+b }
        }
        return Contact(p.id,nx*c+nz*s,-nx*s+nz*c,depth)
    }
    fun floorAt(x: Double,z: Double,limit: Double,r: Double): Double {
        var h=terrain(x,z).let { if(it<=limit+SKIN) it else Double.NEGATIVE_INFINITY }
        for(p in query(x,z,r)) if(p.top<=limit+SKIN && p.top>h && contact(p,x,z,r)!=null) h=p.top
        return h
    }
    fun contacts(x: Double,z: Double,y: Double,c: Config): List<Contact> =
        query(x,z,c.radius).filter { it.top>y+SKIN && it.bottom<y+c.body-SKIN }.mapNotNull { contact(it,x,z,c.radius) }
    fun ceiling(x: Double,z: Double,y: Double,target: Double,c: Config): Double {
        var top=target
        for(p in query(x,z,c.radius)) if(p.bottom>=y+c.body-SKIN && p.bottom<=top+c.body && contact(p,x,z,c.radius)!=null) top=min(top,p.bottom-c.body-SKIN)
        return max(y,top)
    }
    fun grade(x: Double,z: Double,h: Double): Vec? {
        if(!h.isFinite() || abs(h-terrain(x,z))>SKIN) return null
        val e=.04
        if(listOf(0.0 to 0.0,e to 0.0,-e to 0.0,0.0 to e,0.0 to -e).any { surface.stair(x+it.first,z+it.second)!=null }) return null
        val gx=(terrain(x+e,z)-terrain(x-e,z))/(2*e); val gz=(terrain(x,z+e)-terrain(x,z-e))/(2*e)
        val n=hypot(gx,gz)
        return if(n>tan(Math.toRadians(50.0))) Vec(gx/n,n,gz/n) else null
    }
}
class Simulation(val world: CollisionWorld, val config: Config = Config(), start: Vec = Vec(0.0,0.0,0.0)) {
    private var p=start
    private var v=Vec(0.0,0.0,0.0)
    private var previous=p
    private var accumulator=0.0
    private var jumpPending=false
    private var grounded=abs(start.y-world.floorAt(start.x,start.z,start.y+SKIN,config.radius))<=SKIN
    private var swimming=false
    private var stamina=100.0
    private var exhausted=false
    private var wait=0.0
    private var ticks=0L
    private var slide: Vec?=null
    fun snapshot()=Snapshot(p,v,grounded,swimming,stamina,ticks)
    fun presentation(): Vec {
        val a=(accumulator/H).coerceIn(0.0,1.0)
        return Vec(previous.x+(p.x-previous.x)*a,previous.y+(p.y-previous.y)*a,previous.z+(p.z-previous.z)*a)
    }
    fun advance(seconds: Double, input: Command) {
        require(seconds.isFinite() && listOf(input.x,input.y,input.yaw).all { it.isFinite() })
        jumpPending=jumpPending||input.jump
        accumulator=min(.1,accumulator+max(0.0,seconds))
        while(accumulator+1e-9>=H) {
            previous=p
            tick(input.copy(jump=jumpPending))
            jumpPending=false
            accumulator=max(0.0,accumulator-H)
        }
    }
    private data class Candidate(val position: Vec, val contacts: List<Contact>)
    private fun candidate(dx: Double,dz: Double): Candidate {
        val x=(p.x+dx).coerceIn(-1500.0,1500.0); val z=(p.z+dz).coerceIn(-1500.0,1500.0)
        val c=config
        val exit=if(swimming) world.floorAt(x,z,p.y+c.step+SKIN,c.radius) else Double.NEGATIVE_INFINITY
        val exitOK=swimming && exit.isFinite() && exit>=p.y-SKIN && world.grade(x,z,exit)==null && world.surface.water(x,z)-exit<=1.32
        val riseLimit=if(grounded&&!swimming || exitOK) c.step else 0.0
        val limit=p.y+riseLimit+SKIN
        val terrain=world.terrain(x,z)
        val floor=world.floorAt(x,z,limit,c.radius)
        fun block(gx: Double,gz: Double,depth: Double): Candidate {
            val n=hypot(gx,gz)
            val d=hypot(dx,dz).coerceAtLeast(1e-12)
            return Candidate(p,listOf(Contact("surface",if(n>1e-6) gx/n else -dx/d,if(n>1e-6) gz/n else -dz/d,depth)))
        }
        fun gradeBlock(e: Double,depth: Double)=block(world.terrain(x-e,z)-world.terrain(x+e,z),world.terrain(x,z-e)-world.terrain(x,z+e),depth)
        if(terrain>limit) return gradeBlock(.07,terrain-limit)
        var y=p.y
        if(riseLimit>0 && floor>y+SKIN) {
            val rise=floor-y
            if(world.surface.stair(x,z)==null && abs(floor-terrain)<SKIN && abs(p.y-world.terrain(p.x,p.z))<.04 && rise>hypot(dx,dz)*tan(Math.toRadians(50.0))+1e-5) return gradeBlock(.035,rise)
            if(world.ceiling(p.x,p.z,y,floor,c)<floor-SKIN) return block(-dx,-dz,rise)
            y=floor
        }
        val hits=world.contacts(x,z,y,c)
        val prior=if(hits.isEmpty()) emptyList() else world.contacts(p.x,p.z,y,c)
        val unresolved=hits.filter { h -> prior.none { it.id==h.id && h.depth<it.depth-1e-5 } }
        return Candidate(Vec(x,y,z),unresolved)
    }
    private fun move(dx: Double,dz: Double) {
        var mx=dx; var mz=dz
        repeat(4) {
            if(hypot(mx,mz)<1e-7) return
            val end=candidate(mx,mz)
            if(end.contacts.isEmpty()) { p=end.position; return }
            var lo=0.0; var hi=1.0
            repeat(7) { val mid=(lo+hi)*.5; if(candidate(mx*mid,mz*mid).contacts.isEmpty()) lo=mid else hi=mid }
            val hit=candidate(mx*hi,mz*hi)
            if(lo>1e-4) candidate(mx*lo,mz*lo).let { if(it.contacts.isEmpty()) p=it.position }
            mx*=1-lo; mz*=1-lo
            val before=hypot(mx,mz)
            repeat(2) { for(q in hit.contacts) {
                val d=mx*q.nx+mz*q.nz
                if(d<0) { mx-=d*q.nx; mz-=d*q.nz }
                val vn=v.x*q.nx+v.z*q.nz
                if(vn<0) v=v.copy(x=v.x-vn*q.nx,z=v.z-vn*q.nz)
            } }
            if(hypot(mx,mz)>=before-1e-7) return
        }
    }
    private fun tick(i: Command) {
        ticks++
        val c=config; val dt=H
        val mag=hypot(i.x,i.y).coerceAtMost(1.0)
        val norm=hypot(i.x,i.y).coerceAtLeast(1.0)
        val ix=i.x/norm; val iy=i.y/norm
        val dx=-sin(i.yaw)*iy+cos(i.yaw)*ix; val dz=-cos(i.yaw)*iy-sin(i.yaw)*ix
        val running=i.run && mag>.1 && (swimming||!exhausted)
        val speed=if(swimming) { if(running) 3.6 else 2.6 } else if(running) c.run else c.walk
        val blend=1-exp(-dt*(if(swimming) 4.0 else if(grounded) 12.0 else 2.5))
        val tx=dx*speed; val tz=dz*speed
        val s=slide
        if(s!=null&&!swimming) {
            val cx=-s.z; val cz=s.x
            var across=v.x*cx+v.z*cz
            across+=(tx*cx+tz*cz-across)*blend
            val down=(-(v.x*s.x+v.z*s.z)+c.gravity*.9*s.y/(1+s.y*s.y)*dt).coerceIn(0.0,8.0)
            v=v.copy(x=cx*across-s.x*down,z=cz*across-s.z*down)
        } else v=v.copy(x=v.x+(tx-v.x)*blend,z=v.z+(tz-v.z)*blend)
        if(mag<.02 && hypot(v.x,v.z)<.025) v=v.copy(x=0.0,z=0.0)
        if(i.jump && grounded && !swimming) { v=v.copy(y=c.jump); grounded=false }
        val sprint=running&&grounded&&!swimming
        val old=p
        val count=max(1,ceil(hypot(v.x,v.z)*dt/.09).toInt())
        repeat(count) { move(v.x*dt/count,v.z*dt/count) }
        val water=world.surface.water(p.x,p.z)
        val bottom=world.floorAt(p.x,p.z,max(p.y+SKIN,min(water-.01,p.y+c.step)),c.radius)
        val depth=if(water>world.terrain(p.x,p.z)) water-max(world.terrain(p.x,p.z),bottom) else 0.0
        if(!swimming&&depth>1.3&&p.y<=water-1.32+(if(grounded) -.03 else .05)) swimming=true
        if(swimming&&depth<=1.05) {
            swimming=false
            val support=world.floorAt(p.x,p.z,p.y+SKIN,c.radius)
            if(abs(support-p.y)<=SKIN&&world.grade(p.x,p.z,support)==null) { grounded=true; v=v.copy(y=0.0) }
        }
        if(swimming) {
            val target=water-1.32+sin(ticks*dt*2.1)*.025
            v=v.copy(y=v.y+((target-p.y)*6-v.y)*(1-exp(-dt*8)))
            if(i.jump) v=v.copy(y=2.2)
            val next=p.y+v.y*dt
            val y=if(next>p.y) world.ceiling(p.x,p.z,p.y,next,c) else max(next,world.floorAt(p.x,p.z,p.y+SKIN,c.radius))
            if(y>next || y<next-SKIN) v=v.copy(y=0.0)
            p=p.copy(y=y); grounded=false; slide=null
        } else {
            val was=grounded; slide=null
            if(!was) v=v.copy(y=max(-45.0,v.y-c.gravity*dt))
            if(v.y>0) {
                val next=p.y+v.y*dt; val y=world.ceiling(p.x,p.z,p.y,next,c)
                if(y<next-SKIN) v=v.copy(y=0.0)
                p=p.copy(y=y); grounded=false
            } else {
                val floor=world.floorAt(p.x,p.z,p.y+SKIN,c.radius)
                val steep=world.grade(p.x,p.z,floor)
                val gap=p.y-floor
                if(was&&steep==null&&gap>=-SKIN&&gap<=c.step) { p=p.copy(y=floor); v=v.copy(y=0.0); grounded=true }
                else {
                    if(was) v=v.copy(y=-c.gravity*dt)
                    val next=p.y+v.y*dt
                    if(floor.isFinite()&&next<=floor&&floor<=p.y+SKIN) {
                        p=p.copy(y=floor)
                        if(steep!=null) {
                            val up=max(0.0,v.x*steep.x+v.z*steep.z)
                            v=v.copy(x=v.x-up*steep.x,z=v.z-up*steep.z)
                            v=v.copy(y=max(-45.0,(v.x*steep.x+v.z*steep.z)*steep.y)); slide=steep; grounded=false
                        } else { v=v.copy(y=0.0); grounded=true }
                    } else { p=p.copy(y=next); grounded=false }
                }
            }
        }
        if(sprint&&!swimming&&hypot(p.x-old.x,p.z-old.z)>.1*dt) {
            stamina=max(0.0,stamina-12.5*dt); wait=.8
            if(stamina<=1e-7) { stamina=0.0; exhausted=true }
        } else if(stamina<100) {
            val active=max(0.0,dt-wait); wait=max(0.0,wait-dt); stamina=min(100.0,stamina+25*active)
            if(stamina>=30) exhausted=false
        }
    }
}
