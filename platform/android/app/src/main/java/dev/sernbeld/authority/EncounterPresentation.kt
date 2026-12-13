package dev.sernbeld.authority

import android.opengl.GLES30 as GL
import android.opengl.Matrix
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.*

internal class EncounterPresentation(bytes:ByteArray,expectedSamples:Int=24){
    private data class Part(val vao:Int,val vbo:Int,val count:Int,val matrices:FloatArray)
    private val parts=mutableListOf<Part>()
    private val samples:Int
    private val root=FloatArray(16)
    private val tmp=FloatArray(16)
    private val transformed=FloatArray(16)
    private data class Pose(var lastX:Double=Double.NaN,var lastZ:Double=Double.NaN,var phase:Double=0.0)
    private val poses=mutableMapOf<Int,Pose>()
    val count get()=parts.size
    init{
        val b=ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        val magic=ByteArray(8);b.get(magic);require(String(magic,Charsets.US_ASCII)=="SBENEMY1")
        val n=b.int;samples=b.int;val clips=b.int;require(n in 1..128&&samples==expectedSamples&&clips==3)
        repeat(n){
            val count=b.int;require(count in 3..900000&&count%3==0)
            val vertices=ByteBuffer.allocateDirect(count*24).order(ByteOrder.nativeOrder()).asFloatBuffer()
            repeat(count*6){vertices.put(b.float.also{require(it.isFinite())})};vertices.flip()
            val mats=FloatArray(samples*clips*16){b.float.also{require(it.isFinite())}}
            val a=IntArray(1);GL.glGenVertexArrays(1,a,0);val vao=a[0];GL.glBindVertexArray(vao)
            GL.glGenBuffers(1,a,0);val vbo=a[0];GL.glBindBuffer(GL.GL_ARRAY_BUFFER,vbo)
            GL.glBufferData(GL.GL_ARRAY_BUFFER,count*24,vertices,GL.GL_STATIC_DRAW)
            GL.glEnableVertexAttribArray(0);GL.glVertexAttribPointer(0,3,GL.GL_FLOAT,false,24,0)
            GL.glEnableVertexAttribArray(1);GL.glVertexAttribPointer(1,3,GL.GL_FLOAT,false,24,12)
            parts.add(Part(vao,vbo,count,mats))
        }
        require(!b.hasRemaining());GL.glBindVertexArray(0)
    }
    fun draw(mvp:FloatArray,p:DoubleArray,id:Int,hp:Double,x:Double,y:Double,z:Double,action:Double,dt:Double,loc:Int,committedHeading:DoubleArray?=null){
        if(hp<=0){poses.remove(id);return}
        val pose=poses.getOrPut(id){Pose()};val moved=pose.lastX.isFinite()&&hypot(x-pose.lastX,z-pose.lastZ)>.0001
        pose.lastX=x;pose.lastZ=z;if(moved)pose.phase=(pose.phase+dt)%1
        val clip=if(action>=0)2 else if(moved)1 else 0
        val t=if(clip==2)action else if(clip==1)pose.phase else (p[3]/60)%1
        val k=(t.coerceIn(0.0,1.0)*(samples-1)).roundToInt()
        Matrix.setIdentityM(root,0);Matrix.translateM(root,0,x.toFloat(),y.toFloat(),z.toFloat())
        val yaw=if(action>=0&&committedHeading!=null)atan2(committedHeading[0],committedHeading[1]) else atan2(p[0]-x,p[2]-z)
        Matrix.rotateM(root,0,(yaw*180/PI).toFloat(),0f,1f,0f)
        Matrix.multiplyMM(tmp,0,mvp,0,root,0)
        for(m in parts){Matrix.multiplyMM(transformed,0,tmp,0,m.matrices,(clip*samples+k)*16);GL.glUniformMatrix4fv(loc,1,false,transformed,0);GL.glBindVertexArray(m.vao);GL.glDrawArrays(GL.GL_TRIANGLES,0,m.count)}
        GL.glBindVertexArray(0)
    }
}
