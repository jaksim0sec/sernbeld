package dev.sernbeld.research

import org.junit.Test
import org.junit.Assert.*
import java.io.File
import kotlin.math.*

class ParityTest {
    private fun fixture(name:String): Simulation {
        val surface=object:Surface {
            override fun ground(x:Double,z:Double)=when(name) { "slope"->x*.4; "swim"->-3.0; else->0.0 }
            override fun water(x:Double,z:Double)=if(name=="swim") 0.0 else Double.NEGATIVE_INFINITY
            override fun stair(x:Double,z:Double)=if(name=="stairs"&&x>=0&&x<3&&abs(z)<1) floor(x/.5)*.25 else null
        }
        val world=CollisionWorld(surface)
        when(name) {
            "wall"->world.register(Primitive("wall",1.0,0.0,0.0,3.0,.15,5.0))
            "low"->world.register(Primitive("low",1.2,0.0,0.0,.35,.6,1.5))
            "ceiling"->world.register(Primitive("ceil",0.0,0.0,1.95,2.1,2.0,2.0))
            "cylinder"->world.register(Primitive("cyl",1.0,0.0,0.0,3.0,.5,.5,cylinder=true))
        }
        return Simulation(world,start=Vec(if(name=="stairs") -.2 else 0.0,if(name=="swim") -3.0 else 0.0,0.0))
    }
    @Test fun referenceTrajectories() {
        val csv=File(System.getProperty("referenceCsv"))
        assertTrue("Run reference/export.mjs first",csv.isFile)
        var name=""; var s=fixture("walk"); var count=0
        for(row in csv.readLines().drop(1).filter { it.isNotBlank() }) {
            val a=row.split(',')
            if(name!=a[0]) { name=a[0]; s=fixture(name) }
            val tick=a[1].toInt()
            s.advance(H,Command(if(name=="ceiling") 0.0 else 1.0,if(name in listOf("diagonal","wall")) 1.0 else 0.0,name=="sprint",tick==1&&name in listOf("jump","ceiling")))
            val q=s.snapshot()
            val actual=listOf(q.position.x,q.position.y,q.position.z,q.velocity.x,q.velocity.y,q.velocity.z,if(q.grounded)1.0 else 0.0,if(q.swimming)1.0 else 0.0,q.stamina)
            for(j in actual.indices) assertEquals("$name tick $tick column $j",a[j+2].toDouble(),actual[j],1e-6)
            count++
        }
        assertTrue(count>500)
    }
    @Test fun framePartition() {
        val a=fixture("walk"); val b=fixture("walk")
        repeat(60) { a.advance(1.0/30,Command(1.0,1.0)) }
        repeat(240) { b.advance(1.0/120,Command(1.0,1.0)) }
        assertEquals(a.snapshot(),b.snapshot())
    }
    @Test fun registrationLifecycle() {
        val w=fixture("walk").world
        val p=Primitive("test",32.0,0.0,0.0,1.0,1.0,1.0)
        w.register(p); assertEquals(listOf(p),w.query(31.0,0.0,1.0))
        w.remove("test"); assertTrue(w.query(31.0,0.0,1.0).isEmpty())
    }
}
