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
    var liveParts=0;private set
    private val liveMatrices=FloatArray(128*16)
    var liveActionFrames=0;private set
    var liveActionChanges=0;private set
    private var lastActionTick=-1.0
    private val lastActionMatrices=FloatArray(128*16)
    fun resetLiveEvidence(){liveActionFrames=0;liveActionChanges=0;lastActionTick=-1.0}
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
    fun draw(mvp:FloatArray,p:DoubleArray,id:Int,hp:Double,x:Double,y:Double,z:Double,action:Double,dt:Double,loc:Int,committedHeading:DoubleArray?=null,evaluated:DoubleArray?=null){
        if(hp<=0){poses.remove(id);return}
        val pose=poses.getOrPut(id){Pose()};val moved=pose.lastX.isFinite()&&hypot(x-pose.lastX,z-pose.lastZ)>.0001
        pose.lastX=x;pose.lastZ=z;if(moved)pose.phase=(pose.phase+dt)%1
        val clip=if(action>=0)2 else if(moved)1 else 0
        val t=if(clip==2)action else if(clip==1)pose.phase else (p[3]/60)%1
        val k=(t.coerceIn(0.0,1.0)*(samples-1)).roundToInt()
        Matrix.setIdentityM(root,0);Matrix.translateM(root,0,x.toFloat(),y.toFloat(),z.toFloat())
        liveParts=if(evaluated!=null){require(evaluated[0].toInt()==parts.size&&evaluated.size==2+parts.size*16);for(i in 0 until parts.size*16)liveMatrices[i]=evaluated[i+2].toFloat();parts.size}else 0
        val yaw=if(evaluated!=null)evaluated[1] else if(action>=0&&committedHeading!=null)atan2(committedHeading[0],committedHeading[1]) else atan2(p[0]-x,p[2]-z)
        Matrix.rotateM(root,0,(yaw*180/PI).toFloat(),0f,1f,0f)
        Matrix.multiplyMM(tmp,0,mvp,0,root,0)
        for((i,m) in parts.withIndex()){Matrix.multiplyMM(transformed,0,tmp,0,if(evaluated!=null)liveMatrices else m.matrices,if(evaluated!=null)i*16 else (clip*samples+k)*16);GL.glUniformMatrix4fv(loc,1,false,transformed,0);GL.glBindVertexArray(m.vao);GL.glDrawArrays(GL.GL_TRIANGLES,0,m.count)}
        GL.glBindVertexArray(0)
        // Count only after actual GLES draw submission using live matrices.
        if(evaluated!=null&&action>=0&&p[3]!=lastActionTick){
            if(lastActionTick>=0&&lastActionMatrices.indices.take(parts.size*16).any{abs(lastActionMatrices[it]-liveMatrices[it])>1e-6f})liveActionChanges++
            liveMatrices.copyInto(lastActionMatrices,0,0,parts.size*16);lastActionTick=p[3];liveActionFrames++
        }
    }
}
