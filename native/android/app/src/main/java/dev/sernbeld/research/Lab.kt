package dev.sernbeld.research

import kotlin.math.*

/** Test-only content; none of these definitions are required by Simulation. */
data class Lab(val name: String,val world: CollisionWorld,val start: Vec)
fun lab(index: Int): Lab {
    val surface=object: Surface {
        override fun ground(x: Double,z: Double)=when(index) {
            2 -> (x*.4).coerceIn(0.0,2.4)
            3 -> if(x<0) -.8 else -3.0
            else -> 0.0
        }
        override fun stair(x: Double,z: Double)=if(index==1 && x>=0&&x<3&&abs(z)<1) floor(x/.5)*.25 else null
        override fun water(x: Double,z: Double)=if(index==3) 0.0 else Double.NEGATIVE_INFINITY
    }
    val w=CollisionWorld(surface)
    if(index==0) {
        w.register(Primitive("wall",2.0,0.0,0.0,3.0,.15,3.0))
        w.register(Primitive("low",-2.0,0.0,0.0,.35,.6,1.5))
        w.register(Primitive("cylinder",0.0,-4.0,0.0,2.0,.5,.5,cylinder=true))
        w.register(Primitive("overhead",0.0,4.0,1.95,2.15,1.0,1.0))
    }
    val x=if(index==1) -.2 else if(index==3) 1.0 else 0.0
    return Lab(listOf("Primitives / jump","Exact stair treads","22 degree slope","Deep / shallow water")[index],w,Vec(x,w.terrain(x,0.0),0.0))
}
