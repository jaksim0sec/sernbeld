package dev.sernbeld.authority
import kotlin.math.*

/** Source solveArmChain in actor-local coordinates. Persistent pole is world
 * relative so a heading/lean change cannot reset the anatomical bend plane. */
internal object NativeArmPose {
    private val m=TraversalMath
    data class Motion(var pole:DoubleArray?=null,var previousPole:DoubleArray?=null,var rawTwist:Double=0.0,var twist:Double=Double.NaN)
    data class Result(val upper:DoubleArray,val lower:DoubleArray,val hand:DoubleArray,val elbow:DoubleArray,val wrist:DoubleArray)
    private fun frame(dir:DoubleArray,normal:DoubleArray):DoubleArray{
        val x=m.unit(dir);var y=m.add(normal,x,-m.dot(normal,x))
        if(m.dot(y,y)<1e-10)y=m.add(doubleArrayOf(0.0,1.0,0.0),x,-x[1])
        y=m.unit(y);return m.basis(x,y,m.cross(x,y))
    }
    private fun align(dir:DoubleArray,normal:DoubleArray,target:DoubleArray,bend:DoubleArray)=m.mul(frame(target,bend),m.conj(frame(dir,normal)))
    fun solve(shoulder:DoubleArray,target:DoubleArray,handQ:DoubleArray,poleInput:DoubleArray,upper:DoubleArray,lower:DoubleArray,parent:DoubleArray,rotation:DoubleArray,minTwist:Double,maxTwist:Double,motion:Motion,dt:Double):Result{
        val inverse=m.conj(rotation);val upperRest=m.unit(upper);val lowerRest=m.unit(lower)
        val delta=m.add(target,shoulder,-1.0);val distance=NativeContactFit.armDistance(m.norm(upper),m.norm(lower),m.norm(delta))
        val dir=if(m.dot(delta,delta)>1e-12)m.unit(delta) else m.rotate(parent,upperRest)
        var pole=m.add(poleInput,dir,-m.dot(poleInput,dir))
        if(m.dot(pole,pole)<1e-8)motion.previousPole?.let{val q=m.rotate(inverse,it);pole=m.add(q,dir,-m.dot(q,dir))}
        if(m.dot(pole,pole)<1e-8){
            val worldDir=m.rotate(rotation,dir);val f=m.rotate(inverse,if(abs(worldDir[1])<.8)doubleArrayOf(0.0,1.0,0.0) else doubleArrayOf(1.0,0.0,0.0))
            pole=m.add(f,dir,-m.dot(f,dir))
        }
        pole=m.unit(pole)
        val old=motion.pole?.let{m.rotate(inverse,it)}
        if(old==null)motion.pole=m.rotate(rotation,pole)
        else{
            val prior=m.add(old,dir,-m.dot(old,dir))
            if(m.dot(prior,prior)<1e-8)motion.pole=m.rotate(rotation,pole)
            else{
                val normal=m.unit(prior)
                val angle=atan2(m.dot(dir,m.cross(normal,pole)),m.dot(normal,pole))
                // The source stores the projected prior, then rotates it in place.
                pole=m.rotate(NativeContactFit.axisAngle(dir,angle.coerceIn(-10*dt,10*dt)),normal)
                motion.pole=m.rotate(rotation,pole)
            }
        }
        motion.previousPole=m.rotate(rotation,pole)
        val l1=m.norm(upper);val l2=m.norm(lower)
        val along=(distance*distance+l1*l1-l2*l2)/(2*distance)
        val elbow=m.add(m.add(shoulder,dir,along),pole,sqrt(max(0.0,l1*l1-along*along)))
        val wrist=m.add(shoulder,dir,distance)
        val bend=m.unit(m.cross(pole,dir));val restBend=doubleArrayOf(-1.0,0.0,0.0)
        val upperQ=align(upperRest,restBend,m.add(elbow,shoulder,-1.0),bend)
        var lowerQ=align(lowerRest,restBend,m.add(wrist,elbow,-1.0),bend)
        val handLocal=m.mul(m.conj(lowerQ),handQ)
        val projected=m.scale(lowerRest,m.dot(handLocal.copyOfRange(0,3),lowerRest))
        val tq=projected+doubleArrayOf(handLocal[3])
        val twist=if(m.dot(tq,tq)<1e-12)m.identity() else m.unit(tq)
        val raw=2*atan2(m.dot(twist.copyOfRange(0,3),lowerRest),twist[3])
        motion.rawTwist+=NativeContactFit.wrap(raw-motion.rawTwist)
        val goal=(motion.rawTwist*.5).coerceIn(minTwist*PI/180,maxTwist*PI/180)
        val previous=if(motion.twist.isFinite())motion.twist else goal
        motion.twist=previous+(goal-previous).coerceIn(-9*dt,9*dt)
        lowerQ=m.mul(lowerQ,NativeContactFit.axisAngle(lowerRest,motion.twist))
        return Result(m.mul(m.conj(parent),upperQ),m.mul(m.conj(upperQ),lowerQ),m.mul(m.conj(lowerQ),handQ),elbow,wrist)
    }
}
